import * as mutations from '../graphql/mutations.js';
import * as queries from '../graphql/queries.js';
import type { ApiIO } from './ApiIO.js';

export type FaceProblem = 'plugin_unavailable' | 'ml_unreachable' | 'gallery_empty' | 'needs_numpy';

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
  problem: FaceProblem | null;
  ml_url?: string;
  performers?: number;
  faces?: number;
  built_at?: number | null;
  external?: Array<{ site: string; performers: number }>;
  people?: number;
  detail?: string;
}

export interface FaceItem {
  type: 'scene' | 'image';
  id: string;
  start?: number;
  end?: number;
}

export interface IdentifyResult {
  problem: FaceProblem | null;
  faces: Array<{ box: number[]; matches: FaceMatch[] }>;
}

const PLUGIN_ID = 'stashnet';

export class FaceApi {
  constructor(private readonly io: ApiIO) {}

  private async runOperation<T>(args: Record<string, unknown>): Promise<T> {
    const result = await this.io.gql.mutate<{ runPluginOperation: T }>({
      mutation: mutations.RUN_PLUGIN_OPERATION,
      variables: { plugin_id: PLUGIN_ID, args },
    });
    if (result.errors?.length) throw new Error(result.errors[0].message);
    const output = result.data?.runPluginOperation;
    if (!output) throw new Error('No response from the StashGifs plugin');
    return output;
  }

  async faceHealth(): Promise<FaceHealth> {
    try {
      return await this.runOperation<FaceHealth>({ mode: 'health' });
    } catch (error) {
      return { problem: 'plugin_unavailable', detail: (error as Error).message };
    }
  }

  async identifyPerformers(jpegBase64: string, excludeIds: string[], item?: FaceItem): Promise<IdentifyResult> {
    return this.runOperation<IdentifyResult>({ mode: 'identify', image: jpegBase64, exclude_ids: excludeIds, top_k: 3, item });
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
    const created = await this.io.gql.mutate<{ performerCreate: { id: string; name: string } }>({
      mutation: mutations.PERFORMER_CREATE,
      variables: {
        input: { name: match.name, disambiguation: match.disambiguation || undefined, image: match.image_url, stash_ids: stashIds },
      },
    });
    if (created.errors?.length || !created.data) throw new Error(created.errors?.[0]?.message ?? 'Could not create performer');
    return created.data.performerCreate;
  }

  async buildFaceGallery(): Promise<void> {
    const result = await this.io.gql.mutate({
      mutation: mutations.RUN_PLUGIN_TASK,
      variables: { plugin_id: PLUGIN_ID, task_name: 'Rebuild face gallery' },
    });
    if (result.errors?.length) throw new Error(result.errors[0].message);
  }
}
