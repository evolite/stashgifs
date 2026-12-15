import { type FaceHealth, type FaceItem, type FaceMatch, type FaceProblem } from '../api/FaceApi.js';
import type { StashAPI } from '../StashAPI.js';
import { THEME } from '../utils.js';
import { HELP_SVG, VERIFIED_SVG, WARNING_SVG } from '../icons.js';
import { getStashBaseUrl } from './baseUrl.js';
import { setTextWithStashNetLink, stashNetLink, stashNetPageUrl } from './stashNetLink.js';
import { stashNetProblem } from '../vendor/stashnet-client.js';

export { stashNetPageUrl } from './stashNetLink.js';

let enabled = false;
let api: StashAPI | undefined;

export function configureAiSuggestions(stashApi: StashAPI): void {
  api = stashApi;
}

let autoEnabled = false;
let autoBusy = false;
let autoMinScore = 0.4;

let tagSuggestionsEnabled = false;
let hideTagSearch = false;
let hidePerformerSearch = false;

function showAutoMode(): void {
  const root = globalThis.document?.documentElement;
  root?.classList.toggle('ai-auto', enabled && autoEnabled);
  root?.classList.toggle('ai-no-tag-search', aiTagSearchHidden());
  root?.classList.toggle('ai-no-performer-search', aiPerformerSearchHidden());
}

export function setAiSearchMode(value: boolean): void {
  globalThis.document?.documentElement?.classList.toggle('ai-search', value);
}

export function setAiHideSearch(tags: boolean, performers: boolean): void {
  hideTagSearch = tags;
  hidePerformerSearch = performers;
  showAutoMode();
}

export function aiTagSearchHidden(): boolean {
  return tagSuggestionsEnabled && hideTagSearch;
}

export function aiPerformerSearchHidden(): boolean {
  return enabled && hidePerformerSearch;
}

export function setAiAutoSuggestions(value: boolean, thresholdPercent?: number): void {
  autoEnabled = value;
  if (thresholdPercent !== undefined && Number.isFinite(thresholdPercent)) {
    autoMinScore = Math.min(95, Math.max(25, thresholdPercent)) / 100;
  }
  showAutoMode();
}

export function aiAutoSuggestionsActive(): boolean {
  return enabled && autoEnabled;
}

export async function autoSuggest(root: HTMLElement, excludeIds: string[], item?: FaceItem): Promise<Suggestions | undefined> {
  if (!api || autoBusy) return undefined;
  const jpeg = captureFrame(root)?.toDataURL('image/jpeg', 0.85).split(',')[1];
  if (!jpeg) return undefined;
  autoBusy = true;
  try {
    const skip = new Set(excludeIds);
    const quick = await api.identifyPerformers(jpeg, excludeIds);
    if (!quick.faces.some((face) => face.matches.some((m) => !skip.has(m.id)))) return undefined;
    const found = await suggestPerformers(root, excludeIds, item);
    return { ...found, matches: found.matches.filter((m) => m.score >= autoMinScore) };
  } catch (error) {
    console.debug('ML auto check failed', error);
    return undefined;
  } finally {
    autoBusy = false;
  }
}


export function setAiTagSuggestions(value: boolean): void {
  tagSuggestionsEnabled = value;
  showAutoMode();
}

export function aiTagSuggestionsActive(): boolean {
  return tagSuggestionsEnabled;
}

export function setAiSuggestionsEnabled(value: boolean): void {
  enabled = value;
  showAutoMode();
}

export function aiSuggestionsEnabled(): boolean {
  return enabled;
}

const SETUP_GUIDE_URL = 'https://evolite.github.io/stashnet/getting-started/tldr/';
const SLOW_CHECK_MS = 10_000;

function externalLink(label: string, href: string): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = label;
  link.style.cssText = 'color:inherit;text-decoration:underline;';
  return link;
}

export function problemMessage(problem: FaceProblem, mlUrl?: string, version?: string): string {
  switch (problem) {
    case 'plugin_missing':
      return 'The ML features need the StashNet plugin.';
    case 'plugin_disabled':
      return 'StashNet is turned off in Stash.';
    case 'plugin_outdated':
      return version ? `StashNet ${version} is too old for this StashGifs.` : 'This StashNet is too old for this StashGifs.';
    case 'plugin_unavailable':
      return 'Stash can\'t run the StashNet plugin. Reload plugins in Stash (Settings → Plugins).';
    case 'ml_unreachable':
    {
      const where = mlUrl ? ' at ' + mlUrl : '';
      return `Can't reach Immich ML${where}. Is the container running? The address is in StashNet's plugin settings.`;
    }
    case 'gallery_empty':
      return 'No faces learned yet.';
    case 'needs_numpy':
      return 'StashNet couldn\'t install numpy in Stash (it needs internet once).';
    case 'index_empty':
      return 'The search index is empty.';
    case 'faces_model':
      return 'Immich ML can\'t run the face model.';
    case 'search_model':
      return 'Immich ML can\'t run the search model.';
    case 'unreadable':
      return 'StashNet can\'t read a picture from this item.';
    case 'nothing_liked':
      return 'Rate or O-count a few scenes or images first, so StashNet knows what you like.';
    default:
      return stashNetProblem(String(problem)).text;
  }
}

const SITE_LABELS: Record<string, string> = { 'stashdb.org': 'StashDB', 'fansdb.cc': 'FansDB' };

export function siteLabel(site: string): string {
  return SITE_LABELS[site] ?? site;
}

const MAX_EDGE = 1280;

function playingVideo(root: HTMLElement): HTMLVideoElement | undefined {
  return [...root.querySelectorAll('video')].find(v => v.readyState >= 2 && v.videoWidth > 0);
}

export function currentFrameJpeg(root: HTMLElement): string | undefined {
  try {
    const frame = captureFrame(root);
    return frame ? wholeFrame(frame).split(',')[1] : undefined;
  } catch (error) {
    console.debug('Could not read the frame on screen', error);
    return undefined;
  }
}

function captureFrame(root: HTMLElement): HTMLCanvasElement | null {
  const video = playingVideo(root);
  const img = [...root.querySelectorAll('img')]
    .filter(i => i.complete && i.naturalWidth > 0)
    .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight)[0];
  const source = video ?? img;
  if (!source) return null;
  const w = video ? video.videoWidth : img.naturalWidth;
  const h = video ? video.videoHeight : img.naturalHeight;
  const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function cropFace(frame: HTMLCanvasElement, box: number[]): string | undefined {
  if (box.length < 4) return undefined;
  const [x1, y1, x2, y2] = box;
  const side = Math.max(x2 - x1, y2 - y1) * 1.6;
  const left = Math.max(0, (x1 + x2) / 2 - side / 2);
  const top = Math.max(0, (y1 + y2) / 2 - side / 2);
  const w = Math.min(side, frame.width - left);
  const h = Math.min(side * 1.25, frame.height - top);
  if (w <= 0 || h <= 0) return undefined;
  const out = document.createElement('canvas');
  out.width = 240;
  out.height = Math.round(240 * h / w);
  out.getContext('2d')?.drawImage(frame, left, top, w, h, 0, 0, out.width, out.height);
  return out.toDataURL('image/jpeg', 0.9);
}

function wholeFrame(frame: HTMLCanvasElement): string {
  const out = document.createElement('canvas');
  out.width = 320;
  out.height = Math.round(320 * frame.height / frame.width);
  out.getContext('2d')?.drawImage(frame, 0, 0, out.width, out.height);
  return out.toDataURL('image/jpeg', 0.85);
}

export interface FacePicture {
  image: string;
  wholeFrame: boolean;
}

export type FaceView = FacePicture[];

export interface Suggestions {
  matches: FaceMatch[];
  faces: Map<string, FaceView>;
}

export async function suggestPerformers(root: HTMLElement, excludeIds: string[], item?: FaceItem): Promise<Suggestions> {
  if (!api) throw new Error('Not ready yet');
  const frame = captureFrame(root);
  const at = playingVideo(root)?.currentTime;
  if (item && at !== undefined && Number.isFinite(at)) item = { ...item, at };
  const jpeg = frame?.toDataURL('image/jpeg', 0.9).split(',')[1];
  if (!frame || !jpeg) throw new Error('Wait for the media to load, then try again.');
  let result;
  try {
    result = await api.identifyPerformers(jpeg, excludeIds, item);
  } catch (error) {
    console.warn('ML performer suggestions failed', error);
    const health = await api.faceHealth();
    throw new Error(`${problemMessage(health.problem ?? health.faces?.problem ?? 'plugin_unavailable', health.ml_url, health.version)} See ${stashNetPageUrl()}`);
  }
  if (result.problem === 'gallery_empty') throw new Error(`No faces learned yet. Build the face gallery on the StashNet page: ${stashNetPageUrl()}`);
  if (result.problem) throw new Error(problemMessage(result.problem));
  const best = new Map<string, FaceMatch>();
  const faces = new Map<string, FaceView>();
  const skip = new Set(excludeIds);
  const whole: FacePicture = { image: wholeFrame(frame), wholeFrame: true };
  const crops = result.faces.map((found) => {
    const crop = cropFace(frame, found.box ?? []) ?? (found.picture ? `data:image/jpeg;base64,${found.picture}` : undefined);
    return crop ? { image: crop, wholeFrame: false } : undefined;
  });
  const others = crops.filter((c): c is FacePicture => c !== undefined);
  result.faces.forEach((found, i) => {
    const own = crops[i];
    const view = own ? [own, ...others.filter((c) => c !== own), whole] : [whole, ...others];
    for (const m of found.matches) {
      if (skip.has(m.id)) continue;
      if ((best.get(m.id)?.score ?? -1) >= m.score) continue;
      best.set(m.id, m);
      faces.set(m.id, view);
    }
  });
  return {
    matches: [...best.values()].sort((a, b) => b.score - a.score),
    faces,
  };
}

export function suggestionLinks(m: FaceMatch): Array<{ label: string; href: string }> {
  const links = m.local ? [{ label: 'Stash', href: `${getStashBaseUrl()}/performers/${encodeURIComponent(m.id)}` }] : [];
  for (const s of m.stash_ids ?? []) {
    try {
      const site = new URL(s.endpoint);
      links.push({ label: siteLabel(site.hostname), href: `${site.origin}/performers/${encodeURIComponent(s.stash_id)}` });
    } catch {
      continue;
    }
  }
  return links;
}

export function suggestionLabel(m: FaceMatch): { name: string; source: string } {
  const sites = (m.stash_ids ?? []).map(s => siteLabel(new URL(s.endpoint).hostname)).join(' + ');
  const disambiguation = m.disambiguation ? ` (${m.disambiguation})` : '';
  return {
    name: `${m.name}${disambiguation}`,
    source: m.local ? 'In your Stash' : `New${sites ? ` from ${sites}` : ''}`,
  };
}

export function scoreColor(score: number): string {
  const t = Math.min(1, Math.max(0, (score - 0.25) / 0.4));
  return `hsl(${Math.round(t * 120)}, 65%, 42%)`;
}

export async function resolveSuggestion(m: FaceMatch): Promise<{ id: string; name: string }> {
  if (m.local) return m;
  if (!api) throw new Error('Not ready yet');
  return api.findOrCreateStashBoxPerformer(m);
}

function createStatusLineParts(): {
  element: HTMLElement;
  show: (message: string, color: string, actionLabel?: string, onAction?: () => void) => void;
  busy: (message?: string) => void;
  link: (label: string, href: string) => void;
  good: (warned: boolean, onOpen: () => void) => void;
} {
  const element = document.createElement('div');
  element.style.cssText = 'display:flex;align-items:center;gap:12px;min-height:44px;margin:-8px 0 16px;font-size:13px;';
  const text = document.createElement('span');
  const action = document.createElement('button');
  action.type = 'button';
  action.style.cssText = `margin-left:auto;flex-shrink:0;width:160px;min-height:44px;box-sizing:border-box;padding:6px 10px;cursor:pointer;border-radius:${THEME.radius.button};border:1px solid ${THEME.colors.border};background:${THEME.colors.surface};color:${THEME.colors.textPrimary};font-size:16px;`;
  action.classList.add('sg-field-wide');
  action.hidden = true;
  const progress = document.createElement('progress');
  progress.style.cssText = `flex-shrink:0;width:160px;accent-color:${THEME.colors.success};`;
  progress.hidden = true;
  element.append(text, progress, action);
  const show = (message: string, color: string, actionLabel?: string, onAction?: () => void) => {
    setTextWithStashNetLink(text, message);
    text.style.cssText = `color:${color};`;
    action.hidden = !actionLabel;
    action.textContent = actionLabel ?? '';
    action.onclick = onAction ?? null;
    progress.hidden = true;
  };
  const showStatus = (markup: string, label: string, color: string) => {
    show('', color);
    const icon = document.createElement('span');
    icon.innerHTML = markup;
    icon.style.cssText = 'display:inline-flex;justify-content:center;width:18px;';
    icon.setAttribute('role', 'img');
    icon.setAttribute('aria-label', label);
    text.style.cssText += 'display:inline-flex;align-items:center;gap:6px;';
    text.replaceChildren(icon, stashNetLink());
  };
  const busy = (message?: string) => {
    if (message) show(message, THEME.colors.textMuted);
    else showStatus(HELP_SVG, 'Checking', THEME.colors.textMuted);
    progress.setAttribute('aria-label', message ?? 'Checking StashNet');
    progress.hidden = false;
  };
  const link = (label: string, href: string) => { text.append(' ', externalLink(label, href)); };
  const good = (warned: boolean, onOpen: () => void) => {
    showStatus(VERIFIED_SVG, 'All good', THEME.colors.success);
    if (!warned) return;
    const warning = document.createElement('button');
    warning.type = 'button';
    warning.innerHTML = WARNING_SVG;
    warning.title = 'Has warnings: open StashNet';
    warning.setAttribute('aria-label', warning.title);
    warning.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;margin:-12px 0;padding:0;border:0;background:none;cursor:pointer;color:#f0b429;';
    warning.onclick = onOpen;
    text.append(warning);
  };
  return { element, show, busy, link, good };
}

export interface MlFeatures {
  faces: boolean;
  search: boolean;
}

const FEATURE_NAMES = { faces: 'Performer suggestions', search: 'Visual search' } as const;

export function stashNetVerdict(health: FaceHealth, uses: MlFeatures):
  { ok: false; message: string; needsSetup: boolean } | { ok: true; warned: boolean } {
  const features = { faces: health.faces?.problem, search: health.search?.problem };
  const used = (['faces', 'search'] as const).filter((f) => uses[f]);
  const broken = used.filter((f) => features[f]);
  if (broken.length) {
    const why = (f: 'faces' | 'search') => problemMessage(features[f] as FaceProblem, health.ml_url, health.version);
    const same = broken.length === used.length && new Set(broken.map(why)).size === 1;
    const ready = used.filter((f) => !features[f]).map((f) => ` ${FEATURE_NAMES[f]} is ready.`).join('');
    const message = same ? why(broken[0]) : broken.map((f) => `${FEATURE_NAMES[f]}: ${why(f)}`).join(' ') + ready;
    return { ok: false, message, needsSetup: broken.some((f) => features[f] === 'ml_unreachable') };
  }
  const warned = health.checks?.some(({ feature, status }) => status === 'warn' && (!feature || uses[feature])) ?? false;
  return { ok: true, warned };
}

export function createStashNetStatusLine(features: () => MlFeatures): { element: HTMLElement; refresh: () => void } {
  const { element, show, busy, link, good } = createStatusLineParts();
  const muted = THEME.colors.textSecondary;
  let latest = 0;

  const fix = (working: string, step: () => Promise<void> | undefined) => async (): Promise<void> => {
    busy(working);
    try {
      await step();
      await refresh();
    } catch (error) {
      show(`${working.split('…')[0]} failed: ${(error as Error).message}`, THEME.colors.danger, 'Try again', fix(working, step));
    }
  };

  const openPage = () => { window.open(stashNetPageUrl(), '_blank', 'noopener'); };
  const update = fix('Updating StashNet… (after any running Stash tasks)', () => api?.updateStashNet());

  const render = (health: FaceHealth, uses: MlFeatures) => {
    if (health.detail) console.warn('StashNet:', health.detail);
    switch (health.problem) {
      case 'plugin_missing':
        if (health.installable) show(problemMessage(health.problem), muted, 'Install StashNet', fix('Installing StashNet… (after any running Stash tasks)', () => api?.installStashNet()));
        else show(`${problemMessage(health.problem)} Add it in Stash → Settings → Plugins.`, THEME.colors.danger, 'Check again', refresh);
        return;
      case 'plugin_disabled':
        show(problemMessage(health.problem), muted, 'Turn on', fix('Turning on StashNet…', () => api?.enableStashNet()));
        return;
      case 'plugin_outdated':
        show(problemMessage(health.problem, undefined, health.version), muted, 'Update StashNet', update);
        return;
      case 'plugin_unavailable':
        show(problemMessage(health.problem), THEME.colors.danger, 'Open StashNet', openPage);
        return;
    }
    const verdict = stashNetVerdict(health, uses);
    if (verdict.ok) good(verdict.warned, openPage);
    else {
      show(verdict.message, THEME.colors.danger, 'Open StashNet', openPage);
      if (verdict.needsSetup) link('Setup guide', SETUP_GUIDE_URL);
    }
  };

  async function refresh(): Promise<void> {
    const run = ++latest;
    const uses = features();
    element.style.display = 'flex';
    if (!uses.faces && !uses.search) {
      show('The ML features need the StashNet plugin and Immich ML.', muted);
      link('Setup guide', SETUP_GUIDE_URL);
      return;
    }
    if (!api) {
      show('Not connected to Stash yet.', THEME.colors.textMuted, 'Check again', refresh);
      return;
    }
    busy();
    const slow = setTimeout(() => {
      if (run === latest) busy('Still checking. The first time, Immich ML downloads its models, which takes minutes.');
    }, SLOW_CHECK_MS);
    try {
      const health = await api.faceHealth(true);
      if (run === latest) render(health, uses);
    } catch (error) {
      if (run === latest) render({ problem: 'plugin_unavailable', detail: (error as Error).message }, uses);
    } finally {
      clearTimeout(slow);
    }
  }

  return { element, refresh: () => { void refresh(); } };
}
