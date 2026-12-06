import type { Scene } from '../types.js';

export const DEFAULT_SHORT_FORM_MAX_DURATION = 120;

export function getShortFormMaxDuration(duration?: number): number {
  return duration !== undefined && Number.isFinite(duration) && duration > 0
    ? duration
    : DEFAULT_SHORT_FORM_MAX_DURATION;
}

export function meetsSceneDurationMinimum(scene: Scene, minimum?: number): boolean {
  if (minimum === undefined) return true;
  const duration = scene.files?.[0]?.duration ?? 0;
  return Number.isFinite(duration) && duration >= minimum;
}
