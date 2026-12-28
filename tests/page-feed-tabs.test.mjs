import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './repo.mjs';

const source = fs.readFileSync(new URL('page/tabs.mjs', root), 'utf8');
const part = source.slice(source.indexOf('  function FeedTabs('), source.indexOf('  function chosenFeeds('));
const h = (type, props, ...children) => ({ type, props, children });
const load = new Function('h', 'EXTRA_FEEDS', 'feedGroups', 'chosenFeeds', 'FeedSlot', `${part}; return FeedTabs;`);
const FeedTabs = load(h, 2, () => [], () => [], 'slot');

const slots = (tabs) => FeedTabs({ tabs }).children[0].filter(Boolean).map((slot) => slot.props.tab?.key ?? 'add');

describe('GIFs page feed tabs', () => {
  it('offers one empty slot at a time', () => {
    assert.deepEqual(slots([]), ['add']);
    assert.deepEqual(slots([{ key: 'a', slot: 0 }]), ['a', 'add']);
    assert.deepEqual(slots([{ key: 'b', slot: 1 }]), ['add', 'b']);
    assert.deepEqual(slots([{ key: 'a', slot: 0 }, { key: 'b', slot: 1 }]), ['a', 'b']);
  });
});
