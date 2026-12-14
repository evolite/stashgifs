import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { newStashApi, loadTs } from './helpers.mjs';

const SOURCE = 'https://plugins.test/index.yml';
const ops = (api) => api.calls.map((c) => c.op);

function stash({ plugin, health = { api: 2, faces: { problem: null }, search: { problem: null } }, installedFrom = SOURCE, offers = true, job = 'FINISHED', after = { enabled: true, version: '0.15.0' }, latest = '1.0.0' } = {}) {
  let reloaded = false;
  return (op, variables) => {
    const current = reloaded ? after : plugin;
    switch (op) {
      case 'Plugins': return { plugins: [{ id: 'stashgifs', enabled: true, version: '7.31.0' }, ...(current ? [{ id: 'stashnet', ...current }] : [])] };
      case 'InstalledPluginPackages': return { installedPackages: installedFrom ? [{ package_id: 'stashgifs', sourceURL: installedFrom }] : [] };
      case 'PluginPackageUpdates': return { installedPackages: installedFrom ? [{ package_id: 'stashgifs', sourceURL: installedFrom, source_package: latest ? { version: latest } : null }] : [] };
      case 'AvailablePluginPackages': return { availablePackages: offers ? [{ package_id: 'stashgifs' }, { package_id: 'stashnet' }] : [{ package_id: 'stashgifs' }] };
      case 'RunPluginOperation': return { runPluginOperation: health };
      case 'InstallPluginPackages': return { installPackages: '7' };
      case 'UpdatePluginPackages': return { updatePackages: '8' };
      case 'FindJob': return { findJob: { status: job, error: job === 'FAILED' ? 'download failed' : null } };
      case 'SetPluginsEnabled': return { setPluginsEnabled: true };
      case 'ReloadPlugins': reloaded = true; return { reloadPlugins: true };
      default: throw new Error(`unexpected ${op} ${JSON.stringify(variables)}`);
    }
  };
}

describe('StashGifs updates', () => {
  it('offers a newer version from the source StashGifs came from', async () => {
    const api = await newStashApi(stash({ latest: '999.0.0' }));
    assert.deepEqual(await api.stashGifsUpdate(), { version: '999.0.0', sourceURL: SOURCE });
  });

  it('offers nothing when up to date, installed by hand or the source is unreachable', async () => {
    assert.equal(await (await newStashApi(stash({ latest: '1.0.0' }))).stashGifsUpdate(), undefined);
    assert.equal(await (await newStashApi(stash({ installedFrom: null }))).stashGifsUpdate(), undefined);
    assert.equal(await (await newStashApi(stash({ latest: null }))).stashGifsUpdate(), undefined);
  });

  it('updates itself from that source, then reloads plugins', async () => {
    const api = await newStashApi(stash());
    await api.updateStashGifs(SOURCE);
    assert.deepEqual(api.calls.find((c) => c.op === 'UpdatePluginPackages').variables.packages, [{ id: 'stashgifs', sourceURL: SOURCE }]);
    assert.equal(ops(api).at(-1), 'ReloadPlugins');
  });
});

describe('StashNet search pages', () => {
  it('asks for a page by offset', async () => {
    const api = await newStashApi(stash({ plugin: { enabled: true, version: '0.20.0' }, health: { problem: null, results: [], total: 0 } }));
    await api.searchByLook('red', ['marker'], 100, 200);
    await api.forYou(['marker'], 100, 7, 100);
    await api.findSimilar({ type: 'scene', id: '1' }, ['marker'], 100, 300);
    const args = api.calls.filter((c) => c.op === 'RunPluginOperation').map((c) => JSON.stringify(c.variables)).join(' ');
    for (const offset of [200, 100, 300]) assert.ok(args.includes(`"offset":${offset}`), `offset ${offset} sent`);
  });
});

describe('ML suggestions: checking for StashNet', () => {
  it('reports a missing StashNet as installable when StashGifs\' own source offers it', async () => {
    const api = await newStashApi(stash());
    assert.deepEqual(await api.faceHealth(), { problem: 'plugin_missing', installable: true });
    assert.equal(api.calls.find((c) => c.op === 'AvailablePluginPackages').variables.source, SOURCE);
  });

  it('is not installable when StashGifs was installed by hand or its source lacks StashNet', async () => {
    assert.equal((await (await newStashApi(stash({ installedFrom: null }))).faceHealth()).installable, false);
    assert.equal((await (await newStashApi(stash({ offers: false }))).faceHealth()).installable, false);
  });

  it('reports a disabled or too-old StashNet without calling it', async () => {
    const disabled = await newStashApi(stash({ plugin: { enabled: false, version: '0.2.0' } }));
    assert.equal((await disabled.faceHealth()).problem, 'plugin_disabled');
    const old = await newStashApi(stash({ plugin: { enabled: true, version: '0.1.4' } }));
    assert.deepEqual(await old.faceHealth(), { problem: 'plugin_outdated', version: '0.1.4' });
    assert.ok(!ops(old).includes('RunPluginOperation'));
  });

  it('asks StashNet itself once it is installed, enabled and new enough', async () => {
    const api = await newStashApi(stash({ plugin: { enabled: true, version: '0.15.0' }, health: { api: 2, faces: { problem: 'ml_unreachable' }, ml_url: 'http://x:3003' } }));
    assert.deepEqual(await api.faceHealth(), { api: 2, faces: { problem: 'ml_unreachable' }, ml_url: 'http://x:3003' });
  });

  it('calls a StashNet with plugin API 1 outdated', async () => {
    const api = await newStashApi(stash({ plugin: { enabled: true, version: '0.19.0' }, health: { api: 1, ml_url: 'http://x:3003' } }));
    assert.deepEqual(await api.faceHealth(), { problem: 'plugin_outdated', version: '0.19.0' });
  });

  it('calls a StashNet without a plugin API version outdated', async () => {
    const api = await newStashApi(stash({ plugin: { enabled: true, version: '0.15.0' }, health: { ml_url: 'http://x:3003' } }));
    assert.deepEqual(await api.faceHealth(), { problem: 'plugin_outdated', version: '0.15.0' });
  });

  it('turns a failing StashNet call into plugin_unavailable', async () => {
    const api = await newStashApi((op, v) => {
      if (op === 'RunPluginOperation') throw new Error('python3 not found');
      return stash({ plugin: { enabled: true, version: '0.15.0' } })(op, v);
    });
    assert.deepEqual(await api.faceHealth(), { problem: 'plugin_unavailable', detail: 'python3 not found' });
  });

  it('compares versions numerically', async () => {
    const { versionAtLeast } = await loadTs('src/api/FaceApi.ts');
    assert.equal(versionAtLeast('0.10.0', '0.2.0'), true);
    assert.equal(versionAtLeast('0.2.0', '0.2.0'), true);
    assert.equal(versionAtLeast('0.2.0-3-gabc', '0.2.0'), true);
    assert.equal(versionAtLeast('0.1.9', '0.2.0'), false);
    assert.equal(versionAtLeast(undefined, '0.2.0'), false);
  });
});

describe('ML suggestions: fixing StashNet from StashGifs', () => {
  it('installs StashNet from StashGifs\' source, waits for the job, then reloads plugins', async () => {
    const api = await newStashApi(stash());
    await api.installStashNet();
    const install = api.calls.find((c) => c.op === 'InstallPluginPackages');
    assert.deepEqual(install.variables.packages, [{ id: 'stashnet', sourceURL: SOURCE }]);
    assert.deepEqual(api.calls.find((c) => c.op === 'FindJob').variables.input, { id: '7' });
    assert.deepEqual(ops(api).slice(-2), ['ReloadPlugins', 'Plugins'], 'reloads, then checks StashNet is there');
  });

  it('updates the same way', async () => {
    const api = await newStashApi(stash({ plugin: { enabled: true, version: '0.1.0' } }));
    await api.updateStashNet();
    assert.deepEqual(api.calls.find((c) => c.op === 'UpdatePluginPackages').variables.packages, [{ id: 'stashnet', sourceURL: SOURCE }]);
    assert.deepEqual(ops(api).slice(-2), ['ReloadPlugins', 'Plugins'], 'reloads, then checks StashNet is there');
  });

  it('fails when Stash finished the job but StashNet did not appear (Stash only logs download errors)', async () => {
    const api = await newStashApi(stash({ after: null }));
    await assert.rejects(api.installStashNet(), /couldn't download StashNet/);
  });

  it('fails an update that left the old version in place', async () => {
    const api = await newStashApi(stash({ plugin: { enabled: true, version: '0.1.0' }, after: { enabled: true, version: '0.1.0' } }));
    await assert.rejects(api.updateStashNet(), /couldn't download StashNet/);
  });

  it('reports a failed install job and does not reload', async () => {
    const api = await newStashApi(stash({ job: 'FAILED' }));
    await assert.rejects(api.installStashNet(), /download failed/);
    assert.ok(!ops(api).includes('ReloadPlugins'));
  });

  it('refuses to install when no source offers StashNet', async () => {
    const api = await newStashApi(stash({ offers: false }));
    await assert.rejects(api.installStashNet(), /plugin source/);
    assert.ok(!ops(api).includes('InstallPluginPackages'));
  });

  it('turns StashNet on', async () => {
    const api = await newStashApi(stash({ plugin: { enabled: false, version: '0.2.0' } }));
    await api.enableStashNet();
    assert.deepEqual(api.calls.find((c) => c.op === 'SetPluginsEnabled').variables.enabledMap, { stashnet: true });
  });
});

describe('ML suggestions: people without Stash IDs', () => {
  it('uses an existing performer with the same name, else creates one by name', async () => {
    const created = [];
    const api = await newStashApi((op, variables) => {
      if (op === 'FindPerformerByStashId') return { findPerformers: { performers: variables.filter.name?.value === 'Known' ? [{ id: '5', name: 'Known' }] : [] } };
      if (op === 'PerformerCreate') { created.push(variables.input); return { performerCreate: { id: '9', name: variables.input.name } }; }
      throw new Error(op);
    });
    assert.deepEqual(await api.findOrCreateStashBoxPerformer({ id: 'person:folder:Known', name: 'Known', score: 0.5, local: false, stash_ids: [] }), { id: '5', name: 'Known' });
    assert.deepEqual(await api.findOrCreateStashBoxPerformer({ id: 'person:folder:Zed', name: 'Zed', score: 0.5, local: false, stash_ids: [] }), { id: '9', name: 'Zed' });
    assert.deepEqual(created.map((c) => [c.name, c.stash_ids]), [['Zed', []]]);
  });

  it('labels them just "new"', async () => {
    const { suggestionLabel } = await loadTs('src/utils/aiSuggestions.ts');
    assert.deepEqual(suggestionLabel({ id: 'person:folder:Zed', name: 'Zed', score: 0.5, local: false, stash_ids: [] }), { name: 'Zed', source: 'New' });
    assert.deepEqual(suggestionLabel({ id: 'p', name: 'Ann', score: 0.82, local: false, stash_ids: [{ endpoint: 'https://stashdb.org/graphql', stash_id: 'a' }] }), { name: 'Ann', source: 'New from StashDB' });
    assert.deepEqual(suggestionLabel({ id: '7', name: 'Bea', disambiguation: 'x', score: 0.6, local: true }), { name: 'Bea (x)', source: 'In your Stash' });
  });
});

describe('ML suggestions: links to check a suggestion', () => {
  it('links your performer to Stash and every person to their sites', async () => {
    const { suggestionLinks } = await loadTs('src/utils/aiSuggestions.ts');
    const sdb = { endpoint: 'https://stashdb.org/graphql', stash_id: 'abc' };
    const fdb = { endpoint: 'https://fansdb.cc/graphql', stash_id: 'f 1' };
    const local = suggestionLinks({ id: '7', name: 'Ann', score: 0.8, local: true, stash_ids: [sdb] });
    assert.deepEqual(local.map((l) => l.label), ['Stash', 'StashDB']);
    assert.match(local[0].href, /\/performers\/7$/);
    assert.equal(local[1].href, 'https://stashdb.org/performers/abc');
    const external = suggestionLinks({ id: 'person:x', name: 'Bea', score: 0.5, local: false, stash_ids: [sdb, fdb] });
    assert.deepEqual(external.map((l) => l.href), ['https://stashdb.org/performers/abc', 'https://fansdb.cc/performers/f%201']);
    assert.deepEqual(suggestionLinks({ id: 'person:folder:Zed', name: 'Zed', score: 0.5, local: false, stash_ids: [] }), []);
  });
});

describe('ML suggestions: automatic check', () => {
  const face = (matches) => ({ box: [0, 0, 1, 1], matches });
  const root = {
    querySelectorAll: (sel) => (sel === 'img' ? [{ complete: true, naturalWidth: 640, naturalHeight: 480 }] : []),
  };
  async function setup(respond) {
    globalThis.document = {
      createElement: () => ({ getContext: () => ({ drawImage() {} }), toDataURL: () => 'data:image/jpeg;base64,AAAA' }),
    };
    const mod = await loadTs('src/utils/aiSuggestions.ts');
    const calls = [];
    mod.configureAiSuggestions({ identifyPerformers: (jpeg, exclude, item) => { calls.push({ exclude, item }); return respond(jpeg, exclude, item); } });
    return { ...mod, calls };
  }

  const item = { type: 'image', id: '1' };
  const byCall = (quick, clip) => async (_jpeg, _exclude, it) => ({ problem: null, faces: [face(it ? clip : quick)] });

  it('decides on the clip-wide score the dialog shows, not the single frame', async () => {
    const { autoSuggest, calls } = await setup(byCall([{ id: '3', name: 'C', score: 0.35 }], [{ id: '3', name: 'C', score: 0.55 }]));
    assert.deepEqual((await autoSuggest(root, [], item)).matches.map((m) => m.id), ['3']);
    assert.deepEqual(calls.map((c) => c.item), [undefined, item]);
  });

  it('pops up nothing when the clip-wide score is under the threshold, even if one frame was over it', async () => {
    const { autoSuggest } = await setup(byCall([{ id: '1', name: 'A', score: 0.62 }], [{ id: '1', name: 'A', score: 0.31 }, { id: '2', name: 'B', score: 0.45 }]));
    assert.deepEqual((await autoSuggest(root, [], item)).matches.map((m) => m.id), ['2']);
  });

  it('skips the clip-wide check when no new face is on screen', async () => {
    const { autoSuggest, calls } = await setup(byCall([{ id: '3', name: 'C', score: 0.9 }], []));
    assert.equal(await autoSuggest(root, ['3'], item), undefined);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].exclude, ['3']);
  });

  it('skips a check while one is running', async () => {
    let release;
    const { autoSuggest, calls } = await setup(() => new Promise((resolve) => { release = () => resolve({ faces: [] }); }));
    const first = autoSuggest(root, [], item);
    assert.equal(await autoSuggest(root, [], item), undefined);
    assert.equal(calls.length, 1);
    release();
    assert.equal(await first, undefined);
  });

  it('leaves people ruled out with No out of the suggestions', async () => {
    const { suggestPerformers } = await setup(async () => ({
      problem: null,
      faces: [face([{ id: 'person:7', name: 'New', score: 0.6 }, { id: '5', name: 'Mine', score: 0.5 }])],
    }));
    const { matches } = await suggestPerformers(root, ['person:7']);
    assert.deepEqual(matches.map((m) => m.id), ['5']);
  });

  it('uses the threshold from settings', async () => {
    const { autoSuggest, setAiAutoSuggestions } = await setup(byCall([{ id: '4', name: 'D', score: 0.55 }], [{ id: '4', name: 'D', score: 0.55 }]));
    setAiAutoSuggestions(true, 60);
    assert.deepEqual((await autoSuggest(root, [], item)).matches, []);
    setAiAutoSuggestions(true, 50);
    assert.deepEqual((await autoSuggest(root, [], item)).matches.map((m) => m.id), ['4']);
    setAiAutoSuggestions(false, 40);
  });
});

describe('More pictures of a suggested performer', () => {
  const makeApi = async (answer) => {
    const { FaceApi } = await loadTs('src/api/FaceApi.ts');
    const calls = [];
    const io = { gql: { query: async ({ query, variables }) => { calls.push(variables); return answer(query, variables); } } };
    return { api: new FaceApi(io), calls };
  };
  const local = { id: '5', name: 'Ann', score: 0.6, local: true, image_url: 'p.jpg', stash_ids: [{ endpoint: 'https://stashdb.org/graphql', stash_id: 'abc' }] };

  it('collects tagged content and stash-box photos, once per person', async () => {
    const { api, calls } = await makeApi((query) => query.includes('scrapeSinglePerformer')
      ? { data: { scrapeSinglePerformer: [{ remote_site_id: 'other', images: ['x.jpg'] }, { remote_site_id: 'abc', images: ['p.jpg', 's1.jpg'] }] } }
      : { data: { findImages: { images: [{ paths: { thumbnail: 'i1.jpg' } }] }, findScenes: { scenes: [{ paths: { screenshot: 'sc1.jpg' } }] } } });
    assert.deepEqual(await api.performerPictures(local), ['i1.jpg', 'sc1.jpg', 's1.jpg']);
    await api.performerPictures(local);
    assert.equal(calls.length, 2);
  });

  it('keeps the other pictures when a site lookup fails', async () => {
    const { api } = await makeApi((query) => query.includes('scrapeSinglePerformer')
      ? { errors: [{ message: 'no api key' }] }
      : { data: { findImages: { images: [{ paths: { thumbnail: 'i1.jpg' } }] }, findScenes: { scenes: [] } } });
    assert.deepEqual(await api.performerPictures(local), ['i1.jpg']);
  });
});

describe('ML settings: StashNet health', () => {
  const both = { faces: true, search: true };
  const health = ({ faces = null, search = null, ...rest } = {}) => ({ faces: { problem: faces }, search: { problem: search }, ...rest });
  const verdict = async (state, uses = both) => (await loadTs('src/utils/aiSuggestions.ts')).stashNetVerdict(health(state), uses);
  const check = (id, feature, status = 'warn') => ({ id, feature, status });
  const good = { ok: true, warned: false };
  const warned = { ok: true, warned: true };

  it('asks for checks only when told to', async () => {
    const api = await newStashApi(stash({ plugin: { enabled: true, version: '0.15.0' } }));
    await api.faceHealth();
    await api.faceHealth(true);
    assert.deepEqual(api.calls.filter((c) => c.op === 'RunPluginOperation').map((c) => c.variables.args), [{ mode: 'health' }, { mode: 'health', checks: true }]);
  });

  it('is all good when nothing warns', async () => {
    const checks = ['ok', 'info', 'unknown'].map((status) => check('ml_models', null, status));
    assert.deepEqual(await verdict({ checks }), good);
  });

  it('stays good but flagged on a warning, and fails only on a problem', async () => {
    assert.deepEqual(await verdict({ checks: [check('search_pending', 'search')] }), warned);
    const broken = await verdict({ faces: 'ml_unreachable', search: 'ml_unreachable' });
    assert.equal(broken.ok, false);
    assert.equal(broken.needsSetup, true);
    assert.match(broken.message, /^Can't reach Immich ML/);
  });

  it('says which feature is broken and which still works', async () => {
    assert.equal((await verdict({ faces: 'gallery_empty' })).message, 'Performer suggestions: No faces learned yet. Visual search is ready.');
    assert.equal((await verdict({ search: 'index_empty' }, { faces: false, search: true })).message, 'The search index is empty.');
  });

  it('ignores what only a switched-off feature needs', async () => {
    const facesOnly = { faces: true, search: false };
    const searchOnly = { faces: false, search: true };
    assert.deepEqual(await verdict({ checks: [check('search_pending', 'search')] }, facesOnly), good);
    assert.deepEqual(await verdict({ faces: 'gallery_empty', checks: [check('faces_pending', 'faces')] }, searchOnly), good);
    assert.deepEqual(await verdict({ checks: [check('scan_options', null)] }, facesOnly), warned);
  });
});

