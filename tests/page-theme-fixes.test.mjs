import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { root } from './repo.mjs';

const page = new URL('page/', root);
const allowed = new Set(['theme-fixes.css', 'lite.css']);

test('every !important is in theme-fixes.css (or lite.css)', () => {
  const stray = readdirSync(page)
    .filter((name) => name.endsWith('.css') && !allowed.has(name))
    .flatMap((name) => readFileSync(new URL(name, page), 'utf8').split('\n')
      .map((line, index) => [line, index + 1])
      .filter(([line]) => line.includes('!important'))
      .map(([line, number]) => `page/${name}:${number}: ${line.trim()}`));
  assert.deepEqual(stray, [], 'Theme fixes go in page/theme-fixes.css, with a note on which theme they are for');
});
