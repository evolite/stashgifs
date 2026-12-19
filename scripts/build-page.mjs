import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT_PARTS = ['core', 'select', 'stashnet', 'ml', 'sheet', 'faces', 'saved-filters', 'foryou', 'query', 'drift', 'step-scroll', 'feed', 'playback', 'players', 'post-info', 'post-buttons', 'post', 'desktop-post', 'mobile-post', 'mobile-details', 'sound', 'tour', 'tabs', 'settings', 'search', 'desktop-page', 'mobile-search', 'mobile-settings', 'mobile-page', 'page'];
const STYLE_PARTS = ['tokens', 'layout', 'search-settings', 'post', 'ml', 'faces', 'edit-hover', 'tour', 'mobile', 'theme-fixes', 'lite'];

const read = (name) => fs.readFileSync(path.join(root, 'page', name), 'utf8');

export function whatsNew(markdown) {
  const head = markdown.match(/^## \[(\d+\.\d+\.\d+)\][^\n]*$/m);
  if (!head) return null;
  const rest = markdown.slice(head.index + head[0].length);
  const next = rest.search(/^## \[/m);
  const lines = (next === -1 ? rest : rest.slice(0, next)).split('\n');
  const start = lines.findIndex((line) => line.trim() === '### Highlights');
  const after = start === -1 ? [] : lines.slice(start + 1);
  const end = after.findIndex((line) => line.startsWith('### '));
  const items = (end === -1 ? after : after.slice(0, end)).filter((line) => line.startsWith('- ')).map((line) => line.slice(2).trim());
  return { version: head[1], items };
}

export function buildPage() {
  const notes = whatsNew(fs.readFileSync(path.join(root, 'RELEASE_NOTES.md'), 'utf8'));
  const parts = SCRIPT_PARTS.map((part) => read(part + '.mjs').trimEnd()).join('\n\n');
  const script = `(function () {\n  const WHATS_NEW = ${JSON.stringify(notes)};\n${parts}\n})();\n`;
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
