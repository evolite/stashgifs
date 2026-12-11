import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers.mjs';

const { buildTaste, toKeywords, mixPicks, pickWeighted } = await loadTs('src/utils/taste.ts');

const tag = (id) => ({ id, name: `tag ${id}` });
const performer = (id) => ({ id, name: `performer ${id}` });

describe('toKeywords', () => {
  it('turns tag names into short search words', () => {
    const named = (...names) => names.map((name, i) => ({ id: String(i), name }));
    assert.deepEqual(
      toKeywords(named('Multiple Blowjobs (2+ Mouths)', 'Cowgirl - POV', 'Red Dress', 'red dress', 'A really very long tag name about something', 'XX'), 10),
      ['multiple blowjobs', 'cowgirl', 'red dress']
    );
  });
});

describe('buildTaste', () => {
  it('ranks tags and performers by how loved their scenes are', () => {
    const taste = buildTaste([
      { id: '1', title: 'Top', rating100: 100, o_counter: 3, tags: [tag('a'), tag('b')], performers: [performer('x')] },
      { id: '2', title: 'Ok', rating100: 60, tags: [tag('b')], performers: [performer('y')] },
      { id: '1', title: 'Top', rating100: 100, o_counter: 3, tags: [tag('a'), tag('b')], performers: [performer('x')] },
    ], [], []);
    assert.deepEqual(taste.tags.map((t) => t.id), ['b', 'a']);
    assert.deepEqual(taste.performers.map((p) => p.id), ['x', 'y']);
    assert.deepEqual(taste.keywords, ['tag b', 'tag a']);
  });

  it('counts Stash favourites even without rated scenes, and skips unloved scenes', () => {
    const taste = buildTaste([{ id: '3', rating100: 0, tags: [tag('z')] }], [tag('f')], [performer('p')]);
    assert.deepEqual(taste.tags.map((t) => t.id), ['f']);
    assert.deepEqual(taste.performers.map((p) => p.id), ['p']);
  });
});

describe('mixPicks', () => {
  const id = (x) => x;

  it('takes two liked and one random that is not already picked', () => {
    for (let run = 0; run < 20; run++) {
      const picks = mixPicks(['a', 'b'], ['a', 'b', 'x'], id);
      assert.deepEqual([...picks].sort(), ['a', 'b', 'x']);
      assert.equal(picks[2], 'x');
    }
  });

  it('fills from the other pool when one runs short, and skips excluded', () => {
    assert.equal(mixPicks([], ['w', 'x', 'y', 'z'], id).length, 3);
    assert.deepEqual([...mixPicks(['a', 'b', 'c'], [], id, new Set(['a']))].sort(), ['b', 'c']);
  });
});

describe('pickWeighted', () => {
  it('favours the top of the list and skips the last pick', () => {
    assert.equal(pickWeighted(['a', 'b', 'c'], undefined, () => 0), 'a');
    assert.equal(pickWeighted(['a', 'b', 'c'], undefined, () => 0.99), 'c');
    assert.equal(pickWeighted(['a', 'b', 'c'], 'a', () => 0), 'b');
    assert.equal(pickWeighted(['a'], 'a', () => 0.5), 'a');
    assert.equal(pickWeighted([], undefined), undefined);
    const counts = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 3000; i++) counts[pickWeighted(['a', 'b', 'c'])]++;
    assert.ok(counts.a > counts.b && counts.b > counts.c, JSON.stringify(counts));
  });
});
