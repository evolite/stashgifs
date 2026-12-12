import * as queries from '../graphql/queries.js';
import type { SearchedPerformer } from '../types.js';
import type {
  FindFilterInput,
  TagFilterInput,
  FindTagsResponse,
  FindTagsExtendedResponse,
  FindStudiosResponse,
  FindPerformersResponse,
  FindSceneMarkersResponse,
} from '../graphql/types.js';
import { isAbortError } from '../graphql/errors.js';
import type { ApiIO } from './ApiIO.js';
import { TtlCache } from './TtlCache.js';
import { generateRandomSortSeed } from './sortSeed.js';
import { rankTags } from '../utils/tagRank.js';
import { buildTaste, type Taste, type TasteEntity, type TasteScene } from '../utils/taste.js';

export class SearchApi {
  private static readonly SEARCH_FETCH_MULTIPLIER = 3;
  private static readonly MIN_SEARCH_LIMIT = 20;
  private static readonly RANKED_TAG_POOL = 100;
  private static readonly MIN_MARKER_COUNT_FOR_TAG_FILTER = 10;

  private readonly searchCache = new TtlCache<unknown[]>(5 * 60 * 1000, 300);

  constructor(private readonly io: ApiIO) {}

  private buildCacheKey(prefix: string, term: string, limit: number): string {
    const escapedTerm = term.replaceAll(':', '::').replaceAll('|', '||');
    return `${prefix}|${escapedTerm}|${limit}`;
  }

  private async searchWithCache<T>(
    cacheKey: string,
    isEmptyTerm: boolean,
    queryFn: () => Promise<T[]>,
    signal?: AbortSignal
  ): Promise<T[]> {
    if (this.io.isAborted(signal)) return [];

    if (!isEmptyTerm) {
      const cached = this.searchCache.peek(cacheKey);
      if (cached) return (await cached) as T[];
    }

    try {
      const results = await queryFn();
      
      if (this.io.isAborted(signal)) return [];
      
      if (!isEmptyTerm) {
        this.searchCache.set(cacheKey, results);
      }
      
      return results;
    } catch (error: unknown) {
      return this.io.handleError('searchWithCache', error, signal, []);
    }
  }

  private buildSearchFilter(term: string, limit: number): { hasSearchTerm: boolean; filter: FindFilterInput } {
    const hasSearchTerm = !!(term && term.trim() !== '');
    const fetchLimit = hasSearchTerm ? limit * SearchApi.SEARCH_FETCH_MULTIPLIER : Math.max(limit, SearchApi.MIN_SEARCH_LIMIT);
    const filter: FindFilterInput = {
      per_page: fetchLimit,
      page: 1,
      ...(hasSearchTerm ? { q: term.trim() } : { sort: generateRandomSortSeed() })
    };
    return { hasSearchTerm, filter };
  }

  async searchMarkerTags(term: string, limit: number = 10, signal?: AbortSignal): Promise<Array<{ id: string; name: string }>> {
    const isEmptyTerm = !term || term.trim() === '';
    const cacheKey = this.buildCacheKey('tags', term, limit);
    const { hasSearchTerm, filter } = this.buildSearchFilter(term, limit);
    
    const tag_filter: TagFilterInput = hasSearchTerm
      ? {}
      : {
          marker_count: {
            value: SearchApi.MIN_MARKER_COUNT_FOR_TAG_FILTER,
            modifier: 'GREATER_THAN'
          }
        };
    
    return this.searchWithCache(
      cacheKey,
      isEmptyTerm,
      async () => {
        const result = await this.io.gql.query<FindTagsResponse>({
          query: queries.FIND_TAGS,
          variables: { filter, tag_filter },
          signal,
        });
        
        const tags = result.data?.findTags?.tags ?? [];
        return rankTags(tags, term ?? '').slice(0, limit);
      },
      signal
    );
  }

  async searchMarkersByTitle(term: string, limit: number = 20, signal?: AbortSignal): Promise<Array<{ id: string; title: string }>> {
    const trimmed = term?.trim() ?? '';
    if (trimmed === '') return [];

    const cacheKey = this.buildCacheKey('markers', trimmed, limit);

    return this.searchWithCache(
      cacheKey,
      false,
      async () => {
        const result = await this.io.gql.query<FindSceneMarkersResponse>({
          query: queries.FIND_SCENE_MARKERS,
          variables: {
            filter: { q: trimmed, per_page: limit, page: 1 },
            scene_marker_filter: {},
          },
          signal,
        });

        const markers = result.data?.findSceneMarkers?.scene_markers ?? [];
        const seen = new Set<string>();
        const distinct: Array<{ id: string; title: string }> = [];
        for (const marker of markers) {
          const title = marker.title?.trim();
          if (!title) continue;
          const key = title.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          distinct.push({ id: String(marker.id), title });
          if (distinct.length >= limit) break;
        }
        return distinct;
      },
      signal
    );
  }

  async searchPerformers(term: string, limit: number = 10, signal?: AbortSignal): Promise<SearchedPerformer[]> {
    const isEmptyTerm = !term || term.trim() === '';
    const cacheKey = this.buildCacheKey('performers-v2', term, limit);
    const { filter } = this.buildSearchFilter(term, limit);
    
    return this.searchWithCache(
      cacheKey,
      isEmptyTerm,
      async () => {
        const result = await this.io.gql.query<FindPerformersResponse>({
          query: queries.FIND_PERFORMERS,
          variables: { filter },
          signal,
        });
        
        const performers = result.data?.findPerformers?.performers ?? [];
        return performers.slice(0, limit);
      },
      signal
    );
  }

  async findTaste(signal?: AbortSignal): Promise<Taste | null> {
    try {
      const result = await this.io.gql.query<{
        rated?: { scenes: TasteScene[] };
        loved?: { scenes: TasteScene[] };
        favoriteTags?: { tags: TasteEntity[] };
        favoritePerformers?: { performers: TasteEntity[] };
      }>({
        query: queries.TASTE,
        variables: {
          rated: { per_page: 100, page: 1, sort: 'rating', direction: 'DESC' },
          ratedFilter: { rating100: { value: 60, modifier: 'GREATER_THAN' } },
          loved: { per_page: 100, page: 1, sort: 'o_counter', direction: 'DESC' },
          lovedFilter: { o_counter: { value: 0, modifier: 'GREATER_THAN' } },
          favorites: { per_page: 50, page: 1 },
        },
        signal,
      });
      const data = result.data;
      if (!data) return null;
      return buildTaste(
        [...(data.rated?.scenes ?? []), ...(data.loved?.scenes ?? [])],
        data.favoriteTags?.tags ?? [],
        data.favoritePerformers?.performers ?? []
      );
    } catch (error: unknown) {
      return this.io.handleError('findTaste', error, signal, null);
    }
  }

  async searchStudios(term: string, limit: number = 10, signal?: AbortSignal): Promise<Array<{ id: string; name: string; image_path?: string }>> {
    const isEmptyTerm = !term || term.trim() === '';
    const cacheKey = this.buildCacheKey('studios', term, limit);
    const { filter } = this.buildSearchFilter(term, limit);

    return this.searchWithCache(
      cacheKey,
      isEmptyTerm,
      async () => {
        const result = await this.io.gql.query<FindStudiosResponse>({
          query: queries.FIND_STUDIOS,
          variables: { filter },
          signal,
        });
        const studios = result.data?.findStudios?.studios ?? [];
        return studios.slice(0, limit);
      },
      signal
    );
  }

  async findTagsForSelect(searchTerm: string = '', limit: number = 200, signal?: AbortSignal): Promise<Array<{ id: string; name: string; sort_name?: string; favorite?: boolean; description?: string; aliases?: string[]; image_path?: string; parents?: Array<{ id: string; name: string }> }>> {
    const term = searchTerm.trim();
    const variables = {
      filter: {
        q: term,
        sort: 'name',
        direction: 'ASC' as const,
        page: 1,
        per_page: term ? Math.max(limit, SearchApi.RANKED_TAG_POOL) : limit,
      },
      tag_filter: {} as TagFilterInput,
      ids: null as string[] | null,
    };

    try {
      const result = await this.io.gql.query<FindTagsExtendedResponse>({
        query: queries.FIND_TAGS_FOR_SELECT,
        variables,
        signal,
      });
      if (this.io.isAborted(signal)) {
        return [];
      }
      return rankTags(result.data?.findTags?.tags || [], term).slice(0, limit);
    } catch (error: unknown) {
      if (isAbortError(error) || this.io.isAborted(signal)) {
        return [];
      }
      this.io.logError('findTagsForSelect', error);
      throw error;
    }
  }
}
