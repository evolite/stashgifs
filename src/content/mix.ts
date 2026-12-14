import type { SceneMarker, Image } from '../types.js';

export type ContentItem = { type: 'marker' | 'image'; data: SceneMarker | Image; date?: string };

export function shuffle<T>(arr: T[], random: () => number = Math.random): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getSingleContentTypeResult(
  markers: SceneMarker[],
  shortFormMarkers: SceneMarker[],
  images: Image[],
  scenePreviewMarkers: SceneMarker[]
): ContentItem[] | null {
  const videoMarkers = [...markers, ...shortFormMarkers, ...scenePreviewMarkers];

  if (videoMarkers.length === 0) {
    return createImageContentArray(images);
  }

  if (images.length === 0) {
    return createMarkerContentArray(videoMarkers);
  }

  return null;
}

export function mixContent(
  markers: SceneMarker[],
  shortFormMarkers: SceneMarker[],
  images: Image[],
  scenePreviewMarkers: SceneMarker[] = [],
  random: () => number = Math.random
): ContentItem[] {
  const singleTypeResult = getSingleContentTypeResult(markers, shortFormMarkers, images, scenePreviewMarkers);
  if (singleTypeResult !== null) {
    return singleTypeResult;
  }

  return unifiedMixContent(markers, shortFormMarkers, images, scenePreviewMarkers, random);
}

function createImageContentArray(images: Image[]): Array<{ type: 'image'; data: Image; date?: string }> {
  return images.map(image => ({
    type: 'image' as const,
    data: image,
    date: image.date,
  }));
}

function createMarkerContentArray(markers: SceneMarker[]): Array<{ type: 'marker'; data: SceneMarker; date?: string }> {
  return markers.map(marker => ({
    type: 'marker' as const,
    data: marker,
    date: marker.scene.date,
  }));
}

function unifiedMixContent(
  markers: SceneMarker[],
  shortFormMarkers: SceneMarker[],
  images: Image[],
  scenePreviewMarkers: SceneMarker[] = [],
  random: () => number = Math.random
): ContentItem[] {
  const videos: ContentItem[] = [...markers, ...shortFormMarkers].map((marker) => ({ type: 'marker', data: marker, date: marker.scene.date }));
  const previews: ContentItem[] = scenePreviewMarkers.map((marker) => ({ type: 'marker', data: marker, date: marker.scene.date }));
  return spreadEvenly([videos, previews, createImageContentArray(images)], random);
}

export function spreadEvenly<T>(groups: T[][], random: () => number = Math.random): T[] {
  return groups
    .flatMap((group) => group.map((item, index) => ({ item, key: (index + random()) / group.length })))
    .sort((a, b) => a.key - b.key)
    .map((entry) => entry.item);
}
