interface RankableTag {
  name: string;
  aliases?: string[];
}

function matchScore(text: string, term: string): number {
  const value = text.toLowerCase();
  if (value === term) return 0;
  if (value.startsWith(term)) return 1;
  if (value.split(/[\s\-_/(]+/).some((word) => word.startsWith(term))) return 2;
  if (value.includes(term)) return 3;
  return 4;
}

function tagScore(tag: RankableTag, term: string): number {
  const nameScore = matchScore(tag.name, term);
  const aliasScore = Math.min(4, ...(tag.aliases ?? []).map((alias) => matchScore(alias, term) + 0.5));
  return Math.min(nameScore, aliasScore);
}

export function rankTags<T extends RankableTag>(tags: T[], searchTerm: string): T[] {
  const term = searchTerm.trim().toLowerCase();
  if (!term) return tags;
  return tags
    .map((tag, index) => ({ tag, index, score: tagScore(tag, term) }))
    .sort((a, b) => a.score - b.score || a.tag.name.length - b.tag.name.length || a.index - b.index)
    .map((entry) => entry.tag);
}
