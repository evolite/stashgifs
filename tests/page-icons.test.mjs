import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadTs } from './helpers.mjs';

const icons = await loadTs('src/icons.ts');
const source = fs.readFileSync(new URL('../stashgifs/stashgifs-page.mjs', import.meta.url), 'utf8');
const block = source.slice(source.indexOf('  const APP_ICONS = {'), source.indexOf('  };', source.indexOf('  const APP_ICONS = {')) + 4);
const pageIcons = new Function(`${block} return APP_ICONS;`)();

describe('GIFs page icons', () => {
  it('uses the same icons as the app', () => {
    assert.ok(Object.keys(pageIcons).length > 0);
    for (const [name, svg] of Object.entries(pageIcons)) assert.equal(svg, icons[name], name);
  });
});
