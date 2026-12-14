import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { newStashApi, settle } from './helpers.mjs';

const ops = (api, name) => api.calls.filter((call) => call.op === name);

describe('scene tags (favorites and bookmarks)', () => {
  const sceneTags = (variables) => ({
    findScenes: { scenes: variables.ids.map((id) => ({ id, tags: id === '1' ? [{ id: '9' }] : [] })) },
  });

  it('answers many per-post checks with a single batched query', async () => {
    const api = await newStashApi((op, variables) => sceneTags(variables));
    const results = await Promise.all([api.sceneHasTag('1', '9'), api.sceneHasTag('2', '9'), api.sceneHasTag('3', '9')]);
    assert.deepEqual(results, [true, false, false]);
    assert.equal(api.calls.length, 1);
    assert.deepEqual(api.calls[0].variables.ids, ['1', '2', '3']);
  });

  it('adds a tag with one server-side mutation and remembers the result without re-querying', async () => {
    const api = await newStashApi((op, variables) => {
      if (op === 'BulkSceneUpdate') return { bulkSceneUpdate: [{ id: '2', tags: [{ id: '9' }] }] };
      return sceneTags(variables);
    });
    await api.addTagToScene('2', '9');
    assert.deepEqual(api.calls.map((c) => c.op), ['BulkSceneUpdate']);
    assert.deepEqual(api.calls[0].variables.input, { ids: ['2'], tag_ids: { ids: ['9'], mode: 'ADD' } });

    assert.equal(await api.sceneHasTag('2', '9'), true);
    assert.equal(api.calls.length, 1, 'answered from the mutation response');
  });

  it('removes a tag with mode REMOVE', async () => {
    const api = await newStashApi(() => ({ bulkSceneUpdate: [{ id: '1', tags: [] }] }));
    await api.removeTagFromScene('1', '9');
    assert.equal(api.calls[0].variables.input.tag_ids.mode, 'REMOVE');
    assert.equal(await api.sceneHasTag('1', '9'), false);
  });
});

describe('failures are not mistaken for "empty"', () => {
  const down = () => { throw new Error('server down'); };

  it('getSavedFilter rejects on error, resolves null when missing, and caches a hit', async () => {
    const failing = await newStashApi(down);
    await assert.rejects(failing.getSavedFilter('3'));

    const missing = await newStashApi(() => ({ findSavedFilter: null }));
    assert.equal(await missing.getSavedFilter('3'), null);

    const present = await newStashApi(() => ({ findSavedFilter: { id: '3', name: 'x', mode: 'SCENE_MARKERS' } }));
    await present.getSavedFilter('3');
    await present.getSavedFilter('3');
    assert.equal(present.calls.length, 1);
  });

  it('getPluginSettings rejects on error but resolves null when the plugin has no settings', async () => {
    await assert.rejects((await newStashApi(down)).getPluginSettings('stashgifs'));
    const empty = await newStashApi(() => ({ configuration: { ui: {}, plugins: {} } }));
    assert.equal(await empty.getPluginSettings('stashgifs'), null);
  });

  it('shares one configuration request between the rating config and plugin settings', async () => {
    const api = await newStashApi(() => ({ configuration: { ui: { ratingSystemOptions: { type: 'stars' } }, plugins: { stashgifs: { a: 1 } } } }));
    const [rating, settings] = await Promise.all([api.getUIConfiguration(), api.getPluginSettings('stashgifs')]);
    assert.deepEqual([rating, settings], [{ type: 'stars' }, { a: 1 }]);
    assert.equal(api.calls.length, 1);
  });
});

describe('ensureTag', () => {
  it('finds an existing tag without creating one, and shares the lookup between callers', async () => {
    const api = await newStashApi(() => ({ findTags: { tags: [{ id: '7', name: 'Fav' }] } }));
    const [a, b] = await Promise.all([api.ensureTag('Fav'), api.ensureTag('fav')]);
    assert.deepEqual([a.id, b.id], ['7', '7']);
    assert.deepEqual(api.calls.map((c) => c.op), ['FindTags']);
  });

  it('creates the tag when it is missing', async () => {
    const api = await newStashApi((op) => (op === 'FindTags' ? { findTags: { tags: [] } } : { tagCreate: { id: '11', name: 'Fav' } }));
    assert.equal((await api.ensureTag('Fav')).id, '11');
  });

  it('retries after a failure instead of remembering it', async () => {
    let healthy = false;
    const api = await newStashApi((op) => {
      if (!healthy) throw new Error('down');
      return { findTags: { tags: [{ id: '7', name: 'Fav' }] } };
    });
    await assert.rejects(api.ensureTag('Fav'));
    healthy = true;
    assert.equal((await api.ensureTag('Fav')).id, '7');
  });
});

describe('short-form paging', () => {
  const scenes = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i), files: [{ duration: 30 }], paths: { preview: 'p', stream: 's' }, sceneStreams: [], tags: [], performers: [] }));

  it('gets the total from the page itself (one request)', async () => {
    const api = await newStashApi(() => ({ findScenes: { count: 40, scenes: scenes(24) } }));
    const result = await api.fetchShortFormVideos({ limit: 8 }, 120, 8, 0);
    assert.equal(api.calls.length, 1);
    assert.equal(result.totalCount, 40);
    assert.equal(result.markers.length, 8);
  });

  it('stops at an offset past the end without fetching the last page again', async () => {
    const api = await newStashApi((op, variables) => ({ findScenes: { count: 30, scenes: scenes(variables.filter.page === 2 ? 6 : 0) } }));
    const result = await api.fetchShortFormVideos({ limit: 8 }, 120, 8, 24 * 9);
    assert.deepEqual(api.calls.map((c) => c.variables.filter.page), [10]);
    assert.equal(result.totalCount, 30);
    assert.deepEqual(result.markers, []);
    assert.equal(result.nextOffset, null);
  });

  it('fills a page across rejected scenes and resumes at the next raw row', async () => {
    const all = scenes(30);
    for (const scene of all) scene.tags = [{ id: '8' }];
    all[2].tags.push({ id: '7' });
    all[26].files[0].path = '/shorts/sub/video.mp4';
    all[27].files[0].path = '/shorts-archive/video.mp4';
    all[28].tags.push({ id: '9' });
    const api = await newStashApi((_op, variables) => {
      const start = (variables.filter.page - 1) * variables.filter.per_page;
      return { findScenes: { count: all.length, scenes: all.slice(start, start + variables.filter.per_page) } };
    });
    const filters = { tags: ['8'], sortSeed: 'random_12345678' };
    const scope = { tagIds: ['7', '9'], folder: '/shorts' };
    const first = await api.fetchShortFormVideos(filters, 120, 2, 0, undefined, scope);
    assert.deepEqual(first.markers.map(marker => marker.scene.id), ['2', '26']);
    assert.equal(first.nextOffset, 27);
    const second = await api.fetchShortFormVideos(filters, 120, 2, first.nextOffset, undefined, scope);
    assert.deepEqual(second.markers.map(marker => marker.scene.id), ['28']);
    assert.equal(second.nextOffset, null);
    assert.deepEqual(api.calls.map(call => call.variables.filter.page), [1, 2, 2]);
    assert.ok(api.calls.every(call => call.variables.filter.sort === filters.sortSeed));
  });

  it('scans at most five pages and resumes even when the batch has no matches', async () => {
    const all = scenes(125);
    for (const scene of all) scene.tags = [{ id: '8' }];
    all[120].tags.push({ id: '7' });
    all[124].tags.push({ id: '7' });
    const api = await newStashApi((_op, variables) => {
      const { page, per_page } = variables.filter;
      const start = (page - 1) * per_page;
      return { findScenes: { count: all.length, scenes: all.slice(start, start + per_page) } };
    });
    const filters = { tags: ['8'], sortSeed: 'random_12345678' };
    const scope = { tagIds: ['7'] };
    const first = await api.fetchShortFormVideos(filters, 120, 3, 0, undefined, scope);
    assert.deepEqual(first.markers, []);
    assert.deepEqual(api.calls.map(call => call.variables.filter.page), [1, 2, 3, 4, 5]);
    assert.equal(first.nextOffset, 120);
    assert.equal(api.calls[0].variables.scene_filter.AND, undefined, 'scope is checked by the client');

    const second = await api.fetchShortFormVideos(filters, 120, 3, first.nextOffset, undefined, scope);
    assert.deepEqual(second.markers.map(marker => marker.scene.id), ['120', '124']);
    assert.deepEqual(api.calls.map(call => call.variables.filter.page), [1, 2, 3, 4, 5, 6]);
    assert.ok(api.calls.every(call => call.variables.filter.sort === filters.sortSeed));
    assert.equal(second.nextOffset, null);
  });
});

it('splits Short-Form and Random at the cutoff using the primary file', async () => {
  const scenes = [
    { id: 'short-primary', files: [{ duration: 119.9 }, { duration: 300 }] },
    { id: 'exact-limit', files: [{ duration: 120 }] },
    { id: 'unknown', files: [{ duration: undefined }, { duration: 300 }] },
    { id: 'long', files: [{ duration: 400 }] },
  ];
  const api = await newStashApi(() => ({ findScenes: { count: scenes.length, scenes } }));
  const result = await api.fetchSceneMarkers({ shuffleMode: true, randomMinSceneDuration: 120, limit: 2 });
  assert.deepEqual(result.markers.map(marker => marker.scene.id), ['exact-limit', 'long']);
  assert.deepEqual(api.calls[0].variables.scene_filter.duration, { value: 119, modifier: 'GREATER_THAN' });
  const shortForm = await api.fetchShortFormVideos();
  assert.deepEqual(shortForm.markers.map(marker => marker.scene.id), ['short-primary']);
  const unfiltered = await api.fetchSceneMarkers({ shuffleMode: true, limit: 4 });
  assert.equal(unfiltered.markers.length, 4);
  assert.equal(api.calls[2].variables.scene_filter, undefined);
});

it('loads previewable long scenes across pages and resumes at the next raw scene', async () => {
  const scenes = Array.from({ length: 30 }, (_, index) => ({
    id: String(index),
    files: [{ duration: 119.9 }, { duration: 300 }],
    paths: { preview: 'preview.mp4' },
  }));
  delete scenes[24].files[0].duration;
  delete scenes[25].paths.preview;
  scenes[25].files[0].duration = 300;
  scenes[26].files[0].duration = 120;
  scenes[28].files[0].duration = 400;
  const api = await newStashApi((_op, variables) => {
    const { page, per_page } = variables.filter;
    const start = (page - 1) * per_page;
    return { findScenes: { count: scenes.length, scenes: scenes.slice(start, start + per_page) } };
  });
  const filters = { sortSeed: 'random_12345678' };
  const first = await api.fetchScenePreviews(filters, 1);
  assert.deepEqual(first.markers.map(marker => marker.scene.id), ['26']);
  assert.equal(first.markers[0].stream, 'preview.mp4');
  assert.equal(first.nextOffset, 27);
  const second = await api.fetchScenePreviews(filters, 2, first.nextOffset);
  assert.deepEqual(second.markers.map(marker => marker.scene.id), ['28']);
  assert.equal(second.nextOffset, null);
  assert.deepEqual(api.calls.map(call => call.variables.filter.page), [1, 2, 2]);
  assert.ok(api.calls.every(call => call.variables.filter.sort === filters.sortSeed));
  assert.deepEqual(api.calls[0].variables.scene_filter.duration, { value: 119, modifier: 'GREATER_THAN' });
});

describe('unrated feed content', () => {
  const criterion = {
    rating100: { value: 0, modifier: 'IS_NULL' },
    OR: { rating100: { value: 0, modifier: 'EQUALS' } },
  };
  const pageOf = (items, { page, per_page }) => items.slice((page - 1) * per_page, page * per_page);

  it('combines the server rating filter with a saved marker scene filter and keeps normal paging', async () => {
    const markers = [null, 0].map((rating100, id) => ({ id, scene: { rating100 } }));
    const sceneFilter = { organized: true, AND: { id: { value: 100, modifier: 'LESS_THAN' } } };
    const api = await newStashApi((op, variables) => {
      if (op === 'GetSavedFilter') return { findSavedFilter: { id: '3', object_filter: { scene_filter: sceneFilter } } };
      assert.deepEqual(variables.scene_marker_filter.scene_filter, {
        ...sceneFilter,
        AND: { ...sceneFilter.AND, AND: criterion },
      });
      return { findSceneMarkers: { count: markers.length, scene_markers: pageOf(markers, variables.filter) } };
    });
    const filters = { unratedOnly: true, savedFilterId: '3', savedFilterMode: 'SCENE_MARKERS', limit: 1 };
    const first = await api.fetchSceneMarkers(filters);
    const second = await api.fetchSceneMarkers({ ...filters, offset: 1, sortSeed: first.sortSeed });
    assert.deepEqual(first.markers.map(({ id }) => id), [0]);
    assert.deepEqual(second.markers.map(({ id }) => id), [1]);
    assert.equal(second.totalCount, 2);
    const requests = ops(api, 'FindSceneMarkers');
    assert.deepEqual(requests.map(({ variables }) => [variables.filter.page, variables.filter.per_page]), [[1, 1], [2, 1]]);
    assert.ok(requests.every(({ variables }) => variables.filter.sort === first.sortSeed));
  });

  it('adds the rating criterion to the image query only when enabled', async () => {
    const images = [80, null, 0].map((rating100, id) => ({ id, rating100 }));
    const api = await newStashApi((op, variables) => {
      if (op === 'CountImagesByPath') return { all: { count: 9 }, matching: { count: 3 } };
      const { path, AND } = variables.image_filter;
      assert.equal(path.modifier, 'MATCHES_REGEX');
      if (AND) assert.deepEqual(AND, criterion);
      const matching = AND ? images.slice(1) : images;
      return { findImages: { count: matching.length, images: pageOf(matching, variables.filter) } };
    });
    const enabled = await api.findImages(['.gif'], { unratedOnly: true }, 2);
    assert.deepEqual(enabled.images.map(({ id }) => id), [1, 2]);
    assert.equal(enabled.totalCount, 2);
    const disabled = await api.findImages(['.gif'], { unratedOnly: false }, 2);
    assert.deepEqual(disabled.images.map(({ id }) => id), [0, 1]);
    assert.equal(disabled.totalCount, 3);
    assert.deepEqual(api.calls.filter(({ op }) => op === 'FindImages').map(({ variables }) => [variables.filter.page, variables.filter.per_page]), [[1, 2], [1, 2]]);
  });

  it('sends no file type filter and no path count when all file types are allowed', async () => {
    const api = await newStashApi(() => ({ findImages: { count: 0, images: [] } }));
    await api.findImages(['*'], {});
    assert.equal('path' in ops(api, 'FindImages')[0].variables.image_filter, false);
    assert.equal(ops(api, 'CountImagesByPath').length, 0);
  });

  it('retains a saved image disjunction under the file type filter', async () => {
    const saved = { organized: true, OR: { rating100: { modifier: 'GREATER_THAN', value: 40 } } };
    const api = await newStashApi((op) => op === 'GetSavedFilter'
      ? { findSavedFilter: { id: '3', object_filter: saved } }
      : { findImages: { count: 0, images: [] } });
    await api.findImages(['.jpg'], { unratedOnly: true, savedFilterId: '3' });
    const filter = ops(api, 'FindImages')[0].variables.image_filter;
    assert.equal(filter.path.modifier, 'MATCHES_REGEX');
    assert.deepEqual(filter.AND, saved);
  });

  it('checks short-form scene ratings and sends the unrated criterion for random scenes and previews', async () => {
    const scenes = [
      { id: 'rated', rating100: 20, files: [{ duration: 30 }], paths: { preview: 'p' }, tags: [{ id: '7' }] },
      { id: 'cleared', rating100: 0, files: [{ duration: 30 }], tags: [{ id: '7' }] },
      { id: 'folder', files: [{ duration: 30, path: '/shorts/folder.mp4' }] },
      { id: 'out-of-scope', rating100: 0, files: [{ duration: 30, path: '/other.mp4' }] },
      { id: 'unrated', rating100: null, files: [{ duration: 120 }], paths: { preview: 'p' } },
    ];
    const shortDuration = { value: 120, modifier: 'LESS_THAN' };
    const api = await newStashApi((_op, variables) => {
      assert.deepEqual(variables.scene_filter.AND, criterion);
      const { duration } = variables.scene_filter;
      if (duration?.modifier === 'LESS_THAN') {
        assert.deepEqual(duration, shortDuration);
        return { findScenes: { count: 4, scenes: scenes.slice(0, 4) } };
      }
      return { findScenes: { count: 1, scenes: scenes.slice(-1) } };
    });
    const filters = { unratedOnly: true };
    const short = await api.fetchShortFormVideos(filters, 120, 8, 0, undefined, { tagIds: ['7'], folder: '/shorts' });
    const random = await api.fetchSceneMarkers({ ...filters, shuffleMode: true, limit: 1 });
    const previews = await api.fetchScenePreviews(filters, 1);
    assert.deepEqual(short.markers.map(({ scene }) => scene.id), ['cleared', 'folder']);
    assert.deepEqual(random.markers.map(({ scene }) => scene.id), ['unrated']);
    assert.deepEqual(previews.markers.map(({ scene }) => scene.id), ['unrated']);
    assert.equal(previews.nextOffset, null);
  });
});

describe('tag source routing', () => {
  it('resolves several tags in one request', async () => {
    const api = await newStashApi(() => ({}));
    await api.getTagSources(['1', '2', '3']);
    assert.equal(api.calls.length, 1);
    assert.equal(api.calls[0].op, 'TagSources');
    await api.getTagSources(['1', '2']);
    assert.equal(api.calls.length, 1, 'already known');
  });
});

describe('batch window', () => {
  it('lets late checks start a second batch', async () => {
    const api = await newStashApi((op, variables) => ({ findScenes: { scenes: variables.ids.map((id) => ({ id, tags: [] })) } }));
    await api.sceneHasTag('1', '9');
    await settle();
    await api.sceneHasTag('2', '9');
    assert.equal(api.calls.length, 2);
  });
});

describe('galleries', () => {
  it('searches galleries on the server with one small request', async () => {
    const api = await newStashApi(() => ({ findGalleries: { galleries: [{ id: '1', title: 'Beach' }] } }));
    const galleries = await api.findGalleries('bea', 30);
    assert.deepEqual(galleries.map((g) => g.id), ['1']);
    assert.equal(api.calls.length, 1);
    assert.equal(api.calls[0].variables.filter.q, 'bea');
    assert.equal(api.calls[0].variables.filter.per_page, 30);
    assert.equal(api.calls[0].variables.ids, null);
  });

  it('looks galleries up by id for the selected names', async () => {
    const api = await newStashApi(() => ({ findGalleries: { galleries: [] } }));
    await api.findGalleries('', 30, undefined, ['4', '9']);
    assert.deepEqual(api.calls[0].variables.ids, ['4', '9']);
    assert.equal(api.calls[0].variables.filter.per_page, 2);
  });
});

describe('large libraries', () => {
  const imagesApi = (all, matching) => newStashApi((op, variables) => op === 'CountImagesByPath'
    ? { all: { count: all }, matching: { count: matching } }
    : { findImages: { ...(variables.withCount && { count: 50 }), images: [{ id: String(variables.filter.page) }] } });
  const findImageCalls = (api) => api.calls.filter(({ op }) => op === 'FindImages');

  it('asks Stash for the total once and reuses it on later pages', async () => {
    const api = await imagesApi(60, 50);
    const first = await api.findImages(['.gif'], { sortSeed: 'random_1' }, 20, 0);
    const second = await api.findImages(['.gif'], { sortSeed: 'random_1' }, 20, 20);
    assert.equal(first.totalCount, 50);
    assert.equal(second.totalCount, 50);
    assert.deepEqual(findImageCalls(api).map(({ variables }) => variables.withCount), [true, false]);
  });

  it('counts again when the filters or the order change', async () => {
    const api = await imagesApi(60, 50);
    await api.findImages(['.gif'], { sortSeed: 'random_1' }, 20, 0);
    await api.findImages(['.gif'], { sortSeed: 'random_2' }, 20, 20);
    await api.findImages(['.gif'], { sortSeed: 'random_2', tagIds: ['5'] }, 20, 20);
    assert.deepEqual(findImageCalls(api).map(({ variables }) => variables.withCount), [true, true, true]);
  });

  it('drops the file type filter once every image matches it', async () => {
    const api = await imagesApi(50, 50);
    await api.findImages(['.gif'], { sortSeed: 'random_1' }, 20, 0);
    await settle();
    await api.findImages(['.gif'], { sortSeed: 'random_1' }, 20, 20);
    assert.deepEqual(findImageCalls(api).map(({ variables }) => !!variables.image_filter.path), [true, false]);
    assert.equal(api.calls.filter(({ op }) => op === 'CountImagesByPath').length, 1);
  });

  it('keeps the file type filter when some images do not match', async () => {
    const api = await imagesApi(60, 50);
    await api.findImages(['.gif'], { sortSeed: 'random_1' }, 20, 0);
    await settle();
    await api.findImages(['.gif'], { sortSeed: 'random_1' }, 20, 20);
    assert.deepEqual(findImageCalls(api).map(({ variables }) => !!variables.image_filter.path), [true, true]);
  });
});
