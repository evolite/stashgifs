export class CountCache {
  private static readonly MAX_ENTRIES = 100;
  private readonly counts = new Map<string, number>();

  static key(variables: Record<string, unknown>): string {
    const { filter, ...rest } = variables;
    const { page: _page, per_page: _perPage, ...filterRest } = (filter ?? {}) as Record<string, unknown>;
    return JSON.stringify([filterRest, rest]);
  }

  get(key: string): number | undefined {
    return this.counts.get(key);
  }

  set(key: string, count: number): void {
    if (this.counts.size >= CountCache.MAX_ENTRIES) this.counts.clear();
    this.counts.set(key, count);
  }
}
