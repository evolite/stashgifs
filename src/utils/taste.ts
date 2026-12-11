export interface TasteEntity {
  id: string;
  name: string;
  image_path?: string;
}

export interface TasteScene {
  id: string;
  title?: string | null;
  rating100?: number | null;
  o_counter?: number | null;
  tags?: TasteEntity[];
  performers?: TasteEntity[];
}

export interface Taste {
  tags: TasteEntity[];
  performers: TasteEntity[];
  keywords: string[];
}

const FAVORITE_BONUS = 3;

function sceneWeight(scene: TasteScene): number {
  return (scene.rating100 ?? 0) / 100 + Math.min(scene.o_counter ?? 0, 5) * 0.3;
}

function rank(scores: Map<string, { entity: TasteEntity; score: number }>, limit: number): TasteEntity[] {
  return [...scores.values()]
    .sort((a, b) => b.score - a.score || a.entity.name.localeCompare(b.entity.name))
    .slice(0, limit)
    .map((entry) => entry.entity);
}

function addScore(scores: Map<string, { entity: TasteEntity; score: number }>, entity: TasteEntity, score: number): void {
  const entry = scores.get(entity.id);
  if (entry) {
    entry.score += score;
  } else {
    scores.set(entity.id, { entity, score });
  }
}

export function buildTaste(
  scenes: TasteScene[],
  favoriteTags: TasteEntity[],
  favoritePerformers: TasteEntity[],
  limit = 15
): Taste {
  const unique = new Map<string, TasteScene>();
  for (const scene of scenes) unique.set(scene.id, scene);

  const tagScores = new Map<string, { entity: TasteEntity; score: number }>();
  const performerScores = new Map<string, { entity: TasteEntity; score: number }>();
  for (const scene of unique.values()) {
    const weight = sceneWeight(scene);
    if (weight <= 0) continue;
    for (const tag of scene.tags ?? []) addScore(tagScores, tag, weight);
    for (const performer of scene.performers ?? []) addScore(performerScores, performer, weight);
  }
  for (const tag of favoriteTags) addScore(tagScores, tag, FAVORITE_BONUS);
  for (const performer of favoritePerformers) addScore(performerScores, performer, FAVORITE_BONUS);

  const tags = rank(tagScores, limit * 2);
  return { tags: tags.slice(0, limit), performers: rank(performerScores, limit), keywords: toKeywords(tags, limit) };
}

const MAX_KEYWORD_LENGTH = 24;

export function toKeywords(tags: TasteEntity[], limit: number): string[] {
  const seen = new Set<string>();
  for (const tag of tags) {
    const keyword = tag.name
      .replaceAll(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .split(/\s[-–|:/]\s|\s*\/\s*/)[0]!
      .replaceAll(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (keyword.length < 3 || keyword.length > MAX_KEYWORD_LENGTH) continue;
    seen.add(keyword);
    if (seen.size >= limit) break;
  }
  return [...seen];
}

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function mixPicks<T>(
  liked: readonly T[],
  random: readonly T[],
  key: (item: T) => string,
  exclude: ReadonlySet<string> = new Set(),
  likedCount = 2,
  total = 3
): T[] {
  const taken = new Set(exclude);
  const picks: T[] = [];
  const take = (pool: readonly T[], upTo: number): void => {
    for (const item of shuffled(pool)) {
      if (picks.length >= upTo) return;
      const id = key(item);
      if (taken.has(id)) continue;
      taken.add(id);
      picks.push(item);
    }
  };
  take(liked, likedCount);
  take(random, total);
  take(liked, total);
  return picks;
}

export function pickWeighted<T>(items: readonly T[], avoid?: T, random: () => number = Math.random): T | undefined {
  const pool = items.length > 1 ? items.filter((item) => item !== avoid) : [...items];
  const total = (pool.length * (pool.length + 1)) / 2;
  let roll = random() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= pool.length - i;
    if (roll < 0) return pool[i];
  }
  return pool[pool.length - 1];
}
