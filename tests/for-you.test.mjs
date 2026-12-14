import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers.mjs';

const { engagementScore, LearnedTaste, pickPage, RecentlyShown, spreadGroups } = await loadTs('src/utils/forYouFeed.ts');

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};

const candidate = (key, source, group = key, tags = [], performers = []) => ({ key, source, group, features: { tags, performers }, item: key });

const sequence = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe('engagementScore', () => {
  it('reads finishing and rewatching as liking, a quick skip as not', () => {
    assert.equal(engagementScore(0, 20), 0);
    assert.equal(engagementScore(2, 20), -1);
    assert.equal(engagementScore(8, 20), 0);
    assert.equal(engagementScore(17, 20), 1);
    assert.equal(engagementScore(31, 20), 1.5);
    assert.equal(engagementScore(30, 600), 1);
  });

  it('uses time alone for pictures', () => {
    assert.equal(engagementScore(1, undefined), -0.5);
    assert.equal(engagementScore(4, undefined), 0);
    assert.equal(engagementScore(9, undefined), 1);
  });
});

describe('LearnedTaste', () => {
  it('likes what was watched, dislikes what was skipped, and remembers it', () => {
    const store = memory();
    const taste = new LearnedTaste(store);
    taste.learn({ tags: ['a'], performers: ['x'] }, 1);
    taste.learn({ tags: ['b'], performers: [] }, -1);
    assert.ok(taste.score({ tags: ['a'], performers: [] }) > 0);
    assert.ok(taste.score({ tags: [], performers: ['x'] }) > taste.score({ tags: ['a'], performers: [] }));
    assert.ok(taste.score({ tags: ['b'], performers: [] }) < 0);
    const again = new LearnedTaste(store);
    assert.equal(again.score({ tags: ['a'], performers: ['x'] }), taste.score({ tags: ['a'], performers: ['x'] }));
  });
});

describe('spreadGroups', () => {
  it('keeps two posts from the same scene apart', () => {
    const order = spreadGroups([candidate('1', 'base', 's1'), candidate('2', 'base', 's1'), candidate('3', 'base', 's2')]);
    assert.deepEqual(order.map((c) => c.key), ['1', '3', '2']);
  });
});

describe('pickPage', () => {
  it('shows posts you have seen before only when nothing new is left', () => {
    const seen = (key) => ({ ...candidate(key, 'base'), seen: true });
    const pools = { base: [seen('old1'), candidate('new1', 'base'), seen('old2'), candidate('new2', 'base')], echo: [], explore: [] };
    const page = pickPage(pools, 2, 0, new LearnedTaste(memory()), sequence(0.5));
    assert.deepEqual(page.map((c) => c.key).sort(), ['new1', 'new2']);
  });

  it('keeps a fifth of the page for posts never watched, and fills the rest by taste', () => {
    const taste = new LearnedTaste(memory());
    taste.learn({ tags: ['liked'], performers: [] }, 1.5);
    const watched = (key) => ({ ...candidate(key, 'base', key, ['liked'], [key]), watched: true });
    const pools = {
      base: [...Array.from({ length: 10 }, (_, i) => watched(`w${i}`)), ...Array.from({ length: 4 }, (_, i) => candidate(`n${i}`, 'base'))],
      echo: [],
      explore: [],
    };
    const page = pickPage(pools, 10, 0, taste, sequence(0.5));
    const fresh = page.filter((c) => c.key.startsWith('n')).length;
    assert.equal(page.length, 10);
    assert.ok(fresh >= 2, `at least a fifth never watched (${fresh})`);
    assert.ok(page.length - fresh >= 5, 'most of the page still follows taste, watched or not');
  });

  it('still shows never-watched posts when taste strongly prefers watched ones', () => {
    const taste = new LearnedTaste(memory());
    for (let i = 0; i < 5; i++) taste.learn({ tags: [], performers: Array.from({ length: 10 }, (_, j) => `w${j}`) }, 1.5);
    const watched = (key) => ({ ...candidate(key, 'base', key, [], [key]), watched: true });
    const pools = {
      base: [...Array.from({ length: 10 }, (_, i) => watched(`w${i}`)), ...Array.from({ length: 4 }, (_, i) => candidate(`n${i}`, 'base', `n${i}`, [], [`n${i}`]))],
      echo: [],
      explore: [],
    };
    const page = pickPage(pools, 10, 0, taste, sequence(0.5));
    assert.equal(page.filter((c) => c.key.startsWith('n')).length, 2);
  });

  it('uses the never-watched share from the settings', () => {
    const taste = new LearnedTaste(memory());
    for (let i = 0; i < 5; i++) taste.learn({ tags: [], performers: Array.from({ length: 10 }, (_, j) => `w${j}`) }, 1.5);
    const make = () => ({
      base: [
        ...Array.from({ length: 10 }, (_, i) => ({ ...candidate(`w${i}`, 'base', `w${i}`, [], [`w${i}`]), watched: true })),
        ...Array.from({ length: 6 }, (_, i) => candidate(`n${i}`, 'base', `n${i}`, [], [`n${i}`])),
      ],
      echo: [],
      explore: [],
    });
    const fresh = (share) => pickPage(make(), 10, 0, taste, sequence(0.5), new RecentlyShown(), share).filter((c) => c.key.startsWith('n')).length;
    assert.equal(fresh(0), 0);
    assert.equal(fresh(0.4), 4);
  });

  it('spreads performers over the page and the next pages', () => {
    const pools = {
      base: [
        candidate('a1', 'base', 'a1', [], ['ana']), candidate('a2', 'base', 'a2', [], ['ana']), candidate('a3', 'base', 'a3', [], ['ana']),
        candidate('b1', 'base', 'b1', [], ['bea']), candidate('c1', 'base', 'c1', [], ['cleo']), candidate('d1', 'base', 'd1', [], ['dana']),
      ],
      echo: [candidate('e1', 'echo', 'e1', [], ['ana'])],
      explore: [],
    };
    const recent = new RecentlyShown();
    const first = pickPage(pools, 3, 0, new LearnedTaste(memory()), sequence(0.5), recent);
    assert.deepEqual(first.map((c) => c.features.performers[0]).sort(), ['ana', 'bea', 'cleo']);
    const second = pickPage(pools, 2, 0, new LearnedTaste(memory()), sequence(0.5), recent);
    assert.ok(second.some((c) => c.key === 'd1'));
  });

  it('mixes taste picks, more-like-this and random picks, and takes them out of the pools', () => {
    const pools = {
      base: Array.from({ length: 10 }, (_, i) => candidate(`b${i}`, 'base')),
      echo: Array.from({ length: 5 }, (_, i) => candidate(`e${i}`, 'echo')),
      explore: Array.from({ length: 5 }, (_, i) => candidate(`r${i}`, 'explore')),
    };
    const page = pickPage(pools, 8, 0.2, new LearnedTaste(memory()), sequence(0.1));
    const count = (source) => page.filter((c) => c.source === source).length;
    assert.equal(page.length, 8);
    assert.equal(count('explore'), 1);
    assert.equal(count('echo'), 2);
    assert.equal(count('base'), 5);
    assert.equal(pools.base.length + pools.echo.length + pools.explore.length, 20 - 8);
  });

  it('puts what you like first among the taste picks and skips random picks you dislike', () => {
    const taste = new LearnedTaste(memory());
    taste.learn({ tags: [], performers: ['liked'] }, 1.5);
    for (let i = 0; i < 4; i++) taste.learn({ tags: [], performers: ['skipped'] }, -1);
    const pools = {
      base: [candidate('plain', 'base'), candidate('fav', 'base', 'fav', [], ['liked'])],
      echo: [],
      explore: [candidate('bad', 'explore', 'bad', [], ['skipped']), candidate('new', 'explore')],
    };
    const page = pickPage(pools, 2, 0.5, taste, sequence(0.5));
    assert.deepEqual(page.map((c) => c.key).sort(), ['fav', 'new']);
  });
});
