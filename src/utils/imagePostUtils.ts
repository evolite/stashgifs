import { StashAPI } from '../StashAPI.js';

interface ImageTag {
  id?: string;
  name: string;
}

interface ToggleImageFavoriteResult {
  newIsFavorite: boolean;
  newTags: ImageTag[];
}

export async function toggleImageFavorite(
  imageId: string,
  currentTagsInput: ImageTag[] | undefined,
  api: StashAPI,
  isFavorite: boolean,
  favoriteTagName: string,
): Promise<ToggleImageFavoriteResult> {
  const favoriteTagId = (await api.ensureTag(favoriteTagName))?.id;
  if (!favoriteTagId) {
    throw new Error('Favorite tag unavailable');
  }

  const currentTags = currentTagsInput ? [...currentTagsInput] : [];
  const hasFavoriteTag =
    currentTags.some((tag) => tag.id === favoriteTagId || tag.name === favoriteTagName) || isFavorite;
  const shouldFavorite = !hasFavoriteTag;

  const existingTagIds = Array.from(
    new Set(
      currentTags
        .map((tag) => tag.id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    )
  );

  let nextTagIds: string[];
  if (shouldFavorite) {
    nextTagIds = existingTagIds.includes(favoriteTagId)
      ? existingTagIds
      : [...existingTagIds, favoriteTagId];
  } else {
    nextTagIds = existingTagIds.filter((id) => id !== favoriteTagId);
  }

  await api.updateImageTags(imageId, nextTagIds);

  let newTags: ImageTag[];
  if (shouldFavorite) {
    const alreadyPresent = currentTags.some((tag) => tag.id === favoriteTagId || tag.name === favoriteTagName);
    newTags = alreadyPresent
      ? currentTags
      : [...currentTags, { id: favoriteTagId, name: favoriteTagName }];
  } else {
    newTags = currentTags.filter(
      (tag) => tag.id !== favoriteTagId && tag.name !== favoriteTagName
    );
  }

  return { newIsFavorite: shouldFavorite, newTags };
}
