const STORAGE_KEY = 'stashgifs:recent-saved';
const MAX_KEYS = 12;

type KeyStore = Pick<Storage, 'getItem' | 'setItem'>;

export class RecentSaved {
  constructor(private readonly store?: KeyStore) {}

  private storage(): KeyStore | undefined {
    return this.store ?? globalThis.localStorage;
  }

  private read(): string[] {
    try {
      const parsed: unknown = JSON.parse(this.storage()?.getItem(STORAGE_KEY) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === 'string') : [];
    } catch {
      return [];
    }
  }

  record(key: string): void {
    const next = [key, ...this.read().filter((existing) => existing !== key)].slice(0, MAX_KEYS);
    try {
      this.storage()?.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      return;
    }
  }

  order<T>(items: readonly T[], key: (item: T) => string): T[] {
    const rank = new Map(this.read().map((k, index) => [k, index]));
    return items
      .map((item, index) => ({ item, index, rank: rank.get(key(item)) ?? Number.POSITIVE_INFINITY }))
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map((entry) => entry.item);
  }
}
