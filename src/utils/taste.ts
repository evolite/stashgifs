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
  scenes: Array<{ id: string; label: string }>;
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
  const weighted: Array<{ scene: TasteScene; weight: number }> = [];

  for (const scene of unique.values()) {
    const weight = sceneWeight(scene);
    if (weight <= 0) continue;
    weighted.push({ scene, weight });
    for (const tag of scene.tags ?? []) addScore(tagScores, tag, weight);
    for (const performer of scene.performers ?? []) addScore(performerScores, performer, weight);
  }
  for (const tag of favoriteTags) addScore(tagScores, tag, FAVORITE_BONUS);
  for (const performer of favoritePerformers) addScore(performerScores, performer, FAVORITE_BONUS);

  const topScenes = weighted
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit)
    .map(({ scene }) => ({ id: scene.id, label: scene.title?.trim() || 'a favourite scene' }));

  return { tags: rank(tagScores, limit), performers: rank(performerScores, limit), scenes: topScenes };
}
