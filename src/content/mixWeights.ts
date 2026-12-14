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
