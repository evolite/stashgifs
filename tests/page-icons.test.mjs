import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../stashgifs/stashgifs-page.mjs', import.meta.url), 'utf8');
const start = source.indexOf('  const ICONS = {');
const icons = new Function(`${source.slice(start, source.indexOf('  };', start) + 4)} return ICONS;`)();

describe('GIFs page icons', () => {
  it('has every icon the page uses, each one SVG in the text colour', () => {
    const used = [...new Set([...source.matchAll(/ICONS\.([A-Z_]+)/g)].map((match) => match[1]))];
    assert.ok(used.length > 0);
    for (const name of used) {
      const svg = icons[name];
      assert.ok(svg, `${name} is missing`);
      assert.match(svg, /^<svg[^>]*>[\s\S]*<\/svg>$/, name);
      assert.match(svg, /currentColor/, name);
    }
  });
});
