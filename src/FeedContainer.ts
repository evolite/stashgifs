import { SceneMarker, FilterOptions, FeedSettings, VideoPostData, ImagePostData, ImageVideoPostData, Image, DateRangeFilter, type VisualQuery } from './types.js';
import { DEFAULT_FILE_TYPES } from './utils/fileTypes.js';
import type { FaceProblem, SearchHit, SearchResult, SearchType } from './api/FaceApi.js';
import type { SimilarItem } from './BasePost.js';
import { FilterState, type FilterSnapshot, type SavedFilter } from './FilterState.js';
import { SeenHistory } from './SeenHistory.js';
import { AutoplayUnlock } from './AutoplayUnlock.js';
import { mixContent, shuffle, type ContentItem } from './content/mix.js';
import { isUnrated } from './content/ratings.js';
import { computeHasMore } from './content/hasMore.js';
import { DEFAULT_SHORT_FORM_MAX_DURATION, getShortFormMaxDuration } from './content/sceneDuration.js';
import { mixLimit, mixShares, mixWeight, shortOfShare, takeByShare, type MixType } from './content/mixWeights.js';
import { FilterHistory } from './FilterHistory.js';
import { SavedSearches } from './SavedSearches.js';

import { StashAPI, generateRandomSortSeed } from './StashAPI.js';
import { PluginSettingsManager } from './PluginSettingsManager.js';
import { VideoPost } from './VideoPost.js';
import { VideoPostBase } from './VideoPostBase.js';
import { ImagePost } from './ImagePost.js';
import { ImageVideoPost } from './ImageVideoPost.js';
import type { IVideoPlayer } from './types.js';
import { ImagePlayer } from './ImagePlayer.js';
import { ReelPlaybackController } from './ReelPlaybackController.js';
import { ReelScroller } from './ReelScroller.js';
import { FavoritesManager } from './FavoritesManager.js';
import { BookmarkManager } from './BookmarkManager.js';
import type { SettingsPage } from './SettingsPage.js';
import { debounce, showToast, normalizeMediaUrl, isStandaloneNavigator, isMobileDevice, detectVideoFromVisualFiles, isMp4File, getImageUrlForDisplay, THEME, THEME_DEFAULTS, buildFullUrl, applyTheme, resolveTheme, setIcon } from './utils.js';
import { GQLImage } from './graphql/types.js';
import { getStashBaseUrl } from './utils/baseUrl.js';
import { SETTINGS_SVG, STASHGIFS_LOGO_SVG, IMAGE_SVG, MARKER_SVG, HEART_SVG_OUTLINE, BOOKMARK_SVG_OUTLINE, SIMILAR_SVG } from './icons.js';
import { mixPicks, toKeywords, type Taste } from './utils/taste.js';
import { chosenFeeds } from './utils/feeds.js';
import { spreadPerformers } from './utils/variety.js';
import { engagementScore, LearnedTaste, pickPage, RecentlyShown, type Features, type Pools, type Source } from './utils/forYouFeed.js';
import { RecentSaved } from './RecentSaved.js';
import { buildEndOfFeedCard, END_CARD_POST_ID } from './EndOfFeedCard.js';
import { handleHotkey, type HotkeyActions } from './Hotkeys.js';
import { setTextWithStashNetLink } from './utils/stashNetLink.js';
import { configureAiSuggestions, problemMessage, stashNetPageUrl, setAiAutoSuggestions, setAiHideSearch, setAiSearchMode, setAiSuggestionsEnabled, setAiTagSuggestions } from './utils/aiSuggestions.js';

const DEFAULT_SETTINGS: FeedSettings = {
  cardMaxWidth: 800,
  aspectRatio: 'preserve',
  enabledFileTypes: ['.jpg', '.png', '.gif', '.mp4', '.m4v'],
  includeImagesInFeed: true,
  searchMarkersByName: false,
  imagesOnly: false,
  includeShortForm: true,
  shortFormMaxDuration: DEFAULT_SHORT_FORM_MAX_DURATION,
  shortFormFolder: '',
  shortFormTags: [],
  playMarkersToEnd: false,
  includeScenePreviews: false,
  autoHideSearchBar: true,
  themeBackground: THEME_DEFAULTS.backgroundPrimary,
  themePrimary: THEME_DEFAULTS.surface,
  themeSecondary: THEME_DEFAULTS.backgroundSecondary,
  themeAccent: THEME_DEFAULTS.accentPrimary,
  showProductionAge: false,
  showStudioChips: true,
  aiPerformerSuggestions: false,
  aiSearch: false,
  aiTagSuggestions: false,
  aiAutoSuggestions: false,
  aiHideTagSearch: false,
  aiHidePerformerSearch: false,
  aiHideSearchBarTags: false,
  aiHideSearchBarPerformers: false,
  aiHideSearchBarStudios: false,
  aiHideSearchBarSaved: false,
  forYouExplore: 20,
  forYouNew: 20,
  aiAutoThreshold: 40,
  showPerformerEmbellishment: false,
  showMalePerformers: true,
  showFemalePerformers: true,
  showOtherGenderPerformers: true,
  showSceneTitle: false,
  excludedTagNames: ['VR'],
  imagesInGalleryOnly: false,
  unratedOnly: false,
  galleryIds: [],
  hdMode: true,
  showPerformerTags: false,
  showSceneTags: false,
};

function isVideoPlayer(player: IVideoPlayer | ImagePlayer | undefined): player is IVideoPlayer {
  return player !== undefined && 'getVideoElement' in player;
}

type PostType = VideoPost | ImagePost | ImageVideoPost;

type FilterKind = 'tags' | 'performers' | 'studios';

type SavedItem = { key: string; name: string; icon: string; apply: () => void; onDelete?: () => void };

export class FeedContainer {
  private static readonly CONTENT_LOAD_LIMIT: number = 8;
  private static readonly PREFETCH_CARDS_AHEAD = 5;
  private readonly container: HTMLElement;
  private scrollContainer: HTMLElement;
  private readonly api: StashAPI;
  private readonly settingsManager: PluginSettingsManager;
  private playback: ReelPlaybackController;
  private favoritesManager: FavoritesManager;
  private bookmarkManager: BookmarkManager;
  private readonly posts: Map<string, PostType>;
  private postOrder: string[];
  private settings: FeedSettings;
  private isOpeningSettings = false;
  private settingsContainer?: HTMLElement;
  private ratingConfigReady: Promise<void> = Promise.resolve();
  private ratingSystemConfig: { type?: string; starPrecision?: string } | null | undefined;
  private imagesLoadedCount: number = 0;
  private markersLoadedCount: number = 0;
  private shortFormOffset: number | null = 0;
  private sceneScanPaused = false;
  private scenePreviewOffset: number | null = 0;
  private markerPageSize: number = 0;
  private imagePageSize: number = 0;
  private isLoading: boolean = false;
  private currentFilters?: FilterOptions;
  private readonly filterState = new FilterState();
  private readonly debouncedApplyFilters!: () => void;
  private activePillsBar?: HTMLElement;
  private hasMore: boolean = true;
  private seenSkipCount = 0;
  private currentPage: number = 1;
  private appendRetryCount = 0;
  private appendRetryTimeoutId?: ReturnType<typeof setTimeout>;
  private settingsReloadTimeoutId?: ReturnType<typeof setTimeout>;
  private latestLoadId = 0;
  private endCard?: HTMLElement;
  private saveSearchInputVisible = false;
  private postsContainer!: HTMLElement;
  private headerBar?: HTMLElement;
  private readonly filterHistory = new FilterHistory(this.filterState, () => this.applyFilters());
  private readonly savedSearches: SavedSearches;
  private preloadedTags: Array<{ id: string; name: string }> = [];
  private preloadedPerformers: Array<{ id: string; name: string; image_path?: string }> = [];
  private isPreloading: boolean = false;
  private excludedTagIds: string[] = [];
  private excludedTagNamesNormalized: string[] = [];
  private scrollRafPending: boolean = false;
  private readonly seenHistory = new SeenHistory(() => 500);
  private cleanupScrollTimeout?: ReturnType<typeof setTimeout>;
  private scrollHandler?: () => void;
  private scrollEventTarget?: Window | HTMLElement;
  private suggestionsClickOutsideHandler?: (event: Event) => void;
  private suggestionsTouchOutsideHandler?: (event: Event) => void;
  private placeholderAnimationInterval?: ReturnType<typeof setInterval>;
  private savedFiltersCache: SavedFilter[] = [];
  private savedFiltersPromise?: Promise<void>;
  private suggestionAbortController?: AbortController;
  private readonly recentSaved = new RecentSaved();
  private reopenSuggestions?: () => void;
  private alignSuggestions: () => void = () => undefined;
  private activeLoadVideosAbortController?: AbortController;
  private skeletonLoaders: HTMLElement[] = [];
  private useHDMode: boolean = false;
  private globalMuteState: boolean = false;
  private readonly loadObservers: Map<string, IntersectionObserver> = new Map();
  private updatePlaceholderVisibilityRef?: () => void;
  private reelScroller?: ReelScroller;
  private readonly autoplayUnlock = new AutoplayUnlock(() => this.playback?.retryActive());

  constructor(container: HTMLElement, api?: StashAPI, settings?: Partial<FeedSettings>, settingsManager?: PluginSettingsManager) {
    this.container = container;
    this.api = api || new StashAPI();
    this.settingsManager = settingsManager || new PluginSettingsManager(this.api);
    this.savedSearches = new SavedSearches(this.settingsManager);
    const loadedSettings = settings && Object.keys(settings).length > 0 ? settings : this.loadSettingsFromStorage();
    this.settings = { ...DEFAULT_SETTINGS, ...loadedSettings };
    configureAiSuggestions(this.api);
    setAiSuggestionsEnabled(this.settings.aiPerformerSuggestions === true);
    setAiAutoSuggestions(this.settings.aiAutoSuggestions === true, this.settings.aiAutoThreshold);
    setAiTagSuggestions(this.settings.aiTagSuggestions === true);
    setAiHideSearch(this.settings.aiHideTagSearch === true, this.settings.aiHidePerformerSearch === true);
    setAiSearchMode(this.settings.aiSearch === true);
    this.api.maxResolution = this.settings.maxResolution ?? 0;
    this.scrollContainer = null!;
    this.playback = null!;
    this.favoritesManager = null!;
    this.bookmarkManager = null!;
    this.posts = new Map();
    this.postOrder = [];

    this.initializeContainers();
    this.applyThemeSettings(this.settings);
    this.applyFooterVisibility(this.settings);
    this.loadUserPreferences();
    
    this.createHeaderBar();
    this.debouncedApplyFilters = debounce(() => {
      this.applyFilters();
    }, 300);
    
    this.initializePostsContainer();
    this.applyReelModeLayout();
    this.initializeManagers();

    this.setupScrollHandler();
    
    this.setupReelScroller();
    
    this.autoplayUnlock.start();
    document.addEventListener('keydown', this.onHotkey);
    this.watchTimer = setInterval(() => this.trackWatching(), 1000);
    this.scrollContainer.addEventListener('wheel', this.releaseSearchFocus, { passive: true });
    this.scrollContainer.addEventListener('touchstart', this.releaseSearchFocus, { passive: true });
    document.addEventListener('pointerdown', this.releaseSearchFocus, { capture: true });

  }

  private initializeContainers(): void {
    const existingScrollContainer = this.container.querySelector('.feed-scroll-container') as HTMLElement;
    if (existingScrollContainer) {
    this.scrollContainer = existingScrollContainer;
    } else {
      this.scrollContainer = document.createElement('div');
      this.scrollContainer.className = 'feed-scroll-container';
      this.container.appendChild(this.scrollContainer);
    }

    this.container.style.backgroundColor = THEME.colors.backgroundPrimary;
    this.container.style.color = THEME.colors.textPrimary;
    this.container.style.fontFamily = THEME.typography.fontFamily;
    this.container.style.lineHeight = THEME.typography.lineHeight;
    this.scrollContainer.style.backgroundColor = THEME.colors.backgroundPrimary;
    this.lockScrollWhileDialogOpen();
  }

  private lockScrollWhileDialogOpen(): void {
    const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
    const block = (event: Event) => {
      const open = this.scrollContainer.querySelector('[role="dialog"][aria-hidden="false"]');
      if (!open || (event.target instanceof Node && open.contains(event.target))) return;
      if (event instanceof KeyboardEvent && !scrollKeys.has(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('wheel', block, { capture: true, passive: false });
    window.addEventListener('touchmove', block, { capture: true, passive: false });
    window.addEventListener('keydown', block, { capture: true });
  }

  private initializePostsContainer(): void {
    const existingPostsContainer = this.scrollContainer.querySelector('.feed-posts') as HTMLElement;
    if (existingPostsContainer) {
      this.postsContainer = existingPostsContainer;
    } else {
      this.postsContainer = document.createElement('div');
      this.postsContainer.className = 'feed-posts';
      this.scrollContainer.appendChild(this.postsContainer);
    }
  }

  private loadSettingsFromStorage(): Partial<FeedSettings> {
    try {
      const savedSettings = localStorage.getItem('stashgifs-settings');
      if (savedSettings) {
        return JSON.parse(savedSettings);
      }
    } catch (error) {
      console.error('Failed to load settings from localStorage', error);
    }
    return {};
  }

  private applyThemeSettings(settings: FeedSettings): void {
    applyTheme(resolveTheme(settings));

    if (this.container) {
      this.container.style.backgroundColor = THEME.colors.backgroundPrimary;
      this.container.style.backgroundImage = 'linear-gradient(180deg, var(--color-bg) 0%, var(--color-bg) 70%, color-mix(in srgb, var(--color-accent) 30%, transparent) 100%)';
      this.container.style.backgroundAttachment = 'fixed';
      this.container.style.backgroundRepeat = 'no-repeat';
      this.container.style.backgroundSize = '100% 100%';
      this.container.style.color = THEME.colors.textPrimary;
    }

    if (this.scrollContainer) {
      this.scrollContainer.style.backgroundColor = 'transparent';
      this.scrollContainer.style.backgroundImage = 'none';
    }
  }

  private getViewportTop(): number {
    return this.scrollContainer.scrollTop;
  }

  private scrollToTop(): void {
    this.scrollContainer.scrollTo({ top: 0, behavior: 'auto' });
  }

  private applyReelModeLayout(): void {
    this.applyReelRootStyles();
    this.applyReelContainerStyles();
    this.applyReelHeaderStyles();
    this.setupScrollHandler();
    this.setupReelScroller();
    this.refreshAutoplayAfterLayout();
    requestAnimationFrame(() => this.reelScroller?.realign());
    this.ensureReelInitialCardLoaded();
  }

  private refreshAutoplayAfterLayout(): void {
    requestAnimationFrame(() => {
      this.playback?.retryActive();
    });
  }

  private applyReelRootStyles(): void {
    const root = document.documentElement;
    const body = document.body;
    root.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    this.applyBarHideMode();
  }

  private isStandaloneDisplay(): boolean {
    const nav = globalThis.navigator;
    return (isStandaloneNavigator(nav) && nav.standalone) || globalThis.matchMedia('(display-mode: standalone)').matches;
  }

  private isBarHideMode(): boolean {
    return isMobileDevice() && !this.isStandaloneDisplay();
  }

  private applyBarHideMode(): void {
    const on = this.isBarHideMode();
    document.documentElement.classList.toggle('reel-hide-bars', on);
    if (this.scrollContainer) {
      this.scrollContainer.style.overflowY = on ? 'hidden' : 'auto';
      this.scrollContainer.style.overscrollBehavior = on ? 'auto' : 'contain';
    }
    globalThis.visualViewport?.removeEventListener('resize', this.syncReelHeight);
    globalThis.removeEventListener('resize', this.syncReelHeight);
    if (on) {
      globalThis.visualViewport?.addEventListener('resize', this.syncReelHeight);
      globalThis.addEventListener('resize', this.syncReelHeight);
      this.syncReelHeight();
    } else {
      document.documentElement.style.removeProperty('--reel-h');
      globalThis.scrollTo(0, 0);
    }
  }

  private readonly syncReelHeight = (): void => {
    const height = globalThis.visualViewport?.height ?? globalThis.innerHeight;
    document.documentElement.style.setProperty('--reel-h', `${Math.round(height)}px`);
  };

  private pageYieldStreak = 0;

  private pageCanStillScroll(): boolean {
    if (!this.isBarHideMode()) return false;
    const page = document.scrollingElement ?? document.documentElement;
    if (page.scrollTop >= page.scrollHeight - page.clientHeight - 1) {
      this.pageYieldStreak = 0;
      return false;
    }
    if (this.pageYieldStreak >= 3) return false;
    this.pageYieldStreak++;
    return true;
  }

  private applyReelContainerStyles(): void {
    if (this.container) {
      this.container.style.width = '100vw';
      this.container.style.maxWidth = '100vw';
      this.container.style.margin = '0';
      this.container.style.marginLeft = 'calc(50% - 50vw)';
      this.container.style.marginRight = 'calc(50% - 50vw)';
      this.container.style.padding = '0';
    }

    this.scrollContainer.style.width = '100vw';
    this.scrollContainer.style.maxWidth = '100vw';
    this.scrollContainer.style.margin = '0';
    this.scrollContainer.style.marginLeft = 'calc(50% - 50vw)';
    this.scrollContainer.style.marginRight = 'calc(50% - 50vw)';
    this.scrollContainer.style.padding = '0';
    this.scrollContainer.style.height = 'var(--reel-h)';
    this.scrollContainer.style.minHeight = 'var(--reel-h)';
    this.scrollContainer.style.overflowX = 'hidden';
    this.scrollContainer.style.overflowAnchor = 'none';

    if (this.postsContainer) {
      this.postsContainer.style.display = 'flex';
      this.postsContainer.style.flexDirection = 'column';
      this.postsContainer.style.gap = '0';
      this.postsContainer.style.padding = '0';
      this.postsContainer.style.margin = '0';
      for (const wrapper of this.postsContainer.querySelectorAll<HTMLElement>('.video-post-wrapper')) {
        wrapper.style.width = '100%';
        wrapper.style.maxWidth = '100%';
        wrapper.style.margin = '0';
      }
    }
  }

  private applyReelHeaderStyles(): void {
    const header = this.headerBar || this.scrollContainer.querySelector<HTMLElement>('.feed-header-bar');
    if (!header) return;

    const headerInner = header.querySelector<HTMLElement>('.feed-header-inner');
    const inputWrapper = header.querySelector<HTMLElement>('.feed-input-wrapper');
    const queryInput = header.querySelector<HTMLInputElement>('.feed-filters__input');
    const brandContainer = header.querySelector<HTMLElement>('.feed-brand-container');
    const iconButtons = header.querySelectorAll<HTMLElement>('.feed-header-icon-btn');

    header.style.position = 'fixed';
    header.style.left = '0';
    header.style.right = '0';
    header.style.width = '100%';
    header.style.maxWidth = '100%';
    if (header.dataset.overlayZIndex === undefined) {
      header.style.zIndex = '900';
    } else {
      header.dataset.overlayZIndex = '900';
    }
    header.style.background = 'transparent';
    header.style.backdropFilter = '';
    header.style.borderRadius = '0';
    header.style.padding = '8px 16px';
    header.style.display = 'flex';
    header.style.justifyContent = 'center';
    header.style.alignItems = 'center';

    if (headerInner) {
      headerInner.style.maxWidth = `${this.settings.cardMaxWidth}px`;
      headerInner.style.width = '100%';
      headerInner.style.margin = '0 auto';
    }
    if (inputWrapper) inputWrapper.style.background = 'transparent';
    if (queryInput) {
      queryInput.style.background = 'rgba(0, 0, 0, 0.35)';
      queryInput.style.border = '1px solid rgba(255, 255, 255, 0.2)';
      queryInput.style.color = THEME.colors.textPrimary;
      queryInput.style.backdropFilter = 'blur(8px)';
    }
    if (brandContainer) {
      brandContainer.style.background = 'rgba(0, 0, 0, 0.35)';
      brandContainer.style.border = '1px solid rgba(255, 255, 255, 0.2)';
    }
    for (const button of iconButtons) {
      button.style.background = 'rgba(0, 0, 0, 0.35)';
      button.style.border = '1px solid rgba(255, 255, 255, 0.2)';
      button.style.color = THEME.colors.textPrimary;
    }
  }

  private applySettings(newSettings: Partial<FeedSettings>, persist: boolean): void {
    const previousSettings = { ...this.settings };
    const previousShowProductionAge = this.settings.showProductionAge;
    const previousShowStudioChips = this.settings.showStudioChips;
    const previousShowSceneTitle = this.settings.showSceneTitle;
    const previousExcludedTags = this.normalizeExcludedTagNames(this.settings.excludedTagNames ?? []);

    const updatedSettings = { ...this.settings, ...newSettings };
    this.settings = updatedSettings;
    this.api.maxResolution = updatedSettings.maxResolution ?? 0;
    setAiSuggestionsEnabled(updatedSettings.aiPerformerSuggestions === true);
    setAiAutoSuggestions(updatedSettings.aiAutoSuggestions === true, updatedSettings.aiAutoThreshold);
    setAiTagSuggestions(updatedSettings.aiTagSuggestions === true);
    setAiHideSearch(updatedSettings.aiHideTagSearch === true, updatedSettings.aiHidePerformerSearch === true);
    setAiSearchMode(updatedSettings.aiSearch === true);
    void this.refreshFeedTabs();
    if (persist) this.saveSettingsToStorage(updatedSettings);
    this.applyThemeSettings(updatedSettings);

    if (newSettings.hdMode !== undefined) {
      this.useHDMode = newSettings.hdMode;
      if (persist) this.settingsManager.save({ hdMode: newSettings.hdMode });
    }

    this.handlePostDisplaySettingsChange(newSettings, updatedSettings, previousShowProductionAge, previousShowStudioChips, previousShowSceneTitle);

    const excludedTagsChanged = !this.areExcludedTagNamesEqual(
      previousExcludedTags,
      this.normalizeExcludedTagNames(updatedSettings.excludedTagNames ?? [])
    );

    if (newSettings.autoHideSearchBar !== undefined && newSettings.autoHideSearchBar === false) {
      this.showHeader();
    }

    if (newSettings.cardMaxWidth !== undefined && this.headerBar) {
      const w = updatedSettings.cardMaxWidth;
      this.headerBar.style.maxWidth = `${w + 24}px`;
      const headerInner = this.headerBar.querySelector<HTMLElement>('.feed-header-inner');
      if (headerInner) headerInner.style.maxWidth = `${w}px`;
    }

    if (this.shouldReloadFeed(newSettings, previousSettings, excludedTagsChanged)) {
      this.scheduleSettingsReload();
    }
  }

  private scheduleSettingsReload(): void {
    if (this.settingsReloadTimeoutId) {
      clearTimeout(this.settingsReloadTimeoutId);
    }
    this.settingsReloadTimeoutId = setTimeout(() => {
      this.settingsReloadTimeoutId = undefined;
      this.refreshFeed().catch((e) => {
        console.error('Failed to reload feed after settings change', e);
      });
    }, 250);
  }

  private applyFooterVisibility(settings: FeedSettings): void {
    this.container.classList.toggle('feed-container--hide-ocount', settings.showOCountButton === false);
    this.container.classList.toggle('feed-container--hide-rating', settings.showRatingButton === false);
    this.container.classList.toggle('feed-container--hide-views', settings.showViewCountBadge === false);
  }

  private forEachPost(condition: boolean, fn: (post: PostType) => void): void {
    if (!condition) return;
    for (const post of this.posts.values()) {
      fn(post);
    }
  }

  private handlePostDisplaySettingsChange(
    newSettings: Partial<FeedSettings>,
    updatedSettings: FeedSettings,
    previousShowProductionAge: boolean | undefined,
    previousShowStudioChips: boolean | undefined,
    previousShowSceneTitle: boolean | undefined
  ): void {
    this.forEachPost(
      newSettings.showProductionAge !== undefined && updatedSettings.showProductionAge !== previousShowProductionAge,
      p => p.setShowProductionAge?.(updatedSettings.showProductionAge === true)
    );
    this.forEachPost(
      newSettings.showStudioChips !== undefined,
      p => p.setShowStudioChips?.(updatedSettings.showStudioChips !== false)
    );
    this.forEachPost(
      newSettings.showPerformerEmbellishment !== undefined,
      p => p.setShowPerformerEmbellishment?.(updatedSettings.showPerformerEmbellishment === true)
    );
    this.forEachPost(
      newSettings.showMalePerformers !== undefined
        || newSettings.showFemalePerformers !== undefined
        || newSettings.showOtherGenderPerformers !== undefined,
      p => p.setPerformerGenderVisibility?.(
        updatedSettings.showMalePerformers !== false,
        updatedSettings.showFemalePerformers !== false,
        updatedSettings.showOtherGenderPerformers !== false
      )
    );
    this.forEachPost(
      newSettings.showSceneTitle !== undefined && updatedSettings.showSceneTitle !== previousShowSceneTitle,
      p => p.setShowSceneTitle?.(updatedSettings.showSceneTitle === true)
    );
    this.forEachPost(
      newSettings.showPerformerTags !== undefined,
      p => p.setShowPerformerTags?.(updatedSettings.showPerformerTags === true)
    );
    this.forEachPost(
      newSettings.showSceneTags !== undefined,
      p => p.setShowSceneTags?.(updatedSettings.showSceneTags === true)
    );
    this.forEachPost(
      newSettings.reelAutoScroll !== undefined || newSettings.reelAutoScrollMode !== undefined || newSettings.reelAutoScrollInterval !== undefined,
      p => p.setReelAutoScroll(
        updatedSettings.reelAutoScroll === true,
        updatedSettings.reelAutoScrollMode ?? 'loop',
        updatedSettings.reelAutoScrollInterval
      )
    );
    this.applyFooterVisibility(updatedSettings);
    this.forEachPost(
      newSettings.showBookmarkButton !== undefined,
      p => { if (p instanceof VideoPost) p.setShowBookmarkButton(newSettings.showBookmarkButton!); }
    );
  }

  private shouldReloadFeed(
    newSettings: Partial<FeedSettings>,
    previousSettings: FeedSettings,
    excludedTagsChanged: boolean
  ): boolean {
    const changed = <K extends keyof FeedSettings>(key: K): boolean =>
      newSettings[key] !== undefined && newSettings[key] !== previousSettings[key];

    const enabledFileTypesChanged = newSettings.enabledFileTypes !== undefined
      && !this.areStringListsEqual(newSettings.enabledFileTypes, previousSettings.enabledFileTypes ?? []);
    const galleryIdsChanged = newSettings.galleryIds !== undefined
      && !this.areStringListsEqual(newSettings.galleryIds, previousSettings.galleryIds ?? []);
    const shortFormTagsChanged = newSettings.shortFormTags !== undefined
      && !this.areStringListsEqual(
        newSettings.shortFormTags.map(tag => tag.id),
        (previousSettings.shortFormTags ?? []).map(tag => tag.id),
      );

    return !!(
      changed('hdMode') ||
      changed('includeMarkersInFeed') ||
      changed('playMarkersToEnd') ||
      changed('includeImagesInFeed') ||
      changed('includeRandomInFeed') ||
      changed('randomIncludeScenesWithMarkers') ||
      enabledFileTypesChanged ||
      changed('imagesOnly') ||
      changed('includeShortForm') ||
      changed('shortFormMaxDuration') ||
      changed('shortFormFolder') ||
      shortFormTagsChanged ||
      changed('includeScenePreviews') ||
      JSON.stringify(newSettings.contentMix ?? previousSettings.contentMix) !== JSON.stringify(previousSettings.contentMix) ||
      changed('imagesInGalleryOnly') ||
      changed('unratedOnly') ||
      galleryIdsChanged ||
      changed('includeSubtags') ||
      changed('aiSearch') ||
      excludedTagsChanged
    );
  }

  private saveSettingsToStorage(settings: FeedSettings): void {
    const completeSettings: FeedSettings = { ...DEFAULT_SETTINGS, ...settings };
    this.settingsManager.save({ settings: completeSettings });
  }

  private loadUserPreferences(): void {
    this.useHDMode = this.loadHDModePreference();
    this.globalMuteState = this.loadGlobalMuteState();
  }

  private getExcludedTagNames(): string[] {
    return (this.settings.excludedTagNames ?? [])
      .map((name) => name.trim())
      .filter((name) => name.length > 0);
  }

  private normalizeExcludedTagNames(names: string[]): string[] {
    return names.map((name) => name.toLowerCase());
  }

  private areExcludedTagNamesEqual(a: string[], b: string[]): boolean {
    return this.areStringListsEqual(a, b);
  }

  private areStringListsEqual(a: string[], b: string[]): boolean {
    if (a.length !== b.length) {
      return false;
    }

    const sortedA = [...a].sort((left, right) => left.localeCompare(right));
    const sortedB = [...b].sort((left, right) => left.localeCompare(right));

    return sortedA.every((value, index) => value === sortedB[index]);
  }

  private async updateExcludedTagIds(): Promise<void> {
    const trimmedNames = this.getExcludedTagNames();
    const normalizedNames = this.normalizeExcludedTagNames(trimmedNames);

    if (this.areExcludedTagNamesEqual(normalizedNames, this.excludedTagNamesNormalized)) {
      return;
    }

    this.excludedTagNamesNormalized = normalizedNames;

    if (!this.api || normalizedNames.length === 0) {
      this.excludedTagIds = [];
      return;
    }

    const uniqueNameMap = new Map<string, string>();
    for (const name of trimmedNames) {
      const key = name.toLowerCase();
      if (!uniqueNameMap.has(key)) {
        uniqueNameMap.set(key, name);
      }
    }

    let lookupFailed = false;
    const resolvedTags = await Promise.all(
      Array.from(uniqueNameMap.values()).map(async (name) => {
        try {
          return await this.api.findTagByName(name);
        } catch (error) {
          lookupFailed = true;
          console.warn('Failed to resolve excluded tag', { name, error });
          return null;
        }
      })
    );
    if (lookupFailed) this.excludedTagNamesNormalized = [];

    this.excludedTagIds = resolvedTags
      .filter((tag): tag is { id: string; name: string } => tag !== null)
      .map((tag) => tag.id);
  }

  private applyExcludedTagsToFilters(filters: FilterOptions): void {
    if (this.excludedTagIds.length > 0) {
      filters.excludedTagIds = [...this.excludedTagIds];
      return;
    }

    delete filters.excludedTagIds;
  }

  private applySceneTagSettingToFilters(filters: FilterOptions): void {
    filters.includeSceneTagsInMarkerFilter = this.settings.showSceneTags ?? false;
    filters.showPerformerTags = this.settings.showPerformerTags ?? false;
  }

  private deferAutoAdvance(signal?: AbortSignal, retries = 5): void {
    if (retries <= 0) return;
    requestAnimationFrame(() => {
      if (signal?.aborted) return;
      if (this.isLoading) {
        this.deferAutoAdvance(signal, retries - 1);
      } else if (this.hasMore) {
        void this.loadVideos(undefined, true);
      }
    });
  }

  private loadHDModePreference(): boolean {
    if (this.settings.hdMode !== undefined) {
      return this.settings.hdMode;
    }
    return this.settingsManager.data.hdMode;
  }

  private loadGlobalMuteState(): boolean {
    return this.settingsManager.data.globalMuteState;
  }

  private setGlobalMuteState(isMuted: boolean): void {
    this.globalMuteState = isMuted;
    this.settingsManager.save({ globalMuteState: isMuted });

    this.applyGlobalMuteState();
    this.playback?.setGlobalMute(isMuted);
    this.updateAllMuteButtons();
  }

  private applyMuteStateToPost(post: VideoPost | ImageVideoPost): void {
    const player = post.getPlayer();
    if (player) {
      player.setMuted(this.globalMuteState);
    }
    post.updateMuteOverlayButton();
  }

  private applyGlobalMuteState(): void {
    for (const post of this.posts.values()) {
      if (post instanceof VideoPost || post instanceof ImageVideoPost) {
        this.applyMuteStateToPost(post);
      }
    }
  }

  private updateAllMuteButtons(): void {
    for (const post of this.posts.values()) {
      if (post instanceof VideoPost || post instanceof ImageVideoPost) {
        post.updateMuteOverlayButton();
      }
    }
  }

  getGlobalMuteState(): boolean {
    return this.globalMuteState;
  }

  private initializeManagers(): void {
    this.playback = new ReelPlaybackController({
      getOrderedPostIds: () => this.postOrder,
      getPost: (postId: string) => this.posts.get(postId),
    });
    this.playback.setGlobalMute(this.globalMuteState);

    this.applyGlobalMuteState();
    this.updateAllMuteButtons();

    this.favoritesManager = new FavoritesManager(this.api);
    this.bookmarkManager = new BookmarkManager(this.api);
  }
  
  private closeSuggestions(): void {
    const suggestions = document.querySelectorAll('.feed-filters__suggestions');
    for (const suggestion of suggestions) {
      const el = suggestion as HTMLElement;
      el.style.display = 'none';
      while (el.firstChild) {
        el.firstChild.remove();
      }
    }

    this.setHeaderOverlayState(false);
    this.releaseSearchInput();

    if (!this.isPreloading) {
      this.preloadSuggestions().catch((e) => console.warn('Failed to refresh suggestions cache', e));
    }
  }

  private setHeaderOverlayState(isOpen: boolean): void {
    if (!this.headerBar) {
      return;
    }

    if (isOpen) {
      this.headerBar.dataset.overlayZIndex ??= this.headerBar.style.zIndex;
      this.headerBar.style.zIndex = '1100';
      return;
    }

    const previousZIndex = this.headerBar.dataset.overlayZIndex ?? '';
    this.headerBar.style.zIndex = previousZIndex;
    delete this.headerBar.dataset.overlayZIndex;
  }

  private createSuggestionSection(container: HTMLElement, label: string): HTMLElement {
    const section = document.createElement('div');
    section.className = 'feed-suggestion-section';
    const heading = document.createElement('div');
    heading.className = 'feed-section-label';
    heading.textContent = label;
    section.appendChild(heading);
    container.appendChild(section);
    return section;
  }

  private createPillRow(section: HTMLElement): HTMLElement {
    const row = document.createElement('div');
    row.className = 'feed-pill-row';
    section.appendChild(row);
    return row;
  }

  private attachSuggestionClickHandler(button: HTMLElement, onSelect: () => void | Promise<void>): void {
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      Promise.resolve(onSelect()).catch((error) => console.error('Suggestion selection failed', error));
    });
  }

  private createPillButton(
    label: string,
    onSelect: () => void | Promise<void>,
    options: { icon?: string; image?: string; onDelete?: () => void; deleteLabel?: string } = {}
  ): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'feed-pill-button';
    if (options.image) {
      const img = document.createElement('img');
      img.className = 'feed-pill-avatar';
      img.src = options.image;
      img.alt = '';
      button.appendChild(img);
    } else if (options.icon) {
      button.insertAdjacentHTML('beforeend', options.icon);
    }
    button.append(label);
    this.attachSuggestionClickHandler(button, onSelect);

    const onDelete = options.onDelete;
    if (!onDelete) return button;
    const wrapper = document.createElement('div');
    wrapper.className = 'feed-pill-button feed-pill-button--deletable';
    button.className = 'feed-pill-main';
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'feed-pill-delete';
    del.textContent = '×';
    del.setAttribute('aria-label', options.deleteLabel ?? `Remove ${label}`);
    del.title = options.deleteLabel ?? `Remove ${label}`;
    del.addEventListener('mousedown', (e) => e.preventDefault());
    del.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onDelete();
      wrapper.remove();
    });
    wrapper.append(button, del);
    return wrapper;
  }

  private createListButton(
    label: string,
    onSelect: () => void | Promise<void>,
    options: { subtitle?: string; leadingText?: string; leadingIcon?: string; leadingImage?: string; imageObjectFit?: string } = {}
  ): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'feed-list-button';

    if (options.leadingText || options.leadingIcon || options.leadingImage) {
      const leading = document.createElement('div');
      leading.className = 'feed-list-button__leading';

      if (options.leadingImage) {
        const normalizedImage = normalizeMediaUrl(options.leadingImage);
        if (normalizedImage) {
          const img = document.createElement('img');
          img.src = normalizedImage;
          img.alt = label;
          if (options.imageObjectFit) {
            img.style.objectFit = options.imageObjectFit as 'contain' | 'cover';
          }
          leading.appendChild(img);
        } else {
          console.warn('FeedContainer: Invalid leading image URL', { url: options.leadingImage, label });
        }
      } else if (options.leadingIcon) {
        leading.innerHTML = options.leadingIcon;
      } else if (options.leadingText) {
        leading.textContent = options.leadingText;
      }

      button.appendChild(leading);
    }

    const textContainer = document.createElement('div');
    textContainer.className = 'feed-list-button__text';
    if (!options.subtitle) {
      textContainer.style.gap = '0';
    }

    const title = document.createElement('div');
    title.className = 'feed-list-button__title';
    title.textContent = label;
    textContainer.appendChild(title);

    if (options.subtitle) {
      const subtitle = document.createElement('div');
      subtitle.className = 'feed-list-button__subtitle';
      subtitle.textContent = options.subtitle;
      textContainer.appendChild(subtitle);
    }

    button.appendChild(textContainer);

    this.attachSuggestionClickHandler(button, onSelect);

    return button;
  }

  private appendEmptyState(target: HTMLElement, message: string): void {
    const emptyState = document.createElement('div');
    emptyState.className = 'feed-empty-state';
    emptyState.textContent = message;
    target.appendChild(emptyState);
  }

  private createLoadingSkeletons(container: HTMLElement): HTMLElement {
    const section = this.createSuggestionSection(container, 'Suggested');
    const row = this.createPillRow(section);
    for (const width of [110, 150, 90, 130, 120, 100]) {
      const chip = document.createElement('div');
      chip.className = 'chip-skeleton feed-skeleton-chip';
      chip.dataset.suggestionSkeleton = 'true';
      chip.style.width = `${width}px`;
      row.appendChild(chip);
    }
    return section;
  }

  private applyPreset(next: Partial<FilterSnapshot>): void {
    this.filterState.replace(next);
    this.closeSuggestions();
    this.applyFilters();
  }

  private savedItems(): SavedItem[] {
    const searches: SavedItem[] = this.savedSearches.list().map((search) => ({
      key: `search:${search.id}`,
      name: search.name,
      icon: BOOKMARK_SVG_OUTLINE,
      apply: () => this.applyPreset(search),
      onDelete: () => this.savedSearches.delete(search.id),
    }));
    const filters: SavedItem[] = this.getApplicableSavedFilters().map((filter) => ({
      key: `filter:${filter.id}`,
      name: filter.name,
      icon: filter.mode === 'IMAGES' ? IMAGE_SVG : MARKER_SVG,
      apply: () => this.applyPreset({ savedFilter: filter }),
    }));
    return [...searches, ...filters];
  }

  private applySaved(item: SavedItem): void {
    this.recentSaved.record(item.key);
    item.apply();
  }

  private static readonly SAVED_ROW_LIMIT = 3;

  private createSavedSection(container: HTMLElement): void {
    const section = this.createSuggestionSection(container, 'Saved');
    const row = this.createPillRow(section);
    row.classList.add('feed-pill-row--single');

    row.appendChild(this.createPillButton('Favorites', async () => {
      const favoriteTagId = await this.favoritesManager.getFavoriteTagId().catch((error: unknown) => {
        console.error('Failed to load favorite tag', error);
        return null;
      });
      if (favoriteTagId) this.toggleFilter('tags', Number.parseInt(favoriteTagId, 10), 'Favorites');
      this.closeSuggestions();
    }, { icon: HEART_SVG_OUTLINE }));

    const items = this.savedItems();
    const shown = shuffle([...items]).slice(0, FeedContainer.SAVED_ROW_LIMIT);
    for (const item of shown) {
      row.appendChild(this.createPillButton(item.name, () => this.applySaved(item), { icon: item.icon }));
    }
    if (items.length > shown.length || items.some((item) => item.onDelete)) {
      const all = document.createElement('button');
      all.type = 'button';
      all.className = 'feed-section-action';
      all.textContent = `See all ${items.length} ›`;
      this.attachSuggestionClickHandler(all, () => this.renderAllSavedView(container));
      section.firstElementChild?.appendChild(all);
    }
  }

  private renderAllSavedView(container: HTMLElement): void {
    container.replaceChildren();
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'feed-panel-back';
    back.textContent = '← Saved';
    this.attachSuggestionClickHandler(back, () => this.reopenSuggestions?.());

    const items = this.savedItems().sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    const filter = document.createElement('input');
    filter.type = 'search';
    filter.className = 'feed-panel-filter';
    filter.placeholder = `Filter ${items.length} saved…`;
    filter.setAttribute('aria-label', 'Filter saved searches and filters');
    filter.autocomplete = 'off';

    const lists = document.createElement('div');
    lists.className = 'feed-panel-lists';
    const renderLists = (): void => {
      lists.replaceChildren();
      const needle = filter.value.trim().toLowerCase();
      const matching = needle ? items.filter((item) => item.name.toLowerCase().includes(needle)) : items;
      this.appendSavedRows(lists, 'My searches', matching.filter((item) => item.onDelete));
      this.appendSavedRows(lists, 'Stash filters', matching.filter((item) => !item.onDelete));
      if (matching.length === 0) this.appendEmptyState(lists, needle ? `Nothing saved matches "${filter.value.trim()}".` : 'Nothing saved yet.');
    };
    filter.addEventListener('input', renderLists);
    renderLists();

    container.append(back, filter, lists);
    if (container.parentElement) container.parentElement.scrollTop = 0;
    if (!isMobileDevice()) filter.focus({ preventScroll: true });
  }

  private appendSavedRows(container: HTMLElement, label: string, items: SavedItem[]): void {
    if (items.length === 0) return;
    const section = this.createSuggestionSection(container, `${label} · ${items.length}`);
    for (const item of items) {
      const row = this.createListButton(item.name, () => this.applySaved(item), { leadingIcon: item.icon });
      row.dataset.savedFilter = 'true';
      const onDelete = item.onDelete;
      if (!onDelete) {
        section.appendChild(row);
        continue;
      }
      const wrapper = document.createElement('div');
      wrapper.className = 'feed-list-row-with-delete';
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'feed-pill-delete';
      del.textContent = '×';
      del.title = `Delete saved search "${item.name}"`;
      del.setAttribute('aria-label', del.title);
      del.addEventListener('mousedown', (e) => e.preventDefault());
      del.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onDelete();
        wrapper.remove();
      });
      wrapper.append(row, del);
      section.appendChild(wrapper);
    }
  }

  private createSuggestedSection(
    container: HTMLElement,
    tags: Array<{ id: string; name: string }>,
    performers: Array<{ id: string; name: string; image_path?: string }>,
    keywords: string[] = [],
    likedPerformers?: ReadonlySet<string>,
  ): void {
    if (tags.length === 0 && performers.length === 0 && keywords.length === 0) return;
    const section = this.createSuggestionSection(container, 'Suggested');
    if (keywords.length > 0) {
      const row = this.createPillRow(section);
      for (const keyword of keywords) {
        const chip = this.createPillButton(keyword, () => {
          void this.applyVisualQuery({ mode: 'search', text: keyword });
        }, { icon: `<span class="sg-ai-badge">${SIMILAR_SVG}</span>` });
        chip.classList.add('feed-pill-button--ai');
        chip.title = `Find posts that look like “${keyword}”`;
        row.appendChild(chip);
      }
    }
    if (tags.length > 0) {
      const row = this.createPillRow(section);
      for (const tag of tags) row.appendChild(this.createEntityChip('tags', tag));
    }
    if (performers.length > 0) {
      const row = this.createPillRow(section);
      for (const performer of performers) {
        const chip = this.createEntityChip('performers', performer);
        if (likedPerformers?.has(performer.id)) chip.classList.add('feed-pill-button--ai');
        row.appendChild(chip);
      }
    }
  }

  private tasteCache?: { at: number; taste: Promise<Taste | null> };

  private getTaste(): Promise<Taste | null> {
    const now = Date.now();
    if (!this.tasteCache || now - this.tasteCache.at > 10 * 60 * 1000) {
      this.tasteCache = { at: now, taste: this.api.findTaste().catch(() => null) };
    }
    return this.tasteCache.taste;
  }

  private pickFrom<T extends { id: string }>(items: T[], selected: Map<number, string>, count: number): T[] {
    return shuffle(this.filterUnselected(items, selected)).slice(0, count);
  }

  private createEntityChip(kind: FilterKind, item: { id: string; name: string; image_path?: string }): HTMLElement {
    const id = Number.parseInt(item.id, 10);
    const image = kind === 'tags' ? undefined : normalizeMediaUrl(item.image_path ?? '') || undefined;
    const label = kind === 'tags' ? `#${item.name}` : `${image ? '' : '@'}${item.name}`;
    const chip = this.createPillButton(label, () => {
      this.toggleFilter(kind, id, item.name);
      chip.classList.toggle('feed-pill-button--selected', this.filterState[kind].has(id));
    }, { image });
    return chip;
  }

  private static readonly DATE_RANGE_KEYWORDS = ['created', 'new', 'recent', 'recently'];
  private static readonly DATE_RANGE_OPTIONS: Array<{ label: string; value: DateRangeFilter; word: string }> = [
    { label: 'This week', value: 'week', word: 'week' },
    { label: 'This month', value: 'month', word: 'month' },
    { label: 'This year', value: 'year', word: 'year' },
  ];

  private matchingDateRangeOptions(trimmedText: string): Array<{ label: string; value: DateRangeFilter }> {
    const q = trimmedText.toLowerCase();
    if (!q) return [];
    const genericMatch = FeedContainer.DATE_RANGE_KEYWORDS.some((k) => k.startsWith(q));
    return FeedContainer.DATE_RANGE_OPTIONS.filter((opt) => genericMatch || opt.word.startsWith(q));
  }

  private createMatchingDateRangeSection(container: HTMLElement, trimmedText: string): void {
    const matches = this.matchingDateRangeOptions(trimmedText);
    if (matches.length === 0) return;
    const section = this.createSuggestionSection(container, 'Created');
    for (const option of matches) {
      section.appendChild(this.createListButton(`Created ${option.label.toLowerCase()}`, () => {
        this.filterState.dateRange = option.value;
        this.closeSuggestions();
        this.onFiltersChanged();
      }));
    }
  }

  private createEntitySection(
    container: HTMLElement,
    kind: FilterKind,
    items: Array<{ id: string; name: string; image_path?: string }>,
    label: string
  ): void {
    if (items.length === 0) return;
    const section = this.createSuggestionSection(container, label);
    for (const item of items) {
      const id = Number.parseInt(item.id, 10);
      const image = kind === 'tags' ? undefined : normalizeMediaUrl(item.image_path ?? '') ?? undefined;
      const leading = kind === 'tags'
        ? { leadingText: '#' }
        : { leadingImage: image, leadingText: image ? undefined : item.name.charAt(0).toUpperCase(), imageObjectFit: kind === 'studios' ? 'contain' : undefined };
      const btn = this.createListButton(item.name, () => {
        this.toggleFilter(kind, id, item.name);
        btn.classList.toggle('feed-list-button--selected', this.filterState[kind].has(id));
      }, leading);
      btn.classList.toggle('feed-list-button--selected', this.filterState[kind].has(id));
      section.appendChild(btn);
    }
  }

  private createMarkersSection(container: HTMLElement, markers: Array<{ id: string; title: string }>): void {
    if (markers.length === 0) return;
    const section = this.createSuggestionSection(container, 'Marker titles');
    for (const marker of markers) {
      section.appendChild(this.createListButton(
        marker.title,
        () => this.applyPreset({ markerName: marker.title }),
        { leadingText: '▶' }
      ));
    }
  }

  private filterMarkersByName(markers: SceneMarker[]): SceneMarker[] {
    if (!this.filterState.markerName) return markers;
    const target = this.filterState.markerName.trim().toLowerCase();
    return markers.filter((marker) => (marker.title ?? '').trim().toLowerCase() === target);
  }

  private filterUnselected<T extends { id: string }>(items: T[], selectedIds: Map<number, string>): T[] {
    return items.filter((item) => {
      const id = Number.parseInt(item.id, 10);
      return !Number.isNaN(id) && !selectedIds.has(id);
    });
  }

  private async renderDefaultSuggestionsView(
    container: HTMLElement,
    suggestions: HTMLElement,
    ensureLatest: () => boolean
  ): Promise<void> {
    container.replaceChildren();

    await this.loadSavedFiltersIfNeeded();
    if (!ensureLatest()) return;

    if (!this.searchBarHides('saved')) this.createSavedSection(container);
    suggestions.style.display = 'flex';

    let loadingSection: HTMLElement | null = null;
    const loadingTimeout = setTimeout(() => {
      if (ensureLatest()) loadingSection = this.createLoadingSkeletons(container);
    }, 200);

    let freshTags: Array<{ id: string; name: string }> = [];
    let freshPerformers: Array<{ id: string; name: string; image_path?: string }> = [];
    let taste: Taste | null = null;
    try {
      taste = this.settings.aiSearch === true ? await this.getTaste() : null;
      if (this.preloadedTags.length > 0 && this.preloadedPerformers.length > 0) {
        freshTags = this.preloadedTags;
        freshPerformers = this.preloadedPerformers;
      } else {
        [freshTags, freshPerformers] = await Promise.all([
          this.api.searchMarkerTags('', 8),
          this.api.searchPerformers('', 8),
        ]);
      }
    } catch (error) {
      console.warn('Failed to fetch suggestions', error);
    }
    clearTimeout(loadingTimeout);
    (loadingSection as HTMLElement | null)?.remove();
    if (!ensureLatest()) return;
    if (this.searchBarHides('tags')) freshTags = [];
    if (this.searchBarHides('performers')) freshPerformers = [];

    if (taste && taste.keywords.length > 0) {
      const keywords = mixPicks(taste.keywords, toKeywords(freshTags, 30), (keyword) => keyword);
      const selected = new Set([...this.filterState.performers.keys()].map(String));
      const performers = mixPicks(taste.performers, freshPerformers, (performer) => performer.id, selected);
      this.createSuggestedSection(container, [], performers, keywords, new Set(taste.performers.map((p) => p.id)));
    } else {
      this.createSuggestedSection(
        container,
        this.pickFrom(freshTags, this.filterState.tags, 3),
        this.pickFrom(freshPerformers, this.filterState.performers, 3),
      );
    }

    if (container.children.length === 0) {
      this.appendEmptyState(container, 'No suggestions available yet.');
    }
    suggestions.scrollTop = 0;
  }

  private async renderSearchResultsView(
    container: HTMLElement,
    suggestions: HTMLElement,
    trimmedText: string,
    ensureLatest: () => boolean
  ): Promise<void> {
    container.replaceChildren();

    await this.loadSavedFiltersIfNeeded();
    if (!ensureLatest()) return;

    const needle = trimmedText.toLowerCase();
    const matchingSaved = this.recentSaved
      .order(this.savedItems(), (item) => item.key)
      .filter((item) => item.name.toLowerCase().includes(needle))
      .slice(0, 6);
    if (matchingSaved.length > 0 && !this.searchBarHides('saved')) {
      const section = this.createSuggestionSection(container, 'Saved');
      for (const item of matchingSaved) {
        const btn = this.createListButton(item.name, () => this.applySaved(item), { leadingIcon: item.icon });
        btn.dataset.savedFilter = 'true';
        section.appendChild(btn);
      }
    }

    this.createMatchingDateRangeSection(container, trimmedText);

    if (this.settings.aiSearch === true) {
      this.createSuggestionSection(container, 'Visual search').appendChild(this.createListButton(
        `Find “${trimmedText}”`,
        () => { void this.applyVisualQuery({ mode: 'search', text: trimmedText }); },
        { leadingText: '✨', subtitle: 'By what is in the picture' }
      ));
    }

    const searchMarkers = this.settings.searchMarkersByName === true;
    this.suggestionAbortController?.abort();
    this.suggestionAbortController = new AbortController();
    const signal = this.suggestionAbortController.signal;

    let tagItems: Array<{ id: string; name: string }> = [];
    let performerItems: Array<{ id: string; name: string; image_path?: string }> = [];
    let studioItems: Array<{ id: string; name: string; image_path?: string }> = [];
    let markerItems: Array<{ id: string; title: string }> = [];
    try {
      [tagItems, performerItems, studioItems, markerItems] = await Promise.all([
        this.api.searchMarkerTags(trimmedText, 20, signal),
        this.api.searchPerformers(trimmedText, 20, signal),
        this.api.searchStudios(trimmedText, 20, signal),
        searchMarkers ? this.api.searchMarkersByTitle(trimmedText, 20, signal) : Promise.resolve([]),
      ]);
    } catch (error) {
      console.warn('Failed to fetch search suggestions', error);
    }
    if (!ensureLatest()) return;

    const ranked = <T extends { id: string; name: string }>(items: T[], selected: Map<number, string>): T[] =>
      this.sortByMatchAccuracy(this.filterUnselected(items, selected), trimmedText);
    if (!this.searchBarHides('tags')) this.createEntitySection(container, 'tags', ranked(tagItems, this.filterState.tags), 'Tags');
    if (!this.searchBarHides('performers')) this.createEntitySection(container, 'performers', ranked(performerItems, this.filterState.performers), 'Performers');
    if (!this.searchBarHides('studios')) this.createEntitySection(container, 'studios', ranked(studioItems, this.filterState.studios), 'Studios');
    if (searchMarkers) {
      this.createMarkersSection(container, this.sortByMatchAccuracy(markerItems.map((m) => ({ ...m, name: m.title })), trimmedText));
    }

    if (container.children.length === 0) {
      this.appendEmptyState(container, `No matches found for "${trimmedText}".`);
    }
    suggestions.scrollTop = 0;
  }

  private searchBarHides(kind: 'tags' | 'performers' | 'studios' | 'saved'): boolean {
    if (this.settings.aiSearch !== true) return false;
    const setting = {
      tags: this.settings.aiHideSearchBarTags,
      performers: this.settings.aiHideSearchBarPerformers,
      studios: this.settings.aiHideSearchBarStudios,
      saved: this.settings.aiHideSearchBarSaved,
    }[kind];
    return setting === true;
  }

  private sortByMatchAccuracy<T extends { name: string; aliases?: string[] }>(items: T[], query: string): T[] {
    if (!query) return items;
    const q = query.toLowerCase();
    const score = (item: T): number => {
      const name = item.name.toLowerCase();
      if (name === q) return 0;
      if (name.startsWith(q)) return 1;
      const aliases = item.aliases ?? [];
      if (aliases.some((a) => a.toLowerCase() === q)) return 2;
      if (aliases.some((a) => a.toLowerCase().startsWith(q))) return 3;
      return 4;
    };
    return [...items].sort((a, b) => {
      const diff = score(a) - score(b);
      return diff === 0 ? a.name.toLowerCase().localeCompare(b.name.toLowerCase()) : diff;
    });
  }

  private createHeaderElement(): HTMLElement {
    const header = document.createElement('div');
    this.headerBar = header;
    header.className = 'feed-header-bar';
    
    header.style.maxWidth = `${this.settings.cardMaxWidth + 24}px`;
    header.style.setProperty('--sg-header-max', `${this.settings.cardMaxWidth + 24}px`);
    header.style.top = '0';
    header.style.transform = 'translateY(0)';
    
    const isStandalone = this.isStandaloneDisplay();
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    
    if (isStandalone && isIOS) {
      header.style.top = 'calc(env(safe-area-inset-top, 0px) * 0.7)';
      header.style.minHeight = '72px';
      header.style.height = 'auto';
    }
    
    return header;
  }

  private createHeaderInnerContainer(): HTMLElement {
    const headerInner = document.createElement('div');
    headerInner.className = 'feed-header-inner';
    headerInner.style.maxWidth = `${this.settings.cardMaxWidth}px`;
    return headerInner;
  }

  private createSearchArea(): HTMLElement {
    const searchArea = document.createElement('div');
    searchArea.className = 'feed-search-area';
    return searchArea;
  }

  private createTagHeader(): HTMLElement {
    const tagHeader = document.createElement('div');
    tagHeader.className = 'feed-filters__tag-header feed-tag-header';
    tagHeader.style.display = 'none';
    return tagHeader;
  }

  private createBrandContainer(headerInner: HTMLElement): HTMLElement {
    const brandContainer = document.createElement('div');
    brandContainer.className = 'feed-brand-container';
    brandContainer.title = 'Click to refresh feed';
    brandContainer.style.display = 'inline-flex';
    brandContainer.style.alignItems = 'center';
    brandContainer.style.padding = '6px 12px';
    brandContainer.style.height = '36px';
    brandContainer.style.borderRadius = THEME.radius.button;
    brandContainer.style.border = `1px solid ${THEME.colors.border}`;
    brandContainer.style.background = THEME.colors.backgroundSecondary;
    brandContainer.style.cursor = 'pointer';
    brandContainer.style.transition = 'background 0.2s ease, border-color 0.2s ease, color 0.2s ease';

    const brand = document.createElement('span');
    brand.className = 'feed-brand-text';
    setIcon(brand, STASHGIFS_LOGO_SVG);
    brand.style.color = 'var(--color-accent)';
    brand.style.display = 'inline-flex';
    brand.style.alignItems = 'center';

    brandContainer.addEventListener('mouseenter', () => {
      brandContainer.style.background = THEME.colors.surfaceHover;
      brandContainer.style.borderColor = THEME.colors.accentPrimary;
    });

    brandContainer.addEventListener('mouseleave', () => {
      brandContainer.style.background = THEME.colors.backgroundSecondary;
      brandContainer.style.borderColor = THEME.colors.border;
    });

    brandContainer.addEventListener('click', () => {
      void this.applyDefaultFilter().then(() => {
        this.filterHistory.push();
        return this.refreshFeed();
      }).catch((e) => console.error('Failed to refresh feed', e));
    });
    
    brandContainer.appendChild(brand);
    headerInner.appendChild(brandContainer);
    return brandContainer;
  }

  private setupSearchInput(): {
    inputWrapper: HTMLElement;
    queryInput: HTMLInputElement;
    placeholderWrapper: HTMLElement;
    updatePlaceholderVisibility: () => void;
  } {
    const inputWrapper = document.createElement('div');
    inputWrapper.className = 'feed-input-wrapper';

    const queryInput = this.createQueryInput();
    const placeholderSetup = this.setupPlaceholderAnimation(queryInput);
    const placeholderWrapper = placeholderSetup.placeholderWrapper;

    inputWrapper.appendChild(placeholderWrapper);

    this.setupInputEventHandlers(queryInput, placeholderWrapper, placeholderSetup);

    return {
      inputWrapper,
      queryInput,
      placeholderWrapper,
      updatePlaceholderVisibility: placeholderSetup.updatePlaceholderVisibility,
    };
  }

  private createQueryInput(): HTMLInputElement {
    const queryInput = document.createElement('input');
    queryInput.type = 'text';
    queryInput.placeholder = '';
    queryInput.className = 'feed-filters__input';
    queryInput.name = 'stashgifs-feed-search';
    queryInput.setAttribute('autocomplete', 'off');
    queryInput.setAttribute('autocapitalize', 'none');
    queryInput.setAttribute('autocorrect', 'off');
    queryInput.spellcheck = false;
    queryInput.setAttribute('aria-label', 'Search performers, tags and filters');
    return queryInput;
  }

  private setupPlaceholderAnimation(queryInput: HTMLInputElement): {
    placeholderWrapper: HTMLElement;
    updatePlaceholderVisibility: () => void;
    startPlaceholderAnimation: () => void;
    stopPlaceholderAnimation: () => void;
  } {
    const dynamicPlaceholders = ['performers', 'tags', 'filters', 'favorites'];
    
    const placeholderWrapper = document.createElement('div');
    placeholderWrapper.id = 'feed-search-placeholder';
    placeholderWrapper.className = 'feed-placeholder-wrapper';
    
    const staticText = document.createElement('span');
    staticText.textContent = 'Search ';
    staticText.style.display = 'inline-block';
    staticText.style.marginRight = '4px';
    
    const mlText = document.createElement('span');
    mlText.className = 'feed-placeholder-ml';
    mlText.textContent = 'anything';

    const dynamicContainer = document.createElement('span');
    dynamicContainer.className = 'feed-placeholder-dynamic';
    dynamicContainer.style.display = 'inline-block';
    dynamicContainer.style.position = 'relative';
    dynamicContainer.style.overflow = 'hidden';
    dynamicContainer.style.verticalAlign = 'top';
    dynamicContainer.style.minWidth = '80px';
    
    let currentPlaceholderIndex = 0;
    let placeholderText: HTMLElement | null = null;
    
    const createPlaceholderText = (text: string, isEntering: boolean = false) => {
      const textEl = document.createElement('span');
      textEl.textContent = text;
      textEl.style.display = 'inline-block';
      textEl.style.transition = 'transform 0.5s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.5s ease';
      textEl.style.transform = isEntering ? 'translateX(100%)' : 'translateX(0)';
      textEl.style.opacity = isEntering ? '0' : '1';
      textEl.style.whiteSpace = 'nowrap';
      textEl.style.fontWeight = 'bold';
      textEl.style.color = THEME.colors.accentPrimary;
      return textEl;
    };
    
    if (dynamicPlaceholders[0]) {
      placeholderText = createPlaceholderText(dynamicPlaceholders[0]);
      dynamicContainer.appendChild(placeholderText);
    }
    
    placeholderWrapper.appendChild(staticText);
    placeholderWrapper.appendChild(dynamicContainer);
    placeholderWrapper.appendChild(mlText);
    
    const updatePlaceholderVisibility = () => {
      if (queryInput.value || document.activeElement === queryInput) {
        placeholderWrapper.style.display = 'none';
      } else {
        placeholderWrapper.style.display = 'block';
      }
    };
    
    const updatePlaceholder = () => {
      if (!placeholderText || !dynamicContainer) return;
      
      placeholderText.style.transform = 'translateX(-100%)';
      placeholderText.style.opacity = '0';
      
      setTimeout(() => {
        placeholderText?.remove();
        currentPlaceholderIndex = (currentPlaceholderIndex + 1) % dynamicPlaceholders.length;
        const nextPlaceholder = dynamicPlaceholders[currentPlaceholderIndex];
        if (nextPlaceholder) {
          placeholderText = createPlaceholderText(nextPlaceholder, true);
          dynamicContainer.appendChild(placeholderText);
        }
        
        void dynamicContainer.offsetHeight;
        
        setTimeout(() => {
          if (placeholderText) {
            placeholderText.style.transform = 'translateX(0)';
            placeholderText.style.opacity = '1';
          }
        }, 10);
      }, 250);
    };
    
    const startPlaceholderAnimation = () => {
      if (this.placeholderAnimationInterval) return;
      this.placeholderAnimationInterval = setInterval(() => {
        if (document.activeElement !== queryInput && !queryInput.value) {
          updatePlaceholder();
        }
      }, 3000);
    };
    
    const stopPlaceholderAnimation = () => {
      if (this.placeholderAnimationInterval) {
        clearInterval(this.placeholderAnimationInterval);
        this.placeholderAnimationInterval = undefined;
      }
    };
    
    setTimeout(() => {
      if (document.activeElement !== queryInput && !queryInput.value) {
        startPlaceholderAnimation();
      }
    }, 1000);
    
    return {
      placeholderWrapper,
      updatePlaceholderVisibility,
      startPlaceholderAnimation,
      stopPlaceholderAnimation,
    };
  }

  private setupInputEventHandlers(
    queryInput: HTMLInputElement,
    placeholderWrapper: HTMLElement,
    placeholderSetup: ReturnType<typeof this.setupPlaceholderAnimation>
  ): void {
    queryInput.addEventListener('focus', () => {
      placeholderSetup.stopPlaceholderAnimation();
      placeholderSetup.updatePlaceholderVisibility();
    });
    
    queryInput.addEventListener('blur', () => {
      placeholderSetup.updatePlaceholderVisibility();
      if (!queryInput.value) {
        setTimeout(() => placeholderSetup.startPlaceholderAnimation(), 500);
      }
    });
    
    queryInput.addEventListener('input', () => {
      placeholderSetup.updatePlaceholderVisibility();
      if (queryInput.value) {
        placeholderSetup.stopPlaceholderAnimation();
      } else {
        setTimeout(() => placeholderSetup.startPlaceholderAnimation(), 500);
      }
    });
  }

  private createHeaderIconButton(icon: string, title: string, ariaLabel: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'feed-header-icon-btn';
    button.title = title;
    button.setAttribute('aria-label', ariaLabel);
    button.style.padding = '10px 12px';
    button.style.borderRadius = THEME.radius.button;
    button.style.border = `1px solid ${THEME.colors.border}`;
    button.style.background = THEME.colors.backgroundSecondary;
    button.style.color = THEME.colors.iconInactive;
    button.style.cursor = 'pointer';
    button.style.display = 'inline-flex';
    button.style.alignItems = 'center';
    button.style.justifyContent = 'center';
    button.style.flexShrink = '0';
    button.style.transition = 'background 0.2s ease, border-color 0.2s ease, color 0.2s ease';
    setIcon(button, icon);

    button.addEventListener('mouseenter', () => {
      button.style.color = THEME.colors.textPrimary;
      button.style.background = THEME.colors.surfaceHover;
      button.style.borderColor = THEME.colors.border;
    });
    button.addEventListener('mouseleave', () => {
      button.style.color = THEME.colors.iconInactive;
      button.style.background = THEME.colors.backgroundSecondary;
      button.style.borderColor = THEME.colors.border;
    });
    button.addEventListener('click', onClick);
    return button;
  }

  private static readonly UPDATE_CHECK_DELAY_MS = 15_000;
  private stashGifsUpdate?: { version: string; sourceURL: string };

  private async checkForUpdate(settingsButton: HTMLButtonElement): Promise<void> {
    this.stashGifsUpdate = await this.api.stashGifsUpdate().catch(() => undefined);
    if (!this.stashGifsUpdate) return;
    const dot = document.createElement('span');
    dot.setAttribute('aria-hidden', 'true');
    dot.style.cssText = `position: absolute; top: 6px; right: 6px; width: 8px; height: 8px; border-radius: 50%; background: ${THEME.colors.accentPrimary};`;
    settingsButton.style.position = 'relative';
    settingsButton.appendChild(dot);
    settingsButton.title = `Settings · StashGifs ${this.stashGifsUpdate.version} is available`;
  }

  private async openSettings(section?: string): Promise<void> {
    if (this.isOpeningSettings || this.settingsContainer) return;
    this.isOpeningSettings = true;
    let SettingsPageCtor: typeof SettingsPage;
    try {
      ({ SettingsPage: SettingsPageCtor } = await import('./SettingsPage.js'));
    } catch (error) {
      console.error('Failed to load settings', error);
      showToast('Failed to open settings. Please reload the page.');
      return;
    } finally {
      this.isOpeningSettings = false;
    }
    if (!this.settingsContainer) {
      this.settingsContainer = document.createElement('div');
      document.body.appendChild(this.settingsContainer);
    }

    this.playback?.hold();
    SettingsPageCtor.mount(
      this.settingsContainer,
      this.settings,
      (query, signal, ids) => this.api.findGalleries(query, 30, signal, ids),
      (newSettings) => this.applySettings(newSettings, true),
      () => {
        this.settingsContainer?.remove();
        this.settingsContainer = undefined;
        this.playback?.release();
      },
      (query, signal) => this.api.findTagsForSelect(query, 30, signal),
      section,
      () => this.loadSavedFiltersIfNeeded().then(() => this.savedFiltersCache),
      this.stashGifsUpdate && { version: this.stashGifsUpdate.version, install: () => this.api.updateStashGifs(this.stashGifsUpdate!.sourceURL) },
    );
  }

  private createHeaderBar(): void {
    const header = this.createHeaderElement();
    const headerInner = this.createHeaderInnerContainer();

    this.createBrandContainer(headerInner);

    const searchArea = this.createSearchArea();
    
    const searchAndSettingsContainer = document.createElement('div');
    searchAndSettingsContainer.style.display = 'flex';
    searchAndSettingsContainer.style.alignItems = 'center';
    searchAndSettingsContainer.style.gap = '8px';
    searchAndSettingsContainer.style.width = '100%';
    searchAndSettingsContainer.style.minWidth = '0';
    searchAndSettingsContainer.style.position = 'relative';
    
    searchAndSettingsContainer.appendChild(searchArea);

    const settingsButton = this.createHeaderIconButton(SETTINGS_SVG, 'Settings', 'Open settings', () => void this.openSettings());
    searchAndSettingsContainer.appendChild(settingsButton);
    setTimeout(() => void this.checkForUpdate(settingsButton), FeedContainer.UPDATE_CHECK_DELAY_MS);
    
    headerInner.appendChild(searchAndSettingsContainer);
    searchAndSettingsContainer.classList.add('feed-header-main');
    headerInner.appendChild(this.createFeedTabs());
    header.appendChild(headerInner);
    void this.refreshFeedTabs();

    const activePillsBar = document.createElement('div');
    activePillsBar.className = 'feed-filters__active-pills';
    activePillsBar.style.display = 'none';
    activePillsBar.style.flexWrap = 'wrap';
    activePillsBar.style.gap = '6px';
    activePillsBar.style.padding = '4px 0 4px';
    activePillsBar.style.boxSizing = 'border-box';
    activePillsBar.style.justifyContent = 'center';
    header.appendChild(activePillsBar);
    this.activePillsBar = activePillsBar;

    const tagHeader = this.createTagHeader();

    const inputSetup = this.setupSearchInput();
    const inputWrapper = inputSetup.inputWrapper;
    const queryInput = inputSetup.queryInput;
    const updatePlaceholderVisibility = inputSetup.updatePlaceholderVisibility;
    this.updatePlaceholderVisibilityRef = updatePlaceholderVisibility;

    inputWrapper.appendChild(queryInput);

    const suggestions = document.createElement('div');
    suggestions.className = 'feed-filters__suggestions hide-scrollbar';
    suggestions.style.position = 'fixed';
    suggestions.style.setProperty('inset', '0');
    suggestions.style.top = '0';
    suggestions.style.left = '0';
    suggestions.style.right = '0';
    suggestions.style.bottom = '0';
    suggestions.style.zIndex = '1000';
    suggestions.style.display = 'none';
    suggestions.style.flexDirection = 'column';
    suggestions.style.background = THEME.colors.overlay;
    suggestions.style.backdropFilter = 'blur(20px) saturate(180%)';
    suggestions.style.setProperty('-webkit-backdrop-filter', 'blur(20px) saturate(180%)');
    suggestions.style.overflowY = 'auto';
    suggestions.style.padding = '0';
    suggestions.style.boxSizing = 'border-box';

    searchArea.appendChild(inputWrapper);
    searchArea.appendChild(tagHeader);
    document.body.appendChild(suggestions);

    const existingHeader = this.scrollContainer.querySelector('.feed-header-bar');
    if (existingHeader) {
      this.scrollContainer.replaceChild(header, existingHeader);
    } else {
      this.scrollContainer.insertBefore(header, this.scrollContainer.firstChild);
    }

    const updateSearchBarDisplay = () => {
      tagHeader.style.display = 'none';
      queryInput.readOnly = false;
      queryInput.style.opacity = '1';
      queryInput.style.paddingLeft = '14px';
      this.updateQueryInputDisplay();
    };

    let suggestionsRequestId = 0;
    let pendingSuggestionsFetch: Promise<void> | null = null;

    const triggerFetchSuggestions = (text: string, forceShow: boolean): Promise<void> => {
      const p = fetchAndShowSuggestions(text, forceShow);
      pendingSuggestionsFetch = p;
      void p.finally(() => { if (pendingSuggestionsFetch === p) pendingSuggestionsFetch = null; });
      return p;
    };

    this.reopenSuggestions = () => { void triggerFetchSuggestions('', true); };
    this.alignSuggestions = () => {
      const container = suggestions.firstElementChild as HTMLElement | null;
      if (!container || suggestions.style.display === 'none' || globalThis.innerWidth <= 768) return;
      const box = inputWrapper.getBoundingClientRect();
      if (box.width === 0) return;
      const panelLeft = suggestions.getBoundingClientRect().left + (Number.parseFloat(getComputedStyle(suggestions).paddingLeft) || 0);
      Object.assign(container.style, {
        width: `${box.width}px`,
        maxWidth: 'none',
        marginLeft: `${box.left - panelLeft}px`,
        marginRight: '0',
        paddingLeft: '0',
        paddingRight: '0',
      });
    };
    globalThis.addEventListener('resize', this.alignSuggestions);

    const debouncedFetchSuggestions = debounce((text: string, forceShow: boolean) => {
      void triggerFetchSuggestions(text, forceShow);
    }, 150);
    
    const prepareSuggestionsPanel = (panel: HTMLElement, ensureLatest: () => boolean): boolean => {
      if (!ensureLatest()) {
        return false;
      }

      panel.style.display = 'none';
      while (panel.firstChild) {
        panel.firstChild.remove();
      }

      if (!ensureLatest()) {
        return false;
      }

      this.setHeaderOverlayState(true);
      panel.style.setProperty('padding-top', this.getSuggestionsTopOffset(), 'important');
      panel.style.display = 'flex';

      return ensureLatest();
    };

    const getViewportConfig = () => {
      const isMobileViewport = globalThis.innerWidth <= 768;
      return {
        isMobileViewport,
        maxContentWidth: isMobileViewport ? '100%' : '640px',
        horizontalPadding: isMobileViewport ? 16 : 24,
        topPadding: 0,
      };
    };

    const createSuggestionsContainer = (config: ReturnType<typeof getViewportConfig>): HTMLElement => {
      const container = document.createElement('div');
      container.style.display = 'flex';
      container.style.flexDirection = 'column';
      container.style.gap = '24px';
      container.style.width = '100%';
      container.style.maxWidth = config.maxContentWidth;
      container.style.margin = '0 auto';
      container.style.boxSizing = 'border-box';
      container.style.paddingTop = `${config.topPadding}px`;
      container.style.paddingLeft = `${config.horizontalPadding}px`;
      container.style.paddingRight = `${config.horizontalPadding}px`;
      container.style.paddingBottom = config.isMobileViewport ? '32px' : '48px';
      container.style.minHeight = '100%';
      return container;
    };

    const fetchAndShowSuggestions = async (text: string, forceShow: boolean = false) => {
      const trimmedText = text.trim();
      const requestId = ++suggestionsRequestId;
      const ensureLatest = () => requestId === suggestionsRequestId;

      if (!prepareSuggestionsPanel(suggestions, ensureLatest)) {
        return;
      }

      const viewportConfig = getViewportConfig();
      const container = createSuggestionsContainer(viewportConfig);
      suggestions.appendChild(container);
      this.alignSuggestions();
      suggestions.scrollTop = 0;

      if (forceShow || trimmedText.length < 2) {
        await this.renderDefaultSuggestionsView(container, suggestions, ensureLatest);
      } else {
        await this.renderSearchResultsView(container, suggestions, trimmedText, ensureLatest);
      }
    };
    
    queryInput.addEventListener('keydown', (e) => {
      if (!(e instanceof KeyboardEvent) || e.key !== 'Enter') return;

      const text = queryInput.value.trim();

      if (!text) {
        this.closeSuggestions();
        return;
      }

      e.preventDefault();

      void triggerFetchSuggestions(text, false).then(() => {
        if (queryInput.value.trim() !== text) return;
        const firstResult = suggestions.querySelector(
          'button.feed-list-button:not(.feed-list-button--selected):not([data-saved-filter]), button.feed-suggestion-chip:not(.feed-suggestion-chip--selected)'
        ) as HTMLButtonElement | null;
        if (firstResult) firstResult.click();
        queryInput.blur();
      });
    });
    
    let focusHandled = false;
    let clickHandled = false;

    const focusInputSafely = (input: HTMLInputElement) => {
      try {
        input.focus({ preventScroll: true } as FocusOptions);
      } catch {
        input.focus();
      }
    };

    const prepareSearchForInput = () => {
      this.preloadSuggestions().catch((e) => console.warn('Suggestion preload refresh failed', e));
      queryInput.style.background = THEME.colors.surface;
      queryInput.style.borderColor = THEME.colors.border;
      queryInput.value = '';
      void triggerFetchSuggestions('', true);
    };

    const handleFocus = () => {
      if (clickHandled) {
        clickHandled = false;
        return;
      }
      if (focusHandled) return;
      focusHandled = true;
      
      prepareSearchForInput();
      setTimeout(() => { focusHandled = false; }, 100);
    };

    const handleMobileClick = (e: MouseEvent) => {
      e.stopPropagation();
      if (document.activeElement !== queryInput) {
        focusInputSafely(queryInput);
      }
      if (!focusHandled) {
        clickHandled = true;
        prepareSearchForInput();
      }
    };

    const handleDesktopClick = (e: MouseEvent) => {
      e.stopPropagation();
      clickHandled = true;
      focusInputSafely(queryInput);
      prepareSearchForInput();
      setTimeout(() => { clickHandled = false; }, 100);
    };

    const handleMobileTouchEnd = (e: TouchEvent) => {
      e.stopPropagation();
      focusInputSafely(queryInput);
      handleFocus();
    };
    
    const isMobile = isMobileDevice();
    
    if (isMobile) {
      queryInput.addEventListener('touchend', handleMobileTouchEnd, { passive: false });
      queryInput.addEventListener('click', handleMobileClick);
    } else {
      queryInput.addEventListener('click', handleDesktopClick);
    }
    
    queryInput.addEventListener('focus', handleFocus);
    
    queryInput.addEventListener('blur', () => {
      updateSearchBarDisplay();
      this.applyReelHeaderStyles();
    });
    
    queryInput.addEventListener('input', () => {
      debouncedFetchSuggestions(queryInput.value, false);
    });

    suggestions.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (!target.closest('button, input, a, select, textarea')) {
        this.closeSuggestions();
      }
    });
    
    this.registerSuggestionsOutsideHandlers(searchArea, suggestions);

    updateSearchBarDisplay();
  }

  private registerSuggestionsOutsideHandlers(searchArea: HTMLElement, suggestions: HTMLElement): void {
    let clickHandlerTimeout: number | null = null;
    const handleClickOutside = (e: Event) => {
      if (clickHandlerTimeout !== null) {
        clearTimeout(clickHandlerTimeout);
      }

      clickHandlerTimeout = (globalThis.setTimeout(() => {
        const isSuggestionsVisible = suggestions.style.display !== 'none';
        const clickedInsideSearch = searchArea.contains(e.target as Node);
        const clickedInsideSuggestions = suggestions.contains(e.target as Node);

        const target = e.target as HTMLElement;
        const clickedOnHeaderButton = target.closest('button') &&
          (target.closest('.feed-header-bar') || target.closest('header'));

        if (isSuggestionsVisible && !clickedInsideSearch && !clickedInsideSuggestions && !clickedOnHeaderButton) {
          this.closeSuggestions();
        }
      }, 0) as unknown as number);
    };

    if (this.suggestionsClickOutsideHandler) {
      document.removeEventListener('click', this.suggestionsClickOutsideHandler);
    }
    this.suggestionsClickOutsideHandler = handleClickOutside;
    document.addEventListener('click', handleClickOutside);

    const isMobileDeviceLocal = isMobileDevice();
    if (this.suggestionsTouchOutsideHandler) {
      document.removeEventListener('touchend', this.suggestionsTouchOutsideHandler);
      this.suggestionsTouchOutsideHandler = undefined;
    }
    if (isMobileDeviceLocal) {
      this.suggestionsTouchOutsideHandler = handleClickOutside;
      document.addEventListener('touchend', handleClickOutside, { passive: true });
    }
  }

  private toggleFilter(kind: FilterKind, id: number, name: string): void {
    this.filterState.savedFilter = undefined;
    const selected = this.filterState[kind];
    if (selected.has(id)) {
      selected.delete(id);
    } else {
      selected.set(id, name);
    }
    this.releaseSearchInput();
    this.onFiltersChanged();
  }

  private leaveForYouForSearch(): void {
    const searching = this.filterState.savableCount > 0 || this.filterState.savedFilter !== undefined;
    if (searching && this.filterState.visual?.mode === 'foryou') this.filterState.visual = undefined;
  }

  private onFiltersChanged(): void {
    this.openFeedKey = undefined;
    this.leaveForYouForSearch();
    this.updateActivePills();
    this.debouncedApplyFilters();
  }

  private updateQueryInputDisplay(): void {
    const queryInput = this.container.querySelector<HTMLInputElement>('.feed-filters__input');
    if (queryInput && document.activeElement !== queryInput) queryInput.value = '';
    this.updatePlaceholderVisibilityRef?.();
    this.updateActivePills();
  }

  private buildCurrentFilterOptions(query?: string): FilterOptions {
    return this.filterState.toFilterOptions({
      limit: FeedContainer.CONTENT_LOAD_LIMIT,
      includeSubtags: !!this.settings.includeSubtags,
      query,
    });
  }

  private applyFilters(): void {
    this.openFeedKey = undefined;
    this.leaveForYouForSearch();
    this.updateQueryInputDisplay();
    this.currentFilters = this.buildCurrentFilterOptions();
    this.filterHistory.push();
    this.scrollToTop();
    this.loadVideos(this.currentFilters, false).catch((e) => console.error('Apply filters failed', e));
  }

  private createPillWord(text: string): HTMLElement {
    const sep = document.createElement('span');
    sep.textContent = text;
    sep.setAttribute('aria-hidden', 'true');
    sep.style.cssText = `font-size:11px;color:${THEME.colors.textSecondary};align-self:center;flex-shrink:0;padding:0 2px;`;
    return sep;
  }

  private appendSavedFilterPill(): void {
    const saved = this.filterState.savedFilter;
    if (!saved) return;
    this.activePillsBar!.appendChild(this.createActivePill(saved.name, () => {
      this.filterState.savedFilter = undefined;
      this.onFiltersChanged();
    }, { icon: saved.mode === 'IMAGES' ? IMAGE_SVG : MARKER_SVG }));
  }

  private appendMarkerNamePill(): void {
    if (!this.filterState.markerName) return;
    this.activePillsBar!.appendChild(this.createActivePill(`▶ ${this.filterState.markerName}`, () => {
      this.filterState.markerName = undefined;
      this.onFiltersChanged();
    }));
  }

  private appendDateRangePill(): void {
    const range = this.filterState.dateRange;
    const option = FeedContainer.DATE_RANGE_OPTIONS.find((o) => o.value === range);
    if (!option) return;
    this.activePillsBar!.appendChild(this.createActivePill(`📅 ${option.label}`, () => {
      this.filterState.dateRange = undefined;
      this.onFiltersChanged();
    }));
  }

  private static readonly PILL_JOINS: Record<FilterKind, { prefix: string; first: string; between: string }> = {
    tags: { prefix: '#', first: '', between: '' },
    performers: { prefix: '@', first: 'with', between: 'and' },
    studios: { prefix: '', first: 'by', between: 'or' },
  };

  private appendEntityPills(): void {
    let hasPrior = false;
    for (const kind of ['tags', 'performers', 'studios'] as const) {
      const { prefix, first, between } = FeedContainer.PILL_JOINS[kind];
      let index = 0;
      for (const [id, name] of this.filterState[kind]) {
        const word = index === 0 ? (hasPrior ? first : '') : between;
        if (word) this.activePillsBar!.appendChild(this.createPillWord(word));
        this.activePillsBar!.appendChild(this.createActivePill(`${prefix}${name}`, () => {
          this.filterState[kind].delete(id);
          this.onFiltersChanged();
        }));
        index++;
      }
      if (index > 0) hasPrior = true;
    }
  }

  private updateActivePills(): void {
    if (!this.activePillsBar) return;

    while (this.activePillsBar.firstChild) {
      this.activePillsBar.firstChild.remove();
    }

    this.updateFeedTabs();
    const feed = this.feedTabs?.hidden === false ? this.activeFeedKey() : undefined;
    const total = feed?.includes(':') ? 0 : this.filterState.pillCount - (this.filterState.visual?.mode === 'foryou' ? 1 : 0);
    if (total === 0) {
      this.activePillsBar.style.display = 'none';
      return;
    }

    this.activePillsBar.style.display = 'flex';
    this.appendSavedFilterPill();
    this.appendVisualPill();
    this.appendMarkerNamePill();
    this.appendDateRangePill();
    this.appendEntityPills();

    if (this.saveSearchInputVisible) {
      this.activePillsBar.appendChild(this.buildSaveSearchInput());
    } else if (this.filterState.savableCount > 0) {
      this.activePillsBar.appendChild(this.createActivePill('Save', () => this.showSaveSearchInput(), { secondary: true }));
    }

    if (total >= 2) {
      this.activePillsBar.appendChild(this.createActivePill('Clear all', () => {
        this.filterState.reset();
        this.onFiltersChanged();
      }, { secondary: true }));
    }

    const panel = document.querySelector<HTMLElement>('.feed-filters__suggestions');
    if (panel && panel.style.display !== 'none') {
      panel.style.setProperty('padding-top', this.getSuggestionsTopOffset(), 'important');
    }
  }

  private showSaveSearchInput(): void {
    this.saveSearchInputVisible = true;
    this.updateActivePills();
    const input = this.activePillsBar?.querySelector<HTMLInputElement>('.feed-save-search-input');
    input?.focus();
  }

  private buildSaveSearchInput(): HTMLElement {
    const wrap = document.createElement('div');
    Object.assign(wrap.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '4px',
      flexShrink: '0',
    });

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Name this search…';
    input.className = 'feed-save-search-input';
    input.name = 'stashgifs-save-search-name';
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-label', 'Name this search');
    Object.assign(input.style, {
      height: '28px',
      padding: '0 8px',
      borderRadius: '14px',
      border: `1px solid ${THEME.colors.border}`,
      background: THEME.colors.backgroundSecondary,
      color: THEME.colors.textPrimary,
      fontSize: THEME.typography.sizeMeta,
      fontFamily: THEME.typography.fontFamily,
      outline: 'none',
      width: '140px',
      minWidth: '0',
    });

    const confirm = (): void => {
      const name = input.value.trim();
      this.saveSearchInputVisible = false;
      if (name) this.savedSearches.save(name, this.filterState.toSnapshot());
      this.updateActivePills();
    };

    const cancel = (): void => {
      this.saveSearchInputVisible = false;
      this.updateActivePills();
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); confirm(); }
      if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    });

    input.addEventListener('blur', () => {
      if (this.saveSearchInputVisible) cancel();
    });

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.textContent = '✓';
    confirmBtn.setAttribute('aria-label', 'Save search');
    confirmBtn.addEventListener('mousedown', (e) => { e.preventDefault(); });
    confirmBtn.addEventListener('click', confirm);
    Object.assign(confirmBtn.style, {
      height: '28px',
      width: '28px',
      borderRadius: '50%',
      border: 'none',
      background: THEME.colors.accentPrimary,
      color: THEME.colors.onAccent,
      cursor: 'pointer',
      fontSize: '14px',
      flexShrink: '0',
    });

    wrap.append(input, confirmBtn);
    return wrap;
  }

  private getSuggestionsTopOffset(): string {
    const h = this.headerBar?.getBoundingClientRect().bottom ?? 80;
    return `${Math.ceil(h)}px`;
  }

  private releaseSearchInput(): void {
    this.container.querySelector<HTMLInputElement>('.feed-filters__input')?.blur();
  }

  private createActivePill(label: string, onClick: () => void, options: { secondary?: boolean; icon?: string } = {}): HTMLElement {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'feed-active-pill';
    pill.style.display = 'inline-flex';
    pill.style.alignItems = 'center';
    pill.style.gap = '4px';
    pill.style.padding = '3px 8px 3px 10px';
    pill.style.borderRadius = '999px';
    pill.style.border = 'none';
    pill.style.fontSize = '12px';
    pill.style.lineHeight = '1.4';
    pill.style.cursor = 'pointer';
    pill.style.whiteSpace = 'nowrap';
    pill.style.maxWidth = '200px';
    pill.style.overflow = 'hidden';
    pill.style.textOverflow = 'ellipsis';
    pill.style.transition = 'opacity 0.15s ease';

    if (options.secondary) {
      pill.style.background = THEME.colors.backgroundSecondary;
      pill.style.color = THEME.colors.textSecondary;
      pill.style.border = `1px solid ${THEME.colors.border}`;
      pill.textContent = label;
    } else {
      pill.style.background = THEME.colors.accentPrimary;
      pill.style.color = THEME.colors.onAccent;

      const labelSpan = document.createElement('span');
      labelSpan.style.overflow = 'hidden';
      labelSpan.style.textOverflow = 'ellipsis';
      labelSpan.textContent = label;
      if (options.icon) pill.insertAdjacentHTML('afterbegin', options.icon);

      const xBtn = document.createElement('span');
      xBtn.textContent = '×';
      xBtn.style.fontSize = '14px';
      xBtn.style.lineHeight = '1';
      xBtn.style.opacity = '0.8';
      xBtn.style.flexShrink = '0';

      pill.appendChild(labelSpan);
      pill.appendChild(xBtn);
    }

    pill.addEventListener('mousedown', (e) => e.preventDefault());
    pill.addEventListener('click', onClick);
    return pill;
  }

  async init(filters?: FilterOptions): Promise<void> {
    if (!filters) await this.applyDefaultFilter();
    this.filterHistory.start();

    this.ratingConfigReady = this.api.getUIConfiguration()
      .then((config) => { this.ratingSystemConfig = config || { type: 'stars', starPrecision: 'full' }; })
      .catch((error) => {
        console.warn('Failed to load rating system configuration, using defaults', error);
        this.ratingSystemConfig = { type: 'stars', starPrecision: 'full' };
      });
    if (filters) this.currentFilters = filters;
    await this.refreshFeed();
    if (this.posts.size === 0) {
      await this.loadVideos(this.currentFilters, false, undefined, true);
    }
    
    if (globalThis.window !== undefined) {
      const suggestionDelay = 5000;
      globalThis.setTimeout(() => {
        this.preloadSuggestions().catch((e) => console.warn('Preload suggestions failed', e));
      }, suggestionDelay);
    }
  }

  private async preloadSuggestions(): Promise<void> {
    if (this.isPreloading) {
      return;
    }

    this.isPreloading = true;
    try {
      const [tags, performers] = await Promise.all([
        this.api.searchMarkerTags('', 20),
        this.api.searchPerformers('', 20),
        this.loadSavedFiltersIfNeeded()
      ]);

      this.preloadedTags = tags;
      this.preloadedPerformers = performers;
    } catch (error) {
      console.warn('Failed to preload suggestions:', error);
    } finally {
      this.isPreloading = false;
    }
  }

  private prepareLoadVideos(signal?: AbortSignal, append: boolean = false): AbortSignal {
    if (!append && this.activeLoadVideosAbortController) {
      this.activeLoadVideosAbortController.abort();
      this.cleanupLoadObservers();
      this.stopLoadingVideos();
      this.activeLoadVideosAbortController = undefined;
    }
    if (signal) {
      return signal;
    }
    this.activeLoadVideosAbortController ??= new AbortController();
    return this.activeLoadVideosAbortController.signal;
  }

  private calculatePaginationParams(
    filters: FilterOptions,
    append: boolean
  ): { limit: number; offset: number; page: number } {
    const page = append ? this.currentPage + 1 : 1;
    const limit = filters.limit || FeedContainer.CONTENT_LOAD_LIMIT;
    let offset = 0;
    if (append && page > 1) {
      offset = FeedContainer.CONTENT_LOAD_LIMIT + (page - 2) * FeedContainer.CONTENT_LOAD_LIMIT;
    }
    return { limit, offset, page };
  }

  private async processItemForRender(
    createContainer: () => HTMLElement | null | Promise<HTMLElement | null>,
    fragment: DocumentFragment | null
  ): Promise<{ fragment: DocumentFragment; postContainer: HTMLElement | null }> {
    const postContainer = await createContainer();
    const currentFragment = fragment ?? document.createDocumentFragment();

    if (postContainer) {
      currentFragment.appendChild(postContainer);
    }

    return { fragment: currentFragment, postContainer };
  }

  private async processMarkerForRender(
    marker: SceneMarker | undefined,
    fragment: DocumentFragment | null,
    signal?: AbortSignal
  ): Promise<{ fragment: DocumentFragment; postContainer: HTMLElement | null }> {
    if (!marker) {
      return { fragment: fragment ?? document.createDocumentFragment(), postContainer: null };
    }
    return this.processItemForRender(() => this.createPost(marker, signal), fragment);
  }

  private removeSkeletonIfNeeded(append: boolean, index: number): void {
    if (!append && index < this.getSkeletonCount()) {
      this.removeSkeletonLoader();
    }
  }

  private shouldInsertFragment(index: number, renderChunkSize: number, markersLength: number): boolean {
    return (index + 1) % renderChunkSize === 0 || index === markersLength - 1;
  }

  private insertFragment(fragment: DocumentFragment, fragmentPostCount: number): void {
    if (fragmentPostCount === 0) {
      return;
    }

    const postsContainer = this.postsContainer;
    if (!postsContainer) {
      return;
    }

    postsContainer.appendChild(fragment);
  }

  private async waitForRenderDelay(index: number, markersLength: number, renderDelay: number): Promise<void> {
    if (index < markersLength - 1) {
      await new Promise(resolve => setTimeout(resolve, renderDelay));
    }
  }

  private async renderPostsProgressively(
    content: Array<{ type: 'marker' | 'image'; data: SceneMarker | Image; date?: string }> | SceneMarker[],
    append: boolean,
    signal: AbortSignal | undefined,
    renderChunkSize: number,
    renderDelay: number
  ): Promise<void> {
    let fragment: DocumentFragment | null = null;
    let fragmentPostCount = 0;

    const isMergedContent = content.length > 0 && 'type' in content[0];
    const items = isMergedContent 
      ? content as Array<{ type: 'marker' | 'image'; data: SceneMarker | Image; date?: string }>
      : (content as SceneMarker[]).map(m => ({ type: 'marker' as const, data: m, date: m.scene.date }));

    for (let i = 0; i < items.length; i++) {
      if (this.checkAbortAndCleanup(signal)) {
        return;
      }

      const result = await this.renderItemForRender(items[i], fragment, signal); // NOSONAR: in-order progressive render
      fragment = result.fragment;
      
      if (result.postContainer) {
        fragmentPostCount++;
      }

      this.removeSkeletonIfNeeded(append, i);

      if (this.shouldInsertFragment(i, renderChunkSize, items.length) && fragment && fragmentPostCount > 0) {
        const flushed = this.flushFragment(fragment, fragmentPostCount);
        fragment = flushed.fragment;
        fragmentPostCount = flushed.fragmentPostCount;

        await this.waitForRenderDelay(i, items.length, renderDelay); // NOSONAR: deliberate yield between chunks
      }
    }
  }

  private async renderItemForRender(
    item: { type: 'marker' | 'image'; data: SceneMarker | Image; date?: string },
    fragment: DocumentFragment | null,
    signal?: AbortSignal
  ): Promise<{ fragment: DocumentFragment; postContainer: HTMLElement | null }> {
    const itemId = (item.data as { id: string }).id;
    if (this.posts.has(itemId)) {
      return { fragment: fragment ?? document.createDocumentFragment(), postContainer: null };
    }

    const result = item.type === 'marker'
      ? await this.processMarkerForRender(item.data as SceneMarker, fragment, signal)
      : await this.processImageForRender(item.data as Image, fragment, signal);
    if (result.postContainer) {
      this.seenHistory.mark(item.type, itemId);
    }
    return result;
  }

  private flushFragment(
    fragment: DocumentFragment,
    fragmentPostCount: number
  ): { fragment: DocumentFragment | null; fragmentPostCount: number } {
    this.insertFragment(fragment, fragmentPostCount);
    return { fragment: null, fragmentPostCount: 0 };
  }

  private async processImageForRender(
    image: Image | undefined,
    fragment: DocumentFragment | null,
    signal?: AbortSignal
  ): Promise<{ fragment: DocumentFragment; postContainer: HTMLElement | null }> {
    if (!image) {
      return { fragment: fragment ?? document.createDocumentFragment(), postContainer: null };
    }
    return this.processItemForRender(() => this.createPostFromImage(image, signal), fragment);
  }

  private createPostFromImage(image: Image, signal?: AbortSignal): HTMLElement | null {
    const { isVideo, videoFile } = detectVideoFromVisualFiles(image.visualFiles);
    
    const videoPath = videoFile?.path;
    const isMp4Video = isVideo && videoPath && isMp4File(videoPath);
    
    if (isMp4Video) {
      return this.createVideoPostFromImage(image, signal);
    }

    const imageUrl = this.getImageUrlForPost(image);
    if (!imageUrl) {
      return null;
    }

    const postContainer = this.createPostContainer();
    const post = this.createImagePostInstance(postContainer, image, imageUrl);
    
    this.posts.set(image.id, post);
    this.postOrder.push(image.id);

    if (signal?.aborted) {
      return null;
    }

    this.setupLazyLoadingForImage(postContainer, post, image, imageUrl, signal);
    return postContainer;
  }

  private createVideoPostFromImage(image: Image, signal?: AbortSignal): HTMLElement | null {
    const videoUrl = this.getImageUrlForPost(image);
    if (!videoUrl) {
      return null;
    }

    const postContainer = this.createPostContainer();
    const post = this.createImageVideoPostInstance(postContainer, image, videoUrl);
    
    this.posts.set(image.id, post);
    this.postOrder.push(image.id);

    if (signal?.aborted) {
      return null;
    }

    if (this.useHDMode) {
      post.setHQMode(true);
    }

    return postContainer;
  }

  private buildCommonPostOptions() {
    return {
      favoritesManager: this.favoritesManager,
      api: this.api,
      onPlayerReady: (postId: string) => this.playback?.onPlayerReady(postId),
      onPauseAll: () => this.playback?.pauseAll(),
      onPerformerChipClick: (performerId: number, performerName: string) => this.toggleFilter('performers', performerId, performerName),
      onTagChipClick: (tagId: number, tagName: string) => this.toggleFilter('tags', tagId, tagName),
      onStudioChipClick: (studioId: number, studioName: string) => this.toggleFilter('studios', studioId, studioName),
      onFindSimilar: this.settings.aiSearch === true
        ? (item: SimilarItem) => { void this.applyVisualQuery({ mode: 'similar', ...item }); }
        : undefined,
      showProductionAge: this.settings.showProductionAge === true,
      showStudioChips: this.settings.showStudioChips !== false,
      showPerformerEmbellishment: this.settings.showPerformerEmbellishment === true,
      showMalePerformers: this.settings.showMalePerformers !== false,
      showFemalePerformers: this.settings.showFemalePerformers !== false,
      showOtherGenderPerformers: this.settings.showOtherGenderPerformers !== false,
      showSceneTitle: this.settings.showSceneTitle === true,
      showPerformerTags: this.settings.showPerformerTags === true,
      showSceneTags: this.settings.showSceneTags === true,
      showMarkerTitle: this.settings.searchMarkersByName === true,
      showBookmarkButton: this.settings.showBookmarkButton === true,
      showViewCountBadge: this.settings.showViewCountBadge !== false,
      ratingSystemConfig: this.ratingSystemConfig,
      hdModeFromSettings: this.useHDMode,
      reelAutoScroll: this.settings.reelAutoScroll === true,
      reelAutoScrollMode: this.settings.reelAutoScrollMode ?? 'loop',
      reelAutoScrollInterval: this.settings.reelAutoScrollInterval,
      onReelAdvance: () => {
        if (this.playback?.isHeld()) return false;
        this.reelScroller?.next();
        return true;
      },
    };
  }

  private createImageVideoPostInstance(
    postContainer: HTMLElement,
    image: Image,
    videoUrl: string
  ): ImageVideoPost {
    const postData: ImageVideoPostData = {
      image,
      videoUrl,
      aspectRatio: image.aspectRatio ?? (image.width && image.height ? image.width / image.height : undefined),
    };

    const post = new ImageVideoPost(
      postContainer,
      postData,
      {
        ...this.buildCommonPostOptions(),
        onCancelRequests: () => this.cancelAllPendingRequests(),
        onMuteToggle: (isMuted: boolean) => this.setGlobalMuteState(isMuted),
        getGlobalMuteState: () => this.getGlobalMuteState(),
      }
    );

    post.initialize();
    
    return post;
  }

  private tryGetValidMediaUrl(path: string | undefined, baseUrl: string): string | undefined {
    if (!path) return undefined;
    const url = buildFullUrl(path, baseUrl);
    return normalizeMediaUrl(url) ?? undefined;
  }

  private getMp4VideoUrlForImageHD(image: Image, videoPath: string | undefined, baseUrl: string): string | undefined {
    if (videoPath && /^https?:\/\//i.test(videoPath)) {
      return this.tryGetValidMediaUrl(videoPath, baseUrl);
    }
    return this.tryGetValidMediaUrl(image.paths?.image, baseUrl);
  }

  private getMp4VideoUrlForImageNonHD(image: Image, videoPath: string | undefined, baseUrl: string): string | undefined {
    const previewUrl = this.tryGetValidMediaUrl(image.paths?.preview, baseUrl);
    if (previewUrl) return previewUrl;
    if (videoPath && /^https?:\/\//i.test(videoPath)) {
      const videoUrl = this.tryGetValidMediaUrl(videoPath, baseUrl);
      if (videoUrl) return videoUrl;
    }
    return this.tryGetValidMediaUrl(image.paths?.image, baseUrl);
  }

  private getMp4VideoUrlForImage(image: Image, videoPath: string | undefined, baseUrl: string): string | undefined {
    return this.useHDMode
      ? this.getMp4VideoUrlForImageHD(image, videoPath, baseUrl)
      : this.getMp4VideoUrlForImageNonHD(image, videoPath, baseUrl);
  }

  private getImageUrlForPost(image: Image): string | undefined {
    const baseUrl = getStashBaseUrl();
    
    const { isVideo, videoFile } = detectVideoFromVisualFiles(image.visualFiles);
    
    const videoPath = videoFile?.path;
    const isMp4Video = isVideo && videoPath && isMp4File(videoPath);
    
    if (isMp4Video) {
      const mp4Url = this.getMp4VideoUrlForImage(image, videoPath, baseUrl);
      if (mp4Url) {
        return mp4Url;
      }
    }
    
    return getImageUrlForDisplay(image, true);
  }

  private createImagePostInstance(
    postContainer: HTMLElement,
    image: Image,
    imageUrl: string
  ): ImagePost {
    const postData: ImagePostData = {
      image,
      imageUrl,
      aspectRatio: image.aspectRatio ?? (image.width && image.height ? image.width / image.height : undefined),
    };

    const post = new ImagePost(
      postContainer,
      postData,
      {
        ...this.buildCommonPostOptions(),
      }
    );
    
    post.initialize();
    return post;
  }

  private setupLazyLoadingForImage(
    postContainer: HTMLElement,
    post: ImagePost,
    image: Image,
    imageUrl: string,
    signal?: AbortSignal
  ): void {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            observer.disconnect();
            if (!signal?.aborted) {
              post.loadPlayer(imageUrl);
            }
            break;
          }
        }
      },
      { root: this.scrollContainer, rootMargin: '200px' }
    );

    observer.observe(postContainer);
    this.loadObservers.set(image.id, observer);
  }

  private initializeLoadState(append: boolean): void {
    this.isLoading = true;
    this.hideError();
    if (!append) {
      this.clearPosts();
      this.showSkeletonLoaders();
      this.currentPage = 1;
      this.hasMore = true;
      this.markersLoadedCount = 0;
      this.imagesLoadedCount = 0;
      this.shortFormOffset = 0;
      this.scenePreviewOffset = 0;
      this.sceneScanPaused = false;
      this.markerPageSize = 0;
      this.imagePageSize = 0;
      if (this.appendRetryTimeoutId) {
        clearTimeout(this.appendRetryTimeoutId);
        this.appendRetryTimeoutId = undefined;
        this.appendRetryCount = 0;
      }
    }
  }

  private checkAbortAndCleanup(signal?: AbortSignal): boolean {
    if (signal?.aborted) {
      this.isLoading = false;
      this.hideSkeletonLoaders();
      return true;
    }
    return false;
  }

  private async fetchMarkersForLoad(
    currentFilters: FilterOptions,
    limit: number,
    offset: number,
    signal?: AbortSignal
  ): Promise<{ markers: SceneMarker[]; totalCount: number }> {
    const result = await this.api.fetchSceneMarkers({
      ...currentFilters,
      limit,
      offset,
    }, signal);

    return this.finalizeMarkersResult(result, currentFilters);
  }

  private finalizeMarkersResult<T extends { sortSeed?: string; markers: SceneMarker[] }>(
    result: T,
    currentFilters: FilterOptions
  ): T & { markers: SceneMarker[] } {
    if (result.sortSeed && currentFilters) {
      currentFilters.sortSeed = result.sortSeed;
    }

    return {
      ...result,
      markers: this.filterMarkersByName(result.markers),
    };
  }

  private handleEmptyMarkers(append: boolean): void {
    if (append) {
      this.scheduleAppendRetry();
    } else {
      this.hasMore = false;
    }
    this.hideSkeletonLoaders();
  }

  private finalizeLoadState(append: boolean, page: number, firstCards: boolean): void {
    this.appendRetryCount = 0;
    if (append) {
      this.currentPage = page;
    }

    if (!append) {
      this.hideSkeletonLoaders();
    }

    setTimeout(() => this.prefetchIfNearEnd(), 0);

    if (firstCards) {
      requestAnimationFrame(() => {
        this.reelScroller?.realign();
        this.ensureReelInitialCardLoaded();
      });
    }
  }

  private handleLoadError(error: unknown, append: boolean): void {
    console.error('Error loading scene markers:', error);
    if (append) {
      this.scheduleAppendRetry();
    } else {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.showError(`Failed to load scene markers: ${errorMessage}`);
    }
    this.hideSkeletonLoaders();
  }

  private readonly MAX_APPEND_RETRIES = 3;

  private scheduleAppendRetry(): void {
    if (this.appendRetryCount >= this.MAX_APPEND_RETRIES) return;
    this.appendRetryCount++;
    this.appendRetryTimeoutId = setTimeout(() => {
      this.appendRetryTimeoutId = undefined;
      this.hasMore = true;
      this.loadVideos(undefined, true).catch((err) => {
        console.error('Error on append retry:', err);
      });
    }, 1500);
  }

  async refreshFeed(): Promise<void> {
    this.clearPosts();

    this.scrollToTop();
    
    this.currentPage = 1;
    this.hasMore = true;
    this.markersLoadedCount = 0;
    this.imagesLoadedCount = 0;
    this.shortFormOffset = 0;
    this.markerPageSize = 0;
    this.imagePageSize = 0;
    this.appendRetryCount = 0;
    if (this.appendRetryTimeoutId) {
      clearTimeout(this.appendRetryTimeoutId);
      this.appendRetryTimeoutId = undefined;
    }
    
    if (this.currentFilters && !this.currentFilters.savedFilterId) {
      this.currentFilters.tagDepth = this.settings.includeSubtags ? -1 : 0;
      this.currentFilters.studioDepth = this.settings.includeSubtags ? -1 : 0;
    }

    await this.loadVideos(this.currentFilters, false, undefined, true);
  }

  private determineContentLoadingFlags(filters?: FilterOptions): {
    shouldLoadMarkers: boolean;
    shouldLoadImages: boolean;
    shouldLoadShortForm: boolean;
    shouldLoadRandom: boolean;
    shouldLoadScenePreviews: boolean;
  } {
    const activeFilters = filters || this.currentFilters || {};

    if (activeFilters.savedFilterId && activeFilters.savedFilterMode === 'IMAGES') {
      return {
        shouldLoadMarkers: false,
        shouldLoadImages: true,
        shouldLoadShortForm: false,
        shouldLoadRandom: false,
        shouldLoadScenePreviews: false
      };
    }
    const isUsingSavedFilter = !!(activeFilters.savedFilterId);
    const isMarkerNameSearch = !!this.filterState.markerName;

    if (isUsingSavedFilter || isMarkerNameSearch) {
      return {
        shouldLoadMarkers: true,
        shouldLoadImages: false,
        shouldLoadShortForm: false,
        shouldLoadRandom: false,
        shouldLoadScenePreviews: false
      };
    }

    const shortFormEnabledForCurrentMode = this.shouldLoadShortFormContent();
    const shouldLoadShortForm = shortFormEnabledForCurrentMode;
    const shouldLoadMarkers = this.settings.includeMarkersInFeed !== false;
    const shouldLoadImages = this.shouldLoadImages();
    const shouldLoadRandom = this.settings.includeRandomInFeed === true;
    const shouldLoadScenePreviews = this.settings.includeScenePreviews === true;

    return {
      shouldLoadMarkers,
      shouldLoadImages,
      shouldLoadShortForm,
      shouldLoadRandom,
      shouldLoadScenePreviews
    };
  }

  private calculatePaginationForContent(
    append: boolean,
    markerLimit: number,
    limit: number
  ): { markerPageSize: number; imagePageSize: number } {
    if (!append) {
      this.markerPageSize = markerLimit;
      this.imagePageSize = limit;
    }
    
    return {
      markerPageSize: this.markerPageSize || markerLimit,
      imagePageSize: this.imagePageSize || limit
    };
  }

  private async fetchAllContent(options: {
    currentFilters: FilterOptions;
    limits: {
      limit: number;
      markerLimit: number;
      shortFormLimit: number;
    };
    offset: number;
    signal: AbortSignal | undefined;
    loadingFlags: {
      shouldLoadMarkers: boolean;
      shouldLoadImages: boolean;
      shouldLoadShortForm: boolean;
      shouldLoadRandom: boolean;
      shouldLoadScenePreviews: boolean;
    };
    append: boolean;
  }): Promise<{
    markers: SceneMarker[];
    images: Image[];
    shortFormMarkers: SceneMarker[];
    randomMarkers: SceneMarker[];
    scenePreviewMarkers: SceneMarker[];
    markerCount: number;
    imageCount: number;
    shortFormCount: number;
    shortFormNextOffset: number | null;
    randomCount: number;
    scenePreviewNextOffset: number | null;
  }> {
    const { currentFilters, limits, signal, loadingFlags, append } = options;
    const { limit, markerLimit, shortFormLimit } = limits;
    const { shouldLoadMarkers, shouldLoadImages, shouldLoadShortForm, shouldLoadRandom, shouldLoadScenePreviews } = loadingFlags;

    this.ensureSortSeed(currentFilters);

    const mix = this.settings.contentMix;
    const { markerPageSize, imagePageSize } = this.calculatePaginationForContent(append, markerLimit, mixLimit(limit, mix, 'images'));
    const { markerOffset, imageOffset, shortFormOffset, scenePreviewOffset } = this.getLoadOffsets(append);

    const fetchStart = performance.now();
    const [markersResult, imagesResult, shortFormResult, randomResult, scenePreviewResult] = await Promise.all([
      this.fetchMarkersIfNeeded({ currentFilters, markerPageSize, markerOffset, signal, shouldLoadMarkers }),
      this.fetchImagesIfNeeded({ currentFilters, imagePageSize, imageOffset, signal, shouldLoadImages }),
      this.fetchShortFormIfNeeded({ currentFilters, shortFormLimit, shortFormOffset, signal, shouldLoadShortForm }),
      this.fetchRandomIfNeeded({ currentFilters, limit: mixLimit(limit, mix, 'random'), signal, shouldLoadRandom }),
      this.fetchScenePreviewsIfNeeded({ currentFilters, scenePreviewLimit: mixLimit(limit, mix, 'previews'), scenePreviewOffset, signal, shouldLoadScenePreviews })
    ]);
    const fetchDuration = performance.now() - fetchStart;

    this.logFetchedContentResults({
      shouldLoadMarkers,
      shouldLoadShortForm,
      shouldLoadImages,
      markerLimit,
      shortFormLimit,
      limit,
      markersResult,
      shortFormResult,
      imagesResult,
      fetchDuration
    });

    return {
      markers: markersResult.markers,
      images: imagesResult.images,
      shortFormMarkers: shortFormResult.markers,
      randomMarkers: randomResult.markers,
      scenePreviewMarkers: scenePreviewResult.markers,
      markerCount: markersResult.totalCount,
      imageCount: imagesResult.totalCount,
      shortFormCount: shortFormResult.totalCount,
      shortFormNextOffset: shortFormResult.nextOffset,
      randomCount: randomResult.totalCount,
      scenePreviewNextOffset: scenePreviewResult.nextOffset,
    };
  }

  private ensureSortSeed(filters: FilterOptions): void {
    if (!filters.sortSeed) {
      filters.sortSeed = generateRandomSortSeed();
    }
  }

  private getLoadOffsets(append: boolean): {
    markerOffset: number;
    imageOffset: number;
    shortFormOffset: number | null;
    scenePreviewOffset: number | null;
  } {
    return {
      markerOffset: append ? this.markersLoadedCount : 0,
      imageOffset: append ? this.imagesLoadedCount : 0,
      shortFormOffset: append ? this.shortFormOffset : 0,
      scenePreviewOffset: append ? this.scenePreviewOffset : 0
    };
  }

  private async fetchMarkersIfNeeded(options: {
    currentFilters: FilterOptions;
    markerPageSize: number;
    markerOffset: number;
    signal: AbortSignal | undefined;
    shouldLoadMarkers: boolean;
  }): Promise<{ markers: SceneMarker[]; totalCount: number }> {
    const { currentFilters, markerPageSize, markerOffset, signal, shouldLoadMarkers } = options;
    if (!shouldLoadMarkers) {
      return { markers: [], totalCount: 0 };
    }
    return this.fetchMarkersForLoad(currentFilters, markerPageSize, markerOffset, signal);
  }

  private async fetchImagesIfNeeded(options: {
    currentFilters: FilterOptions;
    imagePageSize: number;
    imageOffset: number;
    signal: AbortSignal | undefined;
    shouldLoadImages: boolean;
  }): Promise<{ images: Image[]; totalCount: number }> {
    const { currentFilters, imagePageSize, imageOffset, signal, shouldLoadImages } = options;
    if (!shouldLoadImages) {
      return { images: [], totalCount: 0 };
    }
    return this.loadImages(currentFilters, imagePageSize, imageOffset, signal);
  }

  private async fetchShortFormIfNeeded(options: {
    currentFilters: FilterOptions;
    shortFormLimit: number;
    shortFormOffset: number | null;
    signal: AbortSignal | undefined;
    shouldLoadShortForm: boolean;
  }): Promise<{ markers: SceneMarker[]; totalCount: number; nextOffset: number | null }> {
    const { currentFilters, shortFormLimit, shortFormOffset, signal, shouldLoadShortForm } = options;
    if (!shouldLoadShortForm || shortFormOffset === null) {
      return { markers: [], totalCount: 0, nextOffset: null };
    }
    return this.fetchShortFormVideosForLoad(currentFilters, shortFormLimit, shortFormOffset, signal);
  }

  private async fetchRandomIfNeeded(options: {
    currentFilters: FilterOptions;
    limit: number;
    signal: AbortSignal | undefined;
    shouldLoadRandom: boolean;
  }): Promise<{ markers: SceneMarker[]; totalCount: number }> {
    const { currentFilters, limit, signal, shouldLoadRandom } = options;
    if (!shouldLoadRandom) {
      return { markers: [], totalCount: 0 };
    }
    return this.fetchRandomScenesForLoad(currentFilters, limit, signal);
  }

  private async fetchRandomScenesForLoad(
    currentFilters: FilterOptions,
    limit: number,
    signal?: AbortSignal
  ): Promise<{ markers: SceneMarker[]; totalCount: number }> {
    if (!this.api) {
      return { markers: [], totalCount: 0 };
    }
    const filters: FilterOptions = {
      ...currentFilters,
      limit,
      shuffleMode: true,
      includeScenesWithoutMarkers: !this.settings.randomIncludeScenesWithMarkers,
      randomMinSceneDuration: getShortFormMaxDuration(this.settings.shortFormMaxDuration),
    };
    const result = await this.api.fetchSceneMarkers(filters, signal);
    return {
      markers: this.filterMarkersByName(result.markers),
      totalCount: result.totalCount
    };
  }

  private async fetchScenePreviewsIfNeeded(options: {
    currentFilters: FilterOptions;
    scenePreviewLimit: number;
    scenePreviewOffset: number | null;
    signal: AbortSignal | undefined;
    shouldLoadScenePreviews: boolean;
  }): Promise<{ markers: SceneMarker[]; nextOffset: number | null }> {
    const { currentFilters, scenePreviewLimit, scenePreviewOffset, signal, shouldLoadScenePreviews } = options;
    if (!this.api || !shouldLoadScenePreviews || scenePreviewOffset === null) {
      return { markers: [], nextOffset: null };
    }

    const minDuration = getShortFormMaxDuration(this.settings.shortFormMaxDuration);
    const result = await this.api.fetchScenePreviews(currentFilters, scenePreviewLimit, scenePreviewOffset, signal, minDuration);
    return this.finalizeMarkersResult(result, currentFilters);
  }

  private logFetchedContentResults(options: {
    shouldLoadMarkers: boolean;
    shouldLoadShortForm: boolean;
    shouldLoadImages: boolean;
    markerLimit: number;
    shortFormLimit: number;
    limit: number;
    markersResult: { markers: SceneMarker[]; totalCount: number };
    shortFormResult: { markers: SceneMarker[]; totalCount: number };
    imagesResult: { images: Image[]; totalCount: number };
    fetchDuration: number;
  }): void {
    const {
      shouldLoadMarkers,
      shouldLoadShortForm,
      shouldLoadImages,
      markerLimit,
      shortFormLimit,
      limit,
      markersResult,
      shortFormResult,
      imagesResult,
      fetchDuration
    } = options;

    const ms = fetchDuration.toFixed(0);
    if (shouldLoadMarkers) {
      console.log(`[Load] Fetched ${markersResult.markers.length} markers (limit: ${markerLimit}, total: ${markersResult.totalCount}) in ${ms}ms`);
    }
    if (shouldLoadShortForm) {
      console.log(`[Load] Fetched ${shortFormResult.markers.length} short-form markers (limit: ${shortFormLimit}, total: ${shortFormResult.totalCount}) in ${ms}ms`);
    }
    if (shouldLoadImages) {
      console.log(`[Load] Fetched ${imagesResult.images.length} images (limit: ${limit}, total: ${imagesResult.totalCount}) in ${ms}ms`);
    }
  }

  private processFetchedContent(options: {
    content: {
      markers: SceneMarker[];
      shortFormMarkers: SceneMarker[];
      scenePreviewMarkers: SceneMarker[];
      images: Image[];
    };
    counts: {
      markerCount: number;
      shortFormCount: number;
      imageCount: number;
    };
    currentFilters: FilterOptions;
    offset: number;
    append: boolean;
    shouldLoadRandom?: boolean;
    realMarkersCount?: number;
  }): { mergedContent: ContentItem[]; onlyRated: boolean } {
    const { content, counts, currentFilters, offset, append, shouldLoadRandom, realMarkersCount } = options;
    const { markers, shortFormMarkers, scenePreviewMarkers, images } = content;
    const { markerCount, shortFormCount, imageCount } = counts;

    const savedUnratedFilter = currentFilters.unratedOnly === true && !!currentFilters.savedFilterId;
    const eligibleMarkers = savedUnratedFilter ? markers.filter(({ scene }) => isUnrated(scene.rating100)) : markers;
    const eligibleImages = savedUnratedFilter ? images.filter(({ rating100 }) => isUnrated(rating100)) : images;
    const mixed = mixContent(eligibleMarkers, shortFormMarkers, eligibleImages, scenePreviewMarkers);
    const mergedContent = this.seenHistory.filter(mixed, append, !!currentFilters.savedFilterId);

    const expectedLimit = currentFilters.limit || FeedContainer.CONTENT_LOAD_LIMIT;

    const trackableMarkers = realMarkersCount ?? markers.length;

    if (append) {
      this.markersLoadedCount += trackableMarkers;
      this.imagesLoadedCount += images.length;
    } else {
      this.markersLoadedCount = trackableMarkers;
      this.imagesLoadedCount = images.length;
    }

    this.processLoadedContent({
      images,
      counts: {
        markerCount,
        shortFormCount,
        imageCount
      },
      pagination: {
        offset,
        expectedLimit,
        totalContentLength: markers.length + shortFormMarkers.length + images.length
      },
      shouldLoadRandom,
      append
    });

    const onlyRated = savedUnratedFilter && mixed.length === 0 && markers.length + images.length > 0;
    return { mergedContent, onlyRated };
  }

  private async renderAndFinalizeContent(
    mergedContent: Array<{ type: 'marker' | 'image'; data: SceneMarker | Image; date?: string }>,
    allMarkers: SceneMarker[],
    shouldLoadMarkers: boolean,
    currentFilters: FilterOptions,
    append: boolean,
    signal: AbortSignal | undefined,
    page: number
  ): Promise<void> {
    if (mergedContent.length === 0 && (!append || !this.varietyHeld?.length)) {
      this.handleEmptyMarkers(append);
      return;
    }
    mergedContent = this.spreadForVariety(mergedContent, append);

    this.hideError();

    const renderChunkSize = 6;
    const renderDelay = 8;
    const firstCards = this.postOrder.length === 0;
    await this.renderPostsProgressively(mergedContent, append, signal, renderChunkSize, renderDelay);

    if (this.checkAbortAndCleanup(signal)) {
      return;
    }

    this.finalizeLoadState(append, page, firstCards);
  }

  private varietyHeld: ContentItem[] = [];
  private varietyHistory: string[][] = [];

  private spreadForVariety(content: ContentItem[], append: boolean): ContentItem[] {
    if (!append) {
      this.varietyHeld = [];
      this.varietyHistory = [];
    }
    const filtered = new Set([...(this.filterState?.performers?.keys() ?? [])].map(String));
    const performersOf = (item: ContentItem) => FeedContainer.contentFeatures(item).features.performers.filter((id) => !filtered.has(id));
    const result = spreadPerformers(this.varietyHeld ?? [], content, performersOf, this.varietyHistory ?? [], !this.hasMore);
    this.varietyHeld = result.held;
    this.varietyHistory = result.history;
    return result.show;
  }

  private holdForSceneScan(contentCount: number, hasMoreScenes: boolean, page: number): boolean {
    const wasPaused = this.sceneScanPaused;
    const pauseScan = contentCount === 0 && hasMoreScenes;
    if (wasPaused !== pauseScan) {
      this.sceneScanPaused = pauseScan;
      this.endCard?.remove();
      this.endCard = undefined;
    }
    if (contentCount === 0 && (wasPaused || pauseScan)) {
      this.hasMore = false;
      this.currentPage = page;
      this.hideSkeletonLoaders();
      return true;
    }
    if (hasMoreScenes) this.hasMore = true;
    return false;
  }

  private skipEmptyPage(options: {
    onlyRated: boolean;
    totalUnfiltered: number;
    mergedCount: number;
    append: boolean;
    page: number;
    signal?: AbortSignal;
  }): boolean {
    const { onlyRated, totalUnfiltered, mergedCount, append, page, signal } = options;
    if (onlyRated) {
      this.currentPage = page;
      this.hideSkeletonLoaders();
      if (this.hasMore) this.deferAutoAdvance(signal);
      return true;
    }
    if (totalUnfiltered > 0 && mergedCount === 0 && append && this.seenSkipCount < 10) {
      this.currentPage = page;
      this.seenSkipCount++;
      this.deferAutoAdvance();
      return true;
    }
    if (mergedCount > 0) {
      this.seenSkipCount = 0;
    }
    return false;
  }

  async loadVideos(filters?: FilterOptions, append: boolean = false, signal?: AbortSignal, force: boolean = false): Promise<void> {
    if (!force && this.isLoading) {
      return;
    }

    signal = this.prepareLoadVideos(signal, append);
    this.initializeLoadState(append);
    const reqId = ++this.latestLoadId;

    try {
      const currentFilters: FilterOptions = { ...(filters || this.currentFilters) };
      currentFilters.unratedOnly = this.settings.unratedOnly === true;
      await Promise.all([
        this.updateExcludedTagIds(),
        this.filterState.tags.size > 0
          ? this.api.getTagSources([...this.filterState.tags.keys()].map(String))
          : undefined,
      ]);
      this.applyExcludedTagsToFilters(currentFilters);
      this.applySceneTagSettingToFilters(currentFilters);
      const { limit, offset, page } = this.calculatePaginationParams(currentFilters, append);

      if (this.checkAbortAndCleanup(signal)) {
        return;
      }

      if (currentFilters.visual) {
        await this.loadVisualPage(currentFilters, append, signal, reqId, page);
        return;
      }

      const { shouldLoadMarkers, shouldLoadImages, shouldLoadShortForm, shouldLoadRandom, shouldLoadScenePreviews } = this.determineContentLoadingFlags(currentFilters);

      const mix = this.settings.contentMix;
      const markerLimit = shouldLoadMarkers ? mixLimit(limit, mix, 'markers') : 0;
      const shortFormLimit = shouldLoadShortForm ? mixLimit(limit, mix, 'shortform') : 0;

      const {
        markers,
        images,
        shortFormMarkers,
        randomMarkers,
        scenePreviewMarkers,
        markerCount,
        imageCount,
        shortFormCount,
        shortFormNextOffset,
        randomCount,
        scenePreviewNextOffset,
      } = await this.fetchAllContent({
        currentFilters,
        limits: {
          limit,
          markerLimit,
          shortFormLimit
        },
        offset,
        signal,
        loadingFlags: {
          shouldLoadMarkers,
          shouldLoadImages,
          shouldLoadShortForm,
          shouldLoadRandom,
          shouldLoadScenePreviews
        },
        append
      });

      this.currentFilters = currentFilters;
      await this.ratingConfigReady;

      if (reqId !== this.latestLoadId || this.checkAbortAndCleanup(signal)) {
        return;
      }
      this.shortFormOffset = shortFormNextOffset;
      this.scenePreviewOffset = scenePreviewNextOffset;

      const allMarkersForContent = shuffle([...markers, ...shortFormMarkers, ...randomMarkers]);
      const { mergedContent, onlyRated } = this.processFetchedContent({
        content: {
          markers: allMarkersForContent,
          shortFormMarkers: [],
          scenePreviewMarkers,
          images
        },
        counts: {
          markerCount: markerCount + randomCount,
          shortFormCount,
          imageCount
        },
        realMarkersCount: markers.length,
        currentFilters,
        offset,
        append,
        shouldLoadRandom
      });
      if (!shouldLoadMarkers && !shouldLoadImages && !shouldLoadRandom) this.hasMore = false;
      const hasMoreScenes = shortFormNextOffset !== null || scenePreviewNextOffset !== null;
      if (this.holdForSceneScan(mergedContent.length, hasMoreScenes, page)) {
        return;
      }

      const totalUnfiltered = markers.length + shortFormMarkers.length + randomMarkers.length + scenePreviewMarkers.length + images.length;
      if (this.skipEmptyPage({ onlyRated, totalUnfiltered, mergedCount: mergedContent.length, append, page, signal })) {
        return;
      }

      await this.renderAndFinalizeContent(
        mergedContent,
        [...allMarkersForContent, ...scenePreviewMarkers],
        shouldLoadMarkers || shouldLoadRandom || shouldLoadScenePreviews,
        currentFilters,
        append,
        signal,
        page
      );
    } catch (error: unknown) {
      this.handleLoadError(error, append);
    } finally {
      this.isLoading = false;
      if (reqId === this.latestLoadId) this.updateEndCard();
    }
  }

  private static readonly VISUAL_PAGE = 100;
  private visualResults?: { key: string; visual: VisualQuery; types: SearchType[]; hits: SearchHit[]; total?: number; problem: FaceProblem | null };
  private visualOffset = 0;

  private sceneMixKind(): MixType {
    if (this.settings.includeRandomInFeed) return 'random';
    return this.shouldLoadShortFormContent() ? 'shortform' : 'previews';
  }

  private visualTypes(filters: FilterOptions): SearchType[] {
    if (this.settings.imagesOnly || (filters.savedFilterId && filters.savedFilterMode === 'IMAGES')) return ['image'];
    const types: SearchType[] = [];
    if (this.settings.includeMarkersInFeed !== false) types.push('marker');
    if (this.shouldLoadImages()) types.push('image');
    if (this.settings.includeRandomInFeed !== false || this.shouldLoadShortFormContent() || this.settings.includeScenePreviews) {
      types.push('scene');
    }
    return types.length ? types : ['marker', 'image', 'scene'];
  }

  private async loadVisualPage(filters: FilterOptions, append: boolean, signal: AbortSignal | undefined, reqId: number, page: number): Promise<void> {
    const visual = filters.visual!;
    const types = this.visualTypes(filters);
    const key = JSON.stringify([visual, types]);
    if (!append) this.visualOffset = 0;
    if (this.visualResults?.key !== key) {
      this.visualOffset = 0;
      try {
        await this.fetchVisualResults(visual, types, key);
      } catch (error) {
        this.visualResults = undefined;
        if (reqId !== this.latestLoadId) return;
        this.hasMore = false;
        this.hideSkeletonLoaders();
        this.showError(`Visual search failed: ${(error as Error).message}. Is StashNet installed and up to date?`);
        return;
      }
    }
    if (reqId !== this.latestLoadId || this.checkAbortAndCleanup(signal)) return;
    const { hits, problem } = this.visualResults!;
    if (problem) {
      this.hasMore = false;
      this.hideSkeletonLoaders();
      this.showError(problem === 'ml_unreachable'
          ? "Visual search can't reach Immich ML. Is the container running?"
          : problem === 'index_empty'
            ? `${problemMessage(problem)} Build it on the StashNet page: ${stashNetPageUrl()}`
            : problemMessage(problem));
      return;
    }

    if (visual.mode === 'foryou') {
      await this.loadForYouPage(filters, key, types, append, signal, reqId, page);
      return;
    }
    const pageSize = FeedContainer.CONTENT_LOAD_LIMIT;
    const items: ContentItem[] = [];
    for (let rounds = 0; items.length < pageSize && rounds < 5; rounds++) {
      if (this.visualOffset >= hits.length && !await this.fetchMoreVisual()) break;
      if (reqId !== this.latestLoadId || this.checkAbortAndCleanup(signal)) return;
      const chunk = hits.slice(this.visualOffset, this.visualOffset + pageSize * 2);
      this.visualOffset += chunk.length;
      items.push(...await this.fetchVisualChunk(chunk, filters, signal));
      if (reqId !== this.latestLoadId || this.checkAbortAndCleanup(signal)) return;
    }
    this.currentFilters = filters;
    this.hasMore = this.visualOffset < hits.length || this.moreVisual();
    await this.renderVisualItems(items, hits.length > 0, filters, append, signal, reqId, page);
  }

  private async renderVisualItems(items: ContentItem[], found: boolean, filters: FilterOptions, append: boolean, signal: AbortSignal | undefined, reqId: number, page: number): Promise<void> {
    await this.ratingConfigReady;
    if (reqId !== this.latestLoadId || this.checkAbortAndCleanup(signal)) return;
    if (items.length === 0) {
      this.hideSkeletonLoaders();
      if (!append) this.showError(found ? 'Nothing found that also matches your other filters.' : 'Nothing found.');
      else if (this.hasMore) this.deferAutoAdvance(signal);
      return;
    }
    const markers = items.filter((i) => i.type === 'marker').map((i) => i.data as SceneMarker);
    await this.renderAndFinalizeContent(items, markers, true, filters, append, signal, page);
  }

  private async fetchVisualChunk(chunk: SearchHit[], filters: FilterOptions, signal?: AbortSignal): Promise<ContentItem[]> {
    return (await this.fetchVisualPairs(chunk, filters, signal)).map((pair) => pair.item);
  }

  private async fetchVisualPairs(chunk: SearchHit[], filters: FilterOptions, signal?: AbortSignal): Promise<Array<{ hit: SearchHit; item: ContentItem }>> {
    const ids = (type: SearchType) => chunk.filter((h) => h.type === type).map((h) => h.id);
    const markerIds = ids('marker');
    const imageIds = ids('image');
    const sceneHits = chunk.filter((h) => h.type === 'scene');
    const plain: FilterOptions = { ...filters, visual: undefined, shuffleMode: false, offset: 0 };
    const [markerResult, imageResult, moments] = await Promise.all([
      markerIds.length
        ? this.api.fetchSceneMarkers({ ...plain, ids: markerIds, limit: markerIds.length }, signal)
        : Promise.resolve({ markers: [] as SceneMarker[], totalCount: 0 }),
      imageIds.length
        ? this.loadImages({ ...plain, ids: imageIds }, imageIds.length, 0, signal)
        : Promise.resolve({ images: [] as Image[], totalCount: 0 }),
      this.api.fetchSceneMoments(sceneHits, plain, signal),
    ]);
    const found = new Map<string, ContentItem>();
    for (const marker of markerResult.markers) found.set(`marker:${marker.id}`, { type: 'marker', data: marker });
    for (const image of imageResult.images) found.set(`image:${image.id}`, { type: 'image', data: image });
    for (const moment of moments) found.set(`scene:${moment.scene.id}`, { type: 'marker', data: moment });
    return chunk.flatMap((hit) => {
      const item = found.get(`${hit.type}:${hit.id}`);
      return item ? [{ hit, item }] : [];
    });
  }

  private readonly learnedTaste = new LearnedTaste();
  private watchTimer?: ReturnType<typeof setInterval>;
  private watching?: { postId: string; seconds: number; duration?: number; info: ReturnType<PostType['getLearnInfo']> };
  private forYou?: { key: string; types: SearchType[]; baseHits: SearchHit[]; echoHits: SearchHit[]; pools: Pools<ContentItem>; shown: Set<string>; recent: RecentlyShown };

  private trackWatching(): void {
    if (this.settings.aiSearch !== true || document.hidden) return;
    const postId = this.reelScroller?.getCurrentPostId() ?? this.getTopMostCardPostId();
    const post = postId ? this.posts.get(postId) : undefined;
    if (this.watching?.postId !== postId) {
      this.finishWatching();
      this.watching = postId && post ? { postId, seconds: 0, info: post.getLearnInfo() } : undefined;
      return;
    }
    const player = post?.getPlayer();
    const videoPlayer = player && 'getVideoElement' in player ? player : undefined;
    const video = videoPlayer?.getVideoElement();
    if (videoPlayer && !videoPlayer.isPlaying()) return;
    this.watching.seconds += 1;
    if (video && Number.isFinite(video.duration)) this.watching.duration = video.duration;
  }

  private finishWatching(): void {
    const watched = this.watching;
    this.watching = undefined;
    if (!watched) return;
    const score = engagementScore(watched.seconds, watched.duration);
    if (!score) return;
    this.learnedTaste.learn(watched.info.features, score);
    if (score > 0 && watched.info.item) void this.queueMoreLike(watched.info.item);
  }

  private async queueMoreLike(item: SimilarItem): Promise<void> {
    const state = this.forYou;
    if (!state || this.filterState.visual?.mode !== 'foryou') return;
    const result = await this.api.findSimilar({ type: item.type, id: item.id, at: item.at }, state.types, 24).catch(() => undefined);
    if (this.forYou !== state || !result) return;
    const fresh = result.results.filter((hit) => !state.shown.has(`${hit.type}:${hit.id}`)).slice(0, 12);
    state.echoHits.unshift(...fresh);
    state.echoHits.length = Math.min(state.echoHits.length, 48);
  }

  private static contentFeatures(item: ContentItem): { group: string; features: Features } {
    if (item.type === 'image') {
      const image = item.data as Image;
      return {
        group: `image:${image.id}`,
        features: { tags: (image.tags ?? []).map((t) => t.id), performers: (image.performers ?? []).map((p) => p.id) },
      };
    }
    const marker = item.data as SceneMarker;
    const tags = [...(marker.primary_tag ? [marker.primary_tag.id] : []), ...(marker.tags ?? []).map((t) => t.id)];
    return {
      group: `scene:${marker.scene?.id ?? marker.id}`,
      features: {
        tags: tags.length ? tags : (marker.scene?.tags ?? []).map((t) => t.id),
        performers: (marker.scene?.performers ?? []).map((p) => p.id),
      },
    };
  }

  private addForYouCandidate(state: NonNullable<FeedContainer['forYou']>, source: Source, key: string, item: ContentItem): void {
    if (state.shown.has(key) || this.posts.has(item.data.id)) return;
    if ([state.pools.base, state.pools.echo, state.pools.explore].some((pool) => pool.some((c) => c.key === key))) return;
    const seen = this.seenHistory.has(item.type, item.data.id);
    const watched = FeedContainer.playedInStash(item);
    state.pools[source].push({ key, source, item, seen, watched, ...FeedContainer.contentFeatures(item) });
  }

  private static playedInStash(item: ContentItem): boolean {
    if (item.type === 'image') return false;
    return ((item.data as SceneMarker).scene?.play_count ?? 0) > 0;
  }

  private async fetchForYouExplore(state: NonNullable<FeedContainer['forYou']>, filters: FilterOptions, signal?: AbortSignal): Promise<void> {
    const plain: FilterOptions = { ...filters, visual: undefined, shuffleMode: false, offset: 0, ids: undefined, sortSeed: undefined };
    const size = FeedContainer.CONTENT_LOAD_LIMIT;
    const markerWeight = state.types.includes('marker') ? mixWeight(this.settings.contentMix, 'markers') : 0;
    const imageWeight = state.types.includes('image') ? mixWeight(this.settings.contentMix, 'images') : 0;
    const imageCount = markerWeight + imageWeight > 0 ? Math.round(size * imageWeight / (markerWeight + imageWeight)) : 0;
    const markerCount = markerWeight > 0 ? size - imageCount : 0;
    try {
      const [markers, images] = await Promise.all([
        markerCount > 0 ? this.api.fetchSceneMarkers({ ...plain, limit: markerCount }, signal).then((r) => r.markers) : Promise.resolve([]),
        imageCount > 0 ? this.loadImages({ ...plain }, imageCount, 0, signal).then((r) => r.images) : Promise.resolve([]),
      ]);
      for (const marker of markers) this.addForYouCandidate(state, 'explore', `marker:${marker.id}`, { type: 'marker', data: marker });
      for (const image of images) this.addForYouCandidate(state, 'explore', `image:${image.id}`, { type: 'image', data: image });
    } catch (error) {
      console.debug('For you explore fetch failed', error);
    }
  }

  private async fetchForYouHits(state: NonNullable<FeedContainer['forYou']>, chunk: SearchHit[], source: Source, filters: FilterOptions, signal?: AbortSignal): Promise<void> {
    for (const { hit, item } of await this.fetchVisualPairs(chunk, filters, signal)) {
      this.addForYouCandidate(state, source, `${hit.type}:${hit.id}`, item);
    }
  }

  private async loadForYouPage(filters: FilterOptions, key: string, types: SearchType[], append: boolean, signal: AbortSignal | undefined, reqId: number, page: number): Promise<void> {
    const hits = this.visualResults?.hits ?? [];
    if (!append || this.forYou?.key !== key) {
      this.forYou = { key, types, baseHits: [...hits], echoHits: [], pools: { base: [], echo: [], explore: [] }, shown: new Set(), recent: new RecentlyShown() };
    }
    const state = this.forYou;
    const size = FeedContainer.CONTENT_LOAD_LIMIT;
    const exploreShare = (this.settings.forYouExplore ?? 20) / 100;
    const shares = mixShares(this.settings.contentMix, types, this.sceneMixKind());
    if (state.baseHits.length < size * 2 || shortOfShare(state.baseHits, size * 2, shares)) {
      const before = hits.length;
      if (await this.fetchMoreVisual()) state.baseHits.push(...hits.slice(before));
      if (reqId !== this.latestLoadId || this.checkAbortAndCleanup(signal) || this.forYou !== state) return;
    }
    const fills: Promise<void>[] = [];
    if (state.pools.base.filter((c) => !c.seen).length < size * 2 && state.baseHits.length > 0) {
      const chunk = takeByShare(state.baseHits, size, shares);
      const extra = new Set(takeByShare(shuffle([...state.baseHits]), size, shares));
      chunk.push(...extra);
      state.baseHits = state.baseHits.filter((hit) => !extra.has(hit));
      fills.push(this.fetchForYouHits(state, chunk, 'base', filters, signal));
    }
    if (state.echoHits.length > 0) fills.push(this.fetchForYouHits(state, state.echoHits.splice(0, size), 'echo', filters, signal));
    if (exploreShare > 0 && state.pools.explore.filter((c) => !c.seen).length < size) fills.push(this.fetchForYouExplore(state, filters, signal));
    await Promise.all(fills);
    if (reqId !== this.latestLoadId || this.checkAbortAndCleanup(signal) || this.forYou !== state) return;
    const newShare = (this.settings.forYouNew ?? 20) / 100;
    const picked = pickPage(state.pools, size, exploreShare, this.learnedTaste, Math.random, state.recent, newShare);
    for (const candidate of picked) state.shown.add(candidate.key);
    this.currentFilters = filters;
    this.hasMore = this.moreVisual() || state.baseHits.length > 0 || state.pools.base.length > 0 || state.pools.echo.length > 0 || state.echoHits.length > 0;
    await this.renderVisualItems(picked.map((c) => c.item), hits.length > 0, filters, append, signal, reqId, page);
  }

  private searchVisual(visual: VisualQuery, types: SearchType[], offset: number): Promise<SearchResult> {
    const limit = FeedContainer.VISUAL_PAGE;
    if (visual.mode === 'search') return this.api.searchByLook(visual.text, types, limit, offset);
    if (visual.mode === 'foryou') return this.api.forYou(types, limit, visual.seed, offset);
    return this.api.findSimilar({ type: visual.type, id: visual.id, at: visual.at }, types, limit, offset);
  }

  private async fetchVisualResults(visual: VisualQuery, types: SearchType[], key: string): Promise<void> {
    const result = await this.searchVisual(visual, types, 0);
    this.visualResults = { key, visual, types, hits: result?.results ?? [], total: result?.total, problem: result?.problem ?? null };
  }

  private moreVisual(): boolean {
    const results = this.visualResults;
    return results?.total !== undefined && results.hits.length < results.total;
  }

  private async fetchMoreVisual(): Promise<boolean> {
    const results = this.visualResults;
    if (!results || !this.moreVisual()) return false;
    const next = await this.searchVisual(results.visual, results.types, results.hits.length).catch(() => undefined);
    if (this.visualResults !== results) return false;
    if (!next?.results.length) {
      results.total = results.hits.length;
      return false;
    }
    results.hits.push(...next.results);
    return true;
  }

  private visualPending?: string;

  private async applyVisualQuery(visual: VisualQuery): Promise<void> {
    const filters: FilterOptions = { ...this.buildCurrentFilterOptions(), visual };
    const key = JSON.stringify([visual, this.visualTypes(filters)]);
    if (this.visualPending === key) return;
    this.visualPending = key;
    this.closeSuggestions();
    const queryInput = this.container.querySelector<HTMLInputElement>('.feed-filters__input');
    if (queryInput) queryInput.value = '';
    if (this.visualResults?.key !== key) {
      showToast(this.visualProgressText(visual), 60_000);
      try {
        await this.fetchVisualResults(visual, this.visualTypes(filters), key);
      } catch (error) {
        console.warn('Visual search failed', error);
      }
      document.querySelector('.toast-notification')?.remove();
    }
    if (this.visualPending !== key) return;
    this.visualPending = undefined;
    this.filterState.visual = visual;
    this.updateActivePills();
    this.scrollToTop();
    this.applyFilters();
  }

  private visualProgressText(visual: VisualQuery): string {
    if (visual.mode === 'search') return `Searching for “${visual.text}”…`;
    if (visual.mode === 'foryou') return 'Finding things you\'ll like…';
    return 'Finding more like this…';
  }

  private visualPillLabel(visual: VisualQuery): string {
    if (visual.mode === 'search') return `✨ “${visual.text}”`;
    if (visual.mode === 'foryou') return '✨ For you';
    return `✨ Like ${visual.label}`;
  }

  private feedTabs?: HTMLElement;

  private openFeedKey?: string;
  private forYouTab = false;

  private createFeedTabs(): HTMLElement {
    const tabs = document.createElement('div');
    tabs.className = 'feed-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.hidden = true;
    this.feedTabs = tabs;
    return tabs;
  }

  private feedName(key: string): string | undefined {
    if (key === 'foryou') return this.forYouTab ? 'For you' : undefined;
    if (key === 'all') return 'Everything';
    if (key.startsWith('search:')) return this.savedSearches.list().find((search) => `search:${search.id}` === key)?.name;
    if (key.startsWith('filter:')) return this.savedFiltersCache.find((saved) => `filter:${saved.id}` === key)?.name;
    return undefined;
  }

  private visibleFeeds(): Array<[string, string]> {
    const feeds = chosenFeeds(this.settings.feeds, this.settings.defaultFilter).flatMap((key): Array<[string, string]> => {
      const name = this.feedName(key);
      return name ? [[key, name]] : [];
    });
    return feeds.length > 0 ? feeds : [['all', 'Everything']];
  }

  private renderFeedTabs(): void {
    const tabs = this.feedTabs;
    if (!tabs) return;
    tabs.replaceChildren(...this.visibleFeeds().map(([key, name]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'feed-tab';
      button.setAttribute('role', 'tab');
      button.textContent = name;
      button.dataset.feed = key;
      button.addEventListener('click', () => this.switchFeed(key));
      return button;
    }));
    tabs.hidden = false;
    this.updateFeedTabs();
  }

  private activeFeedKey(): string | undefined {
    if (this.filterState.visual?.mode === 'foryou') return 'foryou';
    if (this.filterState.pillCount === 0) return 'all';
    return this.openFeedKey;
  }

  private switchFeed(key: string): void {
    if (key === 'foryou') {
      this.filterState.reset();
      void this.applyVisualQuery({ mode: 'foryou', seed: Math.floor(Math.random() * 2 ** 31) });
      return;
    }
    if (this.activeFeedKey() === key) {
      this.scrollToTop();
      return;
    }
    this.hideError();
    void this.applyFeed(key).then(() => {
      this.filterHistory.push();
      return this.refreshFeed();
    }).catch((e) => console.error('Failed to open the feed', e));
  }

  private updateFeedTabs(): void {
    const active = this.activeFeedKey();
    for (const button of this.feedTabs?.querySelectorAll<HTMLElement>('.feed-tab') ?? []) {
      button.setAttribute('aria-selected', String(button.dataset.feed === active));
    }
  }

  private async refreshFeedTabs(): Promise<void> {
    if (!this.feedTabs) return;
    this.forYouTab = this.settings.aiSearch === true;
    this.renderFeedTabs();
    const available = await this.forYouAvailable();
    if (chosenFeeds(this.settings.feeds, this.settings.defaultFilter).some((key) => key.startsWith('filter:'))) {
      await this.loadSavedFiltersIfNeeded();
    }
    this.forYouTab = available;
    this.renderFeedTabs();
    this.updateActivePills();
  }

  private async forYouAvailable(): Promise<boolean> {
    return this.settings.aiSearch === true && await this.api.stashNetCan('for_you').catch(() => false);
  }

  private appendVisualPill(): void {
    const visual = this.filterState.visual;
    if (!visual || visual.mode === 'foryou') return;
    const label = this.visualPillLabel(visual);
    this.activePillsBar!.appendChild(this.createActivePill(label, () => {
      this.filterState.visual = undefined;
      this.hideError();
      this.onFiltersChanged();
    }));
  }

  private processLoadedContent(options: {
    images: Image[];
    counts: {
      markerCount: number;
      shortFormCount: number;
      imageCount: number;
    };
    pagination: {
      offset: number;
      expectedLimit: number;
      totalContentLength: number;
    };
    shouldLoadRandom?: boolean;
    append: boolean;
  }): void {
    const {
      images,
      counts: { markerCount, shortFormCount, imageCount },
      pagination: { offset, expectedLimit, totalContentLength },
      shouldLoadRandom,
      append
    } = options;

    this.hasMore = computeHasMore({
      append,
      offset,
      expectedLimit,
      totalContentLength,
      counts: { markerCount, shortFormCount, imageCount },
      imagesOnly: !!this.settings.imagesOnly,
      imagesLoaded: images.length,
      shouldLoadRandom: shouldLoadRandom ?? false,
    });
  }

  private shouldLoadImages(): boolean {
    const imagesEnabled = this.settings.includeImagesInFeed ?? true;
    const hasFileTypes = (this.settings.enabledFileTypes?.length ?? 0) > 0;
    return imagesEnabled && hasFileTypes;
  }

  private shouldLoadShortFormContent(): boolean {
    return this.settings.includeShortForm !== false;
  }

  private async fetchShortFormVideosForLoad(
    currentFilters: FilterOptions,
    limit: number,
    offset: number,
    signal?: AbortSignal
  ): Promise<{ markers: SceneMarker[]; totalCount: number; nextOffset: number | null }> {
    if (!this.api) {
      return { markers: [], totalCount: 0, nextOffset: null };
    }

    const maxDuration = getShortFormMaxDuration(this.settings.shortFormMaxDuration);
    const result = await this.api.fetchShortFormVideos(
      currentFilters,
      maxDuration,
      limit,
      offset,
      signal,
      { tagIds: this.settings.shortFormTags?.map(tag => tag.id), folder: this.settings.shortFormFolder }
    );

    return this.finalizeMarkersResult(result, currentFilters);
  }

  private buildImageFilters(filters: FilterOptions): Record<string, unknown> {
    const { tagIds, performerIds, excludedTagIds, studioIds } = this.api.extractTagAndPerformerFilters(filters);

    const imageFilters: {
      performerIds?: number[];
      tagIds?: string[];
      excludedTagIds?: string[];
      studioIds?: string[];
      studioDepth?: number;
      tagDepth?: number;
    } = {};

    if (performerIds.length > 0) imageFilters.performerIds = performerIds;
    if (tagIds.length > 0) imageFilters.tagIds = tagIds;
    if (excludedTagIds.length > 0) imageFilters.excludedTagIds = excludedTagIds;
    if (studioIds.length > 0) imageFilters.studioIds = studioIds;
    imageFilters.studioDepth = this.settings.includeSubtags ? -1 : 0;
    imageFilters.tagDepth = this.settings.includeSubtags ? -1 : 0;

    return {
      ...imageFilters,
      ...(filters.ids ? { ids: filters.ids } : {}),
      ...(filters.savedFilterId && filters.savedFilterMode === 'IMAGES' ? { savedFilterId: filters.savedFilterId } : {}),
      ...(filters.dateRangeFilter ? { dateRangeFilter: filters.dateRangeFilter } : {}),
      ...(filters.unratedOnly ? { unratedOnly: true } : {}),
      ...(filters.sortSeed ? { sortSeed: filters.sortSeed } : {}),
      ...(this.settings.imagesInGalleryOnly
        ? { imagesInGalleryOnly: true, galleryIds: this.settings.galleryIds ?? [] }
        : {}),
      ...(this.settings.showPerformerTags ? { showPerformerTags: true } : {}),
    };
  }

  private async loadImages(
    filters: FilterOptions,
    limit: number,
    offset: number,
    signal?: AbortSignal
  ): Promise<{ images: Image[]; totalCount: number }> {
    if (!this.shouldLoadImages() || !this.api) {
      return { images: [], totalCount: 0 };
    }

    try {
      const fileExtensions = this.settings.enabledFileTypes || DEFAULT_FILE_TYPES;
      const imageFiltersWithOrientation = this.buildImageFilters(filters);

      const { images: graphQLImages, totalCount, sortSeed } = await this.api.findImages(
        fileExtensions,
        Object.keys(imageFiltersWithOrientation).length > 0 ? imageFiltersWithOrientation : undefined,
        limit,
        offset,
        signal
      );
      
      if (sortSeed && filters) {
        filters.sortSeed = sortSeed;
      }

      const images = graphQLImages.map((img) => this.convertGraphQLImageToImage(img));
      return { images, totalCount };
    } catch (error) {
      console.error('FeedContainer: Failed to load images', error);
      return { images: [], totalCount: 0 };
    }
  }

  private convertGraphQLImageToImage(graphqlImage: GQLImage): Image {
    const visualFile = graphqlImage.visual_files?.find(
      (file) => typeof (file as { width?: number }).width === 'number' && typeof (file as { height?: number }).height === 'number'
    ) as { width?: number; height?: number } | undefined;
    const width = visualFile?.width;
    const height = visualFile?.height;
    const aspectRatio = width && height && height !== 0 ? width / height : undefined;

    return {
      id: graphqlImage.id,
      title: graphqlImage.title,
      date: graphqlImage.date,
      rating100: graphqlImage.rating100,
      o_counter: graphqlImage.o_counter,
      width,
      height,
      aspectRatio,
      paths: graphqlImage.paths,
      studio: graphqlImage.studio,
      tags: graphqlImage.tags,
      performers: graphqlImage.performers?.map(p => ({
        id: p.id,
        name: p.name,
        image_path: p.image_path,
        favorite: p.favorite,
        birthdate: p.birthdate,
        rating100: p.rating100,
        stash_ids: p.stash_ids,
        tags: p.tags,
      })),
      visualFiles: graphqlImage.visual_files?.map(vf => ({
        path: vf.path,
        video_codec: vf.video_codec,
        duration: vf.duration,
        width: (vf as { width?: number }).width,
        height: (vf as { height?: number }).height,
      })),
    };
  }

  private static readonly HEVC_MIME_TYPES = [
    'video/mp4; codecs="hev1.1.6.L93.B0,mp4a.40.2"',
    'video/mp4; codecs="hvc1.1.6.L93.B0,mp4a.40.2"',
    'video/mp4; codecs="hev1"',
    'video/mp4; codecs="hvc1"',
  ] as const;

  private static readonly MATROSKA_MIME_TYPES = [
    'video/x-matroska',
    'video/mkv',
  ] as const;

  private static canPlayAny(video: HTMLVideoElement, mimeTypes: readonly string[]): boolean {
    return mimeTypes.some(type => {
      const result = video.canPlayType(type);
      return result && result.length > 0;
    });
  }

  private isVideoCodecSupported(marker: SceneMarker, videoUrl: string): boolean {
    const firstFile = marker.scene?.files?.[0];
    if (firstFile) {
      const videoCodec = firstFile.video_codec?.toLowerCase() || '';
      const isHevc = videoCodec.includes('hevc') || videoCodec.includes('h.265') || videoCodec.includes('h265');
      if (isHevc) {
        const testVideo = document.createElement('video');
        if (!FeedContainer.canPlayAny(testVideo, FeedContainer.HEVC_MIME_TYPES)) {
          return false;
        }
      }
    }

    const lowerUrl = videoUrl.toLowerCase();
    if (lowerUrl.includes('.mkv') || lowerUrl.includes('matroska')) {
      const testVideo = document.createElement('video');
      if (!FeedContainer.canPlayAny(testVideo, FeedContainer.MATROSKA_MIME_TYPES)) {
        return false;
      }
    }

    return true;
  }

  private cleanupLoadObservers(): void {
    for (const [, observer] of this.loadObservers.entries()) {
      observer.disconnect();
    }
    this.loadObservers.clear();
  }

  cancelAllPendingRequests(): void {
    if (this.activeLoadVideosAbortController) {
      this.activeLoadVideosAbortController.abort();
      this.activeLoadVideosAbortController = undefined;
    }
    this.stopLoadingVideos();
  }

  private stopLoadingVideos(): void {
    for (const [, post] of this.posts.entries()) {
      const player = post.getPlayer();
      if (isVideoPlayer(player)) {
        this.cancelVideoLoad(player.getVideoElement());
      }
    }
  }

  private cancelVideoLoad(video: HTMLVideoElement): void {
    if (video.networkState !== 2 && video.readyState >= 2) return;
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // Non-critical: video stopping errors are safe to ignore
    }
  }

  private createPost(marker: SceneMarker, signal?: AbortSignal): HTMLElement | null {
    const playMarkerToEnd = this.settings.playMarkersToEnd === true
      && !/^(synthetic|shortform|scenepreview|image)-/.test(marker.id);
    const safeVideoUrl = playMarkerToEnd
      ? this.api.getSceneSources(marker.scene)[0]?.src
      : this.getVideoUrlForPost(marker);
    if (!safeVideoUrl || (!playMarkerToEnd && !this.isVideoCodecSupported(marker, safeVideoUrl))) {
      return null;
    }

    const postContainer = this.createPostContainer();
    const post = this.createVideoPostInstance(postContainer, marker, safeVideoUrl, playMarkerToEnd);
    
    this.posts.set(marker.id, post);
    this.postOrder.push(marker.id);

    if (signal?.aborted) {
      return null;
    }

    return postContainer;
  }

  private getVideoUrlForPost(marker: SceneMarker): string | undefined {
    const isScenePreview = typeof marker.id === 'string' && marker.id.startsWith('scenepreview-');
    const selectedUrl = (this.useHDMode && !isScenePreview)
      ? this.api.getVideoUrl(marker.scene)
      : this.api.getMarkerVideoUrl(marker);
    
    const normalizedUrl = normalizeMediaUrl(selectedUrl);
    if (!normalizedUrl) {
      console.warn('FeedContainer: Skipping post creation - no valid video URL', {
        markerId: marker.id,
        markerTitle: marker.title,
        videoUrl: selectedUrl,
      });
      return undefined;
    }
    
    return normalizedUrl;
  }

  private createPostContainer(): HTMLElement {
    const postContainer = document.createElement('article');
    postContainer.className = 'video-post-wrapper';
    return postContainer;
  }

  private calculateStartTime(marker: SceneMarker): number | undefined {
    if (!this.useHDMode) {
      return undefined;
    }

    return marker.seconds;
  }

  private createVideoPostInstance(
    postContainer: HTMLElement,
    marker: SceneMarker,
    safeVideoUrl: string,
    playMarkerToEnd: boolean
  ): VideoPost {
    const isShortForm = typeof marker.id === 'string' && marker.id.startsWith('shortform-');
    const isScenePreview = typeof marker.id === 'string' && marker.id.startsWith('scenepreview-');
    const wholeScene = playMarkerToEnd || isShortForm || isScenePreview;
    const snippetEnd = wholeScene ? undefined : marker.seconds + (this.settings.randomSnippetDuration ?? 20);
    const postData: VideoPostData = {
      marker,
      videoUrl: safeVideoUrl,
      startTime: playMarkerToEnd ? marker.seconds : this.calculateStartTime(marker),
      endTime: playMarkerToEnd ? undefined : marker.end_seconds ?? snippetEnd,
      playMarkerToEnd,
    };

    const post = new VideoPost(
      postContainer,
      postData,
      {
        ...this.buildCommonPostOptions(),
        useShuffleMode: typeof marker.id === 'string' && marker.id.startsWith('synthetic-'),
        onCancelRequests: () => this.cancelAllPendingRequests(),
        onMuteToggle: (isMuted: boolean) => this.setGlobalMuteState(isMuted),
        getGlobalMuteState: () => this.getGlobalMuteState(),
        bookmarkManager: this.bookmarkManager,
        onMarkerTitleChipClick: (title: string) => this.applyPreset({ markerName: title }),
        trackWatchHistory: this.settings.trackWatchHistory !== false,
      }
    );
    
    post.initialize();

    if ((isShortForm || this.useHDMode) && !isScenePreview) {
      post.setHQMode(true);
    }
    
    return post;
  }

  private clearPosts(): void {
    for (const post of this.posts.values()) {
      post.destroy();
    }
    this.posts.clear();
    this.postOrder = [];
    this.endCard = undefined;
    if (this.postsContainer) {
      this.postsContainer.innerHTML = '';
    }
    
    this.cleanupLoadObservers();
  }

  private updateEndCard(): void {
    const container = this.postsContainer;
    if (!container) return;
    const shouldShow = !this.hasMore;
    const present = this.endCard?.parentNode === container;
    if (shouldShow && !present) {
      const onContinue = this.sceneScanPaused ? () => this.loadVideos(undefined, true) : undefined;
      this.endCard = buildEndOfFeedCard(() => this.openSearchFromEndCard(), onContinue);
      container.appendChild(this.endCard);
    } else if (!shouldShow && this.endCard) {
      this.endCard.remove();
      this.endCard = undefined;
    }
  }

  private openSearchFromEndCard(): void {
    this.headerBar?.querySelector<HTMLInputElement>('.feed-filters__input')?.focus();
  }

  private cleanupDistantPosts(): void {
    const keepBehind = this.useHDMode ? 8 : 12;

    if (this.reelScroller?.isBusy()) {
      return;
    }

    const currentIdx = this.getCurrentPostOrderIndex();
    if (currentIdx < 0) {
      return;
    }

    const firstToKeep = currentIdx - keepBehind;
    if (firstToKeep <= 0) {
      return;
    }

    const currentCard = this.posts.get(this.postOrder[currentIdx])?.getContainer();
    const removeIds = this.postOrder.slice(0, firstToKeep);

    for (const postId of removeIds) {
      this.removePost(postId);
    }

    if (currentCard?.parentNode) {
      this.reelScroller?.snapToCard(currentCard);
    }
  }

  private getCurrentPostOrderIndex(): number {
    const currentId = this.reelScroller?.getCurrentPostId() ?? this.getTopMostCardPostId();
    return currentId ? this.postOrder.indexOf(currentId) : -1;
  }

  private getTopMostCardPostId(): string | null {
    const cards = this.getAllCardContainers();
    if (cards.length === 0) {
      return null;
    }
    const containerTop = this.scrollContainer.getBoundingClientRect().top;
    let best: HTMLElement = cards[0];
    let bestDistance = Infinity;
    for (const card of cards) {
      const distance = Math.abs(card.getBoundingClientRect().top - containerTop);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = card;
      }
    }
    return this.getPostIdFromCard(best);
  }

  private removePost(postId: string): void {
    const post = this.posts.get(postId);
    if (post) {
      post.destroy();
      this.posts.delete(postId);
      this.removePostFromOrder(postId);
    }
    
    this.cleanupLoadObserver(postId);
  }

  private removePostFromOrder(postId: string): void {
    const index = this.postOrder.indexOf(postId);
    if (index !== -1) {
      this.postOrder.splice(index, 1);
    }
  }

  private cleanupLoadObserver(postId: string): void {
    const observer = this.loadObservers.get(postId);
    if (observer) {
      observer.disconnect();
      this.loadObservers.delete(postId);
    }
  }

  private shouldSkipHeaderHandling(): boolean {
    if (this.settings.autoHideSearchBar === false) return true;

    const suggestions = document.querySelector('.feed-filters__suggestions') as HTMLElement;
    if (suggestions && suggestions.style.display !== 'none' && suggestions.style.display !== '') {
      return true;
    }

    return false;
  }

  private handleHeaderVisibility(
    currentScrollY: number,
    lastScrollY: number,
    isHeaderHidden: boolean
  ): { lastScrollY: number; isHeaderHidden: boolean } {
    const scrollDelta = currentScrollY - lastScrollY;
    const minScrollDelta = 5;
    
    if (Math.abs(scrollDelta) <= minScrollDelta) {
      return { lastScrollY: currentScrollY, isHeaderHidden };
    }

    if (scrollDelta > 0 && !isHeaderHidden && currentScrollY > 100) {
      this.hideHeader();
      return { lastScrollY: currentScrollY, isHeaderHidden: true };
    }
    
    if (scrollDelta < 0 && isHeaderHidden) {
      this.showHeader();
      return { lastScrollY: currentScrollY, isHeaderHidden: false };
    }

    return { lastScrollY: currentScrollY, isHeaderHidden };
  }

  private hideHeader(): void {
    if (!this.headerBar) {
      return;
    }
    
    const headerHeight = this.headerBar.getBoundingClientRect().height;
    const hideDistance = headerHeight + 30;
    this.headerBar.style.transform = `translateY(-${hideDistance}px)`;
  }

  private showHeader(): void {
    if (this.headerBar) {
      this.headerBar.style.transform = 'translateY(0)';
    }
  }

  private scheduleCleanupAfterScroll(): void {
    if (this.cleanupScrollTimeout) {
      clearTimeout(this.cleanupScrollTimeout);
    }
    this.cleanupScrollTimeout = setTimeout(() => {
      this.cleanupScrollTimeout = undefined;
      this.cleanupDistantPosts();
    }, 2000);
  }

  private setupScrollHandler(): void {
    let lastScrollY = this.getViewportTop();
    let isHeaderHidden = false;

    const processScroll = () => {
      this.scrollRafPending = false;
      const currentScrollY = this.getViewportTop();

      if (!this.shouldSkipHeaderHandling()) {
        const headerState = this.handleHeaderVisibility(currentScrollY, lastScrollY, isHeaderHidden);
        lastScrollY = headerState.lastScrollY;
        isHeaderHidden = headerState.isHeaderHidden;
      }

      this.scheduleCleanupAfterScroll();
    };

    const handleScroll = () => {
      if (this.scrollRafPending) return;
      this.scrollRafPending = true;
      requestAnimationFrame(processScroll);
    };

    const previousHandler = this.scrollHandler;
    const previousTarget = this.scrollEventTarget;
    if (previousHandler && previousTarget) {
      previousTarget.removeEventListener('scroll', previousHandler);
    }
    this.scrollHandler = handleScroll;
    this.scrollEventTarget = this.scrollContainer;
    this.scrollEventTarget.addEventListener('scroll', handleScroll, { passive: true });
  }

  private setupReelScroller(): void {
    if (!this.scrollContainer) return;

    this.reelScroller ??= new ReelScroller({
      scrollContainer: this.scrollContainer,
      getCards: () => this.getAllCardContainers(),
      getPostId: (card) => this.getPostIdFromCard(card),
      onSettle: (postId, index) => this.handleReelSettle(postId, index),
      onAdvance: (index) => this.maybePrefetchMore(index),
      yieldToPage: () => this.pageCanStillScroll(),
    });
    this.reelScroller.enable();
  }

  private handleReelSettle(postId: string, _index: number): void {
    if (postId === END_CARD_POST_ID) {
      this.playback.pauseAll();
      this.showHeader();
      return;
    }
    this.playback.setActive(postId);
  }

  private lastSafetyPrefetchLength = -1;

  private prefetchIfNearEnd(): void {
    if (this.postOrder.length === this.lastSafetyPrefetchLength) return;
    this.lastSafetyPrefetchLength = this.postOrder.length;
    const currentId = this.reelScroller?.getCurrentPostId();
    this.maybePrefetchMore(currentId ? Math.max(0, this.postOrder.indexOf(currentId)) : 0);
  }

  private maybePrefetchMore(index: number): void {
    if (!this.hasMore || this.isLoading) return;
    if (index < this.postOrder.length - FeedContainer.PREFETCH_CARDS_AHEAD) return;
    this.loadVideos(undefined, true).catch((error) => {
      console.error('Error prefetching more content:', error);
    });
  }

  private cleanupReelScroller(): void {
    this.reelScroller?.destroy();
    this.reelScroller = undefined;
  }

  private getCurrentPost(): PostType | undefined {
    const postId = this.reelScroller?.getCurrentPostId() ?? this.getTopMostCardPostId();
    return postId ? this.posts.get(postId) : undefined;
  }

  private readonly hotkeyActions: HotkeyActions = {
    step: (direction) => {
      if (!this.reelScroller) return false;
      if (direction > 0) this.reelScroller.next();
      else this.reelScroller.prev();
      return true;
    },
    seek: (direction) => {
      const post = this.getCurrentPost();
      if (!(post instanceof VideoPostBase)) return false;
      post.seekBy(direction * 5);
      return true;
    },
    togglePlay: () => {
      const post = this.getCurrentPost();
      return post instanceof VideoPostBase && post.togglePlayback();
    },
    toggleMute: () => {
      this.setGlobalMuteState(!this.globalMuteState);
      showToast(this.globalMuteState ? 'Muted' : 'Unmuted');
      return true;
    },
    press: (button) => this.getCurrentPost()?.pressButton(button) ?? false,
    rate: (key) => {
      const message = this.getCurrentPost()?.rateByHotkey(key);
      if (message) showToast(message);
      return !!message;
    },
    toggleHelp: () => {
      void this.openSettings('Shortcuts');
      return true;
    },
  };

  private readonly onHotkey = (event: KeyboardEvent): void => {
    if (!this.settingsContainer) handleHotkey(event, this.hotkeyActions);
  };

  private readonly releaseSearchFocus = (event: Event): void => {
    const active = document.activeElement;
    if (!(active instanceof HTMLInputElement) || !active.classList.contains('feed-filters__input')) return;
    if ((event.target as HTMLElement | null)?.closest?.('.feed-filters__suggestions, .feed-search-area, .feed-filters__active-pills, [role="dialog"]')) return;
    active.blur();
  };

  private teardownListeners(): void {
    document.removeEventListener('keydown', this.onHotkey);
    clearInterval(this.watchTimer);
    globalThis.removeEventListener('resize', this.alignSuggestions);
    this.scrollContainer?.removeEventListener('wheel', this.releaseSearchFocus);
    this.scrollContainer?.removeEventListener('touchstart', this.releaseSearchFocus);
    document.removeEventListener('pointerdown', this.releaseSearchFocus, { capture: true });
    globalThis.visualViewport?.removeEventListener('resize', this.syncReelHeight);
    globalThis.removeEventListener('resize', this.syncReelHeight);
    this.filterHistory.stop();
    this.autoplayUnlock.stop();

    if (this.scrollHandler && this.scrollEventTarget) {
      this.scrollEventTarget.removeEventListener('scroll', this.scrollHandler);
      this.scrollHandler = undefined;
      this.scrollEventTarget = undefined;
    }
    if (this.suggestionsClickOutsideHandler) {
      document.removeEventListener('click', this.suggestionsClickOutsideHandler);
      this.suggestionsClickOutsideHandler = undefined;
    }
    if (this.suggestionsTouchOutsideHandler) {
      document.removeEventListener('touchend', this.suggestionsTouchOutsideHandler);
      this.suggestionsTouchOutsideHandler = undefined;
    }

    this.cleanupReelScroller();

    if (this.cleanupScrollTimeout) {
      clearTimeout(this.cleanupScrollTimeout);
      this.cleanupScrollTimeout = undefined;
    }
    this.seenHistory.dispose();
    if (this.placeholderAnimationInterval) {
      clearInterval(this.placeholderAnimationInterval);
      this.placeholderAnimationInterval = undefined;
    }
    if (this.appendRetryTimeoutId) {
      clearTimeout(this.appendRetryTimeoutId);
      this.appendRetryTimeoutId = undefined;
    }

    this.cleanupLoadObservers();
  }

  destroy(): void {
    this.suggestionAbortController?.abort();
    this.cancelAllPendingRequests();
    if (this.settingsReloadTimeoutId) {
      clearTimeout(this.settingsReloadTimeoutId);
      this.settingsReloadTimeoutId = undefined;
    }
    this.teardownListeners();
    this.clearPosts();
    this.api.destroy();
  }

  private getAllCardContainers(): HTMLElement[] {
    if (!this.postsContainer) {
      return [];
    }
    const cards: HTMLElement[] = [];
    for (const child of this.postsContainer.children) {
      if (child instanceof HTMLElement && child.dataset.postId) {
        cards.push(child);
      }
    }
    return cards;
  }

  private getPostIdFromCard(card: HTMLElement): string | null {
    return card.dataset.postId ?? null;
  }

  private ensureReelInitialCardLoaded(): void {
    const postId = this.reelScroller?.getCurrentPostId();
    if (!postId) return;
    this.playback.setActive(postId);
  }

  private showSkeletonLoaders(): void {
    const existingSkeletons = Array.from(this.postsContainer.querySelectorAll('.video-post-skeleton'));
    
    if (existingSkeletons.length > 0) {
      this.skeletonLoaders = existingSkeletons as HTMLElement[];
      
      const skeletonCount = FeedContainer.CONTENT_LOAD_LIMIT;
      const needed = skeletonCount - existingSkeletons.length;
      if (needed > 0) {
        for (let i = 0; i < needed; i++) {
          const skeleton = this.createSkeletonLoader();
          this.postsContainer.appendChild(skeleton);
          this.skeletonLoaders.push(skeleton);
        }
      } else if (needed < 0) {
        const excess = existingSkeletons.slice(skeletonCount);
        for (const skeleton of excess) {
          skeleton.remove();
        }
        this.skeletonLoaders = existingSkeletons.slice(0, skeletonCount) as HTMLElement[];
      }
    } else {
      this.hideSkeletonLoaders();
      
      const skeletonCount = FeedContainer.CONTENT_LOAD_LIMIT;
      this.skeletonLoaders = [];
      
      for (let i = 0; i < skeletonCount; i++) {
        const skeleton = this.createSkeletonLoader();
        this.postsContainer.appendChild(skeleton);
        this.skeletonLoaders.push(skeleton);
      }
    }
  }

  private createSkeletonLoader(): HTMLElement {
    const skeleton = document.createElement('article');
    skeleton.className = 'video-post-wrapper video-post-skeleton';
    skeleton.setAttribute('aria-busy', 'true');
    const status = document.createElement('div');
    status.className = 'video-post-skeleton__status';
    const spinner = document.createElement('div');
    spinner.className = 'spinner';
    const caption = document.createElement('span');
    caption.textContent = 'Loading…';
    status.append(spinner, caption);
    skeleton.appendChild(status);
    return skeleton;
  }

  private hideSkeletonLoaders(): void {
    for (const skeleton of this.skeletonLoaders) {
      skeleton.remove();
    }
    this.skeletonLoaders = [];
  }

  private removeSkeletonLoader(): void {
    if (this.skeletonLoaders.length > 0) {
      const skeleton = this.skeletonLoaders.shift();
      skeleton?.remove();
    }
  }

  private getSkeletonCount(): number {
    return this.skeletonLoaders.length;
  }

  private getApplicableSavedFilters(): SavedFilter[] {
    const imagesOn = this.shouldLoadImages();
    return this.savedFiltersCache.filter((f) => f.mode !== 'IMAGES' || imagesOn);
  }

  private async applyDefaultFilter(): Promise<void> {
    for (const key of chosenFeeds(this.settings.feeds, this.settings.defaultFilter)) {
      if (key === 'foryou' && !(await this.forYouAvailable())) continue;
      await this.applyFeed(key);
      return;
    }
    await this.applyFeed('all');
  }

  private async applyFeed(key: string): Promise<void> {
    let next: Partial<FilterSnapshot> | undefined;
    if (key === 'foryou') {
      if (await this.forYouAvailable()) next = { visual: { mode: 'foryou', seed: Math.floor(Math.random() * 2 ** 31) } };
    } else if (key.startsWith('search:')) {
      next = this.savedSearches.list().find((search) => `search:${search.id}` === key);
    } else if (key.startsWith('filter:')) {
      await this.loadSavedFiltersIfNeeded();
      const filter = this.savedFiltersCache.find((saved) => `filter:${saved.id}` === key);
      if (filter) next = { savedFilter: filter };
    }
    this.filterState.replace(next);
    this.openFeedKey = next && key !== 'foryou' ? key : undefined;
    this.currentFilters = next ? this.buildCurrentFilterOptions() : undefined;
    this.updateQueryInputDisplay();
    this.updateActivePills();
  }

  private loadSavedFiltersIfNeeded(): Promise<void> {
    this.savedFiltersPromise ??= this.api.fetchSavedFilters().then(
      (items) => { this.savedFiltersCache = items; },
      (e) => { console.error('Failed to load saved filters', e); this.savedFiltersCache = []; this.savedFiltersPromise = undefined; }
    );
    return this.savedFiltersPromise;
  }

  private showError(message: string): void {
    let error = this.container.querySelector('.feed-error') as HTMLElement;
    if (!error) {
      error = document.createElement('div');
      error.className = 'feed-error';
      this.container.appendChild(error);
    }
    setTextWithStashNetLink(error, message);
    error.style.display = 'block';
  }

  private hideError(): void {
    const error = this.container.querySelector<HTMLElement>('.feed-error');
    if (error) error.style.display = 'none';
  }

  updateSettings(newSettings: Partial<FeedSettings>): void {
    this.applySettings(newSettings, false);
    this.refreshAutoplayAfterLayout();
  }

  getSettings(): FeedSettings {
    return { ...this.settings };
  }
}
