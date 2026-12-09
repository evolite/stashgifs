import type { FaceHealth, FaceItem, FaceMatch, FaceProblem } from '../api/FaceApi.js';
import type { StashAPI } from '../StashAPI.js';
import { THEME } from '../utils.js';

let enabled = false;
let api: StashAPI | undefined;

export function configureAiSuggestions(stashApi: StashAPI): void {
  api = stashApi;
}

export function setAiSuggestionsEnabled(value: boolean): void {
  enabled = value;
}

export function aiSuggestionsEnabled(): boolean {
  return enabled;
}

function problemMessage(problem: FaceProblem, mlUrl?: string): string {
  switch (problem) {
    case 'plugin_unavailable':
      return 'Install the StashNet plugin in Stash (Settings → Plugins), then reload plugins.';
    case 'ml_unreachable':
    {
      const where = mlUrl ? ' at ' + mlUrl : '';
      return `Can't reach Immich ML${where}. Is the container running? The address is in StashNet's plugin settings.`;
    }
    case 'gallery_empty':
      return 'No faces learned yet.';
    case 'needs_numpy':
      return 'Couldn\'t install numpy in Stash for the StashDB/FansDB faces (needs internet once).';
  }
}

const SITE_LABELS: Record<string, string> = { 'stashdb.org': 'StashDB', 'fansdb.cc': 'FansDB' };

export function siteLabel(site: string): string {
  return SITE_LABELS[site] ?? site;
}

const MAX_EDGE = 1280;

function captureFrame(root: HTMLElement): string | null {
  const video = [...root.querySelectorAll('video')].find(v => v.readyState >= 2 && v.videoWidth > 0);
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
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1] ?? null;
}

export async function suggestPerformers(root: HTMLElement, excludeIds: string[], item?: FaceItem): Promise<FaceMatch[]> {
  if (!api) throw new Error('Not ready yet');
  const frame = captureFrame(root);
  if (!frame) throw new Error('Wait for the media to load, then try again.');
  let result;
  try {
    result = await api.identifyPerformers(frame, excludeIds, item);
  } catch (error) {
    console.warn('AI performer suggestions failed', error);
    throw new Error(problemMessage('plugin_unavailable'));
  }
  if (result.problem === 'gallery_empty') throw new Error('No faces learned yet. Build the face gallery in StashGifs settings.');
  if (result.problem) throw new Error(problemMessage(result.problem));
  const best = new Map<string, FaceMatch>();
  for (const face of result.faces) {
    for (const m of face.matches) {
      if ((best.get(m.id)?.score ?? -1) < m.score) best.set(m.id, m);
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score);
}

export function suggestionLabel(m: FaceMatch): string {
  const sites = (m.stash_ids ?? []).map(s => siteLabel(new URL(s.endpoint).hostname)).join(' + ');
  const external = m.local ? '' : ` · new from ${sites || 'StashDB'}`;
  const disambiguation = m.disambiguation ? ` (${m.disambiguation})` : '';
  return `${m.name}${disambiguation} · ${Math.round(m.score * 100)}%${external}`;
}

export async function resolveSuggestion(m: FaceMatch): Promise<{ id: string; name: string }> {
  if (m.local) return m;
  if (!api) throw new Error('Not ready yet');
  return api.findOrCreateStashBoxPerformer(m);
}

const BUILD_POLL_MS = 5000;
const BUILD_POLL_LIMIT = 720;

export function createAiStatusLine(isEnabled: () => boolean): { element: HTMLElement; refresh: () => void } {
  const element = document.createElement('div');
  element.style.display = 'flex';
  element.style.alignItems = 'center';
  element.style.gap = '8px';
  element.style.flexWrap = 'wrap';
  element.style.margin = '-8px 0 16px';
  element.style.fontSize = '13px';
  const text = document.createElement('span');
  const action = document.createElement('button');
  action.type = 'button';
  action.style.padding = '4px 10px';
  action.style.fontSize = '13px';
  action.style.cursor = 'pointer';
  action.style.borderRadius = THEME.radius.button;
  action.style.border = `1px solid ${THEME.colors.accentPrimary}`;
  action.style.background = 'transparent';
  action.style.color = THEME.colors.textPrimary;
  element.append(text, action);
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let lastBuiltAt: number | null | undefined;

  const show = (message: string, color: string, actionLabel?: string, onAction?: () => void) => {
    text.textContent = message;
    text.style.color = color;
    action.hidden = !actionLabel;
    action.textContent = actionLabel ?? '';
    action.onclick = onAction ?? null;
  };

  const render = (health: FaceHealth) => {
    lastBuiltAt = health.built_at;
    if (!health.problem) {
      const everyone = health.people && health.people > (health.performers ?? 0) ? ` · ${health.people.toLocaleString()} people in all` : '';
      show(`Ready · ${health.performers} yours · ${health.faces ?? health.performers} faces${everyone}`, THEME.colors.success, 'Rebuild', build);
      return;
    }
    if (health.detail) console.warn('AI performer suggestions:', health.detail);
    const message = problemMessage(health.problem, health.ml_url);
    if (health.problem === 'gallery_empty') show(message, THEME.colors.textSecondary, 'Build face gallery', build);
    else show(message, THEME.colors.danger, 'Check again', refresh);
  };

  const poll = (since: number | null | undefined, remaining: number) => {
    pollTimer = setTimeout(async () => {
      if (!element.isConnected || !api) return;
      const health = await api.faceHealth();
      const finished = health.built_at !== since || health.problem === 'ml_unreachable' || health.problem === 'plugin_unavailable';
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
      render({ problem: 'plugin_unavailable', detail: (error as Error).message });
    }
  }

  async function refresh(): Promise<void> {
    clearTimeout(pollTimer);
    if (!isEnabled()) {
      element.hidden = true;
      return;
    }
    element.hidden = false;
    if (!api) return;
    show('Checking…', THEME.colors.textMuted);
    render(await api.faceHealth());
  }

  return { element, refresh: () => { void refresh(); } };
}
