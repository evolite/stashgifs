import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './repo.mjs';

const block = fs.readFileSync(new URL('page/query.mjs', root), 'utf8');
const start = block.indexOf('const performersOf');
const end = block.indexOf('const PER_SOURCE');
const spread = new Function(`const PERFORMER_GAP = 8; const SCENE_GAP = 30; const MAX_HELD = 16; const HISTORY_KEEP = 40;
${block.slice(start, end)}; return spreadPerformers;`)();

const post = (key, scene, ...people) => ({ key, scene: { id: scene }, performers: people.map((id) => ({ id })) });
const fresh = () => ({ held: [], history: [] });
const none = new Set();

describe('GIFs page spreading posts apart', () => {
  it('keeps two posts of one scene apart when others are available', () => {
    const state = fresh();
    const incoming = [post('a', 's1', 'p1'), post('b', 's1', 'p1'), post('c', 's2', 'p2'), post('d', 's3', 'p3'), post('e', 's4', 'p4'), post('f', 's5', 'p5')];
    const shown = spread(state, incoming, false, none);
    assert.deepEqual(shown.map((item) => item.key), ['a', 'c', 'd', 'e', 'f']);
    assert.deepEqual(state.held.map((item) => item.key), ['b']);
  });

  it('shows everything once the feed is over', () => {
    const state = fresh();
    const incoming = [post('a', 's1', 'p1'), post('b', 's1', 'p1')];
    assert.equal(spread(state, incoming, true, none).length, 2);
  });

  it('lets a small feed through instead of holding it back', () => {
    const state = fresh();
    const incoming = [post('a', 's1', 'p1'), post('b', 's2', 'p1'), post('c', 's3', 'p1'), post('d', 's4', 'p1')];
    const shown = spread(state, incoming, false, none);
    assert.ok(shown.length >= 2);
    assert.equal(shown.length + state.held.length, 4);
  });

  it('does not hold back a pinned performer', () => {
    const state = fresh();
    const incoming = [post('a', 's1', 'p1'), post('b', 's2', 'p1'), post('c', 's3', 'p1'), post('d', 's4', 'p1')];
    assert.equal(spread(state, incoming, false, new Set(['p1'])).length, 4);
  });

  it('does not show a held post twice', () => {
    const state = fresh();
    state.held = [post('a', 's1', 'p1')];
    const shown = spread(state, [post('a', 's1', 'p1')], true, none);
    assert.deepEqual(shown.map((item) => item.key), ['a']);
  });

  it('holds a repeated scene back early in a session, whatever the library size', () => {
    const state = fresh();
    const first = Array.from({ length: 12 }, (_, i) => post(`k${i}`, `s${i}`, `p${i}`));
    spread(state, first, false, none);
    const shown = spread(state, [post('again', 's5', 'px'), post('new', 's99', 'py')], false, none);
    assert.deepEqual(shown.map((item) => item.key), ['new']);
  });
});
