import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { buildPage } from '../scripts/build-page.mjs';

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

describe('GIFs page build', () => {
  it('ships exactly what the parts in page/ join to', () => {
    for (const [file, text] of Object.entries(built)) {
      assert.equal(fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), text, `${file} is out of date: run pnpm run build:page`);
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
