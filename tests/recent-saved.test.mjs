import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers.mjs';

const { RecentSaved } = await loadTs('src/RecentSaved.ts');

const memoryStore = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};

describe('RecentSaved', () => {
  it('orders the most recently used first and keeps the rest in list order', () => {
    const recent = new RecentSaved(memoryStore());
    recent.record('b');
    recent.record('d');
    recent.record('b');
    assert.deepEqual(recent.order(['a', 'b', 'c', 'd'], (x) => x), ['b', 'd', 'a', 'c']);
  });

  it('remembers at most twelve and survives broken storage', () => {
    const store = memoryStore();
    const recent = new RecentSaved(store);
    for (let i = 0; i < 15; i++) recent.record(`k${i}`);
    assert.equal(JSON.parse(store.getItem('stashgifs:recent-saved')).length, 12);
    store.setItem('stashgifs:recent-saved', '{not json');
    assert.deepEqual(recent.order(['x', 'y'], (x) => x), ['x', 'y']);
  });
});
