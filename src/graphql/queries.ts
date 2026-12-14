/**
 * GraphQL Queries
 * Centralized query definitions
 */

import { SceneFields, SceneMarkerFields, TagFields, TagFieldsExtended, PerformerFields, PerformerFieldsExtended, SlimImageData, VisualFileData } from './fragments.js';

/**
 * Get UI + plugin configuration in one request (rating system, plugin settings)
 */
export const GET_CONFIGURATION = `
  query Configuration {
    configuration {
      ui
      plugins
    }
  }
`;

/**
 * Find scene markers with full scene data
 */
export const FIND_SCENE_MARKERS = `
  ${SceneMarkerFields}
  ${SceneFields}
  query FindSceneMarkers($filter: FindFilterType, $scene_marker_filter: SceneMarkerFilterType, $ids: [ID!], $withCount: Boolean = true) {
    findSceneMarkers(filter: $filter, scene_marker_filter: $scene_marker_filter, ids: $ids) {
      count @include(if: $withCount)
      scene_markers {
        ...SceneMarkerFields
        scene {
          ...SceneFields
        }
      }
    }
  }
`;

/**
 * Get marker count
 */
export const GET_MARKER_COUNT = `
  query GetMarkerCount($filter: FindFilterType, $scene_marker_filter: SceneMarkerFilterType) {
    findSceneMarkers(filter: $filter, scene_marker_filter: $scene_marker_filter) {
      count
    }
  }
`;

/**
 * Find scenes
 */
export const FIND_SCENES = `
  ${SceneFields}
  query FindScenes($filter: FindFilterType, $scene_filter: SceneFilterType, $ids: [ID!], $withCount: Boolean = true) {
    findScenes(filter: $filter, scene_filter: $scene_filter, ids: $ids) {
      count @include(if: $withCount)
      scenes {
        ...SceneFields
        scene_markers {
          id
        }
      }
    }
  }
`;

/**
 * Get scene count
 */
export const GET_SCENE_COUNT = `
  query GetSceneCount($filter: FindFilterType, $scene_filter: SceneFilterType) {
    findScenes(filter: $filter, scene_filter: $scene_filter) {
      count
    }
  }
`;

/**
 * Find tags
 */
export const FIND_TAGS = `
  ${TagFields}
  query FindTags($filter: FindFilterType, $tag_filter: TagFilterType) {
    findTags(filter: $filter, tag_filter: $tag_filter) {
      tags {
        ...TagFields
      }
    }
  }
`;

/**
 * Find tags for select/search (extended fields)
 */
export const FIND_TAGS_FOR_SELECT = `
  ${TagFieldsExtended}
  query FindTagsForSelect($filter: FindFilterType, $tag_filter: TagFilterType, $ids: [ID!]) {
    findTags(filter: $filter, tag_filter: $tag_filter, ids: $ids) {
      count
      tags {
        ...TagFieldsExtended
      }
    }
  }
`;

/**
 * Find studios
 */
export const FIND_STUDIOS = `
  query FindStudios($filter: FindFilterType) {
    findStudios(filter: $filter) {
      studios {
        id
        name
        image_path
      }
    }
  }
`;

/**
 * Find a single studio by ID (for hover overlay)
 */
export const FIND_STUDIO = `
  query FindStudio($id: ID!) {
    findStudio(id: $id) {
      id
      name
      url
      details
      image_path
      rating100
      favorite
      aliases
      parent_studio {
        id
        name
      }
      stash_ids {
        stash_id
      }
    }
  }
`;

/**
 * Find performers
 */
export const FIND_PERFORMERS = `
  ${PerformerFields}
  query FindPerformers($filter: FindFilterType, $performer_filter: PerformerFilterType) {
    findPerformers(filter: $filter, performer_filter: $performer_filter) {
      performers {
        ...PerformerFields
      }
    }
  }
`;

/**
 * Find a single performer by ID
 * Using findPerformers with ids parameter (similar to findTags)
 */
export const FIND_PERFORMER = `
  ${PerformerFieldsExtended}
  query FindPerformer($ids: [ID!]) {
    findPerformers(ids: $ids) {
      performers {
        ...PerformerFieldsExtended
      }
    }
  }
`;

/**
 * Find scene (minimal - for tag checking)
 */
export const TASTE = `
  fragment TasteScene on Scene {
    id
    title
    rating100
    o_counter
    tags { id name }
    performers { id name image_path }
  }
  query StashGifsTaste($rated: FindFilterType, $ratedFilter: SceneFilterType, $loved: FindFilterType, $lovedFilter: SceneFilterType, $favorites: FindFilterType) {
    rated: findScenes(filter: $rated, scene_filter: $ratedFilter) { scenes { ...TasteScene } }
    loved: findScenes(filter: $loved, scene_filter: $lovedFilter) { scenes { ...TasteScene } }
    favoriteTags: findTags(filter: $favorites, tag_filter: { favorite: true }) { tags { id name } }
    favoritePerformers: findPerformers(filter: $favorites, performer_filter: { filter_favorites: true }) { performers { id name image_path } }
  }
`;

export const FIND_SCENES_TAG_IDS = `
  query FindScenesTagIds($ids: [ID!], $filter: FindFilterType) {
    findScenes(ids: $ids, filter: $filter) {
      scenes {
        id
        tags {
          id
        }
      }
    }
  }
`;
/**
 * Get saved filters (all modes; callers keep the ones they support)
 */
export const GET_SAVED_FILTERS = `
  query GetSavedFilters {
    findSavedFilters {
      id
      name
      mode
    }
  }
`;

/**
 * Get a saved filter
 */
export const GET_SAVED_FILTER = `
  query GetSavedFilter($id: ID!) {
    findSavedFilter(id: $id) {
      id
      name
      mode
      find_filter {
        q
        per_page
        page
      }
      object_filter
    }
  }
`;

/**
 * Find galleries
 */
export const FIND_GALLERIES = `
  query FindGalleries($filter: FindFilterType, $ids: [ID!]) {
    findGalleries(filter: $filter, ids: $ids) {
      galleries {
        id
        title
        folder {
          path
        }
      }
    }
  }
`;

/**
 * Find images with filtering
 */
export const COUNT_IMAGES_BY_PATH = `
  query CountImagesByPath($regex: String!) {
    all: findImages(filter: { per_page: 0 }) {
      count
    }
    matching: findImages(filter: { per_page: 0 }, image_filter: { path: { value: $regex, modifier: MATCHES_REGEX } }) {
      count
    }
  }
`;

export const FIND_IMAGES = `
  ${SlimImageData}
  ${VisualFileData}
  query FindImages($filter: FindFilterType, $image_filter: ImageFilterType, $ids: [ID!], $withCount: Boolean = true) {
    findImages(filter: $filter, image_filter: $image_filter, ids: $ids) {
      count @include(if: $withCount)
      images {
        ...SlimImageData
      }
    }
  }
`;

export const FIND_PERFORMER_BY_STASH_ID = `
  query FindPerformerByStashId($filter: PerformerFilterType) {
    findPerformers(performer_filter: $filter, filter: { per_page: 1 }) {
      performers {
        id
        name
      }
    }
  }
`;

export const SIMILAR_ITEM_TAGS = `
  query SimilarItemTags($markers: [ID!], $scenes: [ID!], $images: [ID!], $filter: FindFilterType, $withMarkers: Boolean!, $withScenes: Boolean!, $withImages: Boolean!) {
    findSceneMarkers(ids: $markers, filter: $filter) @include(if: $withMarkers) {
      scene_markers {
        id
        primary_tag {
          id
          name
        }
        tags {
          id
          name
        }
      }
    }
    findScenes(ids: $scenes, filter: $filter) @include(if: $withScenes) {
      scenes {
        id
        tags {
          id
          name
        }
      }
    }
    findImages(ids: $images, filter: $filter) @include(if: $withImages) {
      images {
        id
        tags {
          id
          name
        }
      }
    }
  }
`;

export const PERFORMER_PICTURES = `
  query PerformerPictures($performer: [ID!]) {
    findImages(image_filter: { performers: { value: $performer, modifier: INCLUDES } }, filter: { per_page: 6, sort: "random" }) {
      images {
        paths {
          thumbnail
        }
      }
    }
    findScenes(scene_filter: { performers: { value: $performer, modifier: INCLUDES } }, filter: { per_page: 2, sort: "random" }) {
      scenes {
        paths {
          screenshot
        }
      }
    }
  }
`;

export const SCRAPE_STASH_BOX_PERFORMER = `
  query ScrapeStashBoxPerformer($endpoint: String!, $id: String!) {
    scrapeSinglePerformer(source: { stash_box_endpoint: $endpoint }, input: { query: $id }) {
      remote_site_id
      images
    }
  }
`;

export const PLUGINS = `
  query Plugins {
    plugins {
      id
      enabled
      version
      tasks {
        name
      }
    }
  }
`;

export const INSTALLED_PLUGIN_PACKAGES = `
  query InstalledPluginPackages {
    installedPackages(type: Plugin) {
      package_id
      sourceURL
    }
  }
`;

export const PLUGIN_PACKAGE_UPDATES = `
  query PluginPackageUpdates {
    installedPackages(type: Plugin) {
      package_id
      sourceURL
      source_package {
        version
      }
    }
  }
`;

export const AVAILABLE_PLUGIN_PACKAGES = `
  query AvailablePluginPackages($source: String!) {
    availablePackages(type: Plugin, source: $source) {
      package_id
    }
  }
`;

export const FIND_JOB = `
  query FindJob($input: FindJobInput!) {
    findJob(input: $input) {
      status
      error
    }
  }
`;
