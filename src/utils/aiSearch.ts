import { stashNetCan, type FaceHealth } from '../api/FaceApi.js';
import type { StashAPI } from '../StashAPI.js';
import { THEME } from '../utils.js';
import { createStatusLineParts, isStashNetProblem } from './aiSuggestions.js';

let api: StashAPI | undefined;

export function configureAiSearch(stashApi: StashAPI): void {
  api = stashApi;
}

const POLL_MS = 5000;
const POLL_LIMIT = 720;

export function createAiSearchStatusLine(isEnabled: () => boolean): { element: HTMLElement; refresh: () => void } {
  const { element, show } = createStatusLineParts();
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let lastBuiltAt: number | null | undefined;

  const render = (health: FaceHealth) => {
    const muted = THEME.colors.textSecondary;
    const index = health.search;
    lastBuiltAt = index?.built_at;
    if (isStashNetProblem(health.problem)) {
      element.style.display = 'none';
      return;
    }
    element.style.display = 'flex';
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
    if (!stashNetCan(health, 'similar.image')) {
      show(`Ready · ${parts.join(' · ')} · update StashNet to suggest tags from the frame on screen`, THEME.colors.success,
        'Update StashNet', fix('Updating StashNet…', () => api?.updateStashNet()));
      return;
    }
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
      if (health.search?.built_at === since && !isStashNetProblem(health.problem) && remaining > 0) poll(since, remaining - 1);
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
    element.style.display = 'none';
    if (!isEnabled() || !api) return;
    try {
      render(await api.faceHealth());
    } catch {
      element.style.display = 'none';
    }
  }

  return { element, refresh: () => { void refresh(); } };
}
