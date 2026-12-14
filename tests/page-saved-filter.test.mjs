import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../stashgifs/stashgifs-page.mjs', import.meta.url), 'utf8');
const block = source.slice(source.indexOf('  const SAVED_RESOLUTIONS'), source.indexOf('  function withFileTypes'));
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
