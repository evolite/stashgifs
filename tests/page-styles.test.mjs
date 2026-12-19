import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPackage } from './repo.mjs';

const { default: stylelint } = await loadPackage('stylelint');

test('page CSS uses tokens for colours, shadows, blur and corners', async () => {
  const { results } = await stylelint.lint({ files: 'page/*.css' });
  const problems = results.flatMap((result) => result.warnings.map((w) => `${result.source.split('/').pop()}:${w.line} ${w.text}`));
  assert.deepEqual(problems, [], 'Use a --sg-* token from page/tokens.css (or add one there):\n' + problems.join('\n'));
});

test('no page CSS variable is defined in terms of itself', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const loops = readdirSync('page').filter((name) => name.endsWith('.css')).flatMap((name) =>
    readFileSync(`page/${name}`, 'utf8').split('\n').flatMap((line, index) => {
      const match = line.match(/(--sg-[a-z-]+)\s*:\s*(.*)$/);
      return match && match[2].includes(`var(${match[1]})`) || match && match[2].includes(`var(${match[1]},`) ? [`${name}:${index + 1} ${line.trim()}`] : [];
    }));
  assert.deepEqual(loops, [], 'A variable that uses itself is invalid, so everything using it disappears:\n' + loops.join('\n'));
});
