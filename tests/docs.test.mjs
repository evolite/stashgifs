import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './repo.mjs';

const read = (file) => fs.readFileSync(new URL(file, root), 'utf8');

const anything = () => new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => '' : key === Symbol.iterator ? undefined : anything()),
  apply: () => anything(),
  construct: () => anything(),
});
const React = new Proxy({
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat(Infinity) }),
  useState: (value) => [typeof value === 'function' ? value() : value, () => {}],
}, { get: (target, key) => target[key] ?? anything() });

function loadPage() {
  const end = '})();';
  const source = read('stashgifs/stashgifs-page.mjs').trimEnd();
  assert.ok(source.endsWith(end), 'the built page ends with its wrapper');
  const open = `${source.slice(0, -end.length)}return { settingsSections, SHORTCUT_KEYS, ratingKeys };\n})();`;
  const api = new Proxy({ React }, { get: (target, key) => target[key] ?? anything() });
  const storage = { getItem: () => null, setItem() {}, removeItem() {} };
  return new Function('window', 'document', 'localStorage', 'sessionStorage', 'navigator', `return ${open}`)(
    new Proxy({ PluginApi: api }, { get: (target, key) => target[key] ?? anything() }), anything(), storage, storage, anything());
}

const page = loadPage();

const plain = (text) => String(text).replace(/ \([^)]*\)$/, '').replace(/%$/, '').trim().toLowerCase();
const textOf = (node) => node.children.join('');

function controlOf(item) {
  if (item.kind === 'switch') return { value: item.fallback ? 'On' : 'Off', names: [] };
  const none = { value: '', names: [] };
  const find = (node) => {
    if (!node?.props) return none;
    const { type, props } = node;
    if (props.noSelectionString) return { value: props.noSelectionString, names: [] };
    if (props.as === 'select') {
      const options = node.children.filter(Boolean);
      return {
        value: textOf(options.find((option) => option.props.value === props.value)),
        names: options.map((option) => textOf(option).replace(/^Up to (?=\d)/, '')),
      };
    }
    if ('value' in props) return { value: props.value === '' ? 'Empty' : props.value, names: 'min' in props ? [`${props.min}–${props.max}`] : [] };
    return typeof type === 'function' && 'settings' in props ? find(type(props)) : node.children.map(find).find((found) => found !== none) ?? none;
  };
  return find(item.render());
}

function pageSettings() {
  const sections = page.settingsSections({
    settings: {}, onSave() {}, hd: true, onHd() {}, lite: 'auto', onLite() {}, uiScale: 100, onUiScale() {}, stashNet: null, rating: {}, prefs: {},
  });
  return sections.filter(([name]) => name !== 'Shortcuts').flatMap(([section, groups]) => groups.flatMap(([, items]) => items.flatMap((item) => (
    item.kind === 'chips'
      ? item.items.filter(Array.isArray).map(([, label, fallback]) => ({ section, label, sub: false, ml: false, value: fallback ? 'On' : 'Off', names: [] }))
      : [{ section, label: item.label, sub: Boolean(item.sub), ml: Boolean(item.ml), ...controlOf(item) }]))));
}

function tableRows(markdown, firstHeader) {
  const rows = [];
  let section = '';
  let inTable = false;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('## ')) section = line.slice(3).trim();
    if (!line.startsWith('|')) { inTable = false; continue; }
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells[0] === firstHeader) inTable = true;
    else if (inTable && !/^-+$/.test(cells[0])) rows.push({ section, cells });
  }
  return rows;
}

function docSettings() {
  return tableRows(read('docs/settings.md'), 'Setting').map(({ section, cells: [name, text, value] }) => ({
    section, sub: name.startsWith('— '), ml: name.endsWith(' (StashNet)'), label: name.replace(/^— /, '').replace(/ \(StashNet\)$/, ''), text, value,
  }));
}

const rowName = ({ section, sub, ml, label }) => `${section} > ${sub ? '— ' : ''}${label}${ml ? ' (StashNet)' : ''}`;
const missing = (from, other) => from.filter((name) => !other.includes(name));

describe('docs keep up with the page', () => {
  const inPage = pageSettings();
  const inDocs = docSettings();
  const pairs = inPage.map((setting) => [setting, inDocs.find((row) => rowName(row) === rowName(setting))]).filter(([, row]) => row);

  it('docs/settings.md lists every setting, in its tab, and no others', () => {
    assert.ok(inPage.length > 30, `the page's settings are found (${inPage.length})`);
    const [names, documented] = [inPage.map(rowName), inDocs.map(rowName)];
    assert.deepEqual(missing(names, documented), [], 'settings missing from docs/settings.md');
    assert.deepEqual(missing(documented, names), [], 'settings in docs/settings.md that the page does not have');
  });

  it('docs/settings.md gives each setting its real default', () => {
    const wrong = pairs.filter(([setting, row]) => plain(setting.value) !== plain(row.value))
      .map(([setting, row]) => `${rowName(setting)}: the page has "${setting.value}", the docs "${row.value}"`);
    assert.deepEqual(wrong, []);
  });

  it('docs/settings.md names every choice and range', () => {
    const wrong = pairs.flatMap(([setting, row]) => setting.names.filter((name) => !row.text.toLowerCase().includes(name.toLowerCase()))
      .map((name) => `${rowName(setting)}: "${name}"`));
    assert.deepEqual(wrong, []);
  });

  it('docs/using/shortcuts.md lists the shortcuts the settings show, and no others', () => {
    const rating = [{ decimal: false, wholeStars: true }, { decimal: true }].flatMap(page.ratingKeys);
    const special = { rating, o: [['O', 'Add to o-count']] };
    const shown = page.SHORTCUT_KEYS.flatMap(([group, keys]) => keys.flatMap((key) => special[key] ?? [key]).map(([keys_, label]) => ({ name: `${group} > ${keys_}`, label })));
    const documented = tableRows(read('docs/using/shortcuts.md'), 'Key')
      .map(({ section, cells: [key, action] }) => ({ name: `${section} > ${key.replace(/<\/?kbd>/g, '')}`, action }));
    const names = (list) => list.map(({ name }) => name);
    assert.deepEqual(missing(names(shown), names(documented)), [], 'shortcuts missing from docs/using/shortcuts.md');
    assert.deepEqual(missing(names(documented), names(shown)), [], 'shortcuts in docs/using/shortcuts.md that the page does not have');
    const wrong = shown.filter(({ name, label }) => !documented.find((row) => row.name === name).action.startsWith(label));
    assert.deepEqual(wrong, [], 'the docs describe these differently');
  });

  it('links to the docs site reach a page and heading that exist', () => {
    const files = ['README.md', 'stashgifs/stashgifs.yml', ...fs.readdirSync(new URL('page/', root)).map((file) => `page/${file}`)];
    const links = files.flatMap((file) => [...read(file).matchAll(/https:\/\/evolite\.github\.io\/stashgifs\/([^\s"'`)<>]*)/g)].map(([, link]) => [file, link]));
    assert.ok(links.length > 0);
    const slug = (heading) => heading.toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').trim().replace(/[ -]+/g, '-');
    const broken = links.filter(([, link]) => {
      const [path, anchor] = link.split('#');
      const name = path.replace(/\/$/, '');
      const doc = (name ? [`docs/${name}.md`, `docs/${name}/index.md`] : ['docs/index.md']).find((file) => fs.existsSync(new URL(file, root)));
      return !doc || (anchor && ![...read(doc).matchAll(/^#+ (.+)$/gm)].some(([, heading]) => slug(heading) === anchor));
    }).map(([file, link]) => `${file}: ${link}`);
    assert.deepEqual(broken, []);
  });
});
