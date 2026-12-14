import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadTs } from './helpers.mjs';

const { normalizeSavedObjectFilter } = await loadTs('src/api/savedFilterCriteria.ts');
const source = fs.readFileSync(new URL('../stashgifs/stashgifs-page.mjs', import.meta.url), 'utf8');
const pageConverter = new Function(`${source.slice(source.indexOf('  const RESOLUTION_NAMES'), source.indexOf('  function withFileTypes'))}; return savedObjectFilter;`)();

describe('GIFs page saved filters', () => {
  it('turns a Stash saved filter into the same query as the app does', () => {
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
    const original = console.warn;
    console.warn = () => {};
    try {
      assert.deepEqual(pageConverter(structuredClone(saved)), normalizeSavedObjectFilter(structuredClone(saved)));
    } finally {
      console.warn = original;
    }
  });
});
