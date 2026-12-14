export type MixType = 'markers' | 'shortform' | 'random' | 'previews' | 'images';

export type ContentMix = Partial<Record<MixType, number>>;

export const MIX_CHOICES: ReadonlyArray<readonly [number, string]> = [[0.5, 'Fewer'], [1, 'Normal'], [2, 'More'], [3, 'Lots']];

export function mixWeight(mix: ContentMix | undefined, type: MixType): number {
  const value = Number(mix?.[type]);
  return Number.isFinite(value) && value > 0 && value <= 3 ? value : 1;
}

export function mixLimit(base: number, mix: ContentMix | undefined, type: MixType): number {
  return Math.max(1, Math.round(base * mixWeight(mix, type)));
}

export function mixShares(mix: ContentMix | undefined, types: string[], sceneKind: MixType): Record<string, number> {
  const weightOf: Record<string, number> = { marker: mixWeight(mix, 'markers'), image: mixWeight(mix, 'images'), scene: mixWeight(mix, sceneKind) };
  const total = types.reduce((sum, type) => sum + (weightOf[type] ?? 1), 0) || 1;
  return Object.fromEntries(types.map((type) => [type, (weightOf[type] ?? 1) / total]));
}

export function takeByShare<T extends { type: string }>(items: T[], take: number, shares: Record<string, number>): T[] {
  const want: Record<string, number> = Object.fromEntries(Object.entries(shares).map(([type, share]) => [type, Math.round(take * share)]));
  const picked = new Set<number>();
  for (let i = 0; i < items.length && picked.size < take; i++) {
    if ((want[items[i].type] ?? 0) <= 0) continue;
    want[items[i].type] -= 1;
    picked.add(i);
  }
  for (let i = 0; i < items.length && picked.size < take; i++) picked.add(i);
  const out = items.filter((_, i) => picked.has(i));
  const rest = items.filter((_, i) => !picked.has(i));
  items.splice(0, items.length, ...rest);
  return out;
}

export function shortOfShare(items: Array<{ type: string }>, take: number, shares: Record<string, number>): boolean {
  return Object.entries(shares).some(([type, share]) => items.filter((item) => item.type === type).length < Math.round(take * share));
}
