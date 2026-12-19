import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { load, root } from './repo.mjs';

const { buildPage, whatsNew } = await load('scripts/build-page.mjs');

const built = buildPage();

function stub() {
  const target = function () {};
  const proxy = new Proxy(target, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => '' : key === 'then' ? undefined : proxy),
    apply: () => proxy,
    construct: () => proxy,
  });
  return proxy;
}

describe('What\'s new on the GIFs page', () => {
  it('the newest release in RELEASE_NOTES.md starts with one to four short Highlights', () => {
    const notes = whatsNew(fs.readFileSync(new URL('RELEASE_NOTES.md', root), 'utf8'));
    assert.ok(notes, 'RELEASE_NOTES.md has no ## [x.y.z] section');
    assert.ok(notes.items.length >= 1 && notes.items.length <= 4, `${notes.version}: add a ### Highlights list of 1 to 4 bullets (the main things only); it has ${notes.items.length}`);
    for (const item of notes.items) assert.ok(item.length <= 140, `${notes.version}: keep each highlight under 140 characters: ${item}`);
  });

  it('reads only the newest section and only its Highlights', () => {
    const notes = whatsNew('# Notes\n\n## [2.0.0] - 2026-02-01\n\n### Highlights\n\n- Big thing\n- Other thing\n\n### Features\n\n- Small thing\n\n## [1.0.0] - 2026-01-01\n\n### Highlights\n\n- Old thing\n');
    assert.deepEqual(notes, { version: '2.0.0', items: ['Big thing', 'Other thing'] });
  });
});

describe('GIFs page build', () => {
  it('ships exactly what the parts in page/ join to', () => {
    for (const [file, text] of Object.entries(built)) {
      assert.equal(fs.readFileSync(new URL(`${file}`, root), 'utf8'), text, `${file} is out of date: run pnpm run build:page`);
    }
  });

  it('starts without errors, so no part uses something a later part declares too early', () => {
    const registered = [];
    const api = stub();
    const window = new Proxy({}, { get: (_, key) => (key === 'PluginApi' ? new Proxy(api, { get: (t, k) => (k === 'register' ? { route: (path) => registered.push(path) } : t[k]) }) : undefined) });
    const context = {
      window,
      document: stub(),
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      navigator: {},
      console,
      URL,
      Map,
      Set,
      WeakMap,
      Math,
      JSON,
      Date,
      Number,
      String,
      Object,
      Array,
      Promise,
      RegExp,
      Symbol,
      Boolean,
      Error,
    };
    vm.runInNewContext(built['stashgifs/stashgifs-page.mjs'], context);
    assert.deepEqual(registered, ['/plugins/stashgifs']);
  });
});
