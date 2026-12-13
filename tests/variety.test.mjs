import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers.mjs';

const { spreadPerformers, postsSince } = await loadTs('src/utils/variety.ts');

const post = (id, ...performers) => ({ id, performers });
const of = (p) => p.performers;
const ids = (list) => list.map((p) => p.id);

describe('postsSince', () => {
  it('counts the posts since one of these performers was shown', () => {
    assert.equal(postsSince(['a'], [['a'], ['b'], ['c']]), 2);
    assert.equal(postsSince(['c'], [['a'], ['b'], ['c']]), 0);
    assert.equal(postsSince(['z'], [['a']]), Infinity);
    assert.equal(postsSince([], [['a']]), Infinity);
  });
});

describe('spreadPerformers', () => {
  it('holds back a performer seen in the last few posts for a later page', () => {
    const page = [post(1, 'a'), post(2, 'a'), post(3, 'b'), post(4, 'c'), post(5), post(6, 'd')];
    const first = spreadPerformers([], page, of, []);
    assert.deepEqual(ids(first.show), [1, 3, 4, 5, 6]);
    assert.deepEqual(ids(first.held), [2]);
    const next = [post(7, 'e'), post(8, 'f'), post(9, 'g'), post(10, 'h')];
    const second = spreadPerformers(first.held, next, of, first.history);
    assert.deepEqual(ids(second.show), [7, 2, 8, 9]);
    assert.deepEqual(ids(second.held), [10]);
  });

  it('still shows at least half a page when one performer is everywhere', () => {
    const page = [post(1, 'a'), post(2, 'a'), post(3, 'a'), post(4, 'a')];
    const result = spreadPerformers([], page, of, []);
    assert.equal(result.show.length, 2);
    assert.equal(result.held.length, 2);
  });

  it('shows everything held back on the last page', () => {
    const result = spreadPerformers([post(1, 'a')], [post(2, 'a')], of, [['a']], true);
    assert.deepEqual(ids(result.show).sort(), [1, 2]);
  });
});
