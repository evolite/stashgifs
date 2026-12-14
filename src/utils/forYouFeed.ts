export interface Features {
  tags: string[];
  performers: string[];
}

export type Source = 'base' | 'echo' | 'explore';

export interface Candidate<T> {
  key: string;
  group: string;
  source: Source;
  features: Features;
  item: T;
  seen?: boolean;
  watched?: boolean;
}

export interface Pools<T> {
  base: Candidate<T>[];
  echo: Candidate<T>[];
  explore: Candidate<T>[];
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const STORAGE_KEY = 'stashgifs-foryou-taste';
const DECAY = 0.98;
const MAX_WEIGHTS = 400;
const MAX_WEIGHT = 5;
const ECHO_SHARE = 0.3;
const DISLIKED = -1;
const SEEN_PENALTY = 3;
const REPEAT_PERFORMER = 1.2;
const REPEAT_TAG = 0.15;
const RECENT_FADE = 0.6;

const fresh = (c: { seen?: boolean }): number => (c.seen ? -SEEN_PENALTY : 0);

export function engagementScore(seconds: number, duration?: number): number {
  if (seconds < 1) return 0;
  if (!duration || !Number.isFinite(duration) || duration <= 0) {
    if (seconds >= 8) return 1;
    return seconds < 2 ? -0.5 : 0;
  }
  const watched = seconds / duration;
  if (watched >= 1.5) return 1.5;
  if (watched >= 0.8 || seconds >= 30) return 1;
  if (seconds < 3 && watched < 0.3) return -1;
  return 0;
}

function featureKeys(features: Features): Array<[string, number]> {
  const tagWeight = 0.5 / Math.sqrt(Math.max(features.tags.length, 1));
  const performerWeight = 1 / Math.sqrt(Math.max(features.performers.length, 1));
  return [
    ...features.tags.map((id): [string, number] => [`t:${id}`, tagWeight]),
    ...features.performers.map((id): [string, number] => [`p:${id}`, performerWeight]),
  ];
}

export class LearnedTaste {
  private readonly weights = new Map<string, number>();

  constructor(private readonly store: Store | undefined = globalThis.localStorage) {
    try {
      const saved = JSON.parse(store?.getItem(STORAGE_KEY) ?? '{}') as Record<string, number>;
      for (const [key, value] of Object.entries(saved)) {
        if (Number.isFinite(value)) this.weights.set(key, value);
      }
    } catch {
      this.weights.clear();
    }
  }

  learn(features: Features, score: number): void {
    if (!score) return;
    for (const [key, value] of this.weights) this.weights.set(key, value * DECAY);
    for (const [key, weight] of featureKeys(features)) {
      const next = (this.weights.get(key) ?? 0) + score * weight;
      this.weights.set(key, Math.max(-MAX_WEIGHT, Math.min(MAX_WEIGHT, next)));
    }
    if (this.weights.size > MAX_WEIGHTS) {
      const kept = [...this.weights].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, MAX_WEIGHTS);
      this.weights.clear();
      for (const [key, value] of kept) this.weights.set(key, value);
    }
    try {
      this.store?.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(this.weights)));
    } catch {
      return;
    }
  }

  score(features: Features): number {
    let total = 0;
    for (const [key, weight] of featureKeys(features)) total += (this.weights.get(key) ?? 0) * weight;
    return total;
  }
}

export class RecentlyShown {
  private readonly counts = new Map<string, number>();

  add(features: Features): void {
    for (const id of features.performers) this.bump(`p:${id}`);
    for (const id of features.tags) this.bump(`t:${id}`);
  }

  fade(): void {
    for (const [key, value] of this.counts) {
      if (value * RECENT_FADE < 0.05) this.counts.delete(key);
      else this.counts.set(key, value * RECENT_FADE);
    }
  }

  penalty(features: Features): number {
    const performers = features.performers.reduce((sum, id) => sum + (this.counts.get(`p:${id}`) ?? 0), 0);
    const tags = features.tags.reduce((sum, id) => sum + (this.counts.get(`t:${id}`) ?? 0), 0);
    return performers * REPEAT_PERFORMER + (tags * REPEAT_TAG) / Math.sqrt(Math.max(features.tags.length, 1));
  }

  private bump(key: string): void {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
  }
}

function takeBest<T>(pool: Candidate<T>[], count: number, rank: (c: Candidate<T>, index: number) => number, recent: RecentlyShown, floor = -Infinity): Candidate<T>[] {
  const out: Candidate<T>[] = [];
  const positions = new Map(pool.map((c, i) => [c, i]));
  while (out.length < count && pool.length > 0) {
    let best = 0;
    let bestScore = -Infinity;
    pool.forEach((c, i) => {
      const value = rank(c, positions.get(c) ?? i) - recent.penalty(c.features);
      if (value > bestScore) {
        best = i;
        bestScore = value;
      }
    });
    if (bestScore < floor) break;
    const [chosen] = pool.splice(best, 1);
    recent.add(chosen.features);
    out.push(chosen);
  }
  return out;
}

export function spreadGroups<T>(items: Candidate<T>[]): Candidate<T>[] {
  const out: Candidate<T>[] = [];
  const left = [...items];
  while (left.length > 0) {
    const previous = out.at(-1)?.group;
    const index = left.findIndex((c) => c.group !== previous);
    out.push(...left.splice(Math.max(index, 0), 1));
  }
  return out;
}

export function pickPage<T>(pools: Pools<T>, size: number, exploreShare: number, taste: LearnedTaste, random: () => number = Math.random, recent = new RecentlyShown(), newShare = 0.2): Candidate<T>[] {
  recent.fade();
  const share = Math.min(Math.max(exploreShare, 0), 0.5);
  const exploreCount = Math.min(pools.explore.length, Math.floor(size * share + random()));
  const echoCount = Math.min(pools.echo.length, Math.round(size * ECHO_SHARE));
  const explore = takeBest(pools.explore, exploreCount, (c) => (taste.score(c.features) <= DISLIKED ? -1 : 0) + fresh(c) + random(), recent);
  const unwatched = [...pools.base, ...pools.echo].filter((c) => !c.seen && !c.watched);
  const neverWatched = takeBest(unwatched, Math.round(size * Math.min(Math.max(newShare, 0), 0.5)), (c) => taste.score(c.features), recent);
  for (const chosen of neverWatched) {
    for (const pool of [pools.base, pools.echo]) {
      const index = pool.indexOf(chosen);
      if (index >= 0) pool.splice(index, 1);
    }
  }
  const echo = takeBest(pools.echo, Math.min(echoCount, size - explore.length - neverWatched.length), (c, i) => taste.score(c.features) + fresh(c) - i / 50, recent, -1);
  const baseCount = size - explore.length - neverWatched.length - echo.length;
  const baseLength = Math.max(pools.base.length, 1);
  const base = takeBest(pools.base, baseCount, (c, i) => taste.score(c.features) + fresh(c) + 1 - i / baseLength, recent);
  const picked = [...base, ...echo, ...neverWatched, ...explore];
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return spreadGroups(picked);
}
