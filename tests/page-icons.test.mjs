import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './repo.mjs';

const source = fs.readFileSync(new URL('stashgifs/stashgifs-page.mjs', root), 'utf8');

describe('GIFs page icons', () => {
  it('draws button icons from Font Awesome, as Stash does', () => {
    const icons = [...source.matchAll(/h\(AppIcon, \{ icon: ([^}]+) \}\)/g)].map((match) => match[1]);
    assert.ok(icons.length > 0);
    for (const icon of icons) {
      for (const name of icon.match(/\b(?:Solid|Regular)\.\w+|\bICONS\.\w+/g) ?? [icon]) {
        assert.match(name, /^(Solid|Regular)\.fa[A-Z]\w+$/, icon);
      }
    }
  });

  it('has no hand-drawn SVG strings left', () => {
    assert.doesNotMatch(source, /"<svg/);
  });
});
