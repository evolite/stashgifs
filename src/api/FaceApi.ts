import * as mutations from '../graphql/mutations.js';
import * as queries from '../graphql/queries.js';
import type { ApiIO } from './ApiIO.js';
import { VERSION } from '../version.js';

export type FaceProblem =
  | 'plugin_missing'
  | 'plugin_disabled'
  | 'plugin_outdated'
  | 'plugin_unavailable'
  | 'ml_unreachable'
  | 'gallery_empty'
  | 'needs_numpy'
  | 'index_empty'
  | 'nothing_liked'
  | 'faces_model'
  | 'search_model'
  | 'unreadable';

export interface FaceMatch {
  id: string;
  name: string;
  score: number;
  local: boolean;
  stash_ids?: Array<{ endpoint: string; stash_id: string }>;
  disambiguation?: string;
  image_url?: string;
}

export interface FaceHealth {
  problem?: FaceProblem | null;
  api?: number;
  ml_url?: string;
  version?: string;
  capabilities?: string[];
  installable?: boolean;
  detail?: string;
  faces?: { problem: FaceProblem | null };
  search?: { problem: FaceProblem | null };
  checks?: HealthCheck[];
}

export interface HealthCheck {
  id: string;
  feature: 'faces' | 'search' | null;
  status: 'ok' | 'warn' | 'info' | 'unknown';
}

export type SearchType = 'marker' | 'image' | 'scene';

export interface SearchHit {
  type: SearchType;
  id: string;
  score: number;
  at?: number;
}

export interface SearchResult {
  problem: FaceProblem | null;
  results: SearchHit[];
  total?: number;
}


export interface SuggestedTag {
  id: string;
  name: string;
  share: number;
}

export interface TagSuggestions {
  problem: FaceProblem | null;
  tags: SuggestedTag[];
}

export function stashNetCan(health: Pick<FaceHealth, 'capabilities'> | undefined, name: string): boolean {
  return health?.capabilities?.includes(name) ?? false;
}

type NamedTag = { id: string; name: string };

export interface FaceItem {
  type: 'scene' | 'image';
  id: string;
  start?: number;
  end?: number;
  at?: number;
}

export interface IdentifyResult {
  problem: FaceProblem | null;
  faces: Array<{ box: number[]; picture?: string; matches: FaceMatch[] }>;
}

const PLUGIN_ID = 'stashnet';
const STASHGIFS_ID = 'stashgifs';
export const MIN_STASHNET = '0.15.0';
export const MIN_STASHNET_API = 2;
const JOB_POLL_MS = 2000;
const OPERATION_TIMEOUT_MS = 600_000;
const JOB_TIMEOUT_MS = 3_600_000;
const SUGGEST_LOOKALIKES = 25;
const SUGGEST_SPREAD = 0.02;

export function versionAtLeast(version: string | undefined, minimum: string): boolean {
  const parts = (v: string) => v.split(/[.-]/).slice(0, 3).map(n => Number.parseInt(n, 10) || 0);
  if (!version) return false;
  const [a, b] = [parts(version), parts(minimum)];
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return true;
}

export class FaceApi {
  private readonly pictures = new Map<string, Promise<string[]>>();
  private known?: Promise<FaceHealth>;

  constructor(private readonly io: ApiIO) {}

  private async runOperation<T>(args: Record<string, unknown>): Promise<T> {
    const result = await this.io.gql.mutate<{ runPluginOperation: T }>({
      mutation: mutations.RUN_PLUGIN_OPERATION,
      variables: { plugin_id: PLUGIN_ID, args },
      timeout: OPERATION_TIMEOUT_MS,
    });
    if (result.errors?.length) throw new Error(result.errors[0].message);
    const output = result.data?.runPluginOperation;
    if (!output) throw new Error('No response from the StashNet plugin');
    return output;
  }

  private async query<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    const result = await this.io.gql.query<T>({ query, variables });
    if (result.errors?.length || !result.data) throw new Error(result.errors?.[0]?.message ?? 'No response from Stash');
    return result.data;
  }

  private async mutate<T>(mutation: string, variables?: Record<string, unknown>): Promise<T> {
    const result = await this.io.gql.mutate<T>({ mutation, variables });
    if (result.errors?.length || !result.data) throw new Error(result.errors?.[0]?.message ?? 'No response from Stash');
    return result.data;
  }

  async stashNetSource(): Promise<string | undefined> {
    const installed = await this.query<{ installedPackages: Array<{ package_id: string; sourceURL: string }> }>(queries.INSTALLED_PLUGIN_PACKAGES);
    const source = installed.installedPackages.find(p => p.package_id === STASHGIFS_ID)?.sourceURL;
    if (!source) return undefined;
    const available = await this.query<{ availablePackages: Array<{ package_id: string }> }>(queries.AVAILABLE_PLUGIN_PACKAGES, { source });
    return available.availablePackages.some(p => p.package_id === PLUGIN_ID) ? source : undefined;
  }

  private async stashNetPlugin(): Promise<{ id: string; enabled: boolean; version?: string } | undefined> {
    const { plugins } = await this.query<{ plugins: Array<{ id: string; enabled: boolean; version?: string }> }>(queries.PLUGINS);
    return plugins.find(p => p.id === PLUGIN_ID);
  }

  async faceHealth(checks = false): Promise<FaceHealth> {
    let plugin: Awaited<ReturnType<FaceApi['stashNetPlugin']>>;
    try {
      plugin = await this.stashNetPlugin();
      if (!plugin) {
        const installable = await this.stashNetSource().then(Boolean, () => false);
        return { problem: 'plugin_missing', installable };
      }
      if (!plugin.enabled) return { problem: 'plugin_disabled' };
      if (!versionAtLeast(plugin.version, MIN_STASHNET)) return { problem: 'plugin_outdated', version: plugin.version };
    } catch (error) {
      return { problem: 'plugin_unavailable', detail: (error as Error).message };
    }
    try {
      const health = await this.runOperation<FaceHealth>({ mode: 'health', ...(checks && { checks }) });
      if ((health.api ?? 0) < MIN_STASHNET_API) return { problem: 'plugin_outdated', version: plugin.version };
      this.known = Promise.resolve(health);
      return health;
    } catch (error) {
      return { problem: 'plugin_unavailable', detail: (error as Error).message };
    }
  }

  private knownHealth(): Promise<FaceHealth> {
    this.known ??= this.faceHealth().then((health) => {
      if (health.problem && !health.capabilities) this.known = undefined;
      return health;
    });
    return this.known;
  }

  private async waitForJob(id: string): Promise<void> {
    const deadline = Date.now() + JOB_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const { findJob } = await this.query<{ findJob: { status: string; error?: string | null } | null }>(queries.FIND_JOB, { input: { id } });
      if (!findJob || findJob.status === 'FINISHED') return;
      if (findJob.status === 'FAILED' || findJob.status === 'CANCELLED') throw new Error(findJob.error || 'The Stash job failed');
      await new Promise(resolve => setTimeout(resolve, JOB_POLL_MS));
    }
    throw new Error('Stash is still working on it; check Settings → Tasks');
  }

  private async packageJob(mutation: string, field: 'installPackages' | 'updatePackages', id: string, sourceURL: string): Promise<void> {
    const data = await this.mutate<Record<string, string>>(mutation, { packages: [{ id, sourceURL }] });
    await this.waitForJob(data[field]);
    await this.mutate(mutations.RELOAD_PLUGINS);
  }

  private async stashNetJob(mutation: string, field: 'installPackages' | 'updatePackages'): Promise<void> {
    const sourceURL = await this.stashNetSource();
    if (!sourceURL) throw new Error('StashNet isn\'t in the plugin source StashGifs came from');
    await this.packageJob(mutation, field, PLUGIN_ID, sourceURL);
    const plugin = await this.stashNetPlugin();
    if (!plugin || !versionAtLeast(plugin.version, MIN_STASHNET)) {
      throw new Error('Stash couldn\'t download StashNet; its log (Settings → Logs) says why');
    }
  }

  installStashNet(): Promise<void> {
    this.known = undefined;
    return this.stashNetJob(mutations.INSTALL_PLUGIN_PACKAGES, 'installPackages');
  }

  updateStashNet(): Promise<void> {
    this.known = undefined;
    return this.stashNetJob(mutations.UPDATE_PLUGIN_PACKAGES, 'updatePackages');
  }

  async stashGifsUpdate(): Promise<{ version: string; sourceURL: string } | undefined> {
    const { installedPackages } = await this.query<{ installedPackages: Array<{ package_id: string; sourceURL: string; source_package?: { version?: string } | null }> }>(queries.PLUGIN_PACKAGE_UPDATES);
    const own = installedPackages.find(p => p.package_id === STASHGIFS_ID);
    const version = own?.source_package?.version;
    return own && version && !versionAtLeast(VERSION, version) ? { version, sourceURL: own.sourceURL } : undefined;
  }

  updateStashGifs(sourceURL: string): Promise<void> {
    return this.packageJob(mutations.UPDATE_PLUGIN_PACKAGES, 'updatePackages', STASHGIFS_ID, sourceURL);
  }

  async enableStashNet(): Promise<void> {
    this.known = undefined;
    await this.mutate(mutations.SET_PLUGINS_ENABLED, { enabledMap: { [PLUGIN_ID]: true } });
  }

  async identifyPerformers(jpegBase64: string, excludeIds: string[], item?: FaceItem): Promise<IdentifyResult> {
    return this.runOperation<IdentifyResult>({ mode: 'identify', image: jpegBase64, exclude_ids: excludeIds, limit: 3, item });
  }

  async findOrCreateStashBoxPerformer(match: FaceMatch): Promise<{ id: string; name: string }> {
    const stashIds = match.stash_ids ?? [];
    for (const stashId of stashIds) {
      const found = await this.io.gql.query<{ findPerformers: { performers: Array<{ id: string; name: string }> } }>({
        query: queries.FIND_PERFORMER_BY_STASH_ID,
        variables: { filter: { stash_id_endpoint: { ...stashId, modifier: 'EQUALS' } } },
      });
      const existing = found.data?.findPerformers.performers[0];
      if (existing) return existing;
    }
    if (!stashIds.length) {
      const found = await this.io.gql.query<{ findPerformers: { performers: Array<{ id: string; name: string }> } }>({
        query: queries.FIND_PERFORMER_BY_STASH_ID,
        variables: { filter: { name: { value: match.name, modifier: 'EQUALS' } } },
      });
      const existing = found.data?.findPerformers.performers[0];
      if (existing) return existing;
    }
    const created = await this.io.gql.mutate<{ performerCreate: { id: string; name: string } }>({
      mutation: mutations.PERFORMER_CREATE,
      variables: {
        input: { name: match.name, disambiguation: match.disambiguation || undefined, image: match.image_url, stash_ids: stashIds },
      },
    });
    if (created.errors?.length || !created.data) throw new Error(created.errors?.[0]?.message ?? 'Could not create performer');
    return created.data.performerCreate;
  }

  performerPictures(match: FaceMatch): Promise<string[]> {
    const key = match.local ? `local:${match.id}` : match.id;
    let pictures = this.pictures.get(key);
    if (!pictures) {
      pictures = this.loadPerformerPictures(match);
      this.pictures.set(key, pictures);
    }
    return pictures;
  }

  private async loadPerformerPictures(match: FaceMatch): Promise<string[]> {
    const fromStash = match.local
      ? this.query<{ findImages: { images: Array<{ paths: { thumbnail?: string } }> }; findScenes: { scenes: Array<{ paths: { screenshot?: string } }> } }>(
          queries.PERFORMER_PICTURES, { performer: [match.id] },
        ).then((d) => [...d.findImages.images.map((i) => i.paths.thumbnail), ...d.findScenes.scenes.map((s) => s.paths.screenshot)])
      : Promise.resolve([]);
    const fromSites = (match.stash_ids ?? []).map((s) =>
      this.query<{ scrapeSinglePerformer: Array<{ remote_site_id?: string; images?: string[] }> }>(
        queries.SCRAPE_STASH_BOX_PERFORMER, { endpoint: s.endpoint, id: s.stash_id },
      ).then((d) => d.scrapeSinglePerformer.find((p) => p.remote_site_id === s.stash_id)?.images ?? []),
    );
    const settled = await Promise.allSettled([fromStash, ...fromSites]);
    const urls = settled.flatMap((r) => {
      if (r.status === 'fulfilled') return r.value;
      console.debug('Could not load more pictures', r.reason);
      return [];
    });
    return [...new Set(urls.filter((u): u is string => !!u && u !== match.image_url))];
  }

  forYou(types: SearchType[], limit: number, seed: number, offset = 0): Promise<SearchResult> {
    return this.runOperation<SearchResult>({ mode: 'for_you', types, limit, offset, seed });
  }

  async can(capability: string): Promise<boolean> {
    return stashNetCan(await this.knownHealth(), capability);
  }

  searchByLook(text: string, types: SearchType[], limit: number, offset = 0): Promise<SearchResult> {
    return this.runOperation<SearchResult>({ mode: 'search', text, types, limit, offset });
  }

  findSimilar(item: { type: SearchType; id: string; at?: number }, types: SearchType[], limit: number, image?: string, offset = 0): Promise<SearchResult> {
    return this.runOperation<SearchResult>({ mode: 'similar', item, types, limit, offset, ...(image ? { image } : {}) });
  }

  async suggestTags(item: { type: SearchType; id: string; at?: number }, exclude: string[], limit: number, image?: string): Promise<TagSuggestions> {
    const similar = await this.findSimilar(item, ['marker', 'image'], SUGGEST_LOOKALIKES, image);
    const hits = similar.results ?? [];
    if (hits.length === 0) return { problem: similar.problem ?? null, tags: [] };
    const idsOf = (type: SearchType) => hits.filter((h) => h.type === type).map((h) => h.id);
    const markers = idsOf('marker');
    const scenes = idsOf('scene');
    const images = idsOf('image');
    const data = await this.query<{
      findSceneMarkers?: { scene_markers: Array<{ id: string; primary_tag?: NamedTag | null; tags?: NamedTag[] }> };
      findScenes?: { scenes: Array<{ id: string; tags?: NamedTag[] }> };
      findImages?: { images: Array<{ id: string; tags?: NamedTag[] }> };
    }>(queries.SIMILAR_ITEM_TAGS, {
      markers, scenes, images, filter: { per_page: -1 },
      withMarkers: markers.length > 0, withScenes: scenes.length > 0, withImages: images.length > 0,
    });
    const tagsByItem = new Map<string, NamedTag[]>();
    for (const m of data.findSceneMarkers?.scene_markers ?? []) {
      tagsByItem.set(`marker:${m.id}`, [...(m.primary_tag ? [m.primary_tag] : []), ...(m.tags ?? [])]);
    }
    for (const s of data.findScenes?.scenes ?? []) tagsByItem.set(`scene:${s.id}`, s.tags ?? []);
    for (const i of data.findImages?.images ?? []) tagsByItem.set(`image:${i.id}`, i.tags ?? []);
    const skip = new Set(exclude);
    const totals = new Map<string, SuggestedTag>();
    let weight = 0;
    const best = hits[0].score;
    for (const hit of hits) {
      const score = Math.exp((hit.score - best) / SUGGEST_SPREAD);
      weight += score;
      const seen = new Set<string>();
      for (const tag of tagsByItem.get(`${hit.type}:${hit.id}`) ?? []) {
        if (skip.has(tag.id) || seen.has(tag.id)) continue;
        seen.add(tag.id);
        const entry = totals.get(tag.id) ?? { id: tag.id, name: tag.name, share: 0 };
        entry.share += score;
        totals.set(tag.id, entry);
      }
    }
    const tags = [...totals.values()]
      .map((t) => ({ ...t, share: weight > 0 ? t.share / weight : 0 }))
      .sort((a, b) => b.share - a.share)
      .slice(0, limit);
    return { problem: similar.problem ?? null, tags };
  }
}
