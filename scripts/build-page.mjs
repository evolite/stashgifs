import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT_PARTS = ['core', 'ml', 'feed', 'post', 'page'];
const STYLE_PARTS = ['layout', 'search-settings', 'post', 'ml', 'edit-hover'];

const read = (name) => fs.readFileSync(path.join(root, 'page', name), 'utf8');

export function buildPage() {
  const script = `(function () {\n${SCRIPT_PARTS.map((part) => read(`${part}.mjs`).replace(/\n+$/, '')).join('\n\n')}\n})();\n`;
  const style = STYLE_PARTS.map((part) => read(`${part}.css`)).join('\n');
  return { 'stashgifs/stashgifs-page.mjs': script, 'stashgifs/stashgifs-page.css': style };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let stale = false;
  for (const [file, text] of Object.entries(buildPage())) {
    const target = path.join(root, file);
    const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
    if (current === text) continue;
    if (check) {
      console.error(`${file} is out of date: run pnpm run build:page`);
      stale = true;
    } else {
      fs.writeFileSync(target, text);
      console.log(`built ${file}`);
    }
  }
  if (stale) process.exit(1);
}
