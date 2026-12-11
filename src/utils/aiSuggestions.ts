import type { FaceHealth, FaceItem, FaceMatch, FaceProblem } from '../api/FaceApi.js';
import type { StashAPI } from '../StashAPI.js';
import { THEME } from '../utils.js';
import { getStashBaseUrl } from './baseUrl.js';

let enabled = false;
let api: StashAPI | undefined;

export function configureAiSuggestions(stashApi: StashAPI): void {
  api = stashApi;
}

let autoEnabled = false;
let autoBusy = false;
let autoMinScore = 0.4;

function showAutoMode(): void {
  globalThis.document?.documentElement?.classList.toggle('ai-auto', enabled && autoEnabled);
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

export async function quickMatch(root: HTMLElement, excludeIds: string[]): Promise<FaceMatch | undefined> {
  if (!api || autoBusy) return undefined;
  const jpeg = captureFrame(root)?.toDataURL('image/jpeg', 0.85).split(',')[1];
  if (!jpeg) return undefined;
  autoBusy = true;
  try {
    const result = await api.identifyPerformers(jpeg, excludeIds);
    const skip = new Set(excludeIds);
    return result.faces
      .flatMap((face) => face.matches)
      .filter((m) => m.score >= autoMinScore && !skip.has(m.id))
      .sort((a, b) => b.score - a.score)[0];
  } catch (error) {
    console.debug('AI auto check failed', error);
    return undefined;
  } finally {
    autoBusy = false;
  }
}

export function setAiSuggestionsEnabled(value: boolean): void {
  enabled = value;
  showAutoMode();
}

export function aiSuggestionsEnabled(): boolean {
  return enabled;
}

export function problemMessage(problem: FaceProblem, mlUrl?: string, version?: string): string {
  switch (problem) {
    case 'plugin_missing':
      return 'The AI features need the StashNet plugin.';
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
      return 'Build the search index first (Settings → AI → Update index).';
    case 'nothing_liked':
      return 'Rate or O-count a few scenes or images first, so StashNet knows what you like.';
    default:
      return `StashNet reports: ${String(problem)}.`;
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
    console.warn('AI performer suggestions failed', error);
    const health = await api.faceHealth();
    throw new Error(`${problemMessage(health.problem ?? 'plugin_unavailable', health.ml_url, health.version)} Fix it in StashGifs settings.`);
  }
  if (result.problem === 'gallery_empty') throw new Error('No faces learned yet. Build the face gallery in StashGifs settings.');
  if (result.problem) throw new Error(problemMessage(result.problem));
  const best = new Map<string, FaceMatch>();
  const faces = new Map<string, FaceView>();
  const skip = new Set(excludeIds);
  const whole: FacePicture = { image: wholeFrame(frame), wholeFrame: true };
  const crops = result.faces.map((found) => {
    const crop = cropFace(frame, found.box ?? []);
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

export function withAutoMatch(found: Suggestions, auto?: FaceMatch): Suggestions {
  if (!auto) return found;
  const others = found.matches.filter((m) => m.id !== auto.id);
  const own = found.matches.find((m) => m.id === auto.id);
  const best = own && own.score >= auto.score ? own : { ...auto, ...own, score: auto.score };
  return { ...found, matches: [best, ...others].sort((a, b) => b.score - a.score) };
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

const BUILD_POLL_MS = 5000;
const BUILD_POLL_LIMIT = 720;

export function createStatusLineParts(): {
  element: HTMLElement;
  show: (message: string, color: string, actionLabel?: string, onAction?: () => void) => void;
} {
  const element = document.createElement('div');
  element.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;margin:-8px 0 16px;font-size:13px;';
  const text = document.createElement('span');
  const action = document.createElement('button');
  action.type = 'button';
  action.style.cssText = `flex-shrink:0;width:160px;min-height:44px;box-sizing:border-box;padding:6px 10px;cursor:pointer;border-radius:${THEME.radius.button};border:1px solid ${THEME.colors.border};background:${THEME.colors.surface};color:${THEME.colors.textPrimary};font-size:16px;`;
  action.classList.add('sg-field-wide');
  action.hidden = true;
  element.append(text, action);
  const show = (message: string, color: string, actionLabel?: string, onAction?: () => void) => {
    text.textContent = message;
    text.style.color = color;
    action.hidden = !actionLabel;
    action.textContent = actionLabel ?? '';
    action.onclick = onAction ?? null;
  };
  return { element, show };
}

export function isStashNetProblem(problem: FaceProblem | null | undefined): boolean {
  return problem != null && problem !== 'gallery_empty' && problem !== 'index_empty' && problem !== 'nothing_liked';
}

export function createStashNetStatusLine(isNeeded: () => boolean, onFixed: () => void): { element: HTMLElement; refresh: () => void } {
  const { element, show } = createStatusLineParts();
  const muted = THEME.colors.textSecondary;

  const fix = (working: string, step: () => Promise<void> | undefined) => async (): Promise<void> => {
    show(working, THEME.colors.textMuted);
    try {
      await step();
      await refresh();
      onFixed();
    } catch (error) {
      show(`${working.split('…')[0]} failed: ${(error as Error).message}`, THEME.colors.danger, 'Try again', fix(working, step));
    }
  };

  const render = (health: FaceHealth | null | undefined) => {
    if (health && typeof health === 'object' && !isStashNetProblem(health.problem)) {
      element.style.display = 'none';
      return;
    }
    element.style.display = 'flex';
    if (!health || typeof health !== 'object' || !health.problem) {
      show('StashNet sent no answer.', THEME.colors.danger, 'Check again', refresh);
      return;
    }
    if (health.detail) console.warn('StashNet:', health.detail);
    const message = problemMessage(health.problem, health.ml_url, health.version);
    switch (health.problem) {
      case 'plugin_missing':
        if (health.installable) show(message, muted, 'Install StashNet', fix('Installing StashNet… (after any running Stash tasks)', () => api?.installStashNet()));
        else show(`${message} Add it in Stash → Settings → Plugins.`, THEME.colors.danger, 'Check again', refresh);
        return;
      case 'plugin_disabled':
        show(message, muted, 'Turn on', fix('Turning on StashNet…', () => api?.enableStashNet()));
        return;
      case 'plugin_outdated':
        show(message, muted, 'Update StashNet', fix('Updating StashNet… (after any running Stash tasks)', () => api?.updateStashNet()));
        return;
      default:
        show(message, THEME.colors.danger, 'Check again', refresh);
    }
  };

  async function refresh(): Promise<void> {
    if (!isNeeded()) {
      element.style.display = 'none';
      return;
    }
    if (!api) {
      element.style.display = 'flex';
      show('Not connected to Stash yet.', THEME.colors.textMuted, 'Check again', refresh);
      return;
    }
    try {
      render(await api.faceHealth());
    } catch (error) {
      render({ problem: 'plugin_unavailable', detail: (error as Error).message });
    }
  }

  return { element, refresh: () => { void refresh(); } };
}

export function createAiStatusLine(isEnabled: () => boolean): { element: HTMLElement; refresh: () => void } {
  const { element, show } = createStatusLineParts();
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let lastBuiltAt: number | null | undefined;

  const render = (health: FaceHealth | null | undefined) => {
    if (!health || typeof health !== 'object' || isStashNetProblem(health.problem)) {
      element.style.display = 'none';
      return;
    }
    element.style.display = 'flex';
    lastBuiltAt = health.built_at;
    if (health.problem === 'gallery_empty') {
      show(problemMessage('gallery_empty'), THEME.colors.textSecondary, 'Build face gallery', build);
      return;
    }
    const everyone = health.people && health.people > (health.performers ?? 0) ? ` · ${health.people.toLocaleString()} people in all` : '';
    show(`Ready · ${health.performers} yours · ${health.faces ?? health.performers} faces${everyone}`, THEME.colors.success, 'Update gallery', build);
  };

  const poll = (since: number | null | undefined, remaining: number) => {
    pollTimer = setTimeout(async () => {
      if (!element.isConnected || !api) return;
      const health = await api.faceHealth();
      const finished = health.built_at !== since || isStashNetProblem(health.problem);
      if (!finished && remaining > 0) poll(since, remaining - 1);
      else render(health);
    }, BUILD_POLL_MS);
  };

  async function build(): Promise<void> {
    if (!api) return;
    show('Learning faces in Stash… (progress in Settings → Tasks)', THEME.colors.textSecondary);
    try {
      await api.buildFaceGallery();
      poll(lastBuiltAt, BUILD_POLL_LIMIT);
    } catch (error) {
      show(`Couldn't start: ${(error as Error).message}`, THEME.colors.danger, 'Try again', build);
    }
  }

  async function refresh(): Promise<void> {
    clearTimeout(pollTimer);
    element.style.display = 'none';
    if (!isEnabled() || !api) return;
    try {
      render(await api.faceHealth());
    } catch {
      render(undefined);
    }
  }

  return { element, refresh: () => { void refresh(); } };
}
