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

it('offers Random markers only for verified long primary files when enabled', async () => {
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
  const unfiltered = await api.fetchSceneMarkers({ shuffleMode: true, limit: 4 });
  assert.equal(unfiltered.markers.length, 4);
  assert.equal(api.calls[1].variables.scene_filter, undefined);
});

describe('unrated feed content', () => {
  const pageOf = (items, { page, per_page }) => items.slice((page - 1) * per_page, page * per_page);

  it('scans past rated markers and keeps saved scene criteria and the raw cursor', async () => {
    const markers = Array.from({ length: 104 }, (_, id) => ({ id, scene: { rating100: 70 } }));
    markers[100].scene.rating100 = null;
    markers[102].scene.rating100 = 0;
    delete markers[103].scene.rating100;
    const sceneFilter = { organized: true };
    const api = await newStashApi((op, variables) => op === 'GetSavedFilter'
      ? { findSavedFilter: { id: '3', object_filter: { scene_filter: sceneFilter } } }
      : { findSceneMarkers: { count: markers.length, scene_markers: pageOf(markers, variables.filter) } });
    const filters = { unratedOnly: true, savedFilterId: '3', savedFilterMode: 'SCENE_MARKERS', limit: 1 };
    const first = await api.fetchSceneMarkers(filters);
    const second = await api.fetchSceneMarkers({ ...filters, offset: first.nextOffset, sortSeed: first.sortSeed, limit: 2 });
    assert.deepEqual(first.markers.map(({ id }) => id), [100]);
    assert.equal(first.nextOffset, 101);
    assert.deepEqual(second.markers.map(({ id }) => id), [102, 103]);
    assert.equal(second.nextOffset, null);
    const requests = ops(api, 'FindSceneMarkers');
    assert.deepEqual(requests.map(({ variables }) => variables.filter.page), [1, 2, 2]);
    assert.ok(requests.every(({ variables }) => variables.filter.sort === first.sortSeed));
    assert.deepEqual(requests.map(({ variables }) => variables.scene_marker_filter.scene_filter), Array(3).fill(sceneFilter));
  });

  it('respects the content limit when the first pages of an image search are rated', async () => {
    const images = Array.from({ length: 102 }, (_, id) => ({ id, rating100: id === 101 ? 0 : 1 }));
    const api = await newStashApi((_op, variables) =>
      ({ findImages: { count: images.length, images: pageOf(images, variables.filter) } }));
    api.maxContentLimit = 101;
    const enabled = await api.findImages(['.gif'], { unratedOnly: true }, 2);
    assert.deepEqual(enabled.images, []);
    assert.equal(enabled.nextOffset, null);
    assert.deepEqual(api.calls.map(({ variables }) => variables.filter.page), [1, 2]);
    const disabled = await api.findImages(['.gif'], { unratedOnly: false }, 2);
    assert.deepEqual(disabled.images.map(({ id }) => id), [0, 1]);
    assert.equal(disabled.nextOffset, undefined);
  });

  it('checks short-form scene ratings and sends the unrated criterion for random scenes and previews', async () => {
    const scenes = [
      { id: 'rated', rating100: 20, files: [{ duration: 30 }], paths: { preview: 'p' } },
      { id: 'cleared', rating100: 0, files: [{ duration: 30 }] },
      { id: 'unrated', rating100: null, files: [{ duration: 30 }], paths: { preview: 'p' } },
    ];
    const criterion = {
      rating100: { value: 0, modifier: 'IS_NULL' },
      OR: { rating100: { value: 0, modifier: 'EQUALS' } },
    };
    const api = await newStashApi((_op, variables) => {
      if (!variables.scene_filter.AND) return { findScenes: { count: scenes.length, scenes } };
      assert.deepEqual(variables.scene_filter.AND, criterion);
      return { findScenes: { count: 2, scenes: scenes.slice(1) } };
    });
    const filters = { unratedOnly: true };
    const short = await api.fetchShortFormVideos(filters);
    const random = await api.fetchSceneMarkers({ ...filters, shuffleMode: true, limit: 2 });
    const previews = await api.fetchScenePreviews({ ...filters, orientationFilter: ['portrait'] }, 1);
    assert.deepEqual(short.markers.map(({ scene }) => scene.id), ['cleared', 'unrated']);
    assert.deepEqual(random.markers.map(({ scene }) => scene.id), ['cleared', 'unrated']);
    assert.deepEqual(previews.markers.map(({ scene }) => scene.id), ['unrated']);
    assert.equal(previews.nextOffset, null);
    assert.deepEqual(api.calls[2].variables.scene_filter.orientation, { value: 'PORTRAIT' });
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
  it('loads galleries in pages instead of one unbounded request', async () => {
    const page = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i), title: `g${i}` }));
    const api = await newStashApi((op, variables) => ({
      findGalleries: { count: 250, galleries: page(variables.filter.page === 1 ? 200 : 50) },
    }));
    const galleries = await api.findGalleries();
    assert.equal(galleries.length, 250);
    assert.deepEqual(api.calls.map((c) => [c.variables.filter.page, c.variables.filter.per_page]), [[1, 200], [2, 200]]);
  });
});
