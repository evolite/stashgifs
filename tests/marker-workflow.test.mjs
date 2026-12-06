import { it } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowserStubs, loadTs } from './helpers.mjs';

installBrowserStubs();
const { FeedContainer } = await loadTs('src/FeedContainer.ts');
const { VideoPost } = await loadTs('src/VideoPost.ts');
const { VideoJsPlayer } = await loadTs('src/VideoJsPlayer.ts');

const sceneUrl = 'http://stash.test/scene/1/stream.m3u8';
const markerUrl = 'http://stash.test/scene/1/scene_marker/2/stream';
const sceneSources = [{ src: sceneUrl, type: 'application/x-mpegURL' }];

async function checkSceneCursor(source) {
  const offsets = [];
  const cutoffs = [];
  const rendered = [];
  let reload;
  const marker = { id: `${source}-121`, scene: { id: '121' } };
  const shortForm = source === 'shortform';
  const fetchPage = (filters, duration, offset) => {
    offsets.push(offset);
    cutoffs.push(duration);
    return {
      markers: offset === 0 ? [] : [marker],
      totalCount: 121,
      nextOffset: offset === 0 ? 120 : null,
      sortSeed: filters.sortSeed,
    };
  };
  const feed = Object.assign(Object.create(FeedContainer.prototype), {
    currentFilters: {},
    latestLoadId: 0,
    postOrder: [],
    posts: new Map(),
    loadObservers: new Map(),
    excludedTagIds: [],
    filterState: { tags: new Map() },
    settings: {
      includeMarkersInFeed: false,
      includeImagesInFeed: false,
      includeShortForm: shortForm,
      includeScenePreviews: !shortForm,
    },
    api: {
      async fetchShortFormVideos(filters, duration, _limit, offset) { return fetchPage(filters, duration, offset); },
      async fetchScenePreviews(filters, _limit, offset, _signal, duration) { return fetchPage(filters, duration, offset); },
    },
    seenHistory: { filter: items => items },
    applyThemeSettings() {},
    handlePostDisplaySettingsChange() {},
    refreshAutoplayAfterLayout() {},
    scheduleSettingsReload() { reload = this.refreshFeed(); },
    scrollToTop() {},
    updateExcludedTagIds() {},
    hideError() {},
    clearPosts() {},
    showSkeletonLoaders() {},
    hideSkeletonLoaders() {},
    updateEndCard() {},
    handleLoadError(error) { throw error; },
    renderPostsProgressively(content) { rendered.push(...content); },
    finalizeLoadState(_append, _page, firstCards) { assert.equal(firstCards, true); },
  });

  await feed.loadVideos();
  assert.deepEqual(offsets, [0]);
  assert.equal(feed.sceneScanPaused, true);
  assert.equal(feed.hasMore, false, 'the feed waits for the user to continue');

  await feed.loadVideos(undefined, true);
  assert.deepEqual(offsets, [0, 120]);
  assert.deepEqual(rendered.map(item => item.data.id), [marker.id]);
  assert.equal(feed.sceneScanPaused, false);
  assert.equal(feed.hasMore, false);

  feed.updateSettings({ shortFormMaxDuration: 150 });
  assert.ok(reload, 'changing the cutoff schedules a feed refresh');
  await reload;
  assert.deepEqual(offsets, [0, 120, 0]);
  assert.deepEqual(cutoffs, [120, 120, 150]);
}

for (const source of ['shortform', 'scenepreview']) {
  it(`preserves the ${source} cursor across empty batches and resets it after a cutoff change`, () => checkSceneCursor(source));
}

it('continues past a rated-only saved filter page without changing the raw offset', async () => {
  const offsets = [];
  const rendered = [];
  const markers = Array.from({ length: 9 }, (_, index) => ({
    id: String(index),
    scene: { id: String(index), rating100: index === 8 ? 0 : 80 },
  }));
  let continued = false;
  const feed = Object.assign(Object.create(FeedContainer.prototype), {
    currentFilters: { savedFilterId: '5', savedFilterMode: 'SCENE_MARKERS' },
    latestLoadId: 0,
    postOrder: [],
    excludedTagIds: [],
    filterState: { tags: new Map() },
    settings: { unratedOnly: true },
    api: {
      async fetchSceneMarkers({ offset, limit, unratedOnly }) {
        offsets.push(offset);
        assert.equal(unratedOnly, true);
        return { markers: markers.slice(offset, offset + limit), totalCount: markers.length };
      },
    },
    seenHistory: { filter: items => items },
    deferAutoAdvance() { continued = true; },
    updateExcludedTagIds() {},
    hideError() {},
    clearPosts() {},
    showSkeletonLoaders() {},
    hideSkeletonLoaders() {},
    updateEndCard() {},
    handleLoadError(error) { throw error; },
    renderPostsProgressively(content) { rendered.push(...content); },
    finalizeLoadState() {},
  });

  await feed.loadVideos();
  assert.deepEqual(rendered, []);
  assert.equal(continued, true);
  assert.equal(feed.hasMore, true);

  await feed.loadVideos(undefined, true);
  assert.deepEqual(offsets, [0, 8]);
  assert.deepEqual(rendered.map(({ data }) => data.id), ['8']);
  assert.equal(feed.hasMore, false);
});

it('passes the long-scene threshold to Random even when Short-Form is disabled', async () => {
  const requests = [];
  const feed = Object.assign(Object.create(FeedContainer.prototype), {
    settings: { includeShortForm: false, shortFormMaxDuration: 42 },
    api: {
      fetchSceneMarkers: async filters => {
        requests.push(filters);
        return { markers: [], totalCount: 0 };
      },
    },
    filterMarkersByName: markers => markers,
  });
  await feed.fetchRandomScenesForLoad({}, 8);
  delete feed.settings.shortFormMaxDuration;
  await feed.fetchRandomScenesForLoad({}, 8);
  assert.equal(requests[0].randomMinSceneDuration, 42);
  assert.equal(requests[0].shuffleMode, true);
  assert.equal(requests[1].randomMinSceneDuration, 120);
});

it('selects the full scene only for real markers in the new mode, even with HD off', async () => {
  const feed = Object.assign(Object.create(FeedContainer.prototype), {
    settings: { playMarkersToEnd: true },
    api: { getSceneSources: () => sceneSources },
    getVideoUrlForPost: () => markerUrl,
    isVideoCodecSupported: () => true,
    useHDMode: false,
    posts: new Map(),
    postOrder: [],
    createPostContainer: () => ({}),
  });
  const calls = [];
  feed.createVideoPostInstance = (_container, marker, url, playToEnd) => calls.push([marker.id, url, playToEnd]);
  const marker = { id: '2', seconds: 30, end_seconds: 35, scene: { id: '1' } };
  await feed.createPost(marker);
  await feed.createPost({ ...marker, id: 'shortform-1' });
  await feed.createPost({ ...marker, id: 'synthetic-1' });
  await feed.createPost({ ...marker, id: 'scenepreview-1' });
  assert.deepEqual(calls, [
    ['2', sceneUrl, true],
    ['shortform-1', markerUrl, false],
    ['synthetic-1', markerUrl, false],
    ['scenepreview-1', markerUrl, false],
  ]);
});

function preloadMarker({ hd, playMarkerToEnd, end }) {
  const post = Object.assign(Object.create(VideoPost.prototype), {
    data: {
      videoUrl: hd || playMarkerToEnd ? sceneUrl : markerUrl,
      marker: { id: '2', seconds: 30, end_seconds: end, stream: markerUrl, scene: { id: '1' } },
      endTime: end ?? 50,
      playMarkerToEnd,
    },
    playerContainer: {},
    isHQMode: hd || playMarkerToEnd,
    api: { getSceneSources: () => sceneSources },
    attachLoadErrorHandler() {},
    attachReelAutoAdvance() {},
    setupProgressBar() {},
    startWatchTracking() {},
    createVideoPlayer: (_container, url, options) => ({ url, ...options }),
  });
  return post.preload();
}

it('plays past a stored marker end or fallback clip bound until the scene ends', () => {
  for (const hd of [false, true]) {
    for (const end of [35, undefined]) {
      const options = preloadMarker({ hd, playMarkerToEnd: true, end });
      assert.equal(options.url, sceneUrl);
      assert.equal(options.sources, sceneSources);
      assert.equal(options.startTime, 30);
      assert.equal(options.endTime, undefined);

      let time = 0;
      const events = new Map();
      const player = {
        on: (name, callback) => events.set(name, callback),
        one() {},
        duration: () => 120,
        currentTime: (next) => next === undefined ? time : (time = next),
        paused: () => false,
      };
      const playback = Object.assign(Object.create(VideoJsPlayer.prototype), {
        startAt: options.startTime,
        endAt: options.endTime ?? 0,
        state: {},
      });
      playback.attachEventListeners(player);
      events.get('loadedmetadata')();
      assert.equal(time, 30);
      time = 60;
      events.get('timeupdate')();
      assert.equal(time, 60);
      time = 120;
      events.get('ended')();
      assert.equal(time, 30);
    }
  }
});

it('retains the preview and the HD clip bound with the new mode off', () => {
  const preview = preloadMarker({ hd: false, playMarkerToEnd: false, end: 35 });
  assert.equal(preview.url, markerUrl);
  assert.equal(preview.startTime, undefined);
  const hd = preloadMarker({ hd: true, playMarkerToEnd: false, end: 35 });
  assert.equal(hd.url, sceneUrl);
  assert.equal(hd.endTime, 35);
});
