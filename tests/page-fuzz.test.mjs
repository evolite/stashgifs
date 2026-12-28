import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root, loadPackage } from './repo.mjs';

const fc = await loadPackage('fast-check');

const read = (name) => fs.readFileSync(new URL(`page/${name}.mjs`, root), 'utf8');
const savedObjectFilter = new Function(`${read('saved-filters')}; return savedObjectFilter;`)();
const core = read('core').match(/^ {2}const (PERFORMER_GAP|SCENE_GAP|MAX_HELD|HISTORY_KEEP|SNIPPET) = .*$/gm).join('\n');
const query = read('query');
const pure = query.slice(0, query.indexOf('function useExcludedTags'));
const { contentOf, pathRegex, folderPattern, spreadPerformers } = new Function(`${core}\n${pure}; return { contentOf, pathRegex, folderPattern, spreadPerformers };`)();
const settingsPage = read('settings');
const { parseFileTypes, formatFileTypes } = new Function(`const DEFAULT_FILE_TYPES = [];
${settingsPage.slice(0, settingsPage.indexOf('const SHORTCUTS'))}; return { parseFileTypes, formatFileTypes };`)();

const tourPage = read('tour');
const stepWithin = new Function(`${tourPage.match(/^ {2}const stepWithin = .*$/m)[0]}; return stepWithin;`)();

const options = { numRuns: Number(process.env.FUZZ_RUNS) || 500 };
const check = (property) => fc.assert(property, options);

const asRegex = (pattern) => (pattern.startsWith('(?i)') ? new RegExp(pattern.slice(4), 'i') : new RegExp(pattern));

const criterionKeys = fc.constantFrom(
  'tags', 'performers', 'studios', 'galleries', 'folder', 'scene_filter', 'AND', 'OR', 'NOT', 'rating100', 'resolution',
  'organized', 'has_markers', 'orientation', 'duplicated', 'captions', 'stash_id_endpoint', 'phash_distance', 'title',
);
const innerKeys = fc.constantFrom('value', 'value2', 'modifier', 'items', 'excluded', 'excludes', 'depth', 'id', 'distance', 'stashID', 'endpoint');
const { node } = fc.letrec((tie) => ({
  node: fc.oneof(
    { depthSize: 'small', withCrossShrink: true },
    fc.constant(null), fc.boolean(), fc.integer(), fc.string(), fc.constantFrom('true', 'false', 'INCLUDES', '12', '1080p', 'constructor', '__proto__'),
    fc.array(tie('node'), { maxLength: 4 }),
    fc.dictionary(fc.oneof(innerKeys, criterionKeys, fc.string()), tie('node'), { maxKeys: 4 }),
  ),
}));

const holes = (value, path = '$') => {
  if (Number.isNaN(value)) return [path];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) => holes(item, `${path}.${key}`));
};

const name = fc.string({ minLength: 1, maxLength: 12, unit: fc.constantFrom(...'abXY 019.*+?^$()[]{}|-_&#\'"é漢') }).filter((text) => text === text.trim());

const plainJson = fc.jsonValue().filter((value) => !/"(toString|valueOf)":/.test(JSON.stringify(value)));

describe('GIFs page fuzzing', async () => {
  it('reads any saved filter without throwing or leaving holes', async () => {
    await check(fc.property(fc.dictionary(criterionKeys, node, { maxKeys: 5 }), (saved) => {
      assert.deepEqual(holes(savedObjectFilter(JSON.parse(JSON.stringify(saved)))), []);
    }));
  });

  it('matches files inside the shorts folder and not beside it', async () => {
    await check(fc.property(fc.array(name, { minLength: 1, maxLength: 4 }), name, fc.boolean(), (segments, file, windows) => {
      const separator = windows ? '\\' : '/';
      const folder = (windows ? 'C:\\' : '/') + segments.join(separator);
      const regex = asRegex(folderPattern(folder));
      assert.ok(regex.test(`${folder}${separator}${file}`));
      assert.ok(regex.test(`${folder}${separator}${separator === '/' ? 'sub/' : 'sub\\'}${file}`));
      assert.ok(!regex.test(`${folder}x${separator}${file}`));
    }));
  });

  it('only matches the listed file types', async () => {
    const listed = fc.array(fc.oneof(fc.constantFrom('jpg', '.PNG', ' gif ', 'mp4', '*.webm', 'tar.gz', ''), fc.string()), { maxLength: 5 });
    await check(fc.property(listed, fc.constantFrom('a.jpg', 'a.png', 'a.gif', 'a.mp4', 'a.exe', 'a.', 'ajpg'), (types, path) => {
      const pattern = pathRegex(types);
      if (!asRegex(pattern).test(path)) return;
      const wanted = types.map((type) => type.trim().toLowerCase().replace(/^[*.]+/, ''));
      assert.ok(wanted.includes(path.split('.')[1]), `${pattern} matched ${path}`);
    }));
  });

  it('keeps every file type typed in settings', async () => {
    const typed = fc.array(fc.constantFrom('jpg', '.png', 'GIF', ' mp4 ', '*.webm', 'all', '*', ''), { maxLength: 5 }).map((list) => list.join(','));
    await check(fc.property(typed, (text) => {
      const saved = parseFileTypes(text);
      assert.deepEqual(parseFileTypes(formatFileTypes(saved)), saved);
      if (saved.includes('*')) return;
      const pattern = asRegex(pathRegex(saved));
      for (const type of saved) assert.ok(pattern.test(`a.${type.replace(/^[*.]+/, '')}`), `${type} from "${text}" is never matched`);
    }));
  });

  it('gets usable content choices from any settings', async () => {
    const keys = fc.constantFrom('enabledFileTypes', 'shortFormMaxDuration', 'randomSnippetDuration', 'galleryIds', 'shortFormTags', 'shortFormFolder', 'imagesOnly', 'includeImagesInFeed');
    await check(fc.property(fc.dictionary(keys, plainJson), (settings) => {
      const content = contentOf(settings, []);
      assert.ok(content.shortMax > 0 && content.snippetLength > 0 && content.fileTypes.length > 0);
      folderPattern(content.shortFolder);
      pathRegex(content.fileTypes);
    }));
  });

  it('keeps the tour on a step that exists when the step count changes', async () => {
    await check(fc.property(fc.option(fc.nat(30)), fc.integer({ min: 2, max: 20 }), (index, count) => {
      const at = stepWithin(index, count);
      assert.ok(index === null ? at === null : at >= 0 && at < count);
    }));
  });

  it('never loses or repeats a post while spreading them apart', async () => {
    const post = fc.record({ scene: fc.option(fc.integer({ min: 1, max: 6 }).map((id) => `s${id}`)), people: fc.uniqueArray(fc.constantFrom('p1', 'p2', 'p3', 'p4'), { maxLength: 3 }) });
    await check(fc.property(fc.array(fc.array(post, { maxLength: 30 }), { minLength: 1, maxLength: 5 }), fc.subarray(['p1', 'p2']), (pages, pinned) => {
      const state = { held: [], history: [] };
      let next = 0;
      const sent = [];
      const shown = pages.flatMap((page, index) => {
        const incoming = page.map(({ scene, people }) => ({ key: `k${next++}`, scene: scene && { id: scene }, performers: people.map((id) => ({ id })) }));
        sent.push(...incoming.map((item) => item.key));
        return spreadPerformers(state, incoming, index === pages.length - 1, new Set(pinned));
      });
      assert.equal(state.held.length, 0);
      assert.deepEqual(shown.map((item) => item.key).sort(), sent.sort());
    }));
  });
});
