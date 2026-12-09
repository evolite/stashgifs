import * as mutations from '../graphql/mutations.js';
import type { ApiIO } from './ApiIO.js';

export type FaceProblem = 'plugin_unavailable' | 'ml_unreachable' | 'gallery_empty';

export interface FaceMatch { id: string; name: string; score: number }

export interface FaceHealth {
  problem: FaceProblem | null;
  ml_url?: string;
  performers?: number;
  faces?: number;
  built_at?: number | null;
  detail?: string;
}

export interface IdentifyResult {
  problem: FaceProblem | null;
  faces: Array<{ box: number[]; matches: FaceMatch[] }>;
}

const PLUGIN_ID = 'stashgifs';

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

  async identifyPerformers(jpegBase64: string, excludeIds: string[]): Promise<IdentifyResult> {
    return this.runOperation<IdentifyResult>({ mode: 'identify', image: jpegBase64, exclude_ids: excludeIds, top_k: 3 });
  }

  async buildFaceGallery(): Promise<void> {
    const result = await this.io.gql.mutate({
      mutation: mutations.RUN_PLUGIN_TASK,
      variables: { plugin_id: PLUGIN_ID, task_name: 'Rebuild face gallery' },
    });
    if (result.errors?.length) throw new Error(result.errors[0].message);
  }
}
