import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './repo.mjs';

const block = fs.readFileSync(new URL('page/saved-filters.mjs', root), 'utf8');
const savedObjectFilter = new Function(`${block}; return savedObjectFilter;`)();

describe('GIFs page saved filters', () => {
  it('turns a Stash saved filter into query input', () => {
    const saved = {
      tags: { modifier: 'INCLUDES_ALL', value: { items: [{ id: '12', label: 'A' }, { id: '40', label: 'B' }], excluded: [{ id: '7' }], depth: -1 } },
      performers: { modifier: 'INCLUDES', value: { items: [{ id: '3' }] } },
      rating100: { modifier: 'GREATER_THAN', value: { value: 60 } },
      play_count: { modifier: 'IS_NULL', value: { value: null } },
      resolution: { modifier: 'EQUALS', value: '1080p' },
      organized: 'true',
      folder: { modifier: 'INCLUDES', value: { items: [{ id: '5' }] } },
      scene_filter: { studios: { modifier: 'INCLUDES', value: { items: [{ id: '9' }], depth: 0 } } },
    };
    assert.deepEqual(savedObjectFilter(saved), {
      tags: { value: ['12', '40'], modifier: 'INCLUDES_ALL', excludes: ['7'], depth: -1 },
      performers: { value: [3], modifier: 'INCLUDES' },
      rating100: { modifier: 'GREATER_THAN', value: 60 },
      play_count: { modifier: 'IS_NULL', value: 0 },
      resolution: { modifier: 'EQUALS', value: 'FULL_HD' },
      organized: true,
      scene_filter: { studios: { value: ['9'], modifier: 'INCLUDES', depth: 0 } },
      files_filter: { parent_folder: { value: ['5'], modifier: 'INCLUDES' } },
    });
  });

  it('turns plain-value and modifier-less criteria into the shapes Stash expects', () => {
    assert.deepEqual(savedObjectFilter({
      organized: { modifier: 'EQUALS', value: 'false' },
      performer_favorite: { modifier: 'EQUALS', value: 'true' },
      interactive: { modifier: 'EQUALS', value: 'true' },
      has_markers: { modifier: 'EQUALS', value: 'true' },
      is_missing: { modifier: 'EQUALS', value: 'stash_id' },
      orientation: { modifier: 'EQUALS', value: ['Portrait', 'Square'] },
      duplicated: { modifier: 'EQUALS', value: { phash: true, distance: 4 } },
    }), {
      organized: false,
      performer_favorite: true,
      interactive: true,
      has_markers: 'true',
      is_missing: 'stash_id',
      orientation: { value: ['PORTRAIT', 'SQUARE'] },
      duplicated: { distance: 4, phash: true },
    });
    assert.deepEqual(savedObjectFilter({ duplicated: { modifier: 'EQUALS', value: 'true' }, orientation: { value: [] } }), { duplicated: { phash: true } });
  });

  it('keeps the conditions Stash saves in a shape of their own', () => {
    assert.deepEqual(savedObjectFilter({
      groups: { modifier: 'INCLUDES', value: { items: [{ id: '13' }], excluded: [], depth: 0 } },
      captions: { modifier: 'INCLUDES', value: 'English' },
      stash_id_endpoint: { modifier: 'NOT_NULL', value: { endpoint: '', stashID: '' } },
      phash_distance: { modifier: 'EQUALS', value: { value: 'ab', distance: 8 } },
    }), {
      groups: { value: ['13'], modifier: 'INCLUDES', depth: 0 },
      captions: { value: 'en', modifier: 'INCLUDES' },
      stash_id_endpoint: { endpoint: '', stash_id: '', modifier: 'NOT_NULL' },
      phash_distance: { value: 'ab', modifier: 'EQUALS', distance: 8 },
    });
  });

  it('drops empty criteria and keeps text values', () => {
    assert.deepEqual(savedObjectFilter({
      tags: { modifier: 'INCLUDES', value: { items: [] } },
      rating100: { modifier: 'GREATER_THAN', value: { value: null } },
      title: { modifier: 'IS_NULL', value: { value: null } },
      path: { modifier: 'INCLUDES', value: 'clips' },
      galleries: ['4'],
    }), {
      title: { modifier: 'IS_NULL', value: '' },
      path: { modifier: 'INCLUDES', value: 'clips' },
      galleries: { value: ['4'], modifier: 'INCLUDES' },
    });
  });
});
