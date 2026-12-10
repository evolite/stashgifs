import type { FaceHealth } from '../api/FaceApi.js';
import type { StashAPI } from '../StashAPI.js';
import { THEME } from '../utils.js';
import { problemMessage } from './aiSuggestions.js';

let api: StashAPI | undefined;

export function configureAiSearch(stashApi: StashAPI): void {
  api = stashApi;
}

const POLL_MS = 5000;
const POLL_LIMIT = 720;

export function createAiSearchStatusLine(isEnabled: () => boolean): { element: HTMLElement; refresh: () => void } {
  const element = document.createElement('div');
  element.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:-8px 0 16px;font-size:13px;';
  const text = document.createElement('span');
  const action = document.createElement('button');
  action.type = 'button';
  action.style.cssText = `padding:4px 10px;font-size:13px;cursor:pointer;background:transparent;border-radius:${THEME.radius.button};border:1px solid ${THEME.colors.accentPrimary};color:${THEME.colors.textPrimary};`;
  action.hidden = true;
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
    const muted = THEME.colors.textSecondary;
    const index = health.search;
    lastBuiltAt = index?.built_at;
    switch (health.problem) {
      case null:
      case 'gallery_empty':
        break;
      case 'plugin_outdated':
        show(problemMessage(health.problem, health.ml_url, health.version), muted, 'Update StashNet', fix('Updating StashNet…', () => api?.updateStashNet()));
        return;
      case 'plugin_disabled':
        show(problemMessage(health.problem), muted, 'Turn on', fix('Turning on StashNet…', () => api?.enableStashNet()));
        return;
      case 'plugin_missing':
        if (health.installable) {
          show(problemMessage(health.problem), muted, 'Install StashNet', fix('Installing StashNet…', () => api?.installStashNet()));
          return;
        }
        show(`${problemMessage(health.problem)} Add it in Stash → Settings → Plugins.`, THEME.colors.danger, 'Check again', refresh);
        return;
      default:
        show(problemMessage(health.problem, health.ml_url, health.version), THEME.colors.danger, 'Check again', refresh);
        return;
    }
    if (!index) {
      show('This StashNet has no visual search yet.', muted, 'Update StashNet', fix('Updating StashNet…', () => api?.updateStashNet()));
      return;
    }
    if (!index.items) {
      show('Nothing indexed yet.', muted, 'Build search index', build);
      return;
    }
    const parts = [['markers', index.marker], ['images', index.image], ['scenes', index.scene]]
      .filter(([, n]) => Number(n) > 0)
      .map(([label, n]) => `${Number(n).toLocaleString()} ${label}`);
    show(`Ready · ${parts.join(' · ')}`, THEME.colors.success, 'Update index', build);
  };

  const fix = (working: string, step: () => Promise<void> | undefined) => async (): Promise<void> => {
    show(working, THEME.colors.textMuted);
    try {
      await step();
      await refresh();
    } catch (error) {
      show(`${working.split('…')[0]} failed: ${(error as Error).message}`, THEME.colors.danger, 'Try again', fix(working, step));
    }
  };

  const poll = (since: number | null | undefined, remaining: number) => {
    pollTimer = setTimeout(async () => {
      if (!element.isConnected || !api) return;
      const health = await api.faceHealth();
      if (health.search?.built_at === since && !health.problem && remaining > 0) poll(since, remaining - 1);
      else render(health);
    }, POLL_MS);
  };

  async function build(): Promise<void> {
    if (!api) return;
    show('Indexing in Stash… the first time takes a while (progress in Settings → Tasks)', THEME.colors.textSecondary);
    try {
      await api.buildSearchIndex();
      poll(lastBuiltAt, POLL_LIMIT);
    } catch (error) {
      show(`Couldn't start indexing: ${(error as Error).message}`, THEME.colors.danger, 'Try again', build);
    }
  }

  async function refresh(): Promise<void> {
    clearTimeout(pollTimer);
    if (!isEnabled()) {
      element.style.display = 'none';
      return;
    }
    element.style.display = 'flex';
    if (!api) {
      show('Not connected to Stash yet.', THEME.colors.textMuted, 'Check again', refresh);
      return;
    }
    show('Checking…', THEME.colors.textMuted);
    try {
      render(await api.faceHealth());
    } catch (error) {
      show(`StashNet didn't answer: ${(error as Error).message}`, THEME.colors.danger, 'Check again', refresh);
    }
  }

  return { element, refresh: () => { void refresh(); } };
}
