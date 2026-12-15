import { test } from 'node:test';
import assert from 'node:assert/strict';
import stylelint from 'stylelint';

test('page CSS uses tokens for colours, shadows, blur and corners', async () => {
  const { results } = await stylelint.lint({ files: 'page/*.css' });
  const problems = results.flatMap((result) => result.warnings.map((w) => `${result.source.split('/').pop()}:${w.line} ${w.text}`));
  assert.deepEqual(problems, [], 'Use a --sg-* token from page/tokens.css (or add one there):\n' + problems.join('\n'));
});
