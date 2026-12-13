import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers.mjs';

const { chosenFeeds } = await loadTs('src/utils/feeds.ts');

describe('chosenFeeds', () => {
  it('uses the picked feeds, at most three, without repeats', () => {
    assert.deepEqual(chosenFeeds(['search:1', 'foryou', 'search:1', 'all', 'filter:2'], undefined), ['search:1', 'foryou', 'all']);
  });

  it('turns the old default filter into For you, that filter and Everything', () => {
    assert.deepEqual(chosenFeeds(undefined, 'search:1'), ['foryou', 'search:1', 'all']);
    assert.deepEqual(chosenFeeds([], 'foryou'), ['foryou', 'all']);
    assert.deepEqual(chosenFeeds(undefined, undefined), ['foryou', 'all']);
  });
});
