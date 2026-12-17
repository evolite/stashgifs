import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT_PARTS = ['core', 'select', 'stashnet', 'ml', 'sheet', 'faces', 'saved-filters', 'foryou', 'query', 'drift', 'feed', 'playback', 'post-info', 'post-buttons', 'post', 'sound', 'tour', 'tabs', 'settings', 'page'];
const STYLE_PARTS = ['tokens', 'layout', 'search-settings', 'post', 'ml', 'faces', 'edit-hover', 'tour', 'theme-fixes', 'lite'];

const read = (name) => fs.readFileSync(path.join(root, 'page', name), 'utf8');

export function whatsNew(markdown) {
  const head = markdown.match(/^## \[(\d+\.\d+\.\d+)\][^\n]*$/m);
  if (!head) return null;
  const rest = markdown.slice(head.index + head[0].length);
  const section = rest.slice(0, rest.search(/^## \[/m) === -1 ? undefined : rest.search(/^## \[/m));
  const highlights = section.match(/^### Highlights\s*\n([\s\S]*?)(?=^### |(?![\s\S]))/m);
  const items = (highlights?.[1] ?? '').split('\n').filter((line) => line.startsWith('- ')).map((line) => line.slice(2).trim());
  return { version: head[1], items };
}

export function buildPage() {
  const notes = whatsNew(fs.readFileSync(path.join(root, 'RELEASE_NOTES.md'), 'utf8'));
  const script = `(function () {\n  const WHATS_NEW = ${JSON.stringify(notes)};\n${SCRIPT_PARTS.map((part) => read(`${part}.mjs`).replace(/\n+$/, '')).join('\n\n')}\n})();\n`;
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
