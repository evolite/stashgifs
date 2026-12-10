import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers.mjs';

const { buildTaste } = await loadTs('src/utils/taste.ts');

const tag = (id) => ({ id, name: `tag ${id}` });
const performer = (id) => ({ id, name: `performer ${id}` });

describe('buildTaste', () => {
  it('ranks tags and performers by how loved their scenes are', () => {
    const taste = buildTaste([
      { id: '1', title: 'Top', rating100: 100, o_counter: 3, tags: [tag('a'), tag('b')], performers: [performer('x')] },
      { id: '2', title: 'Ok', rating100: 60, tags: [tag('b')], performers: [performer('y')] },
      { id: '1', title: 'Top', rating100: 100, o_counter: 3, tags: [tag('a'), tag('b')], performers: [performer('x')] },
    ], [], []);
    assert.deepEqual(taste.tags.map((t) => t.id), ['b', 'a']);
    assert.deepEqual(taste.performers.map((p) => p.id), ['x', 'y']);
    assert.deepEqual(taste.scenes, [{ id: '1', label: 'Top' }, { id: '2', label: 'Ok' }]);
  });

  it('counts Stash favourites even without rated scenes, and skips unloved scenes', () => {
    const taste = buildTaste([{ id: '3', rating100: 0, tags: [tag('z')] }], [tag('f')], [performer('p')]);
    assert.deepEqual(taste.tags.map((t) => t.id), ['f']);
    assert.deepEqual(taste.performers.map((p) => p.id), ['p']);
    assert.deepEqual(taste.scenes, []);
  });
});
