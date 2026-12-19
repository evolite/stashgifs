import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { root } from './repo.mjs';

const css = readFileSync(new URL('stashgifs/stashgifs-page.css', root), 'utf8');

test('page CSS has balanced parentheses in every declaration', () => {
  const broken = css.split('\n').map((line, index) => [line, index + 1]).filter(([line]) => {
    const value = line.replace(/\/\*.*?\*\//g, '');
    return (value.match(/\(/g) || []).length !== (value.match(/\)/g) || []).length;
  });
  assert.deepEqual(broken.map(([line, number]) => `${number}: ${line.trim()}`), []);
});

test('page CSS has balanced braces', () => {
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length);
});
