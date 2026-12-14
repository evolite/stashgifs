import { FavoritesManager, FAVORITE_TAG_NAME } from './FavoritesManager.js';
import { StashAPI } from './StashAPI.js';
import { normalizeMediaUrl, showToast, isMobileDevice, THEME, applyMenuItemHover, extractValidPerformerIds, initPopoverDialog, formatViewCount, setIcon, normalizeReelInterval } from './utils.js';
import { RatingControl } from './RatingControl.js';
import { ADD_TAG_SVG, HEART_SVG_OUTLINE, HEART_SVG_FILLED, OCOUNT_SVG, EXTERNAL_LINK_SVG, STAR_SVG, STAR_SVG_OUTLINE, VERIFIED_SVG, EYE_SVG, CLAPPERBOARD_SVG, SIMILAR_SVG } from './icons.js';
import { getStashBaseUrl } from './utils/baseUrl.js';
import { setupTouchHandlers, preventClickAfterTouch } from './utils/touchHandlers.js';
import { toggleImageFavorite } from './utils/imagePostUtils.js';
import { buildPerformerTierBadge, formatRatingValue10, performerTierFromRating100, tierRingStyle, PERFECT_RATING_GRADIENT, type PerformerTier } from './utils/performerBadge.js';
import { OverlayManager } from './utils/OverlayManager.js';
import type { PostButton } from './Hotkeys.js';
import type { Features } from './utils/forYouFeed.js';
import type { FaceItem, FaceMatch, SuggestedTag, TagSuggestions } from './api/FaceApi.js';
import { pressWithFeedback } from './utils/pressFeedback.js';
import { setTextWithStashNetLink } from './utils/stashNetLink.js';
import { aiAutoSuggestionsActive, aiPerformerSearchHidden, aiSuggestionsEnabled, aiTagSuggestionsActive, autoSuggest, currentFrameJpeg, resolveSuggestion, scoreColor, suggestPerformers, suggestionLabel, suggestionLinks, type FaceView, type Suggestions } from './utils/aiSuggestions.js';
import { PerformerExtended, StudioExtended } from './graphql/types.js';
import { Performer, Tag, VideoPostData, ImageBasedPostData, Image, SearchedPerformer } from './types.js';

export interface SimilarItem {
  type: 'marker' | 'image' | 'scene';
  id: string;
  at?: number;
  label: string;
}

export interface BasePostOptions {
  favoritesManager?: FavoritesManager;
  api?: StashAPI;
  onPlayerReady?: (postId: string) => void;
  onPauseAll?: () => void;
  onPerformerChipClick?: (performerId: number, performerName: string) => void | Promise<void>;
  onTagChipClick?: (tagId: number, tagName: string) => void | Promise<void>;
  onStudioChipClick?: (studioId: number, studioName: string) => void | Promise<void>;
  onFindSimilar?: (item: SimilarItem) => void;
  showProductionAge?: boolean;
  showStudioChips?: boolean;
  showPerformerEmbellishment?: boolean;
  showMalePerformers?: boolean;
  showFemalePerformers?: boolean;
  showOtherGenderPerformers?: boolean;
  showSceneTitle?: boolean;
  showPerformerTags?: boolean;
  showSceneTags?: boolean;
  showViewCountBadge?: boolean;
  reelAutoScroll?: boolean;
  reelAutoScrollMode?: ReelAutoScrollMode;
  reelAutoScrollInterval?: number;
  onReelAdvance?: () => boolean;
}

export type ReelAutoScrollMode = 'loop' | 'interval';

const LOOP_MODE_IMAGE_DWELL_MS = 5000;

interface PerformerRatingInfo {
  value10: number;
  background: string;
}

const SUGGESTED_TAG_MIN_SHARE = 0.25;
const INLINE_TAG_SUGGESTIONS = 5;
const ADD_TAG_RESULTS = 8;
const AI_TAG_CHIPS = '.tag-chip--suggested, .tag-chip--ghost';
const TAG_RETRY_MS = 5000;

interface AddTagDialogState {
  dialog?: HTMLElement;
  showSuggested?: () => void;
  input?: HTMLInputElement;
  suggestions?: HTMLElement;
  createButton?: HTMLButtonElement;
  isOpen: boolean;
  selectedTagId?: string;
  selectedTagName?: string;
  lastTagResults?: Array<{ id: string; name: string }>;
  onSubmit?: () => void;
  autocompleteDebounceTimer?: ReturnType<typeof setTimeout>;
  tagSearchLoadingTimer?: ReturnType<typeof setTimeout>;
  outsideClickHandler?: (event: Event) => void;
  keydownHandler?: (event: KeyboardEvent) => void;
}

export abstract class BasePost {

  protected abstract data: VideoPostData | ImageBasedPostData;

  getPerformers(): Performer[] {
    return (this.data as ImageBasedPostData).image?.performers ?? [];
  }

  private getImageData(): ImageBasedPostData {
    return this.data as ImageBasedPostData;
  }

  protected createHeader(): HTMLElement {
    return this.buildImageHeader({
      performers: this.getImageData().image.performers,
      tags: this.getImageData().image.tags,
      studio: this.getImageData().image.studio,
      favoriteTagName: FAVORITE_TAG_NAME,
      title: this.getImageData().image.title,
    });
  }

  protected refreshHeader(): void {
    const header = this.container.querySelector('.video-post__header');
    if (header) {
      const newHeader = this.createHeader();
      header.replaceWith(newHeader);
      this.applyReelModeLayoutIfNeeded(newHeader);
      this.renderInlineTagSuggestions();
    }
  }

  protected readonly container: HTMLElement;
  protected readonly favoritesManager?: FavoritesManager;
  protected readonly api?: StashAPI;
  protected readonly onPlayerReady?: (postId: string) => void;
  protected readonly onPauseAll?: () => void;
  protected readonly onPerformerChipClick?: (performerId: number, performerName: string) => void | Promise<void>;
  protected readonly onTagChipClick?: (tagId: number, tagName: string) => void | Promise<void>;
  protected readonly onFindSimilar?: (item: SimilarItem) => void;
  protected readonly onStudioChipClick?: (studioId: number, studioName: string) => void | Promise<void>;
  protected addTagButton?: HTMLElement;
  protected heartButton?: HTMLElement;
  protected buttonGroup?: HTMLElement;
  protected addTagDialogState: AddTagDialogState = { isOpen: false };
  private suggestedTagsCache = new Map<string, Promise<TagSuggestions>>();
  private suggestedTagsRequest = 0;
  private inlineTagSuggestions: SuggestedTag[] = [];
  private nextTagCheck = 0;
  private tagCheckBusy = false;
  private tagsChecked = false;
  protected ratingSystemConfig?: { type?: string; starPrecision?: string } | null;
  protected ratingControl?: RatingControl;
  protected isFavorite: boolean = false;
  protected isTogglingFavorite: boolean = false;
  protected oCountButton?: HTMLElement;
  protected oCount: number = 0;
  protected playerContainer?: HTMLElement;
  protected footer?: HTMLElement;
  protected showProductionAge: boolean = false;
  protected showStudioChips: boolean = true;
  protected showPerformerEmbellishment: boolean = false;
  protected showMalePerformers: boolean = true;
  protected showFemalePerformers: boolean = true;
  protected showOtherGenderPerformers: boolean = true;
  protected showSceneTitle: boolean = false;
  protected showPerformerTags: boolean = false;
  protected showSceneTags: boolean = false;
  protected showViewCountBadge: boolean = true;
  protected readonly tagDisplayLimit = 10;
  protected readonly performerDisplayLimit = 3;
  protected readonly touchCleanups: Array<() => void> = [];
  protected reelAutoScroll: boolean = false;
  private reelAutoScrollMode: ReelAutoScrollMode = 'loop';
  private reelAutoScrollIntervalMs: number = normalizeReelInterval(undefined) * 1000;
  private autoAdvancePlayedMs: number = 0;
  private autoAdvanceTimeCleanup?: () => void;
  private readonly onReelAdvance?: () => boolean;
  private autoAdvanceFired: boolean = false;
  private autoAdvanceAttached: boolean = false;
  private autoAdvanceDwellObserver?: IntersectionObserver;
  private autoAdvanceDwellTimerId?: ReturnType<typeof setTimeout>;
  private readonly performerOverlayMgr: OverlayManager<PerformerExtended>;
  private readonly tagOverlayMgr: OverlayManager<Tag>;
  private readonly studioOverlayMgr: OverlayManager<StudioExtended>;
  private addPerformerDialog: HTMLElement | null = null;
  private addPerformerDialogInput: HTMLInputElement | null = null;
  private addPerformerDialogSuggestions: HTMLElement | null = null;
  private isAddPerformerDialogOpen = false;
  private isAddingPerformer = false;
  private addPerformerChip?: HTMLElement;
  private autoTimer?: ReturnType<typeof setInterval>;
  private autoFirstCheck: ReturnType<typeof setTimeout> | undefined;
  private autoObserver?: IntersectionObserver;
  private autoPaused = false;
  private autoCheckedImage = false;
  private readonly rejectedFaces = new Set<string>();
  private autoOpened = false;
  private autoQuietUntil = 0;
  private selectedPerformerId: string | undefined;
  private selectedPerformerName: string | undefined;
  protected selectedPerformerImagePath: string | undefined;
  private aiPerformerSuggestions?: Promise<Suggestions>;
  private faceComparison?: HTMLElement;
  private faceComparisonKeys?: (key: string) => boolean;
  private addPerformerDebounceTimer: ReturnType<typeof setTimeout> | undefined;
  private onAddPerformerDialogOutsideClick: (e: Event) => void = () => {};
  private onAddPerformerDialogKeydown: (e: KeyboardEvent) => void = () => {};

  private static readonly favoritePerformerCache: Map<string, boolean> = new Map();
  private static favoriteCacheLoaded: boolean = false;

  constructor(
    container: HTMLElement,
    options?: BasePostOptions
  ) {
    this.container = container;
    this.favoritesManager = options?.favoritesManager;
    this.api = options?.api;
    this.onPlayerReady = options?.onPlayerReady;
    this.onPauseAll = options?.onPauseAll;
    this.onPerformerChipClick = options?.onPerformerChipClick;
    this.onTagChipClick = options?.onTagChipClick;
    this.onFindSimilar = options?.onFindSimilar;
    this.onStudioChipClick = options?.onStudioChipClick;
    this.showProductionAge = options?.showProductionAge === true;
    this.showStudioChips = options?.showStudioChips !== false;
    this.showPerformerEmbellishment = options?.showPerformerEmbellishment === true;
    this.showMalePerformers = options?.showMalePerformers !== false;
    this.showFemalePerformers = options?.showFemalePerformers !== false;
    this.showOtherGenderPerformers = options?.showOtherGenderPerformers !== false;
    this.showSceneTitle = options?.showSceneTitle === true;
    this.showPerformerTags = options?.showPerformerTags === true;
    this.showSceneTags = options?.showSceneTags === true;
    this.showViewCountBadge = options?.showViewCountBadge !== false;
    this.reelAutoScroll = options?.reelAutoScroll === true;
    this.reelAutoScrollMode = options?.reelAutoScrollMode === 'interval' ? 'interval' : 'loop';
    this.reelAutoScrollIntervalMs = normalizeReelInterval(options?.reelAutoScrollInterval) * 1000;
    this.onReelAdvance = options?.onReelAdvance;

    this.performerOverlayMgr = new OverlayManager<PerformerExtended>(
      (id, signal) => this.api!.getPerformerDetails(id, signal),
      (data, onRemove) => this.createPerformerOverlay(data, onRemove),
      (overlay, chip) => this.positionOverlay(overlay, chip)
    );
    this.tagOverlayMgr = new OverlayManager<Tag>(
      (id, signal) => this.api!.getTagDetails(id, signal),
      (data, onRemove) => this.createTagOverlay(data, onRemove),
      (overlay, chip) => this.positionOverlay(overlay, chip)
    );
    this.studioOverlayMgr = new OverlayManager<StudioExtended>(
      (id, signal) => this.api!.getStudioDetails(id, signal),
      (data) => this.createStudioOverlay(data),
      (overlay, chip) => this.positionOverlay(overlay, chip)
    );
  }

  protected renderBasePost(config: {
    className: string;
    postId: string;
    createHeader: () => HTMLElement;
    createPlayerContainer: () => HTMLElement;
    createFooter: () => HTMLElement;
  }): { header: HTMLElement; playerContainer: HTMLElement; footer: HTMLElement } {
    this.container.className = config.className;
    this.container.dataset.postId = config.postId;
    this.container.style.position = 'relative';
    this.container.style.backgroundColor = THEME.colors.surface;
    this.container.style.borderRadius = THEME.radius.card;
    this.container.style.color = THEME.colors.textPrimary;
    this.container.style.fontFamily = THEME.typography.fontFamily;
    this.container.style.lineHeight = THEME.typography.lineHeight;
    while (this.container.firstChild) {
      this.container.firstChild.remove();
    }

    const header = config.createHeader();
    this.container.appendChild(header);

    const playerContainer = config.createPlayerContainer();
    this.container.appendChild(playerContainer);

    const footer = config.createFooter();
    this.container.appendChild(footer);

    return { header, playerContainer, footer };
  }

  protected initImagePostOptions(
    oCounter: number | undefined | null,
    ratingSystemConfig?: { type?: string; starPrecision?: string } | null
  ): void {
    this.oCount = oCounter || 0;
    this.ratingSystemConfig = ratingSystemConfig;
  }

  protected renderImageBasedPost(className: string, postId: string, createPlayerContainer: () => HTMLElement, createFooter: () => HTMLElement): void {
    const { header, playerContainer, footer } = this.renderBasePost({
      className,
      postId,
      createHeader: () => this.createHeader(),
      createPlayerContainer,
      createFooter,
    });
    this.playerContainer = playerContainer;
    this.footer = footer;

    this.applyReelModeLayout({ header, playerContainer, footer });
  }

  destroy(): void {
    this.stopAutoWatch();
    this.autoObserver?.disconnect();
    this.closeAddPerformerDialog();
    if (this.addPerformerDebounceTimer) {
      clearTimeout(this.addPerformerDebounceTimer);
      this.addPerformerDebounceTimer = undefined;
    }
    this.cleanupAddTagDialogState();

    this.performerOverlayMgr.destroy();
    this.tagOverlayMgr.destroy();
    this.studioOverlayMgr.destroy();

    for (const cleanup of this.touchCleanups) cleanup();
    this.touchCleanups.length = 0;
    this.detachReelAutoAdvance();
    this.ratingControl?.destroy();
    this.ratingControl = undefined;
    this.container?.remove();
  }

  private static loadFavoritePerformerCache(): void {
    if (this.favoriteCacheLoaded) {
      return;
    }
    this.favoriteCacheLoaded = true;
    try {
      const stored = globalThis.localStorage?.getItem('stashgifs-performer-favorites');
      if (!stored) return;
      const parsed = JSON.parse(stored) as Record<string, boolean>;
      for (const [id, value] of Object.entries(parsed)) {
        this.favoritePerformerCache.set(id, Boolean(value));
      }
    } catch {
      // Ignore storage parsing errors
    }
  }

  private static persistFavoritePerformerCache(): void {
    try {
      const data: Record<string, boolean> = {};
      for (const [id, value] of this.favoritePerformerCache.entries()) {
        data[id] = value;
      }
      globalThis.localStorage?.setItem('stashgifs-performer-favorites', JSON.stringify(data));
    } catch {
      // Ignore storage errors
    }
  }

  protected static getCachedPerformerFavorite(performerId: string): boolean | undefined {
    this.loadFavoritePerformerCache();
    return this.favoritePerformerCache.get(performerId);
  }

  protected static setCachedPerformerFavorite(performerId: string, favorite: boolean): void {
    this.loadFavoritePerformerCache();
    this.favoritePerformerCache.set(performerId, favorite);
    while (this.favoritePerformerCache.size > 500) {
      const oldest = this.favoritePerformerCache.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      this.favoritePerformerCache.delete(oldest);
    }
    this.persistFavoritePerformerCache();
  }

  private getOrientationFromAspectRatio(aspectRatio: number): 'portrait' | 'landscape' | 'square' {
    if (aspectRatio < 0.95) {
      return 'portrait';
    }
    if (aspectRatio > 1.05) {
      return 'landscape';
    }
    return 'square';
  }

  protected setAspectRatioMetadata(container: HTMLElement, aspectRatio: number): void {
    container.dataset.aspectRatio = aspectRatio.toString();
    container.dataset.orientation = this.getOrientationFromAspectRatio(aspectRatio);
  }

  protected applyReelModeLayout(elements: {
    header: HTMLElement;
    playerContainer: HTMLElement;
    footer: HTMLElement;
  }): void {
    this.applyReelContainerStyles();
    this.applyReelPlayerStyles(elements.playerContainer);
    this.addPlayerGradientOverlay(elements.playerContainer);

    const isNarrow = globalThis.innerWidth < 768;
    this.applyReelHeaderStyles(elements.header, isNarrow);
    this.applyReelFooterStyles(elements.footer, isNarrow);
  }

  protected applyReelModeLayoutIfNeeded(header?: HTMLElement): void {
    const headerElement = header ?? this.container.querySelector<HTMLElement>('.video-post__header');
    const playerContainer = this.container.querySelector<HTMLElement>('.video-post__player');
    const footer = this.container.querySelector<HTMLElement>('.video-post__footer');
    if (!headerElement || !playerContainer || !footer) {
      return;
    }
    this.applyReelModeLayout({ header: headerElement, playerContainer, footer });
  }

  private applyReelContainerStyles(): void {
    this.container.style.border = 'none';
    this.container.style.borderRadius = '0';
    this.container.style.backgroundColor = 'transparent';
    this.container.style.width = '100%';
    this.container.style.height = 'var(--reel-h)';
    this.container.style.minHeight = 'var(--reel-h)';
    this.container.style.display = 'flex';
    this.container.style.flexDirection = 'column';
    this.container.style.justifyContent = 'center';
    this.container.style.overflow = 'hidden';
  }

  private addPlayerGradientOverlay(playerContainer: HTMLElement): void {
    const existing = playerContainer.querySelector('.reel-player-gradient');
    if (existing) existing.remove();

    const gradient = document.createElement('div');
    gradient.className = 'reel-player-gradient';
    gradient.style.position = 'absolute';
    gradient.style.bottom = '0';
    gradient.style.left = '0';
    gradient.style.right = '0';
    gradient.style.height = '40%';
    gradient.style.background = 'linear-gradient(to top, rgba(0, 0, 0, 0.75) 0%, transparent 100%)';
    gradient.style.pointerEvents = 'none';
    gradient.style.zIndex = '3';
    playerContainer.appendChild(gradient);
  }

  private applyReelPlayerStyles(playerContainer: HTMLElement): boolean {
    playerContainer.style.flex = '1 1 auto';
    playerContainer.style.width = '100%';
    playerContainer.style.height = '100%';
    playerContainer.style.maxHeight = '100%';
    playerContainer.style.maxWidth = '100%';
    playerContainer.style.aspectRatio = 'auto';
    playerContainer.style.margin = '0';

    const aspectRatioValue = Number.parseFloat(playerContainer.dataset.aspectRatio ?? '');
    const orientationValue = playerContainer.dataset.orientation;
    const resolvedOrientation = orientationValue ?? (Number.isFinite(aspectRatioValue)
      ? this.getOrientationFromAspectRatio(aspectRatioValue)
      : 'landscape');
    const isPortrait = resolvedOrientation === 'portrait';

    if (Number.isFinite(aspectRatioValue) && aspectRatioValue > 0) {
      playerContainer.style.aspectRatio = `${aspectRatioValue}`;
      playerContainer.style.width = `min(100%, calc(${aspectRatioValue} * var(--reel-h)))`;
      playerContainer.style.height = 'auto';
      playerContainer.style.flex = '0 0 auto';
      playerContainer.style.margin = 'auto';
    }
    playerContainer.style.backgroundColor = '';
    playerContainer.style.backgroundImage = '';
    this.container.style.backgroundColor = '#000';

    this.removeAspectClasses(playerContainer);
    return isPortrait;
  }

  private removeAspectClasses(container: HTMLElement): void {
    for (const className of Array.from(container.classList)) {
      if (className.startsWith('aspect-')) {
        container.classList.remove(className);
      }
    }
  }

  private applyReelHeaderStyles(header: HTMLElement, isMobile: boolean): void {
    const rightPad = isMobile ? 100 : 130;
    const textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';

    header.style.position = 'absolute';
    header.style.left = '0';
    header.style.right = '0';
    header.style.bottom = '0';
    header.style.top = 'auto';
    header.style.zIndex = '6';
    header.style.padding = isMobile ? `8px ${rightPad}px 16px 16px` : `10px ${rightPad}px 16px 16px`;
    header.style.borderRadius = '0';
    header.style.background = 'linear-gradient(to top, rgba(0, 0, 0, 0.85) 0%, transparent 100%)';
    header.style.backdropFilter = 'none';
    header.style.boxShadow = 'none';
    header.style.pointerEvents = 'auto';
    header.style.fontSize = isMobile ? '' : '15px';
    header.style.width = '100%';
    header.style.maxWidth = '100%';
    header.style.color = '#ffffff';
    header.style.textShadow = textShadow;

    const headerElements = header.querySelectorAll<HTMLElement>('a, span, button, div, p, h1, h2, h3, h4');
    for (const element of headerElements) {
      if (element.classList.contains('tag-chip__hash') || element.classList.contains('tag-chip__more')) continue;
      element.style.color = '#ffffff';
      element.style.textShadow = textShadow;
    }

    const headerIcons = header.querySelectorAll<SVGElement>('svg');
    for (const icon of headerIcons) {
      icon.style.filter = 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.6))';
    }

    const verifiedIcons = header.querySelectorAll<HTMLElement>('.performer-chip__verified');
    for (const icon of verifiedIcons) {
      icon.style.color = THEME.colors.accentPrimary;
      icon.style.textShadow = textShadow;
    }
  }

  private applyReelFooterStyles(footer: HTMLElement, isMobile: boolean): void {
    const bottomOffset = 20;

    footer.style.position = 'absolute';
    footer.style.right = '16px';
    footer.style.bottom = `${bottomOffset}px`;
    footer.style.top = 'auto';
    footer.style.transform = 'none';
    footer.style.padding = '0';
    footer.style.background = 'transparent';
    footer.style.pointerEvents = 'auto';
    footer.style.color = '#ffffff';
    footer.style.textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';

    const footerElements = footer.querySelectorAll<HTMLElement>('a, span, button, div, p, h1, h2, h3, h4');
    for (const element of footerElements) {
      if (element.closest('.rating-dialog')) {
        continue;
      }
      element.style.color = '#ffffff';
      element.style.textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';
    }

    this.applyReelFooterStack(footer, isMobile);

    const activeRatingIcons = footer.querySelectorAll<HTMLElement>(
      '.icon-btn--rating-active .rating-display__icon'
    );
    for (const icon of activeRatingIcons) {
      icon.style.color = '#FFD700';
      icon.style.textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';
    }
  }

  private applyReelFooterStack(footer: HTMLElement, isMobile: boolean): void {
    const info = footer.querySelector<HTMLElement>('.video-post__info');
    const row = footer.querySelector<HTMLElement>('.video-post__row');
    const buttonGroup = footer.querySelector<HTMLElement>('.video-post__button-group');

    const stackGap = '8px';

    if (info) {
      info.style.flexDirection = 'column';
      info.style.alignItems = 'center';
      info.style.justifyContent = 'center';
      info.style.gap = stackGap;
    }

    if (row) {
      row.style.flexDirection = 'column';
      row.style.alignItems = 'center';
      row.style.justifyContent = 'center';
      row.style.gap = stackGap;
    }

    if (buttonGroup) {
      buttonGroup.style.flexDirection = 'column';
      buttonGroup.style.alignItems = 'center';
      buttonGroup.style.gap = '8px';

      const buttons = Array.from(buttonGroup.querySelectorAll<HTMLElement>('button, a'));
      for (const button of buttons) {
        button.style.color = '#ffffff';
        button.style.textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';
        button.style.filter = 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.6))';
        if (!isMobile) {
          button.style.fontSize = '15px';
        }
      }

    }
  }

  public setShowProductionAge(show: boolean): void {
    this.showProductionAge = show;
    const ageLabels = this.container.querySelectorAll<HTMLElement>('.performer-chip__age');
    for (const label of ageLabels) {
      label.style.display = show ? 'inline' : 'none';
    }
  }

  public setShowStudioChips(show: boolean): void {
    this.showStudioChips = show;
    this.refreshHeader();
  }

  public setShowPerformerEmbellishment(show: boolean): void {
    this.showPerformerEmbellishment = show;
    this.refreshHeader();
  }

  public setPerformerGenderVisibility(male: boolean, female: boolean, other: boolean): void {
    this.showMalePerformers = male;
    this.showFemalePerformers = female;
    this.showOtherGenderPerformers = other;
    this.refreshHeader();
  }

  protected filterPerformersByGender(performers: Performer[]): Performer[] {
    return performers.filter((p) => {
      const g = p.gender?.toUpperCase();
      if (!g) return true;
      if (g === 'MALE') return this.showMalePerformers;
      if (g === 'FEMALE') return this.showFemalePerformers;
      return this.showOtherGenderPerformers;
    });
  }

  public setShowSceneTitle(show: boolean): void {
    this.showSceneTitle = show;
    this.refreshHeader();
  }

  public setShowPerformerTags(show: boolean): void {
    this.showPerformerTags = show;
    this.refreshHeader();
  }

  public setShowSceneTags(show: boolean): void {
    this.showSceneTags = show;
    this.refreshHeader();
  }

  protected buildTitleElement(title: string): HTMLElement {
    const color = THEME.colors.textPrimary;

    const el = document.createElement('div');
    el.className = 'video-post__scene-title';
    el.title = title;
    el.style.display = 'flex';
    el.style.alignItems = 'center';
    el.style.gap = '5px';
    el.style.maxWidth = '100%';
    el.style.margin = '2px 0 4px';
    el.style.color = color;
    el.style.minWidth = '0';

    const icon = document.createElement('span');
    setIcon(icon, CLAPPERBOARD_SVG);
    icon.style.flexShrink = '0';
    icon.style.display = 'flex';
    icon.style.alignItems = 'center';
    icon.style.opacity = '0.7';

    const text = document.createElement('span');
    text.textContent = title;
    text.style.fontSize = '14px';
    text.style.fontWeight = THEME.typography.weightBody;
    text.style.lineHeight = THEME.typography.lineHeight;
    text.style.overflow = 'hidden';
    text.style.textOverflow = 'ellipsis';
    text.style.whiteSpace = 'nowrap';
    text.style.minWidth = '0';

    el.appendChild(icon);
    el.appendChild(text);
    return el;
  }

  protected buildFooterContainer(): {
    footer: HTMLElement;
    info: HTMLElement;
    row: HTMLElement;
    buttonGroup: HTMLElement;
  } {
    const footer = document.createElement('div');
    footer.className = 'video-post__footer';
    footer.style.padding = '2px 16px';
    footer.style.position = 'relative';
    footer.style.zIndex = '10';

    const info = document.createElement('div');
    info.className = 'video-post__info';
    info.style.gap = '0';
    info.style.display = 'flex';
    info.style.flexDirection = 'row';
    info.style.justifyContent = 'flex-end';
    info.style.position = 'relative';
    info.style.zIndex = '10';

    const row = document.createElement('div');
    row.className = 'video-post__row';
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'flex-end';
    row.style.gap = '8px';
    row.style.position = 'relative';
    row.style.zIndex = '10';

    const buttonGroup = document.createElement('div');
    buttonGroup.className = 'video-post__button-group';
    buttonGroup.style.display = 'flex';
    buttonGroup.style.alignItems = 'center';
    buttonGroup.style.gap = '8px';
    buttonGroup.style.position = 'relative';
    buttonGroup.style.zIndex = '10';

    row.appendChild(buttonGroup);
    info.appendChild(row);
    footer.appendChild(info);

    return { footer, info, row, buttonGroup };
  }

  protected appendCommonImageFooterButtons(buttonGroup: HTMLElement, imageId: string): void {
    if (this.favoritesManager) {
      this.heartButton = this.createHeartButton();
      buttonGroup.appendChild(this.heartButton);
    }
    const similar = this.createSimilarButton();
    if (similar) buttonGroup.appendChild(similar);
    if (this.api) {
      this.oCountButton = this.createOCountButton();
      buttonGroup.appendChild(this.oCountButton);
    }
    if (this.showViewCountBadge) {
      const viewCount = this.getAndIncrementLocalViewCount(imageId);
      buttonGroup.appendChild(this.createViewCountBadge(viewCount));
    }
    const ratingControl = this.createRatingSection();
    buttonGroup.appendChild(ratingControl);
  }

  protected appendImageButtons(buttonGroup: HTMLElement, imageId: string): void {
    const imageBtn = this.createImageButton(imageId);
    buttonGroup.appendChild(imageBtn);
  }

  private static readonly VIEW_COUNT_LS_PREFIX = 'stashgifs_views_';

  private getAndIncrementLocalViewCount(imageId: string): number {
    const key = `${BasePost.VIEW_COUNT_LS_PREFIX}${imageId}`;
    const prev = Number.parseInt(localStorage.getItem(key) ?? '0', 10) || 0;
    const next = prev + 1;
    try { localStorage.setItem(key, String(next)); } catch { /* ignore quota errors */ }
    return next;
  }

  getLearnInfo(): { item?: SimilarItem; features: Features } {
    return { item: this.getSimilarItem(), features: { tags: this.getOwnTagIds(), performers: this.getCurrentPerformerIds() } };
  }

  protected getSimilarItem(): SimilarItem | undefined {
    const image = this.getImageData().image;
    return { type: 'image', id: image.id, label: image.title || 'this image' };
  }

  protected createSimilarButton(): HTMLElement | undefined {
    if (!this.onFindSimilar) return undefined;
    const button = document.createElement('button');
    button.className = 'icon-btn icon-btn--similar';
    button.type = 'button';
    button.setAttribute('aria-label', 'More like this');
    button.title = 'More like this';
    this.applyIconButtonStyles(button);
    button.style.padding = '0';
    button.innerHTML = SIMILAR_SVG;
    button.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const item = this.getSimilarItem();
      if (item) this.onFindSimilar?.(item);
    });
    return button;
  }

  protected createViewCountBadge(count: number): HTMLElement {
    const badge = document.createElement('span');
    badge.className = 'icon-btn icon-btn--views';
    badge.setAttribute('aria-label', `${count} views`);
    badge.title = `${count} views`;
    this.applyIconButtonStyles(badge);
    badge.style.padding = '0';
    badge.style.flexShrink = '1';
    badge.style.flexDirection = 'column';
    badge.style.alignItems = 'center';
    badge.style.gap = '1px';
    badge.style.cursor = 'default';
    badge.style.pointerEvents = 'none';
    badge.style.color = THEME.colors.textMuted;
    badge.innerHTML = `${EYE_SVG}<span style="font-size:10px;line-height:1;font-family:${THEME.typography.fontFamily};font-weight:500;letter-spacing:0.03em;pointer-events:none">${formatViewCount(count)}</span>`;
    return badge;
  }

  protected cleanupAddTagDialogState(): void {
    if (this.addTagDialogState.isOpen) {
      this.closeAddTagDialogBase({ state: this.addTagDialogState });
    }
    if (this.addTagDialogState.autocompleteDebounceTimer) {
      clearTimeout(this.addTagDialogState.autocompleteDebounceTimer);
      this.addTagDialogState.autocompleteDebounceTimer = undefined;
    }
    if (this.addTagDialogState.tagSearchLoadingTimer) {
      clearTimeout(this.addTagDialogState.tagSearchLoadingTimer);
      this.addTagDialogState.tagSearchLoadingTimer = undefined;
    }
  }

  protected getPerformerLink(performerId: string): string {
    return `${getStashBaseUrl()}/performers/${performerId}`;
  }

  protected getTagLink(tagId: string): string {
    return `${getStashBaseUrl()}/tags/${tagId}`;
  }

  protected applyIconButtonStyles(button: HTMLElement): void {
    button.style.background = 'transparent';
    button.style.border = 'none';
    button.style.cursor = 'pointer';
    button.style.display = 'flex';
    button.style.alignItems = 'center';
    button.style.justifyContent = 'center';
    button.style.color = THEME.colors.iconInactive;
    button.style.transition = 'none';
    button.style.width = '44px';
    button.style.height = '44px';
    button.style.minWidth = '44px';
    button.style.minHeight = '44px';
  }

  protected createPerformerChip(performer: { id: string; name: string; image_path?: string; favorite?: boolean; birthdate?: string; stash_ids?: Array<{ stash_id: string }>; rating100?: number }, compact: boolean = false): HTMLElement {
    const chip = this.buildPerformerChipBase(performer);
    chip.dataset.performerId = performer.id;
    const handleClick = (event?: Event): void => {
      this.performerOverlayMgr.hide(true);
      this.performerOverlayMgr.recordClick();
      if (this.onPerformerChipClick) {
        const performerId = Number.parseInt(performer.id, 10);
        if (!Number.isNaN(performerId)) {
          void this.onPerformerChipClick(performerId, performer.name);
        }
      }
    };

    this.bindPerformerChipInteractions(chip, performer, handleClick);
    chip.appendChild(this.buildPerformerImage(performer, this.hasPerformerStashId(performer)));

    if (compact) {
      chip.title = performer.name;
      chip.setAttribute('aria-label', performer.name);
    } else {
      chip.appendChild(document.createTextNode(performer.name));
    }

    if (performer.birthdate && !compact) {
      const productionDate = this.getProductionDate();
      const birthDate = new Date(performer.birthdate);
      const referenceDate = productionDate ? new Date(productionDate) : new Date();
      const age = Math.floor((referenceDate.getTime() - birthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
      const ageSpan = document.createElement('span');
      ageSpan.className = 'performer-chip__age';
      ageSpan.textContent = productionDate ? `(${age}*)` : `(${age})`;
      ageSpan.style.fontSize = 'inherit';
      ageSpan.style.fontFamily = 'inherit';
      ageSpan.style.opacity = '0.6';
      ageSpan.style.marginLeft = '-4px';
      ageSpan.style.display = this.showProductionAge ? 'inline' : 'none';
      chip.appendChild(ageSpan);
    }

    this.bindPerformerHover(chip, performer);

    return chip;
  }

  protected createStudioChip(studio: { id: string; name: string; image_path?: string }): HTMLElement {
    const chip = this.buildBaseChipElement('studio-chip', `${getStashBaseUrl()}/studios/${studio.id}`);

    chip.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.studioOverlayMgr.recordClick();
      this.studioOverlayMgr.hide(true);
      if (this.onStudioChipClick) {
        const studioId = Number.parseInt(studio.id, 10);
        if (!Number.isNaN(studioId)) {
          void this.onStudioChipClick(studioId, studio.name);
        }
      }
    });

    chip.appendChild(this.buildChipImageContainer({
      name: studio.name,
      imagePath: studio.image_path,
      borderRadius: '4px',
      background: 'transparent',
      objectFit: 'contain',
    }));
    this.bindStudioHover(chip, studio);

    return chip;
  }

  private hasPerformerStashId(performer: { stash_ids?: Array<{ stash_id: string }> }): boolean {
    const stashIds = performer.stash_ids ?? [];
    return stashIds.some((entry) => typeof entry.stash_id === 'string' && entry.stash_id.trim().length > 0);
  }

  private buildVerifiedBadge(): HTMLElement {
    const verifiedBadge = document.createElement('span');
    verifiedBadge.className = 'performer-chip__verified';
    setIcon(verifiedBadge, VERIFIED_SVG);
    verifiedBadge.style.display = 'inline-flex';
    verifiedBadge.style.alignItems = 'center';
    verifiedBadge.style.justifyContent = 'center';
    verifiedBadge.style.position = 'absolute';
    verifiedBadge.style.bottom = '0';
    verifiedBadge.style.right = '0';
    verifiedBadge.style.width = '16px';
    verifiedBadge.style.height = '16px';
    verifiedBadge.style.borderRadius = '50%';
    verifiedBadge.style.background = 'rgba(0, 0, 0, 0.75)';
    verifiedBadge.style.flexShrink = '0';
    verifiedBadge.style.color = THEME.colors.accentPrimary;
    return verifiedBadge;
  }

  private buildBaseChipElement(className: string, href: string): HTMLElement {
    const chip = document.createElement('a');
    chip.className = className;
    chip.href = href;
    chip.target = '_blank';
    chip.rel = 'noopener noreferrer';
    chip.style.display = 'inline-flex';
    chip.style.alignItems = 'center';
    chip.style.gap = '8px';
    chip.style.fontSize = '16px';
    chip.style.lineHeight = '1.2';
    chip.style.color = THEME.colors.textSecondary;
    chip.style.textDecoration = 'none';
    chip.style.transition = 'color 0.2s ease, opacity 0.2s ease';
    chip.style.cursor = 'pointer';
    chip.style.minHeight = '44px';
    chip.style.height = '44px';

    chip.style.background = 'transparent';
    chip.style.border = 'none';
    chip.style.boxShadow = 'none';
    chip.style.backdropFilter = 'none';
    chip.style.color = '#ffffff';
    chip.style.textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';

    return chip;
  }

  private buildChipImageContainer(options: {
    name: string;
    imagePath?: string;
    borderRadius: string;
    background: string;
    objectFit: string;
    objectPosition?: string;
  }): HTMLElement {
    const imageContainer = document.createElement('div');
    imageContainer.style.width = '40px';
    imageContainer.style.height = '40px';
    imageContainer.style.borderRadius = options.borderRadius;
    imageContainer.style.background = options.background;
    imageContainer.style.display = 'flex';
    imageContainer.style.alignItems = 'center';
    imageContainer.style.justifyContent = 'center';
    imageContainer.style.fontSize = '24px';
    imageContainer.style.fontWeight = THEME.typography.weightTitle;
    imageContainer.style.color = THEME.colors.textSecondary;
    imageContainer.style.flexShrink = '0';
    imageContainer.style.overflow = 'hidden';

    if (options.imagePath) {
      const imageSrc = normalizeMediaUrl(options.imagePath);
      if (imageSrc) {
        const img = document.createElement('img');
        img.src = imageSrc;
        img.alt = options.name;
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = options.objectFit as 'cover' | 'contain';
        if (options.objectPosition) {
          img.style.objectPosition = options.objectPosition;
        }
        imageContainer.appendChild(img);
        return imageContainer;
      }
    }
    imageContainer.textContent = options.name.charAt(0).toUpperCase();
    return imageContainer;
  }

  private canHoverDevice(): boolean {
    return typeof globalThis !== 'undefined'
      && 'matchMedia' in globalThis
      && globalThis.matchMedia('(hover: hover)').matches;
  }

  private buildPerformerChipBase(performer: { id: string; name: string }): HTMLElement {
    return this.buildBaseChipElement('performer-chip', this.getPerformerLink(performer.id));
  }

  private bindPerformerChipInteractions(
    chip: HTMLElement,
    performer: { id: string; name: string },
    handleClick: (event?: Event) => void
  ): void {
    const isMobile = isMobileDevice();
    if (isMobile) {
      setupTouchHandlers(chip, {
        onTap: (e) => {
          e.preventDefault();
          e.stopPropagation();
          handleClick(e);
        },
        preventDefault: true,
        stopPropagation: true,
      });
      this.touchCleanups.push(preventClickAfterTouch(chip));
    }

    chip.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleClick(e);
    });
  }

  private buildPerformerImage(performer: { id?: string; name: string; image_path?: string; rating100?: number }, showVerifiedBadge: boolean = false): HTMLElement {
    if (this.showPerformerEmbellishment) {
      const tier = performerTierFromRating100(performer.rating100);
      if (tier) return this.buildPerformerTierAvatar(performer, tier, showVerifiedBadge);
    }

    const image = this.buildChipImageContainer({
      name: performer.name,
      imagePath: performer.image_path,
      borderRadius: '50%',
      background: THEME.colors.backgroundSecondary,
      objectFit: 'cover',
      objectPosition: 'top center',
    });
    if (!showVerifiedBadge) return image;

    const wrapper = document.createElement('div');
    wrapper.style.position = 'relative';
    wrapper.style.width = '40px';
    wrapper.style.height = '40px';
    wrapper.style.flexShrink = '0';
    wrapper.appendChild(image);
    const verifiedBadge = this.buildVerifiedBadge();
    wrapper.appendChild(verifiedBadge);
    return wrapper;
  }

  private buildPerformerTierAvatar(
    performer: { id?: string; name: string; image_path?: string },
    tier: PerformerTier,
    verified: boolean
  ): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.style.width = '58px';
    wrapper.style.height = '58px';
    wrapper.style.flexShrink = '0';
    wrapper.style.display = 'flex';
    wrapper.style.alignItems = 'center';
    wrapper.style.justifyContent = 'center';
    wrapper.appendChild(buildPerformerTierBadge({
      performerId: performer.id ?? performer.name,
      name: performer.name,
      tier,
      imagePath: performer.image_path,
      initial: performer.name.charAt(0).toUpperCase(),
      verified,
      knockoutColor: THEME.colors.backgroundPrimary,
    }));
    return wrapper;
  }

  private getPerformerFavoriteState(performer: { id: string; favorite?: boolean }): boolean {
    const cachedFavorite = BasePost.getCachedPerformerFavorite(performer.id);
    const isFavorite = performer.favorite ?? cachedFavorite ?? false;
    if (performer.favorite !== undefined) {
      BasePost.setCachedPerformerFavorite(performer.id, performer.favorite);
    }
    return isFavorite;
  }

  private buildFavoriteToggle(
    performer: { id: string; favorite?: boolean; name: string },
    isFavorite: boolean
  ): HTMLElement {
    const getFavoriteColor = (favorite: boolean): string => {
      if (favorite) {
        return THEME.colors.accentPrimary;
      }
      return THEME.colors.textPrimary;
    };

    const favoriteButton = document.createElement('button');
    favoriteButton.type = 'button';
    favoriteButton.className = 'performer-chip__favorite';
    favoriteButton.dataset.performerId = performer.id;
    this.applyIconButtonStyles(favoriteButton);
    favoriteButton.style.color = getFavoriteColor(isFavorite);
    favoriteButton.setAttribute('aria-label', isFavorite ? 'Unfavorite performer' : 'Favorite performer');
    favoriteButton.title = isFavorite ? 'Unfavorite performer' : 'Favorite performer';

    const favoriteIcon = document.createElement('span');
    favoriteIcon.className = 'performer-chip__favorite-icon';
    setIcon(favoriteIcon, isFavorite ? HEART_SVG_FILLED : HEART_SVG_OUTLINE);
    favoriteIcon.style.display = 'inline-flex';
    favoriteIcon.style.alignItems = 'center';
    favoriteIcon.style.justifyContent = 'center';
    favoriteButton.appendChild(favoriteIcon);

    const updateFavoriteIcon = (nextFavorite: boolean): void => {
      setIcon(favoriteIcon, nextFavorite ? HEART_SVG_FILLED : HEART_SVG_OUTLINE);
      favoriteButton.style.color = getFavoriteColor(nextFavorite);
      favoriteButton.setAttribute('aria-label', nextFavorite ? 'Unfavorite performer' : 'Favorite performer');
      favoriteButton.title = nextFavorite ? 'Unfavorite performer' : 'Favorite performer';
    };

    const updateFavoriteIconsInDocument = (nextFavorite: boolean): void => {
      updateFavoriteIcon(nextFavorite);
      const selector = `.performer-chip__favorite[data-performer-id="${performer.id}"]`;
      const buttons = document.querySelectorAll<HTMLButtonElement>(selector);
      for (const button of buttons) {
        const icon = button.querySelector<HTMLElement>('.performer-chip__favorite-icon');
        if (icon) {
          setIcon(icon, nextFavorite ? HEART_SVG_FILLED : HEART_SVG_OUTLINE);
        }
        button.style.color = getFavoriteColor(nextFavorite);
        button.setAttribute('aria-label', nextFavorite ? 'Unfavorite performer' : 'Favorite performer');
        button.title = nextFavorite ? 'Unfavorite performer' : 'Favorite performer';
      }
    };

    let isTogglingFavorite = false;
    const toggleFavorite = async (): Promise<void> => {
      if (!this.api || isTogglingFavorite) {
        if (!this.api) {
          showToast('API not available.');
        }
        return;
      }
      isTogglingFavorite = true;
      const nextFavorite = !(performer.favorite ?? BasePost.getCachedPerformerFavorite(performer.id) ?? false);
      try {
        await this.api.updatePerformerFavorite(performer.id, nextFavorite);
        performer.favorite = nextFavorite;
        BasePost.setCachedPerformerFavorite(performer.id, nextFavorite);
        updateFavoriteIconsInDocument(nextFavorite);
      } catch (error) {
        console.error('BasePost: Failed to update performer favorite', error);
        showToast('Failed to update performer favorite. Please try again.');
      } finally {
        isTogglingFavorite = false;
      }
    };

    favoriteButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      void toggleFavorite();
    });

    favoriteButton.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        void toggleFavorite();
      }
    });

    return favoriteButton;
  }

  private bindPerformerHover(
    chip: HTMLElement,
    performer: { id: string; name: string }
  ): void {
    if (!this.api || !this.canHoverDevice()) return;
    this.performerOverlayMgr.bindHover(
      chip,
      performer.id,
      '.performer-chip',
      () => this.removePerformerAction(performer.id, performer.name)
    );
  }

  private createOverlayContainer(
    className: string,
    maxWidth: string,
    callbacks: {
      onMouseEnter: () => void;
      onMouseLeave: () => void;
      onClickBackground: () => void;
    },
    extraStyles?: Partial<CSSStyleDeclaration>
  ): HTMLElement {
    const overlay = document.createElement('div');
    overlay.className = className;
    overlay.style.position = 'fixed';
    overlay.style.zIndex = '10000';
    overlay.style.backgroundColor = THEME.colors.overlay;
    overlay.style.border = `1px solid ${THEME.colors.border}`;
    overlay.style.borderRadius = THEME.radius.card;
    overlay.style.boxShadow = '0 8px 32px rgba(0, 0, 0, 0.5)';
    overlay.style.display = 'flex';
    overlay.style.flexDirection = 'row';
    overlay.style.gap = '12px';
    overlay.style.padding = THEME.spacing.cardPadding;
    overlay.style.width = 'auto';
    overlay.style.maxWidth = maxWidth;
    overlay.style.opacity = '0';
    overlay.style.transition = 'opacity 0.2s ease';
    overlay.style.pointerEvents = 'auto';
    if (extraStyles) {
      Object.assign(overlay.style, extraStyles);
    }

    overlay.addEventListener('mouseenter', callbacks.onMouseEnter);
    overlay.addEventListener('mouseleave', callbacks.onMouseLeave);
    overlay.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target === overlay || (!target.closest('a') && !target.closest('button'))) {
        callbacks.onClickBackground();
      }
    });

    return overlay;
  }

  private createOverlayContentSection(): HTMLElement {
    const contentSection = document.createElement('div');
    contentSection.style.display = 'flex';
    contentSection.style.flexDirection = 'column';
    contentSection.style.flex = '1';
    contentSection.style.minWidth = '0';
    return contentSection;
  }

  private createOverlayNameLink(href: string, displayName: string): HTMLAnchorElement {
    const nameLink = document.createElement('a');
    nameLink.href = href;
    nameLink.target = '_blank';
    nameLink.rel = 'noopener noreferrer';
    nameLink.style.display = 'flex';
    nameLink.style.alignItems = 'center';
    nameLink.style.gap = '4px';
    nameLink.style.textDecoration = 'none';
    nameLink.style.color = THEME.colors.textPrimary;
    nameLink.style.cursor = 'pointer';
    nameLink.addEventListener('mouseenter', () => {
      nameLink.style.color = THEME.colors.accentPrimary;
    });
    nameLink.addEventListener('mouseleave', () => {
      nameLink.style.color = THEME.colors.textPrimary;
    });

    const name = document.createElement('h3');
    name.textContent = displayName;
    name.style.margin = '0';
    name.style.fontSize = THEME.typography.sizeTitle;
    name.style.fontWeight = THEME.typography.weightTitle;
    name.style.lineHeight = THEME.typography.lineHeightTight;
    nameLink.appendChild(name);

    const externalIcon = document.createElement('span');
    setIcon(externalIcon, EXTERNAL_LINK_SVG);
    externalIcon.style.display = 'inline-flex';
    externalIcon.style.alignItems = 'center';
    externalIcon.style.opacity = '0.7';
    externalIcon.style.flexShrink = '0';
    externalIcon.style.color = THEME.colors.accentPrimary;
    nameLink.appendChild(externalIcon);

    return nameLink;
  }

  private createOverlayImageSection(options: {
    width: string; height: string; fallbackFontSize: string;
    imagePath: string | undefined; name: string; logContext: string;
    objectFit?: string; objectPosition?: string;
  }): HTMLElement {
    const {
      width, height, fallbackFontSize, imagePath, name, logContext,
      objectFit = 'cover', objectPosition = 'center center'
    } = options;
    const imageSection = document.createElement('div');
    imageSection.style.width = width;
    imageSection.style.height = height;
    imageSection.style.minWidth = width;
    imageSection.style.minHeight = height;
    imageSection.style.backgroundColor = objectFit === 'contain' ? 'transparent' : THEME.colors.backgroundSecondary;
    imageSection.style.display = 'flex';
    imageSection.style.alignItems = 'center';
    imageSection.style.justifyContent = 'center';
    imageSection.style.overflow = 'hidden';
    imageSection.style.borderRadius = '8px';
    imageSection.style.flexShrink = '0';

    if (imagePath) {
      const imageSrc = normalizeMediaUrl(imagePath);
      if (imageSrc) {
        const img = document.createElement('img');
        img.src = imageSrc;
        img.alt = name;
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = objectFit as 'cover' | 'contain';
        img.style.objectPosition = objectPosition;
        imageSection.appendChild(img);
        return imageSection;
      }
      console.warn(`BasePost: Invalid ${logContext} overlay image URL`, { url: imagePath, name });
    }
    imageSection.textContent = name.charAt(0).toUpperCase();
    imageSection.style.fontSize = fallbackFontSize;
    imageSection.style.color = THEME.colors.textMuted;
    return imageSection;
  }

  private getPerformerRatingInfo(performerData: PerformerExtended): PerformerRatingInfo | undefined {
    const rating100 = performerData.rating100;
    if (rating100 === undefined || rating100 === null || rating100 <= 0) return undefined;
    const tier = performerTierFromRating100(rating100)!;
    const background = rating100 >= 100 ? PERFECT_RATING_GRADIENT : tierRingStyle(tier).color;
    return { value10: rating100 / 10, background };
  }

  private createPerformerOverlayImageSection(performerData: PerformerExtended, ratingInfo: PerformerRatingInfo | undefined): HTMLElement {
    const imageSection = this.createOverlayImageSection({
      width: '160px', height: '240px', fallbackFontSize: '64px',
      imagePath: performerData.image_path, name: performerData.name, logContext: 'performer',
      objectFit: 'cover', objectPosition: 'center top'
    });
    imageSection.style.position = 'relative';

    if (performerData.country) {
      const flag = this.getCountryFlag(performerData.country);
      if (flag) {
        const flagElement = document.createElement('div');
        flagElement.textContent = flag;
        flagElement.style.position = 'absolute';
        flagElement.style.bottom = '8px';
        flagElement.style.right = '8px';
        flagElement.style.fontSize = '24px';
        flagElement.style.lineHeight = '1';
        flagElement.style.width = '32px';
        flagElement.style.height = '32px';
        flagElement.style.display = 'flex';
        flagElement.style.alignItems = 'center';
        flagElement.style.justifyContent = 'center';
        flagElement.style.backgroundColor = THEME.colors.overlayMuted;
        flagElement.style.borderRadius = '4px';
        flagElement.style.backdropFilter = 'blur(4px)';
        flagElement.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.3)';
        imageSection.appendChild(flagElement);
      }
    }

    if (!ratingInfo) return imageSection;

    const sashWidth = 140;
    const sashHeight = 14;
    const sashPivotOffset = 17;
    const sash = document.createElement('div');
    sash.textContent = formatRatingValue10(ratingInfo.value10);
    sash.style.position = 'absolute';
    sash.style.top = `${sashPivotOffset - sashHeight / 2}px`;
    sash.style.left = `${sashPivotOffset - sashWidth / 2}px`;
    sash.style.width = `${sashWidth}px`;
    sash.style.height = `${sashHeight}px`;
    sash.style.transform = 'rotate(-45deg)';
    sash.style.display = 'flex';
    sash.style.alignItems = 'center';
    sash.style.justifyContent = 'center';
    sash.style.fontSize = '11px';
    sash.style.fontWeight = '700';
    sash.style.lineHeight = '1';
    sash.style.color = '#fff';
    sash.style.background = ratingInfo.background;
    sash.style.boxShadow = '0 1px 4px rgba(0, 0, 0, 0.35)';
    sash.style.pointerEvents = 'none';
    imageSection.appendChild(sash);

    const borderWrapper = document.createElement('div');
    borderWrapper.style.padding = '2px';
    borderWrapper.style.borderRadius = '10px';
    borderWrapper.style.background = ratingInfo.background;
    borderWrapper.style.flexShrink = '0';
    imageSection.style.borderRadius = '8px';
    borderWrapper.appendChild(imageSection);
    return borderWrapper;
  }

  private createPerformerOverlayNameRow(performerData: PerformerExtended, onRemove?: () => Promise<boolean>): HTMLElement {
    const nameRow = document.createElement('div');
    nameRow.style.display = 'flex';
    nameRow.style.alignItems = 'center';
    nameRow.style.gap = '6px';
    nameRow.style.marginBottom = '8px';

    const leftGroup = document.createElement('div');
    leftGroup.style.display = 'flex';
    leftGroup.style.alignItems = 'center';
    leftGroup.style.gap = '6px';

    const nameLink = this.createOverlayNameLink(this.getPerformerLink(performerData.id), performerData.name);
    leftGroup.appendChild(nameLink);

    nameRow.appendChild(leftGroup);

    const rightGroup = document.createElement('div');
    rightGroup.style.display = 'flex';
    rightGroup.style.alignItems = 'center';
    rightGroup.style.gap = '6px';

    if (this.api) {
      const favoriteState = this.getPerformerFavoriteState(performerData);
      const favoriteButton = this.buildFavoriteToggle(performerData, favoriteState);
      rightGroup.appendChild(favoriteButton);
    }

    if (onRemove) {
      const removeButton = this.createOverlayRemoveButton(
        'Remove performer',
        onRemove,
        () => this.hidePerformerOverlay(true),
        'performer',
      );
      rightGroup.appendChild(removeButton);
    }

    if (rightGroup.childElementCount > 0) {
      nameRow.style.justifyContent = 'space-between';
      nameRow.style.width = '100%';
      nameRow.appendChild(rightGroup);
    }

    return nameRow;
  }

  private getGenderIcon(gender: string): string {
    const genderMap: Record<string, string> = {
      'FEMALE': '♀',
      'MALE': '♂',
      'TRANSGENDER_FEMALE': '⚧♀',
      'TRANSGENDER_MALE': '⚧♂',
      'NON_BINARY': '⚧',
      'INTERSEX': '⚥'
    };
    const genderUpper = gender.toUpperCase();
    return genderMap[genderUpper] ?? gender;
  }

  private getCountryFlag(countryCode: string): string {
    if (!countryCode?.length || countryCode.length !== 2) {
      return '';
    }
    
    const code = countryCode.toUpperCase();
    const base = 0x1F1E6;
    const offset = 0x41;
    
    const firstChar = code.codePointAt(0);
    const secondChar = code.codePointAt(1);
    
    if (firstChar === undefined || secondChar === undefined || firstChar < 0x41 || firstChar > 0x5A || secondChar < 0x41 || secondChar > 0x5A) {
      return '';
    }
    
    const firstFlag = String.fromCodePoint(base + (firstChar - offset));
    const secondFlag = String.fromCodePoint(base + (secondChar - offset));
    
    return firstFlag + secondFlag;
  }

  private addBasicInfoMetadata(
    metadata: Array<{ label: string; value: string | undefined; isIcon?: boolean }>,
    performerData: PerformerExtended,
    productionDate?: string
  ): void {
    if (performerData.birthdate) {
      const birthDate = new Date(performerData.birthdate);
      const referenceDate = productionDate ? new Date(productionDate) : new Date();
      const age = Math.floor((referenceDate.getTime() - birthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
      const label = productionDate ? 'Production Age' : 'Age';
      metadata.push(
        { label, value: `${age}` },
        { label: 'Birthdate', value: performerData.birthdate }
      );
    }
    if (performerData.gender) {
      const genderIcon = this.getGenderIcon(performerData.gender);
      metadata.push({ label: 'Gender', value: genderIcon, isIcon: true });
    }
  }

  private addPhysicalAttributesMetadata(
    metadata: Array<{ label: string; value: string | undefined; isIcon?: boolean }>,
    performerData: PerformerExtended
  ): void {
    if (performerData.height_cm) {
      const heightInches = Math.round(performerData.height_cm / 2.54);
      const feet = Math.floor(heightInches / 12);
      const inches = heightInches % 12;
      metadata.push({ label: 'Height', value: `${feet}'${inches}" (${performerData.height_cm} cm)` });
    }
    if (performerData.weight) {
      metadata.push({ label: 'Weight', value: `${performerData.weight} kg` });
    }
    if (performerData.measurements) {
      metadata.push({ label: 'Measurements', value: performerData.measurements });
    }
    if (performerData.hair_color) {
      metadata.push({ label: 'Hair', value: performerData.hair_color });
    }
    if (performerData.eye_color) {
      metadata.push({ label: 'Eyes', value: performerData.eye_color });
    }
    if (performerData.ethnicity) {
      metadata.push({ label: 'Ethnicity', value: performerData.ethnicity });
    }
  }

  private buildPerformerMetadata(performerData: PerformerExtended): Array<{ label: string; value: string | undefined; isIcon?: boolean }> {
    const metadata: Array<{ label: string; value: string | undefined; isIcon?: boolean }> = [];

    this.addBasicInfoMetadata(metadata, performerData, this.getProductionDate());
    this.addPhysicalAttributesMetadata(metadata, performerData);

    return metadata;
  }

  private createPerformerOverlayMetadata(metadata: Array<{ label: string; value: string | undefined; isIcon?: boolean }>): HTMLElement | null {
    if (metadata.length === 0) {
      return null;
    }

    const metadataSection = document.createElement('div');
    metadataSection.style.display = 'flex';
    metadataSection.style.flexDirection = 'column';
    metadataSection.style.gap = '4px';
    metadataSection.style.marginBottom = '8px';

    for (const item of metadata) {
      if (item.value) {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.alignItems = 'center';
        row.style.gap = '6px';
        row.style.fontSize = '13px';

        const label = document.createElement('span');
        label.textContent = item.label + ':';
        label.style.color = THEME.colors.textMuted;
        row.appendChild(label);

        const value = document.createElement('span');
        if (item.isIcon) {
          value.textContent = item.value;
          value.style.fontSize = '16px';
          value.style.lineHeight = '1';
        } else {
          value.textContent = item.value;
        }
        value.style.color = THEME.colors.textPrimary;
        value.style.fontWeight = '500';
        row.appendChild(value);

        metadataSection.appendChild(row);
      }
    }

    return metadataSection;
  }

  private createOverlayRemoveButton(
    ariaLabel: string,
    onRemove: () => Promise<boolean>,
    onHide: () => void,
    entityLabel: string,
  ): HTMLButtonElement {
    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.textContent = '✕';
    removeButton.setAttribute('aria-label', ariaLabel);
    removeButton.title = ariaLabel;
    removeButton.style.width = '24px';
    removeButton.style.height = '24px';
    removeButton.style.borderRadius = '50%';
    removeButton.style.border = 'none';
    removeButton.style.background = 'color-mix(in srgb, var(--color-danger) 12%, transparent)';
    removeButton.style.color = THEME.colors.danger;
    removeButton.style.fontSize = '12px';
    removeButton.style.fontWeight = THEME.typography.weightBodyStrong;
    removeButton.style.cursor = 'pointer';
    removeButton.style.display = 'inline-flex';
    removeButton.style.alignItems = 'center';
    removeButton.style.justifyContent = 'center';
    removeButton.style.lineHeight = '1';
    removeButton.style.flexShrink = '0';
    removeButton.style.transition = 'background 0.2s ease, opacity 0.2s ease';

    removeButton.addEventListener('mouseenter', () => {
      removeButton.style.background = 'color-mix(in srgb, var(--color-danger) 20%, transparent)';
    });
    removeButton.addEventListener('mouseleave', () => {
      removeButton.style.background = 'color-mix(in srgb, var(--color-danger) 12%, transparent)';
    });

    removeButton.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (removeButton.disabled) return;
      removeButton.disabled = true;
      removeButton.textContent = '…';
      removeButton.style.opacity = '0.7';

      try {
        const removed = await onRemove();
        if (removed) {
          onHide();
          return;
        }
      } catch (error) {
        console.error(`Failed to remove ${entityLabel}`, error);
        showToast(`Failed to remove ${entityLabel}. Please try again.`);
      } finally {
        removeButton.disabled = false;
        removeButton.textContent = '✕';
        removeButton.style.opacity = '1';
      }
    });

    return removeButton;
  }

  private createPerformerOverlay(performerData: PerformerExtended, onRemove?: () => Promise<boolean>): HTMLElement {
    const overlay = this.createOverlayContainer('performer-overlay', '480px', {
      onMouseEnter: () => this.performerOverlayMgr.cancelHide(),
      onMouseLeave: () => this.performerOverlayMgr.scheduleHide(),
      onClickBackground: () => this.performerOverlayMgr.hide(true),
    }, { maxHeight: '80vh', overflowY: 'auto' });

    const ratingInfo = this.getPerformerRatingInfo(performerData);
    if (ratingInfo) {
      const topRule = document.createElement('div');
      topRule.style.position = 'absolute';
      topRule.style.top = '0';
      topRule.style.left = '0';
      topRule.style.right = '0';
      topRule.style.height = '2px';
      topRule.style.borderRadius = `${THEME.radius.card} ${THEME.radius.card} 0 0`;
      topRule.style.background = ratingInfo.background;
      overlay.appendChild(topRule);
    }

    overlay.appendChild(this.createPerformerOverlayImageSection(performerData, ratingInfo));

    const contentSection = this.createOverlayContentSection();
    contentSection.appendChild(this.createPerformerOverlayNameRow(performerData, onRemove));

    const metadata = this.buildPerformerMetadata(performerData);
    const metadataSection = this.createPerformerOverlayMetadata(metadata);
    if (metadataSection) {
      contentSection.appendChild(metadataSection);
    }

    overlay.appendChild(contentSection);
    return overlay;
  }

  private hidePerformerOverlay(immediate = false): void {
    this.performerOverlayMgr.hide(immediate);
  }

  private positionOverlay(overlay: HTMLElement, chipElement: HTMLElement): void {
    const chipRect = chipElement.getBoundingClientRect();
    const overlayRect = overlay.getBoundingClientRect();
    const viewportWidth = globalThis.innerWidth;
    const viewportHeight = globalThis.innerHeight;
    const padding = 16;

    let top = chipRect.bottom;
    let left = chipRect.left;

    if (top + overlayRect.height > viewportHeight - padding) {
      top = chipRect.top - overlayRect.height;
      if (top < padding) {
        top = padding;
      }
    }

    if (left + overlayRect.width > viewportWidth - padding) {
      left = viewportWidth - overlayRect.width - padding;
    }

    if (left < padding) {
      left = padding;
    }

    overlay.style.top = `${top}px`;
    overlay.style.left = `${left}px`;
  }

  private createTagOverlayImageSection(tagData: { id: string; name: string; image_path?: string }): HTMLElement {
    return this.createOverlayImageSection({
      width: '64px', height: '64px', fallbackFontSize: '32px',
      imagePath: tagData.image_path, name: tagData.name, logContext: 'tag'
    });
  }

  private createTagOverlayNameRow(tagData: { id: string; name: string }): HTMLElement {
    const nameRow = document.createElement('div');
    nameRow.style.display = 'flex';
    nameRow.style.alignItems = 'center';
    nameRow.style.gap = '6px';
    nameRow.style.marginBottom = '6px';

    const nameLink = this.createOverlayNameLink(this.getTagLink(tagData.id), tagData.name);
    nameRow.appendChild(nameLink);
    return nameRow;
  }

  private createTagOverlayDescription(tagData: { description?: string }): HTMLElement | null {
    if (!tagData.description) {
      return null;
    }

    const descriptionSection = document.createElement('div');
    descriptionSection.style.fontSize = '12px';
    descriptionSection.style.color = THEME.colors.textSecondary;
    descriptionSection.style.lineHeight = '1.4';
    descriptionSection.style.marginTop = '4px';
    descriptionSection.textContent = tagData.description;
    return descriptionSection;
  }

  private createTagOverlay(
    tagData: { id: string; name: string; image_path?: string; description?: string },
    onRemove?: () => Promise<boolean>
  ): HTMLElement {
    const overlay = this.createOverlayContainer('tag-overlay', '280px', {
      onMouseEnter: () => {
        this.tagOverlayMgr.cancelHide();
      },
      onMouseLeave: () => this.tagOverlayMgr.scheduleHide(),
      onClickBackground: () => this.tagOverlayMgr.hide(true),
    });

    overlay.appendChild(this.createTagOverlayImageSection(tagData));

    const contentSection = this.createOverlayContentSection();

    const nameRow = this.createTagOverlayNameRow(tagData);
    if (onRemove) {
      nameRow.style.justifyContent = 'space-between';
      const removeButton = this.createOverlayRemoveButton(
        'Remove tag',
        onRemove,
        () => this.hideTagOverlay(true),
        'tag',
      );
      nameRow.appendChild(removeButton);
    }
    contentSection.appendChild(nameRow);

    const descriptionSection = this.createTagOverlayDescription(tagData);
    if (descriptionSection) {
      contentSection.appendChild(descriptionSection);
    }

    overlay.appendChild(contentSection);
    return overlay;
  }

  private hideTagOverlay(immediate = false): void {
    this.tagOverlayMgr.hide(immediate);
  }

  private createStudioOverlay(studioData: StudioExtended): HTMLElement {
    const overlay = this.createOverlayContainer('studio-overlay', '400px', {
      onMouseEnter: () => this.studioOverlayMgr.cancelHide(),
      onMouseLeave: () => this.studioOverlayMgr.scheduleHide(),
      onClickBackground: () => this.studioOverlayMgr.hide(true),
    });

    const imageSection = this.createOverlayImageSection({
      width: '80px', height: '80px', fallbackFontSize: '36px',
      imagePath: studioData.image_path, name: studioData.name, logContext: 'studio', objectFit: 'contain'
    });
    imageSection.style.borderRadius = '4px';
    overlay.appendChild(imageSection);

    const contentSection = this.createOverlayContentSection();

    const nameLink = this.createOverlayNameLink(
      `${getStashBaseUrl()}/studios/${studioData.id}`,
      studioData.name
    );
    nameLink.style.marginBottom = '8px';
    contentSection.appendChild(nameLink);

    if (studioData.parent_studio) {
      const parentRow = document.createElement('div');
      parentRow.style.fontSize = '13px';
      parentRow.style.color = THEME.colors.textSecondary;
      parentRow.style.marginBottom = '6px';
      const parentLink = document.createElement('a');
      parentLink.href = `${getStashBaseUrl()}/studios/${studioData.parent_studio.id}`;
      parentLink.target = '_blank';
      parentLink.rel = 'noopener noreferrer';
      parentLink.textContent = studioData.parent_studio.name;
      parentLink.style.color = THEME.colors.textSecondary;
      parentLink.style.textDecoration = 'none';
      parentLink.addEventListener('mouseenter', () => { parentLink.style.color = THEME.colors.accentPrimary; });
      parentLink.addEventListener('mouseleave', () => { parentLink.style.color = THEME.colors.textSecondary; });
      parentRow.appendChild(document.createTextNode('Part of '));
      parentRow.appendChild(parentLink);
      contentSection.appendChild(parentRow);
    }

    if (studioData.details) {
      const details = document.createElement('p');
      details.textContent = studioData.details;
      details.style.margin = '0 0 6px';
      details.style.fontSize = '13px';
      details.style.color = THEME.colors.textSecondary;
      details.style.lineHeight = '1.4';
      details.style.overflow = 'hidden';
      details.style.display = '-webkit-box';
      details.style.webkitLineClamp = '3';
      (details.style as CSSStyleDeclaration & { WebkitBoxOrient: string }).WebkitBoxOrient = 'vertical';
      contentSection.appendChild(details);
    }

    if (studioData.url) {
      const urlLink = document.createElement('a');
      urlLink.href = studioData.url;
      urlLink.target = '_blank';
      urlLink.rel = 'noopener noreferrer';
      urlLink.textContent = studioData.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
      urlLink.style.fontSize = '12px';
      urlLink.style.color = THEME.colors.accentPrimary;
      urlLink.style.textDecoration = 'none';
      urlLink.style.overflow = 'hidden';
      urlLink.style.textOverflow = 'ellipsis';
      urlLink.style.whiteSpace = 'nowrap';
      urlLink.style.display = 'block';
      urlLink.addEventListener('mouseenter', () => { urlLink.style.textDecoration = 'underline'; });
      urlLink.addEventListener('mouseleave', () => { urlLink.style.textDecoration = 'none'; });
      contentSection.appendChild(urlLink);
    }

    overlay.appendChild(contentSection);
    return overlay;
  }

  private bindStudioHover(
    chip: HTMLElement,
    studio: { id: string; name: string }
  ): void {
    if (!this.api || !this.canHoverDevice()) return;
    this.studioOverlayMgr.bindHover(chip, studio.id, '.studio-chip');
  }

  protected createTagChip(tag: { id: string; name: string }): HTMLElement {
    const hashtag = document.createElement('a');
    hashtag.className = 'tag-chip';
    hashtag.dataset.tagId = tag.id;
    hashtag.href = this.getTagLink(tag.id);
    hashtag.target = '_blank';
    hashtag.rel = 'noopener noreferrer';
    hashtag.style.display = 'inline-flex';
    hashtag.style.alignItems = 'center';
    hashtag.style.padding = '4px 0';
    hashtag.style.margin = '0';
    hashtag.style.fontSize = '14px';
    hashtag.style.lineHeight = '1.4';
    hashtag.style.color = THEME.colors.textSecondary;
    hashtag.style.textDecoration = 'none';
    hashtag.style.transition = 'color 0.2s ease';
    hashtag.style.cursor = 'pointer';
    hashtag.style.minHeight = '28px';
    
    hashtag.style.background = 'transparent';
    hashtag.style.border = 'none';
    hashtag.style.boxShadow = 'none';
    hashtag.style.backdropFilter = 'none';
    hashtag.style.color = '#ffffff';
    hashtag.style.textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';

    const handleClick = () => {
      this.tagOverlayMgr.hide(true);
      this.tagOverlayMgr.recordClick();

      if (this.onTagChipClick) {
        const tagId = Number.parseInt(tag.id, 10);
        if (!Number.isNaN(tagId)) {
          void this.onTagChipClick(tagId, tag.name);
        }
      }
    };
    
    const isMobile = isMobileDevice();
    if (this.api && this.canHoverDevice()) {
      this.tagOverlayMgr.bindHover(
        hashtag,
        tag.id,
        '.tag-chip',
        () => this.removeTagAction(tag.id, tag.name)
      );
    }
    
    if (isMobile) {
      setupTouchHandlers(hashtag, {
        onTap: (e) => {
          e.preventDefault();
          e.stopPropagation();
          handleClick();
        },
        preventDefault: true,
        stopPropagation: true,
      });
      
      this.touchCleanups.push(preventClickAfterTouch(hashtag));
    }
    
    hashtag.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleClick();
    });
    
    const hash = document.createElement('span');
    hash.className = 'tag-chip__hash';
    hash.textContent = '#';
    hash.style.color = 'var(--color-accent)';
    hashtag.appendChild(hash);
    hashtag.appendChild(document.createTextNode(tag.name));
    return hashtag;
  }

  protected createHeaderContainer(): HTMLElement {
    const header = document.createElement('div');
    header.className = 'video-post__header';
    header.style.padding = '8px 16px';
    header.style.marginBottom = '0';
    header.style.borderBottom = 'none';
    return header;
  }

  protected createPerformersContainer(performerCount: number): HTMLElement {
    const section = document.createElement('div');
    section.className = 'video-post__performers';
    if (performerCount === 2) {
      section.style.gap = '12px';
    }
    return section;
  }

  protected applyReelModeTagStyles(tagsSection: HTMLElement): void {
    tagsSection.style.display = 'flex';
    tagsSection.style.flexWrap = 'wrap';
    tagsSection.style.alignItems = 'center';
    tagsSection.style.gap = '2px';
    tagsSection.style.marginTop = '4px';
    tagsSection.style.opacity = '0.85';
  }

  protected buildImageHeader(options: {
    performers?: Performer[];
    tags?: Tag[];
    studio?: { id: string; name: string; image_path?: string };
    favoriteTagName?: string;
    title?: string;
  }): HTMLElement {
    const header = this.createHeaderContainer();

    const performers = this.filterPerformersByGender((options.performers ?? []).filter((p) => p?.id && p?.name));
    const performersSection = this.createPerformersContainer(performers.length);
    this.fillPerformersSection(performersSection, performers);
    header.appendChild(performersSection);

    if (this.showSceneTitle && options.title) {
      header.appendChild(this.buildTitleElement(options.title));
    }

    const hasStudio = !!options.studio && this.showStudioChips;
    const mergedTags = this.showPerformerTags
      ? this.mergeWithPerformerTags(options.tags ?? [], performers)
      : (options.tags ?? []);
    const hasTags = mergedTags.length > 0;
    const addTagChip = this.createAddTagChip('Add tag to image');
    if (hasStudio || hasTags || addTagChip) {
      const tagsSection = document.createElement('div');
      tagsSection.className = 'video-post__tags';
      if (hasStudio) {
        tagsSection.appendChild(this.createStudioChip(options.studio!));
      }
      if (hasTags) {
        this.appendTagChips(tagsSection, mergedTags, options.favoriteTagName, performers.length > 0);
        this.applyTagLimit(tagsSection, this.tagDisplayLimit);
      }
      if (addTagChip) tagsSection.appendChild(addTagChip);
      this.applyReelModeTagStyles(tagsSection);
      header.appendChild(tagsSection);
    }

    return header;
  }

  protected createRatingSection(): HTMLElement {
    return this.buildRatingSection(
      'image',
      () => this.getImageData().image.rating100,
      (value) => { this.getImageData().image.rating100 = value; },
      this.api ? (rating10) => this.api!.updateImageRating(this.getImageData().image.id, rating10) : undefined
    );
  }

  pressButton(button: PostButton): boolean {
    const el = this.getButton(button);
    if (!el?.isConnected || getComputedStyle(el).display === 'none') return false;
    pressWithFeedback(el);
    return true;
  }

  protected getButton(button: PostButton): HTMLElement | undefined {
    if (button === 'favorite') return this.heartButton;
    if (button === 'ocount') return this.oCountButton;
    return undefined;
  }

  rateByHotkey(key: number | 'clear'): string | null {
    return this.ratingControl?.rateByHotkey(key) ?? null;
  }

  protected buildRatingSection(
    subjectLabel: 'image' | 'scene',
    getRating100: () => number | null | undefined,
    onUpdateRating100: (value: number | undefined) => void,
    onSaveRating10: ((rating10: number) => Promise<number>) | undefined
  ): HTMLElement {
    this.ratingControl ??= new RatingControl({
      container: this.container,
      subjectLabel,
      ratingSystemConfig: this.ratingSystemConfig,
      buildRatingDisplayButton: (options) => this.buildRatingDisplayButton(options),
      createRatingStarIcon: () => this.createRatingStarIcon(),
      getRating100,
      onUpdateRating100,
      onSaveRating10,
      onToast: (message) => showToast(message)
    });
    return this.ratingControl.render();
  }

  protected appendPerformerChips(chips: HTMLElement, performers: Performer[]): void {
    const limit = this.performerDisplayLimit;
    const overflow: HTMLElement[] = [];
    performers.forEach((performer, index) => {
      const compact = index >= limit;
      const chip = this.createPerformerChip(performer, compact);
      if (compact) {
        chip.style.display = 'none';
        overflow.push(chip);
      }
      chips.appendChild(chip);
    });
    if (overflow.length > 0) {
      this.appendPerformerMoreToggle(chips, overflow);
    }
  }

  private createMoreToggle(label: string, onClick: (more: HTMLElement) => void): HTMLElement {
    const more = document.createElement('span');
    more.className = 'tag-chip__more';
    more.textContent = '• • •';
    more.style.color = 'var(--color-accent)';
    more.style.cursor = 'pointer';
    more.style.fontSize = '18px';
    more.style.lineHeight = '1.4';
    more.style.letterSpacing = '2px';
    more.style.padding = '4px 0';
    more.style.marginLeft = '8px';
    more.style.minHeight = '28px';
    more.style.display = 'inline-flex';
    more.style.alignItems = 'center';
    more.setAttribute('title', label);
    more.setAttribute('role', 'button');
    more.setAttribute('aria-label', label);
    more.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick(more);
    });
    return more;
  }

  private appendPerformerMoreToggle(chips: HTMLElement, overflow: HTMLElement[]): void {
    const more = this.createMoreToggle(`Show ${overflow.length} more performers`, () => {
      for (const chip of overflow) chip.style.display = '';
      more.remove();
    });
    chips.appendChild(more);
  }

  private mergeWithPerformerTags(tags: Tag[], performers: Performer[]): Tag[] {
    const seen = new Set(tags.map(t => t.id));
    const result = [...tags];
    for (const p of performers) {
      for (const t of p.tags ?? []) {
        if (t?.id && t?.name && !seen.has(t.id)) { seen.add(t.id); result.push(t); }
      }
    }
    return result;
  }

  private appendTagChips(
    chips: HTMLElement,
    tags: Tag[],
    favoriteTagName?: string,
    hasPerformers: boolean = false
  ): void {
    let isFirstTag = true;
    for (const tag of tags) {
      if (!tag?.id || !tag?.name || tag.name === favoriteTagName) {
        continue;
      }
      const chip = this.createTagChip(tag);
      if (hasPerformers && isFirstTag) {
        chip.style.marginLeft = '0';
        isFirstTag = false;
      }
      chips.appendChild(chip);
    }
  }

  protected applyTagLimit(chips: HTMLElement, limit: number): void {
    const tagChips = Array.from(chips.querySelectorAll<HTMLElement>('.tag-chip:not(.tag-chip--add)'));
    if (tagChips.length <= limit) return;

    for (let i = limit; i < tagChips.length; i++) {
      tagChips[i].style.display = 'none';
    }

    const more = this.createMoreToggle(`Show ${tagChips.length - limit} more tags`, () => {
      for (let i = limit; i < tagChips.length; i++) {
        tagChips[i].style.display = '';
      }
      more.remove();
    });
    chips.appendChild(more);
  }

  protected createAddTagChip(title: string = 'Add another tag'): HTMLElement | undefined {
    if (!this.api) return undefined;
    this.watchWhileVisible();

    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'tag-chip tag-chip--add';
    chip.setAttribute('aria-label', 'Add tag');
    chip.title = title;
    chip.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true" style="display:block;transform:translateY(2px);"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
    Object.assign(chip.style, {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '0',
      margin: '0 0 0 6px',
      minHeight: '28px',
      minWidth: '20px',
      color: THEME.colors.textMuted,
      background: 'transparent',
      border: 'none',
      borderRadius: '0',
      cursor: 'pointer',
      transition: 'color 0.2s ease, opacity 0.2s ease',
      opacity: '0.4',
      verticalAlign: 'middle',
    });
    chip.style.color = '#ffffff';
    chip.style.textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';
    chip.addEventListener('mouseenter', () => {
      chip.style.opacity = '1';
      chip.style.color = '#ffffff';
    });
    chip.addEventListener('mouseleave', () => {
      chip.style.opacity = '0.4';
      chip.style.color = '#ffffff';
    });
    chip.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.openAddTagDialog();
    });
    this.addTagButton = chip;
    return chip;
  }

  protected getImageLink(imageId: string): string {
    return `${getStashBaseUrl()}/images/${imageId}`;
  }

  protected createImageButton(imageId: string): HTMLElement {
    return this.buildExternalLinkButton(
      this.getImageLink(imageId),
      'icon-btn--image',
      'View full image',
      'Open image in Stash'
    );
  }

  protected buildExternalLinkButton(href: string, extraClass: string, ariaLabel: string, title: string): HTMLAnchorElement {
    const iconBtn = document.createElement('a');
    iconBtn.className = `icon-btn ${extraClass}`;
    iconBtn.href = href;
    iconBtn.target = '_blank';
    iconBtn.rel = 'noopener noreferrer';
    iconBtn.setAttribute('aria-label', ariaLabel);
    iconBtn.title = title;
    this.applyIconButtonStyles(iconBtn);
    iconBtn.style.padding = '0';
    setIcon(iconBtn, EXTERNAL_LINK_SVG);
    return iconBtn;
  }

  protected buildRatingDisplayButton(options: {
    title: string;
    onClick: (event: MouseEvent) => void;
  }): { button: HTMLButtonElement; iconSpan: HTMLSpanElement; valueSpan: HTMLSpanElement } {
    const displayButton = document.createElement('button');
    displayButton.type = 'button';
    displayButton.className = 'icon-btn icon-btn--rating';
    displayButton.setAttribute('aria-haspopup', 'dialog');
    displayButton.setAttribute('aria-expanded', 'false');
    displayButton.title = options.title;
    this.applyIconButtonStyles(displayButton);
    displayButton.style.padding = '0';
    displayButton.style.gap = '0';

    displayButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      options.onClick(event);
    });

    const iconSpan = document.createElement('span');
    iconSpan.className = 'rating-display__icon';
    setIcon(iconSpan, STAR_SVG_OUTLINE);
    iconSpan.style.display = 'flex';
    iconSpan.style.alignItems = 'center';
    iconSpan.style.justifyContent = 'center';
    iconSpan.style.color = THEME.colors.iconInactive;

    const valueSpan = document.createElement('span');
    valueSpan.className = 'rating-display__value';
    valueSpan.style.fontSize = THEME.typography.sizeBody;
    valueSpan.style.fontWeight = THEME.typography.weightBodyStrong;
    valueSpan.style.minWidth = '14px';
    valueSpan.style.textAlign = 'left';
    valueSpan.textContent = '';
    valueSpan.style.display = 'none';

    displayButton.appendChild(iconSpan);
    displayButton.appendChild(valueSpan);

    return { button: displayButton, iconSpan, valueSpan };
  }

  protected createRatingStarIcon(): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'rating-dialog__star-icon';
    wrapper.style.position = 'relative';
    wrapper.style.width = '24px';
    wrapper.style.height = '24px';
    wrapper.style.display = 'flex';
    wrapper.style.alignItems = 'center';
    wrapper.style.justifyContent = 'center';

    const outlineSpan = document.createElement('span');
    outlineSpan.className = 'rating-dialog__star-outline';
    setIcon(outlineSpan, STAR_SVG_OUTLINE);
    outlineSpan.style.position = 'absolute';
    outlineSpan.style.display = 'flex';
    outlineSpan.style.alignItems = 'center';
    outlineSpan.style.justifyContent = 'center';
    outlineSpan.style.color = `var(--rating-star-outline, ${THEME.colors.textPrimary})`;

    const fillSpan = document.createElement('span');
    fillSpan.className = 'rating-dialog__star-fill';
    setIcon(fillSpan, STAR_SVG);
    fillSpan.style.position = 'absolute';
    fillSpan.style.display = 'flex';
    fillSpan.style.alignItems = 'center';
    fillSpan.style.justifyContent = 'center';
    fillSpan.style.color = `var(--rating-star-fill, #FFD700)`;
    fillSpan.style.clipPath = 'inset(0 100% 0 0)';

    wrapper.appendChild(outlineSpan);
    wrapper.appendChild(fillSpan);
    return wrapper;
  }

  protected setCardElevated(elevated: boolean): void {
    this.container.style.zIndex = elevated ? '60' : '';
  }

  protected openAddTagDialogBase(options: {
    state: AddTagDialogState;
    buttonGroup?: HTMLElement;
    onSearch: (searchTerm: string) => void;
    onSubmit: () => void;
    focusAfterClose?: HTMLElement | null;
  }): void {
    const { state } = options;
    if (state.isOpen) return;

    if (!state.dialog) {
      this.createAddTagDialogBase(options);
    }

    if (!state.dialog || !options.buttonGroup) return;

    state.isOpen = true;
    this.setCardElevated(true);
    state.selectedTagId = undefined;
    state.selectedTagName = undefined;
    state.onSubmit = options.onSubmit;
    if (state.input) {
      state.input.value = '';
    }
    if (state.createButton) {
      state.createButton.textContent = 'Add';
      state.createButton.style.opacity = '1';
    }

    this.updateAddTagDialogState(state);

    const dialog = state.dialog;
    dialog.hidden = false;
    dialog.setAttribute('aria-hidden', 'false');
    dialog.style.pointerEvents = 'auto';
    this.placeAtPerformers(dialog);
    requestAnimationFrame(() => {
      dialog.style.opacity = '1';
      dialog.style.transform = 'translateY(0) scale(1)';
    });

    state.outsideClickHandler ??= (event: Event) => {
      if (!state.isOpen || !state.dialog) return;
      const target = event.target as Node | null;
      if (target && state.dialog.contains(target)) {
        return;
      }
      this.closeAddTagDialogBase({
        state,
        focusAfterClose: options.focusAfterClose
      });
    };

    state.keydownHandler ??= (event: KeyboardEvent) => {
      if (!state.isOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        this.closeAddTagDialogBase({
          state,
          focusAfterClose: options.focusAfterClose
        });
      }
    };

    document.addEventListener('mousedown', state.outsideClickHandler);
    document.addEventListener('touchstart', state.outsideClickHandler);
    document.addEventListener('keydown', state.keydownHandler);

    requestAnimationFrame(() => {
      state.input?.focus({ preventScroll: true });
    });
  }

  protected closeAddTagDialogBase(options: { state: AddTagDialogState; focusAfterClose?: HTMLElement | null }): void {
    const { state, focusAfterClose } = options;
    if (!state.isOpen) return;
    state.isOpen = false;
    this.setCardElevated(false);

    if (state.autocompleteDebounceTimer) {
      clearTimeout(state.autocompleteDebounceTimer);
      state.autocompleteDebounceTimer = undefined;
    }
    if (state.tagSearchLoadingTimer) {
      clearTimeout(state.tagSearchLoadingTimer);
      state.tagSearchLoadingTimer = undefined;
    }

    state.onSubmit = undefined;

    if (state.dialog) {
      state.dialog.style.opacity = '0';
      state.dialog.style.transform = 'translateY(4px) scale(0.96)';
      state.dialog.style.pointerEvents = 'none';
      setTimeout(() => {
        if (state.dialog && !state.isOpen) {
          state.dialog.hidden = true;
          state.dialog.setAttribute('aria-hidden', 'true');
        }
      }, 200);
    }

    if (state.suggestions) {
      state.suggestions.style.display = 'none';
    }

    if (state.outsideClickHandler) {
      document.removeEventListener('mousedown', state.outsideClickHandler);
      document.removeEventListener('touchstart', state.outsideClickHandler);
    }
    if (state.keydownHandler) {
      document.removeEventListener('keydown', state.keydownHandler);
    }

    focusAfterClose?.focus({ preventScroll: true });
  }

  protected handleAddTagInputBase(options: { state: AddTagDialogState; onSearch: (searchTerm: string) => void }): void {
    const { state, onSearch } = options;
    if (!state.input) return;

    const searchTerm = state.input.value.trim();
    state.selectedTagId = undefined;
    state.selectedTagName = undefined;
    this.updateAddTagDialogState(state);

    if (state.autocompleteDebounceTimer) {
      clearTimeout(state.autocompleteDebounceTimer);
    }
    if (state.tagSearchLoadingTimer) {
      clearTimeout(state.tagSearchLoadingTimer);
      state.tagSearchLoadingTimer = undefined;
    }

    if (searchTerm.length === 0) {
      if (state.suggestions) {
        state.suggestions.style.display = 'none';
      }
      state.lastTagResults = [];
      state.showSuggested?.();
      return;
    }

    state.autocompleteDebounceTimer = setTimeout(() => {
      onSearch(searchTerm);
    }, 250);
  }

  protected updateAddTagDialogState(state: AddTagDialogState): void {
    if (!state.createButton) return;
    const hasSelection = !!state.selectedTagId && !!state.selectedTagName;
    state.createButton.disabled = !hasSelection;
    state.createButton.style.opacity = hasSelection ? '1' : '0.5';
  }

  protected async searchTagsForSelect(state: AddTagDialogState, searchTerm: string): Promise<void> {
    if (!this.api || !state.suggestions) return;

    try {
      const tags = await this.api.findTagsForSelect(searchTerm, ADD_TAG_RESULTS);
      state.lastTagResults = tags;
      state.suggestions.innerHTML = '';
      if (tags.length > 0) this.showDropdown(state.suggestions);
      else state.suggestions.style.display = 'none';

      for (const tag of tags) {
        const item = document.createElement('div');
        item.style.padding = '10px 12px';
        item.style.cursor = 'pointer';
        item.style.color = THEME.colors.textPrimary;
        item.style.fontSize = THEME.typography.sizeBody;
        item.style.borderBottom = `1px solid ${THEME.colors.border}`;
        item.textContent = tag.name;
        applyMenuItemHover(item);
        item.addEventListener('click', () => {
          state.selectedTagId = tag.id;
          state.selectedTagName = tag.name;
          if (state.input) {
            state.input.value = tag.name;
          }
          this.updateAddTagDialogState(state);
          if (state.suggestions) {
            state.suggestions.style.display = 'none';
          }
          state.onSubmit?.();
        });
        state.suggestions.appendChild(item);
      }
    } catch (error) {
      console.error('Failed to search tags', error);
    }
  }

  protected placeAtPerformers(dialog: HTMLElement): void {
    if (dialog.parentElement !== this.container) {
      dialog.style.transform = 'translateY(4px) scale(0.96)';
      this.container.appendChild(dialog);
    }
    dialog.style.left = '14px';
    dialog.style.right = 'auto';
    this.positionAtPerformers(dialog);
    requestAnimationFrame(() => this.positionAtPerformers(dialog));
  }

  protected positionAtPerformers(dialog: HTMLElement): void {
    const anchor = this.container.querySelector<HTMLElement>('.video-post__performers') ?? this.addPerformerChip ?? this.container;
    const cardRect = this.container.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    const upward = anchorRect.top - Math.max(cardRect.top, 0) >= Math.max(dialog.offsetHeight, 200) + 14;
    this.setDialogUpward(dialog, upward);
    if (upward) {
      dialog.style.top = 'auto';
      dialog.style.bottom = `${cardRect.bottom - anchorRect.top + 6}px`;
    } else {
      dialog.style.bottom = 'auto';
      dialog.style.top = `${anchorRect.bottom - cardRect.top + 6}px`;
    }
  }

  protected showDropdown(list: HTMLElement): void {
    const upward = list.dataset.upward === 'true';
    list.style.display = upward ? 'flex' : 'block';
    list.style.flexDirection = upward ? 'column-reverse' : '';
    list.style.maxHeight = 'min(320px, 40vh)';
    list.style.overflowY = 'auto';
  }

  protected setDialogUpward(dialog: HTMLElement, upward: boolean): void {
    if ((dialog.dataset.upward === 'true') === upward) return;
    dialog.dataset.upward = String(upward);
    const radius = THEME.radius.card;
    for (const list of dialog.querySelectorAll<HTMLElement>('[data-dropdown]')) {
      list.dataset.upward = String(upward);
      if (list.style.display !== 'none') this.showDropdown(list);
      list.style.top = upward ? 'auto' : '100%';
      list.style.bottom = upward ? 'calc(100% + 4px)' : 'auto';
      list.style.borderTop = upward ? `1px solid ${THEME.colors.border}` : 'none';
      list.style.borderRadius = upward ? radius : `0 0 ${radius} ${radius}`;
      list.style.boxShadow = upward ? '0 -8px 24px rgba(0, 0, 0, 0.4)' : '';
    }
  }

  protected createDialogContainer(className: string): HTMLElement {
    const dialog = document.createElement('div');
    dialog.className = className;
    initPopoverDialog(dialog, 'calc(100% + 6px)');
    dialog.style.left = '50%';
    dialog.style.transform = 'translateX(-50%)';
    dialog.style.width = '320px';
    dialog.style.maxWidth = 'calc(100vw - 32px)';
    dialog.style.zIndex = '200';
    dialog.style.opacity = '0';
    dialog.style.transform = 'translateX(-50%) translateY(4px) scale(0.96)';
    dialog.style.pointerEvents = 'none';
    dialog.style.transition = 'opacity 0.2s cubic-bezier(0.2, 0, 0, 1), transform 0.2s cubic-bezier(0.2, 0, 0, 1)';
    dialog.style.boxSizing = 'border-box';
    return dialog;
  }

  protected applyDialogSurface(el: HTMLElement): void {
    el.style.background = THEME.colors.backgroundSecondary;
    el.style.backdropFilter = 'blur(18px) saturate(160%)';
    el.style.border = `1px solid ${THEME.colors.border}`;
    el.style.borderRadius = THEME.radius.card;
    el.style.boxShadow = '0 8px 32px rgba(0, 0, 0, 0.4)';
  }

  protected createDialogTitle(text: string, id?: string): HTMLElement {
    const title = document.createElement('div');
    if (id) title.id = id;
    title.textContent = text;
    title.style.fontSize = '16px';
    title.style.fontWeight = '600';
    title.style.color = THEME.colors.textPrimary;
    title.style.marginBottom = '12px';
    return title;
  }

  protected createDialogInputSection(options: {
    placeholder: string;
    ariaLabel: string;
    suggestionsClassName: string;
  }): { inputWrapper: HTMLElement; input: HTMLInputElement; suggestions: HTMLElement } {
    const inputWrapper = document.createElement('div');
    inputWrapper.style.position = 'relative';
    inputWrapper.style.marginBottom = '12px';

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = options.placeholder;
    input.style.width = '100%';
    input.style.padding = '10px 12px';
    input.style.background = THEME.colors.surface;
    input.style.border = `1px solid ${THEME.colors.border}`;
    input.style.borderRadius = THEME.radius.button;
    input.style.color = THEME.colors.textPrimary;
    input.style.fontSize = THEME.typography.sizeBody;
    input.style.boxSizing = 'border-box';
    input.setAttribute('aria-label', options.ariaLabel);

    const suggestions = document.createElement('div');
    suggestions.className = options.suggestionsClassName;
    suggestions.style.display = 'none';
    suggestions.style.position = 'absolute';
    suggestions.style.top = '100%';
    suggestions.style.left = '0';
    suggestions.style.right = '0';
    suggestions.style.background = THEME.colors.backgroundSecondary;
    suggestions.style.border = `1px solid ${THEME.colors.border}`;
    suggestions.style.borderTop = 'none';
    suggestions.style.borderRadius = `0 0 ${THEME.radius.card} ${THEME.radius.card}`;
    suggestions.style.maxHeight = '200px';
    suggestions.style.backdropFilter = 'blur(18px) saturate(160%)';
    suggestions.style.overflowY = 'auto';
    suggestions.style.zIndex = '201';
    suggestions.dataset.dropdown = '';

    inputWrapper.appendChild(input);
    inputWrapper.appendChild(suggestions);

    return { inputWrapper, input, suggestions };
  }

  protected createDialogCancelButton(onClick: () => void): HTMLButtonElement {
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.style.padding = '8px 16px';
    cancelBtn.style.background = THEME.colors.backgroundSecondary;
    cancelBtn.style.border = `1px solid ${THEME.colors.border}`;
    cancelBtn.style.color = THEME.colors.textSecondary;
    cancelBtn.style.fontSize = '14px';
    cancelBtn.style.cursor = 'pointer';
    cancelBtn.style.borderRadius = THEME.radius.button;
    cancelBtn.addEventListener('click', onClick);
    return cancelBtn;
  }

  protected createMenuSuggestionItem(label: string, onClick: () => void): HTMLButtonElement {
    const item = document.createElement('button');
    item.type = 'button';
    item.textContent = label;
    item.style.width = '100%';
    item.style.padding = '10px 12px';
    item.style.textAlign = 'left';
    item.style.background = 'transparent';
    item.style.border = 'none';
    item.style.color = THEME.colors.textPrimary;
    item.style.fontSize = '14px';
    item.style.cursor = 'pointer';
    item.style.transition = 'background 0.15s ease';
    applyMenuItemHover(item);
    item.addEventListener('click', onClick);
    return item;
  }

  private createAddTagDialogBase(options: {
    state: AddTagDialogState;
    onSearch: (searchTerm: string) => void;
    onSubmit: () => void;
    focusAfterClose?: HTMLElement | null;
  }): void {
    const { state, onSearch, onSubmit } = options;
    const dialog = this.createDialogContainer('add-tag-dialog');
    state.dialog = dialog;

    dialog.setAttribute('aria-label', 'Add tag');

    const { inputWrapper, input, suggestions } = this.createDialogInputSection({
      placeholder: 'Search for tag...',
      ariaLabel: 'Tag name',
      suggestionsClassName: 'add-tag-dialog__suggestions',
    });
    suggestions.style.marginTop = '4px';
    state.input = input;
    state.suggestions = suggestions;

    input.addEventListener('input', () => {
      this.handleAddTagInputBase({ state, onSearch });
    });

    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        if (!state.selectedTagId && state.lastTagResults && state.lastTagResults.length > 0) {
          const topResult = state.lastTagResults[0];
          state.selectedTagId = topResult.id;
          state.selectedTagName = topResult.name;
          input.value = topResult.name;
          this.updateAddTagDialogState(state);
          if (state.suggestions) {
            state.suggestions.style.display = 'none';
          }
        }

        if (state.selectedTagId && state.createButton && !state.createButton.disabled) {
          event.preventDefault();
          onSubmit();
        }
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        this.closeAddTagDialogBase({ state, focusAfterClose: options.focusAfterClose });
      }
    });

    dialog.appendChild(inputWrapper);

    const buttonContainer = document.createElement('div');
    buttonContainer.style.display = 'flex';
    buttonContainer.style.gap = '8px';
    buttonContainer.style.justifyContent = 'flex-end';

    const cancelButton = document.createElement('button');
    cancelButton.textContent = 'Cancel';
    cancelButton.style.padding = '8px 16px';
    cancelButton.style.borderRadius = THEME.radius.button;
    cancelButton.style.border = `1px solid ${THEME.colors.border}`;
    cancelButton.style.background = 'transparent';
    cancelButton.style.color = THEME.colors.textSecondary;
    cancelButton.style.cursor = 'pointer';
    cancelButton.style.fontSize = THEME.typography.sizeBody;
    cancelButton.addEventListener('click', () => this.closeAddTagDialogBase({ state, focusAfterClose: options.focusAfterClose }));
    buttonContainer.appendChild(cancelButton);

    const addButton = document.createElement('button');
    addButton.id = 'add-tag-dialog-action-button';
    addButton.textContent = 'Add';
    addButton.style.padding = '8px 16px';
    addButton.style.borderRadius = THEME.radius.button;
    addButton.style.border = 'none';
    addButton.style.background = THEME.colors.accentPrimary;
    addButton.style.color = THEME.colors.textPrimary;
    addButton.style.cursor = 'pointer';
    addButton.style.fontSize = THEME.typography.sizeBody;
    addButton.style.fontWeight = THEME.typography.weightTitle;
    addButton.disabled = true;
    addButton.style.opacity = '0.5';
    state.createButton = addButton;
    addButton.addEventListener('click', () => {
      onSubmit();
    });
    buttonContainer.appendChild(addButton);
    inputWrapper.style.marginBottom = '0';
  }

  protected openAddTagDialog(): void {
    this.openAddTagDialogBase({
      state: this.addTagDialogState,
      buttonGroup: this.buttonGroup,
      onSearch: (searchTerm) => {
        void this.searchTagsForSelect(this.addTagDialogState, searchTerm);
      },
      onSubmit: () => {
        void this.addTagToImage();
      },
      focusAfterClose: this.addTagButton
    });
    const state = this.addTagDialogState;
    const list = state.suggestions;
    const input = state.input;
    if (!list || !input || !state.isOpen) return;
    state.showSuggested = () => void this.showTagSuggestions(list, {
      input,
      have: () => this.getOwnTagIds(),
      isOpen: () => state.isOpen,
      pick: (id, name) => {
        state.selectedTagId = id;
        state.selectedTagName = name;
        input.value = name;
        list.style.display = 'none';
        this.updateAddTagDialogState(state);
        state.onSubmit?.();
      },
    });
    state.showSuggested();
  }

  private fetchTagSuggestions(): Promise<TagSuggestions> | undefined {
    const api = this.api;
    const item = this.getSimilarItem();
    if (!this.onFindSimilar || !api || !item) return undefined;
    const video = this.container.querySelector('video');
    const moment = video && Number.isFinite(video.currentTime) ? Math.round(video.currentTime) : '';
    const frame = currentFrameJpeg(this.container);
    const key = `${item.type}:${item.id}:${frame ? moment : item.at ?? ''}`;
    let pending = this.suggestedTagsCache.get(key);
    if (!pending) {
      pending = api.suggestTags({ type: item.type, id: item.id, at: item.at }, [], 16, frame).then((result) => {
        if (result.problem) console.debug('Tag suggestions unavailable', result.problem);
        return result;
      });
      pending.catch(() => this.suggestedTagsCache.delete(key));
      this.suggestedTagsCache.set(key, pending);
    }
    return pending;
  }

  private newTagSuggestions(tags: SuggestedTag[], have: string[]): SuggestedTag[] {
    const owned = new Set(have);
    return tags.filter((t) => !owned.has(t.id) && t.share >= SUGGESTED_TAG_MIN_SHARE);
  }

  protected getOwnTagIds(): string[] {
    return (this.getImageData().image.tags || []).map((tag: { id: string }) => tag.id);
  }

  protected async addSuggestedTag(id: string, name: string): Promise<void> {
    this.addTagDialogState.selectedTagId = id;
    this.addTagDialogState.selectedTagName = name;
    await this.addTagToImage();
  }

  private async checkTagSuggestions(): Promise<void> {
    if (!aiTagSuggestionsActive()) {
      this.inlineTagSuggestions = [];
      if (this.container.querySelector(AI_TAG_CHIPS)) this.renderInlineTagSuggestions();
      return;
    }
    if (!this.container.querySelector(AI_TAG_CHIPS) && (!this.tagsChecked || this.inlineTagSuggestions.length > 0)) {
      this.renderInlineTagSuggestions();
    }
    if (this.tagsChecked || this.tagCheckBusy || this.hasOpenDialog() || Date.now() < this.nextTagCheck) return;
    const player = this.getAutoAdvancePlayer();
    if (player && !player.isPlaying()) return;
    const pending = this.fetchTagSuggestions();
    if (!pending) return;
    this.tagCheckBusy = true;
    this.nextTagCheck = Date.now() + TAG_RETRY_MS;
    try {
      const result = await pending;
      this.tagsChecked = true;
      this.inlineTagSuggestions = result.tags;
      this.renderInlineTagSuggestions();
    } catch (error) {
      console.debug('Inline tag suggestions failed', error);
    } finally {
      this.tagCheckBusy = false;
    }
  }

  private renderInlineTagSuggestions(): void {
    const section = this.container.querySelector('.video-post__header .video-post__tags');
    if (!section) return;
    for (const old of section.querySelectorAll(AI_TAG_CHIPS)) old.remove();
    const before = section.querySelector('.tag-chip--add');
    if (!before || !aiTagSuggestionsActive()) return;
    const onPost = Array.from(section.querySelectorAll<HTMLElement>('[data-tag-id]'), (chip) => chip.dataset.tagId ?? '');
    const shown = this.newTagSuggestions(this.inlineTagSuggestions, [...this.getOwnTagIds(), ...onPost]).slice(0, INLINE_TAG_SUGGESTIONS);
    for (const tag of shown) section.insertBefore(this.createSuggestedTagChip(tag), before);
    if (shown.length > 0 || this.tagsChecked) return;
    const ghost = this.createAiTagChip('tag-chip--ghost');
    ghost.appendChild(document.createElement('span')).className = 'tag-chip__ghost-bar';
    this.addHoverHint(ghost, 'StashNet is suggesting tags from what is on screen');
    section.insertBefore(ghost, before);
  }

  private createAiTagChip(variant: string): HTMLElement {
    const chip = document.createElement('span');
    chip.className = `tag-chip ${variant}`;
    const hash = document.createElement('span');
    hash.className = 'tag-chip__ai';
    hash.textContent = '#';
    chip.appendChild(hash);
    return chip;
  }

  private createSuggestedTagChip(tag: SuggestedTag): HTMLElement {
    const chip = this.createAiTagChip('tag-chip--suggested');
    chip.append(tag.name);
    chip.tabIndex = 0;
    chip.setAttribute('role', 'button');
    chip.title = `Suggested from similar posts (${Math.round(tag.share * 100)}% of them have it). Click to add.`;
    chip.setAttribute('aria-label', `Add suggested tag ${tag.name}`);
    const add = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      if (chip.classList.contains('is-adding')) return;
      chip.classList.add('is-adding');
      void this.addSuggestedTag(tag.id, tag.name);
    };
    chip.addEventListener('click', add);
    chip.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') add(e);
    });
    return chip;
  }

  protected async showTagSuggestions(list: HTMLElement, options: {
    input: HTMLInputElement;
    have: () => string[];
    isOpen: () => boolean;
    pick: (id: string, name: string) => void;
  }): Promise<void> {
    const request = ++this.suggestedTagsRequest;
    if (aiTagSuggestionsActive() || options.input.value.trim()) return;
    const pending = this.fetchTagSuggestions();
    if (!pending) return;
    const stillWanted = () => request === this.suggestedTagsRequest && options.isOpen() && !options.input.value.trim();
    const header = (text: string, title?: string): HTMLElement => {
      const el = document.createElement('div');
      el.textContent = text;
      if (title) el.title = title;
      el.style.padding = '8px 12px 4px';
      el.style.fontSize = '12px';
      el.style.fontWeight = '500';
      el.style.color = THEME.colors.textMuted;
      return el;
    };
    const fill = (rows: HTMLElement[], heading: HTMLElement) => {
      const upward = list.dataset.upward === 'true';
      list.replaceChildren(...(upward ? [...rows, heading] : [heading, ...rows]));
      this.showDropdown(list);
    };
    const loading = document.createElement('div');
    loading.className = 'sg-suggesting';
    loading.setAttribute('role', 'status');
    const badge = document.createElement('span');
    badge.className = 'sg-ai-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.innerHTML = SIMILAR_SVG;
    const text = document.createElement('span');
    text.className = 'sg-suggesting__text';
    text.textContent = 'Suggesting tags';
    loading.append(badge, text);
    fill([], loading);

    let result: TagSuggestions = { problem: null, tags: [] };
    try {
      result = await pending;
    } catch (error) {
      console.debug('Tag suggestions failed', error);
    }
    if (!stillWanted()) return;
    const shown = this.newTagSuggestions(result.tags, options.have()).slice(0, 8);
    if (shown.length === 0) {
      list.style.display = 'none';
      list.replaceChildren();
      return;
    }
    const rows = shown.map((tag) => {
      const row = document.createElement('div');
      row.setAttribute('role', 'option');
      row.style.display = 'flex';
      row.style.justifyContent = 'space-between';
      row.style.gap = '12px';
      row.style.padding = '10px 12px';
      row.style.cursor = 'pointer';
      row.style.color = THEME.colors.textPrimary;
      row.style.fontSize = THEME.typography.sizeBody;
      row.style.borderBottom = `1px solid ${THEME.colors.border}`;
      const label = document.createElement('span');
      label.textContent = tag.name;
      const share = document.createElement('span');
      share.textContent = `${Math.round(tag.share * 100)}%`;
      share.style.color = THEME.colors.textMuted;
      share.style.fontSize = THEME.typography.sizeMeta;
      row.append(label, share);
      applyMenuItemHover(row);
      row.addEventListener('click', () => options.pick(tag.id, tag.name));
      return row;
    });
    fill(rows, header('Suggested tags'));
  }

  protected createDialogTagChip(name: string, onClick: () => void, note?: string): HTMLButtonElement {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.textContent = name;
    chip.style.display = 'inline-flex';
    chip.style.alignItems = 'center';
    chip.style.height = '28px';
    chip.style.boxSizing = 'border-box';
    chip.style.whiteSpace = 'nowrap';
    chip.style.padding = '0 12px';
    chip.style.background = THEME.colors.backgroundSecondary;
    chip.style.border = `1px solid ${THEME.colors.border}`;
    chip.style.borderRadius = THEME.radius.tag;
    chip.style.color = THEME.colors.textPrimary;
    chip.style.fontSize = THEME.typography.sizeMeta;
    chip.style.cursor = 'pointer';
    chip.style.transition = 'all 0.15s ease';
    if (note) {
      const muted = document.createElement('span');
      muted.textContent = ` ${note}`;
      muted.style.color = THEME.colors.textMuted;
      chip.appendChild(muted);
    }
    chip.addEventListener('mouseenter', () => {
      chip.style.background = THEME.colors.surfaceHover;
    });
    chip.addEventListener('mouseleave', () => {
      chip.style.background = THEME.colors.backgroundSecondary;
    });
    chip.addEventListener('click', onClick);
    return chip;
  }

  private async addTagToImage(): Promise<void> {
    await this.addTagToImageShared(this.addTagDialogState, this.addTagButton);
  }

  protected async toggleFavoriteAction(): Promise<boolean> {
    await this.toggleFavorite();
    return this.isFavorite;
  }

  public initialize(): void {
    this.checkFavoriteStatus();
  }

  protected async incrementOCountAction(): Promise<void> {
    const newOCount = await this.doIncrementImageOCount(this.getImageData().image.id);
    this.getImageData().image.o_counter = newOCount;
  }

  protected async doIncrementImageOCount(imageId: string): Promise<number> {
    if (!this.api) {
      throw new Error('API not available');
    }
    const newOCount = await this.api.incrementImageOCount(imageId);
    this.oCount = newOCount;
    return newOCount;
  }

  protected getProductionDate(): string | undefined {
    return this.getImageData().image.date;
  }

  protected async removeTagAction(tagId: string, tagName: string): Promise<boolean> {
    return this.removeTagShared(tagId, tagName, {
      getCurrentTags: () => this.getImageData().image.tags || [],
      apiCall: (nextTagIds) => this.api!.updateImageTags(this.getImageData().image.id, nextTagIds),
      updateLocalTags: (remainingTags) => { this.getImageData().image.tags = remainingTags as any[]; },
      entityType: 'image',
      logPrefix: this.constructor.name
    });
  }

  protected async removeTagShared(
    tagId: string,
    tagName: string,
    options: {
      getCurrentTags: () => Array<{ id: string | number; name: string }> | undefined;
      apiCall: (nextTagIds: string[]) => Promise<void>;
      updateLocalTags: (remainingTags: Array<{ id: string | number; name: string }>) => void;
      entityType: 'image' | 'scene' | 'marker';
      logPrefix: string;
    }
  ): Promise<boolean> {
    const currentTagIds = (options.getCurrentTags() || [])
      .map((t) => String((t as any).id))
      .filter((id) => id.length > 0);

    if (!currentTagIds.includes(String(tagId))) {
      showToast(`Tag "${tagName}" is not on this ${options.entityType}.`);
      return false;
    }

    const nextTagIds = currentTagIds.filter((id) => id !== String(tagId));
    return this.removeTagOptimistic(options.getCurrentTags, options.updateLocalTags, String(tagId), () => options.apiCall(nextTagIds));
  }

  protected async addTagToImageShared(
    state: AddTagDialogState,
    focusAfterClose?: HTMLElement | null
  ): Promise<void> {
    const tagId = state.selectedTagId;
    const tagName = state.selectedTagName;
    if (!this.api || !tagId || !tagName) return;
    const imageData = this.getImageData();
    const currentTagIds = (imageData.image.tags || []).map((tag: any) => tag.id).filter(Boolean);
    this.closeAddTagDialogBase({ state, focusAfterClose: focusAfterClose || this.addTagButton });
    if (currentTagIds.includes(tagId)) {
      showToast(`Tag "${tagName}" is already added to this image.`);
      return;
    }
    imageData.image.tags ??= [];
    const api = this.api;
    this.addTagOptimistic(imageData.image.tags, tagId, tagName, () => api.updateImageTags(imageData.image.id, [...currentTagIds, tagId]));
  }

  protected changeTagsOptimistic(change: () => () => void, save: () => Promise<unknown>, failMessage: string): void {
    const undo = change();
    this.refreshHeader();
    save().catch((error: unknown) => {
      console.error(failMessage, error);
      undo();
      this.refreshHeader();
      showToast(failMessage);
    });
  }

  protected addTagOptimistic(
    tags: Array<{ id: string; name: string }>,
    tagId: string,
    tagName: string,
    save: () => Promise<unknown>
  ): void {
    this.changeTagsOptimistic(() => {
      tags.push({ id: tagId, name: tagName });
      return () => {
        const index = tags.findIndex((tag) => tag.id === tagId);
        if (index >= 0) tags.splice(index, 1);
      };
    }, save, `Failed to add tag "${tagName}". Please try again.`);
  }

  protected removeTagOptimistic<T extends { id?: string | number | null }>(
    read: () => T[] | undefined,
    write: (tags: T[]) => void,
    tagId: string,
    save: () => Promise<unknown>
  ): boolean {
    this.changeTagsOptimistic(() => {
      const before = read() ?? [];
      write(before.filter((tag) => String(tag.id) !== String(tagId)));
      return () => write(before);
    }, save, 'Failed to remove tag. Please try again.');
    return true;
  }

  protected fillPerformersSection(section: HTMLElement, performers: Performer[]): void {
    this.appendPerformerChips(section, performers);
    const host = section.appendChild(document.createElement('span'));
    host.className = 'sg-hint-host sg-hint-host--auto';
    host.appendChild(this.createAddPerformerPlaceholder(performers.length > 0));
    this.addHoverHint(host, 'StashNet is looking for performers in what is on screen');
  }

  private addHoverHint(host: HTMLElement, text: string): void {
    const hint = host.appendChild(document.createElement('span'));
    hint.className = 'tag-chip__hint';
    hint.setAttribute('role', 'tooltip');
    setTextWithStashNetLink(hint, text);
    host.addEventListener('mouseenter', () => {
      const current = Number.parseFloat(hint.style.getPropertyValue('--hint-shift')) || 0;
      const rect = hint.getBoundingClientRect();
      if (rect.width === 0) return;
      const bounds = this.container.getBoundingClientRect();
      const left = Math.max(bounds.left, 0) + 8;
      const right = Math.min(bounds.right, window.innerWidth) - 8;
      const shift = Math.max(0, left - (rect.left - current)) - Math.max(0, rect.right - current - right);
      hint.style.setProperty('--hint-shift', `${shift}px`);
    });
  }

  protected createAddPerformerPlaceholder(subtle = false): HTMLElement {
    const chip = document.createElement('div');
    chip.setAttribute('role', 'button');
    chip.setAttribute('tabindex', '0');
    chip.setAttribute('aria-label', 'Add performer');
    chip.title = 'Add performer';
    chip.addEventListener('mouseenter', () => {
      chip.title = aiAutoSuggestionsActive() ? '' : 'Add performer';
    });
    chip.textContent = '?';
    chip.style.width = '40px';
    chip.style.height = '40px';
    chip.style.borderRadius = '50%';
    chip.style.flexShrink = '0';
    chip.style.display = 'flex';
    chip.style.alignItems = 'center';
    chip.style.justifyContent = 'center';
    chip.style.fontSize = '20px';
    chip.style.fontWeight = THEME.typography.weightTitle;
    chip.style.cursor = 'pointer';
    chip.style.background = THEME.colors.backgroundSecondary;
    chip.style.border = `2px dashed ${THEME.colors.textMuted}`;
    chip.style.color = THEME.colors.textMuted;
    chip.style.transition = 'border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease';
    chip.style.position = 'relative';
    const rest = subtle ? '0.35' : '1';
    chip.style.opacity = rest;
    const highlight = (on: boolean) => {
      chip.style.borderColor = on ? THEME.colors.accentPrimary : THEME.colors.textMuted;
      chip.style.color = on ? THEME.colors.accentPrimary : THEME.colors.textMuted;
      chip.style.opacity = on ? '1' : rest;
    };
    chip.addEventListener('mouseenter', () => highlight(true));
    chip.addEventListener('mouseleave', () => highlight(false));
    chip.addEventListener('focus', () => highlight(true));
    chip.addEventListener('blur', () => highlight(false));
    chip.classList.add('add-performer-chip');
    this.addPerformerChip = chip;
    this.watchWhileVisible();
    const open = () => this.openAddPerformerDialog(chip);
    chip.addEventListener('click', open);
    chip.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
    return chip;
  }

  private createAddPerformerDialog(): HTMLElement {
    const dialog = this.createDialogContainer('add-performer-dialog');
    this.addPerformerDialog = dialog;
    dialog.setAttribute('aria-label', 'Add performer');
    const { inputWrapper, input, suggestions } = this.createDialogInputSection({
      placeholder: 'Search performers...',
      ariaLabel: 'Performer name',
      suggestionsClassName: 'add-performer-dialog__suggestions',
    });
    suggestions.style.boxShadow = '0 4px 16px rgba(0, 0, 0, 0.3)';
    this.addPerformerDialogInput = input;
    this.addPerformerDialogSuggestions = suggestions;
    input.addEventListener('input', () => this.handleAddPerformerInput());
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const best = suggestions.querySelector<HTMLButtonElement>('button');
        if (best) pressWithFeedback(best);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.closeAddPerformerDialog();
      } else if (!input.value && this.faceComparisonKeys?.(e.key.toLowerCase())) {
        e.preventDefault();
      }
    });
    inputWrapper.style.marginBottom = '0';
    dialog.appendChild(inputWrapper);
    return dialog;
  }

  private openAddPerformerDialog(anchor: HTMLElement, found?: Suggestions): void {
    this.addPerformerDialog ??= this.createAddPerformerDialog();
    if (this.isAddPerformerDialogOpen) return;
    this.isAddPerformerDialogOpen = true;
    this.setCardElevated(true);
    this.selectedPerformerId = undefined;
    this.selectedPerformerName = undefined;
    this.selectedPerformerImagePath = undefined;
    if (this.addPerformerDialogInput) this.addPerformerDialogInput.value = '';
    if (this.addPerformerDialogSuggestions) this.addPerformerDialogSuggestions.style.display = 'none';
    if (aiSuggestionsEnabled()) void this.showAiPerformerSuggestions(found);
    if (this.addPerformerDialog) {
      const dialog = this.addPerformerDialog;
      dialog.hidden = false;
      dialog.setAttribute('aria-hidden', 'false');
      dialog.style.pointerEvents = 'auto';
      this.placeAtPerformers(dialog);
      requestAnimationFrame(() => {
        dialog.style.transform = 'translateY(0) scale(1)';
        dialog.style.opacity = '1';
      });
    }
    this.onAddPerformerDialogOutsideClick = (event: Event) => {
      if (!this.isAddPerformerDialogOpen || !this.addPerformerDialog) return;
      const target = event.target as Node | null;
      if (target && this.addPerformerDialog.contains(target)) return;
      if (target && this.faceComparison?.contains(target)) return;
      if (target && anchor.contains(target)) return;
      this.closeAddPerformerDialog();
    };
    this.onAddPerformerDialogKeydown = (event: KeyboardEvent) => {
      if (!this.isAddPerformerDialogOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        this.closeAddPerformerDialog();
      } else if (aiPerformerSearchHidden() && this.faceComparisonKeys?.(event.key.toLowerCase())) {
        event.preventDefault();
      }
    };
    document.addEventListener('mousedown', this.onAddPerformerDialogOutsideClick);
    document.addEventListener('touchstart', this.onAddPerformerDialogOutsideClick);
    document.addEventListener('keydown', this.onAddPerformerDialogKeydown, true);
    requestAnimationFrame(() => { this.addPerformerDialogInput?.focus({ preventScroll: true }); });
  }

  private closeAddPerformerDialog(): void {
    if (!this.isAddPerformerDialogOpen) return;
    this.isAddPerformerDialogOpen = false;
    if (this.autoPaused) {
      this.autoPaused = false;
      const player = this.getAutoAdvancePlayer();
      player?.clearManualPause();
      player?.play()?.catch(() => {});
    }
    if (this.autoOpened) {
      this.autoOpened = false;
      this.autoQuietUntil = Date.now() + 30_000;
    }
    this.hideFaceComparison();
    this.setCardElevated(false);
    if (this.addPerformerDebounceTimer) {
      clearTimeout(this.addPerformerDebounceTimer);
      this.addPerformerDebounceTimer = undefined;
    }
    if (this.addPerformerDialog) {
      this.addPerformerDialog.style.opacity = '0';
      this.addPerformerDialog.style.transform = 'translateY(4px) scale(0.96)';
      this.addPerformerDialog.style.pointerEvents = 'none';
      setTimeout(() => {
        if (this.addPerformerDialog && !this.isAddPerformerDialogOpen) {
          this.addPerformerDialog.hidden = true;
          this.addPerformerDialog.setAttribute('aria-hidden', 'true');
        }
      }, 200);
    }
    if (this.addPerformerDialogSuggestions) this.addPerformerDialogSuggestions.style.display = 'none';
    document.removeEventListener('mousedown', this.onAddPerformerDialogOutsideClick);
    document.removeEventListener('touchstart', this.onAddPerformerDialogOutsideClick);
    document.removeEventListener('keydown', this.onAddPerformerDialogKeydown, true);
  }

  private handleAddPerformerInput(): void {
    if (!this.addPerformerDialogInput) return;
    const searchTerm = this.addPerformerDialogInput.value.trim();
    this.selectedPerformerId = undefined;
    this.selectedPerformerName = undefined;
    this.selectedPerformerImagePath = undefined;
    if (this.addPerformerDebounceTimer) clearTimeout(this.addPerformerDebounceTimer);
    if (searchTerm.length === 0) {
      if (this.addPerformerDialogSuggestions) this.addPerformerDialogSuggestions.style.display = 'none';
      return;
    }
    this.addPerformerDebounceTimer = setTimeout(() => {
      void this.searchPerformersForAdd(searchTerm);
    }, 250);
  }

  private async searchPerformersForAdd(searchTerm: string): Promise<void> {
    if (!this.api) return;
    if (!this.addPerformerDialogSuggestions) return;
    try {
      const performers = await this.api.searchPerformers(searchTerm, 20);
      this.displayPerformerSuggestions(performers);
    } catch {
      if (this.addPerformerDialogSuggestions) this.addPerformerDialogSuggestions.style.display = 'none';
    }
  }

  private hideFaceComparison(): void {
    this.faceComparison?.remove();
    this.faceComparison = undefined;
    this.faceComparisonKeys = undefined;
  }

  private showPerformerSuggestionMessage(text: string): void {
    this.hideFaceComparison();
    if (!this.addPerformerDialogSuggestions) return;
    this.addPerformerDialogSuggestions.innerHTML = '';
    const message = document.createElement('div');
    setTextWithStashNetLink(message, text);
    message.style.padding = '12px';
    message.style.color = THEME.colors.textMuted;
    message.style.fontSize = '14px';
    this.addPerformerDialogSuggestions.appendChild(message);
    this.showDropdown(this.addPerformerDialogSuggestions);
  }

  private async showAiPerformerSuggestions(found?: Suggestions): Promise<void> {
    if (!this.api) return;
    const stillWanted = () => this.isAddPerformerDialogOpen && !this.addPerformerDialogInput?.value.trim();
    this.showPerformerSuggestionMessage('Identifying faces…');
    const request = found ? Promise.resolve(found) : suggestPerformers(this.container, [...this.getCurrentPerformerIds(), ...this.rejectedFaces], this.getFaceItem());
    this.aiPerformerSuggestions = request;
    let suggestions: Suggestions;
    try {
      suggestions = await request;
    } catch (error) {
      if (this.aiPerformerSuggestions === request && stillWanted()) this.showPerformerSuggestionMessage((error as Error).message);
      return;
    }
    if (this.aiPerformerSuggestions !== request) return;
    const { matches, faces } = suggestions;
    const list = this.addPerformerDialogSuggestions;
    if (!stillWanted() || !list) return;
    if (matches.length === 0) {
      this.showPerformerSuggestionMessage('No known faces found');
      return;
    }
    list.innerHTML = '';
    const api = this.api;
    type Shown = { m: FaceMatch; row: HTMLElement; picture: Promise<string | undefined>; add: () => void };
    const shown: Shown[] = [];
    let current: Shown | undefined;
    const preview = (entry: Shown) => {
      current = entry;
      compare.show(entry.m, entry.picture, faces.get(entry.m.id));
    };
    const compare = this.createFaceComparison({
      yes: () => current?.add(),
      no: () => {
        if (!current) return;
        this.rejectedFaces.add(current.m.id);
        current.row.remove();
        shown.splice(shown.indexOf(current), 1);
        current = undefined;
        if (shown.length === 0) this.closeAddPerformerDialog();
        else preview(shown[0]);
      },
      maybe: () => this.closeAddPerformerDialog(),
    });
    this.hideFaceComparison();
    this.faceComparison = compare.element;
    this.faceComparisonKeys = compare.keys;
    (document.fullscreenElement ?? document.body).appendChild(compare.element);
    this.placeFaceComparison(compare.element);
    for (const m of matches.slice(0, 3)) {
      const details = m.local ? api.getPerformerDetails(m.id) : undefined;
      const picture = details ? details.then((d) => d?.image_path) : Promise.resolve(m.image_url);
      const add = () => {
        this.closeAddPerformerDialog();
        showToast(`Adding "${m.name}"…`, 60_000);
        void this.addSuggestedPerformer(m, details);
      };
      const { row, item } = this.createPerformerRow({ ...suggestionLabel(m), picture, links: [], score: m.score, onClick: add });
      const entry: Shown = { m, row, picture, add };
      shown.push(entry);
      row.addEventListener('mouseenter', () => preview(entry));
      item.addEventListener('focus', () => preview(entry));
      list.appendChild(row);
    }
    preview(shown[0]);
  }

  private placeFaceComparison(panel: HTMLElement): void {
    const space = window.innerWidth;
    const fitsHeight = 2 * (window.innerHeight * 0.9 - 230) * 0.8 + 48;
    const width = Math.max(240, Math.min(640, space - 32, fitsHeight));
    panel.style.width = `${width}px`;
    panel.style.left = '50%';
    panel.style.top = '50%';
    panel.style.transform = 'translate(-50%, -50%)';
  }

  private createSuggestionLinks(links: Array<{ label: string; href: string }>, name: string): HTMLElement {
    const box = document.createElement('div');
    box.style.display = 'flex';
    box.style.flexDirection = 'column';
    box.style.gap = '2px';
    box.style.padding = '0 10px 0 4px';
    box.style.flexShrink = '0';
    for (const { label, href } of links) {
      const a = document.createElement('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `${label} ↗`;
      a.title = `Open ${name} on ${label}`;
      a.style.fontSize = '12px';
      a.style.color = THEME.colors.accentPrimary;
      a.style.textDecoration = 'none';
      a.style.whiteSpace = 'nowrap';
      a.addEventListener('click', (e) => e.stopPropagation());
      box.appendChild(a);
    }
    return box;
  }

  private createSourceIcons(m: FaceMatch): HTMLElement[] {
    const chip = <T extends HTMLElement>(el: T): T => {
      el.style.color = '#fff';
      el.style.fontSize = '12px';
      el.style.fontWeight = '700';
      el.style.textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.textDecoration = 'none';
      return el;
    };
    const icons: HTMLElement[] = [];
    if (!m.local) {
      const fresh = chip(document.createElement('span'));
      fresh.textContent = 'New';
      fresh.title = 'Not in your Stash yet';
      icons.push(fresh);
    }
    for (const { label, href } of suggestionLinks(m)) {
      const a = chip(document.createElement('a'));
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = `${label === 'Stash' ? 'In your Stash' : `From ${label}`}: open ${m.name}`;
      a.addEventListener('click', (e) => e.stopPropagation());
      a.addEventListener('pointerdown', (e) => e.stopPropagation());
      const img = document.createElement('img');
      img.src = `${new URL(href, location.href).origin}/favicon.ico`;
      img.alt = label;
      img.style.width = '18px';
      img.style.height = '18px';
      img.style.filter = 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.6))';
      img.addEventListener('error', () => {
        a.replaceChildren(label);
      }, { once: true });
      a.appendChild(img);
      icons.push(a);
    }
    return icons;
  }

  private withScoreBadge(picture: HTMLElement, score: number, fontSize: string): HTMLElement {
    const holder = document.createElement('div');
    holder.style.position = 'relative';
    holder.style.flexShrink = '0';
    holder.style.paddingBottom = '6px';
    const badge = document.createElement('div');
    badge.textContent = `${Math.round(score * 100)}%`;
    badge.title = 'How closely the face matches';
    badge.style.position = 'absolute';
    badge.style.left = '50%';
    badge.style.bottom = '0';
    badge.style.transform = 'translateX(-50%)';
    badge.style.padding = '1px 6px';
    badge.style.borderRadius = '999px';
    badge.style.background = scoreColor(score);
    badge.style.color = '#fff';
    badge.style.fontSize = fontSize;
    badge.style.fontWeight = '700';
    badge.style.lineHeight = '1.4';
    badge.style.boxShadow = '0 1px 4px rgba(0, 0, 0, 0.5)';
    holder.append(picture, badge);
    return holder;
  }

  private createSuggestionPicture(src: Promise<string | undefined>, name: string, width: string, height: string): HTMLElement {
    const box = document.createElement('div');
    box.style.width = width;
    box.style.height = height;
    box.style.flexShrink = '0';
    box.style.borderRadius = '8px';
    box.style.overflow = 'hidden';
    box.style.background = THEME.colors.backgroundSecondary;
    box.style.display = 'flex';
    box.style.alignItems = 'center';
    box.style.justifyContent = 'center';
    box.style.color = THEME.colors.textMuted;
    box.style.fontWeight = THEME.typography.weightTitle;
    box.textContent = name.charAt(0).toUpperCase();
    void src.then((path) => {
      const url = normalizeMediaUrl(path);
      if (!url) return;
      const img = document.createElement('img');
      img.src = url;
      img.alt = name;
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.objectFit = box.dataset.fit === 'contain' ? 'contain' : 'cover';
      img.style.objectPosition = box.dataset.fit === 'contain' ? 'center' : 'top center';
      img.addEventListener('load', () => box.replaceChildren(img), { once: true });
    });
    return box;
  }

  private createFaceComparison(
    actions: { yes: () => void; no: () => void; maybe: () => void },
  ): { element: HTMLElement; show: (m: FaceMatch, picture: Promise<string | undefined>, face?: FaceView) => void; keys: (key: string) => boolean } {
    const element = document.createElement('div');
    element.className = 'face-comparison';
    element.style.position = 'fixed';
    element.style.zIndex = '10000';
    element.style.display = 'grid';
    element.style.gridTemplateColumns = '1fr 1fr';
    element.style.columnGap = '16px';
    element.style.rowGap = '12px';
    element.style.alignItems = 'start';
    element.style.padding = '16px';
    this.applyDialogSurface(element);
    const caption = (text: string, size: string, color: string, weight = '400') => {
      const el = document.createElement('div');
      el.textContent = text;
      el.style.fontSize = size;
      el.style.fontWeight = weight;
      el.style.color = color;
      el.style.textAlign = 'center';
      el.style.overflow = 'hidden';
      el.style.textOverflow = 'ellipsis';
      el.style.whiteSpace = 'nowrap';
      return el;
    };
    const fill = (el: HTMLElement) => { el.style.width = '100%'; el.style.height = 'auto'; el.style.aspectRatio = '4 / 5'; return el; };
    const ask = caption('Is this', '18px', THEME.colors.textPrimary, '600');
    const name = caption('', '18px', THEME.colors.textPrimary, '600');
    const overlay = (corner: 'left' | 'right') => {
      const el = document.createElement('div');
      el.style.position = 'absolute';
      el.style.top = '6px';
      el.style[corner] = '6px';
      el.style.zIndex = '1';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.gap = '4px';
      return el;
    };
    const browser = () => {
      const slot = document.createElement('div');
      slot.style.position = 'relative';
      slot.style.minWidth = '0';
      slot.style.touchAction = 'pan-y';
      const shade = document.createElement('div');
      shade.style.position = 'absolute';
      shade.style.top = '0';
      shade.style.left = '0';
      shade.style.right = '0';
      shade.style.height = '56px';
      shade.style.borderRadius = '8px 8px 0 0';
      shade.style.background = 'linear-gradient(rgba(0, 0, 0, 0.55), transparent)';
      shade.style.pointerEvents = 'none';
      shade.style.zIndex = '1';
      const sources = overlay('right');
      const counter = overlay('left');
      sources.style.gap = '8px';
      counter.style.color = '#fff';
      counter.style.fontSize = '13px';
      counter.style.fontWeight = '600';
      counter.style.textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';
      const arrow = (label: string, side: 'left' | 'right', step: number) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.setAttribute('aria-label', step < 0 ? 'Previous picture' : 'Next picture');
        b.style.position = 'absolute';
        b.style.top = '50%';
        b.style[side] = '2px';
        b.style.transform = 'translateY(-50%)';
        b.style.zIndex = '1';
        b.style.padding = '4px 6px';
        b.style.border = 'none';
        b.style.background = 'transparent';
        b.style.color = '#fff';
        b.style.textShadow = '0 2px 8px rgba(0, 0, 0, 0.65)';
        b.style.fontSize = '34px';
        b.style.lineHeight = '1';
        b.style.cursor = 'pointer';
        b.style.display = 'none';
        b.addEventListener('click', (e) => { e.stopPropagation(); go(step); });
        return b;
      };
      const prev = arrow('‹', 'left', -1);
      const next = arrow('›', 'right', 1);
      const frame = document.createElement('div');
      slot.append(frame, shade, prev, next, counter, sources);
      let count = 0;
      let index = 0;
      let draw: ((i: number) => HTMLElement) | undefined;
      const render = () => {
        if (!draw) return;
        frame.replaceChildren(draw(index));
        const many = count > 1;
        prev.style.display = many ? 'block' : 'none';
        next.style.display = many ? 'block' : 'none';
        counter.textContent = many ? `${index + 1} / ${count}` : '';
        counter.style.display = many ? 'flex' : 'none';
        shade.style.display = many || sources.childElementCount > 0 ? 'block' : 'none';
      };
      const go = (step: number) => {
        if (count < 2) return;
        index = (index + step + count) % count;
        render();
      };
      let swipeX: number | undefined;
      slot.addEventListener('pointerdown', (e) => { swipeX = e.clientX; });
      slot.addEventListener('pointerup', (e) => {
        if (swipeX === undefined) return;
        const dx = e.clientX - swipeX;
        swipeX = undefined;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      });
      slot.addEventListener('wheel', (e) => {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(d) < 4) return;
        e.preventDefault();
        go(d > 0 ? 1 : -1);
      }, { passive: false });
      const set = (n: number, picture: (i: number) => HTMLElement) => {
        count = n;
        index = 0;
        draw = picture;
        render();
      };
      return { slot, sources, prev, next, set };
    };
    const here = browser();
    const there = browser();
    const buttons = document.createElement('div');
    buttons.style.gridColumn = '1 / -1';
    buttons.style.display = 'grid';
    buttons.style.gridTemplateColumns = 'repeat(3, 1fr)';
    buttons.style.gap = '8px';
    const button = (label: string, key: string, onClick: () => void, primary = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.title = `${label} (${key})`;
      b.style.padding = '10px 0';
      b.style.borderRadius = THEME.radius.button;
      b.style.fontSize = '15px';
      b.style.fontWeight = '600';
      b.style.cursor = 'pointer';
      b.style.border = `1px solid ${primary ? THEME.colors.accentPrimary : THEME.colors.border}`;
      b.style.background = primary ? THEME.colors.accentPrimary : THEME.colors.surface;
      b.style.color = primary ? THEME.colors.onAccent : THEME.colors.textPrimary;
      b.addEventListener('click', onClick);
      return b;
    };
    const yes = button('Yes', 'Y', actions.yes, true);
    const no = button('No', 'N', actions.no);
    const maybe = button('Maybe', 'M', actions.maybe);
    buttons.append(yes, no, maybe);
    element.append(here.slot, there.slot, ask, name, buttons);
    let shown: FaceMatch | undefined;
    let shownFace: FaceView | undefined;
    let current: FaceMatch | undefined;
    return {
      element,
      show: (m, picture, face) => {
        if (shown === m) return;
        shown = m;
        if (face && face !== shownFace) {
          shownFace = face;
          here.set(face.length, (i) => {
            const view = fill(this.createSuggestionPicture(Promise.resolve(face[i].image), '?', '100%', 'auto'));
            if (face[i].wholeFrame) view.dataset.fit = 'contain';
            return view;
          });
        }
        const label = suggestionLabel(m);
        name.textContent = `${label.name}?`;
        name.title = `${label.name} · ${label.source}`;
        there.sources.replaceChildren(...this.createSourceIcons(m));
        current = m;
        const showPictures = (pictures: Array<Promise<string | undefined>>) => there.set(pictures.length, (i) => {
          const big = this.withScoreBadge(fill(this.createSuggestionPicture(pictures[i], m.name, '100%', 'auto')), m.score, '15px');
          big.style.paddingBottom = '10px';
          return big;
        });
        showPictures([picture]);
        void this.api?.performerPictures(m).then((urls) => {
          if (current !== m || urls.length === 0) return;
          showPictures([picture, ...urls.slice(0, 11).map((u) => Promise.resolve<string | undefined>(u))]);
        });
      },
      keys: (key) => {
        const target = ({ y: yes, n: no, m: maybe, arrowleft: there.prev, arrowright: there.next, ',': here.prev, '.': here.next } as Record<string, HTMLButtonElement>)[key];
        if (!target) return false;
        if (!target.disabled && target.style.display !== 'none') pressWithFeedback(target);
        return true;
      },
    };
  }



  private async addSuggestedPerformer(m: FaceMatch, details?: Promise<{ image_path?: string } | null>): Promise<void> {
    try {
      const performer = await resolveSuggestion(m);
      const info = await (details ?? this.api?.getPerformerDetails(performer.id));
      await this.selectPerformerForAdd(performer.id, performer.name, info?.image_path);
    } catch (error) {
      showToast(`Couldn't add ${m.name}: ${(error as Error).message}`);
    }
  }

  protected getCurrentPerformerIds(): string[] {
    return extractValidPerformerIds(this.getImageData().image.performers ?? []);
  }

  protected getFaceItem(): FaceItem | undefined {
    return { type: 'image', id: this.getImageData().image.id };
  }

  private displayPerformerSuggestions(results: SearchedPerformer[]): void {
    const list = this.addPerformerDialogSuggestions;
    if (!list) return;
    const onPost = new Set(this.getCurrentPerformerIds());
    const performers = results.filter((p) => !onPost.has(p.id)).slice(0, 3);
    if (performers.length === 0) {
      this.showPerformerSuggestionMessage('No performers found');
      return;
    }
    this.hideFaceComparison();
    list.innerHTML = '';
    this.showDropdown(list);
    for (const p of performers) {
      const name = p.disambiguation ? `${p.name} (${p.disambiguation})` : p.name;
      list.appendChild(this.createPerformerRow({
        name,
        source: (p.aliases ?? []).slice(0, 2).join(', '),
        picture: Promise.resolve(p.image_path),
        links: suggestionLinks({ id: p.id, name: p.name, score: 0, local: true, stash_ids: p.stash_ids }),
        onClick: () => { void this.selectPerformerForAdd(p.id, p.name, p.image_path); },
      }).row);
    }
  }

  private createPerformerRow(options: {
    name: string;
    source: string;
    picture: Promise<string | undefined>;
    links: Array<{ label: string; href: string }>;
    score?: number;
    onClick: () => void;
  }): { row: HTMLElement; item: HTMLButtonElement } {
    const item = this.createMenuSuggestionItem('', options.onClick);
    item.style.display = 'flex';
    item.style.alignItems = 'center';
    item.style.gap = '10px';
    item.style.flex = '1';
    item.style.minWidth = '0';
    const text = document.createElement('div');
    text.style.minWidth = '0';
    const name = document.createElement('div');
    name.textContent = options.name;
    name.style.fontWeight = '600';
    text.appendChild(name);
    if (options.source) {
      const source = document.createElement('div');
      source.textContent = options.source;
      source.style.fontSize = '12px';
      source.style.color = THEME.colors.textMuted;
      text.appendChild(source);
    }
    const thumb = this.createSuggestionPicture(options.picture, options.name, '44px', '44px');
    thumb.style.borderRadius = '50%';
    item.append(options.score === undefined ? thumb : this.withScoreBadge(thumb, options.score, '11px'), text);
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.appendChild(item);
    if (options.links.length) row.appendChild(this.createSuggestionLinks(options.links, options.name));
    return { row, item };
  }

  private selectPerformerForAdd(id: string, name: string, imagePath?: string): Promise<void> {
    this.selectedPerformerId = id;
    this.selectedPerformerName = name;
    this.selectedPerformerImagePath = imagePath;
    return this.commitAddPerformer();
  }

  private async commitAddPerformer(): Promise<void> {
    const performerId = this.selectedPerformerId;
    const performerName = this.selectedPerformerName;
    if (!performerId || !performerName || !this.api || this.isAddingPerformer) return;
    if (this.getCurrentPerformerIds().includes(performerId)) {
      showToast(`"${performerName}" is already on this post`);
      this.closeAddPerformerDialog();
      return;
    }
    this.isAddingPerformer = true;
    try {
      await this.doAddPerformerApiCall(performerId, performerName);
      showToast(`Added "${performerName}"`);
      this.closeAddPerformerDialog();
      this.refreshHeader();
    } catch {
      showToast('Failed to add performer. Please try again.');
    } finally {
      this.isAddingPerformer = false;
    }
  }

  protected async doAddPerformerApiCall(performerId: string, performerName: string): Promise<void> {
    const imageData = this.getImageData();
    const currentIds = extractValidPerformerIds(imageData.image.performers ?? []);
    await this.api!.updateImagePerformers(imageData.image.id, [...currentIds, performerId]);
    imageData.image.performers = [...(imageData.image.performers ?? []), { id: performerId, name: performerName, image_path: this.selectedPerformerImagePath }];
  }

  protected async removePerformerShared(
    performerId: string,
    performerName: string,
    options: {
      performers: Array<{ id: string }> | undefined;
      itemId: string;
      apiMethod: (id: string, performerIds: string[]) => Promise<void>;
      itemType: 'scene' | 'image';
      logPrefix: string;
    }
  ): Promise<boolean> {
    if (!this.api) {
      showToast('API not available.');
      return false;
    }

    const currentPerformerIds = extractValidPerformerIds(options.performers || []);

    if (!currentPerformerIds.includes(performerId)) {
      showToast(`Performer "${performerName}" is not on this ${options.itemType}.`);
      return false;
    }

    try {
      const nextPerformerIds = currentPerformerIds.filter((id) => id !== performerId);
      await options.apiMethod(options.itemId, nextPerformerIds);

      if (options.itemType === 'image') {
        (this.getImageData().image.performers as any[]) = (options.performers || []).filter((performer) => performer.id !== performerId);
      } else if (options.itemType === 'scene') {
        ((this.data as VideoPostData).marker.scene.performers as any[]) = (options.performers || []).filter((performer) => performer.id !== performerId);
      }

      showToast(`Performer "${performerName}" removed from ${options.itemType}`);
      this.refreshHeader();
      return true;
    } catch (error) {
      console.error(`${options.logPrefix}: Failed to remove performer from ${options.itemType}`, error);
      showToast('Failed to remove performer. Please try again.');
      return false;
    }
  }

  protected async removePerformerAction(performerId: string, performerName: string): Promise<boolean> {
    return this.removePerformerShared(performerId, performerName, {
      performers: this.getImageData().image.performers,
      itemId: this.getImageData().image.id,
      apiMethod: (id, performerIds) => this.api!.updateImagePerformers(id, performerIds),
      itemType: 'image',
      logPrefix: this.constructor.name
    });
  }

  protected getFavoriteTagSource(): Array<{ name: string }> | undefined {
    return this.getImageData().image.tags;
  }

  protected async updateLocalTagsAfterFavoriteToggle(newFavoriteState: boolean): Promise<void> {
    // Default implementation does nothing - VideoPost overrides this
  }

  protected createAddTagButton(title: string = 'Add tag'): HTMLElement {
    const addTagBtn = document.createElement('button');
    addTagBtn.className = 'icon-btn icon-btn--add-tag';
    addTagBtn.type = 'button';
    addTagBtn.setAttribute('aria-label', 'Add tag');
    addTagBtn.title = title;
    this.applyIconButtonStyles(addTagBtn);
    addTagBtn.style.padding = '0';
    setIcon(addTagBtn, ADD_TAG_SVG);

    const clickHandler = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      this.openAddTagDialog();
    };

    addTagBtn.addEventListener('click', clickHandler);
    this.addTagButton = addTagBtn;
    return addTagBtn;
  }

  protected getAutoAdvancePlayer(): import('./types.js').IVideoPlayer | undefined {
    return undefined;
  }

  protected attachReelAutoAdvance(): void {
    if (!this.reelAutoScroll) return;
    const player = this.getAutoAdvancePlayer();
    if (!player) return;
    this.autoAdvanceFired = false;
    if (this.reelAutoScrollMode === 'interval') {
      this.trackPlayedTime(player);
    }
    player.onLoop(() => {
      if (this.autoAdvanceFired || this.hasOpenDialog()) return;
      if (this.reelAutoScrollMode === 'interval' && this.autoAdvancePlayedMs < this.reelAutoScrollIntervalMs) return;
      this.autoAdvanceFired = this.scrollToNextPost();
    });
  }

  private trackPlayedTime(player: import('./types.js').IVideoPlayer): void {
    this.autoAdvanceTimeCleanup?.();
    this.autoAdvancePlayedMs = 0;
    let video: HTMLVideoElement;
    try {
      video = player.getVideoElement();
    } catch {
      return;
    }
    let lastTime = video.currentTime;
    const onTimeUpdate = () => {
      const delta = video.currentTime - lastTime;
      lastTime = video.currentTime;
      if (delta > 0 && delta < 1) this.autoAdvancePlayedMs += delta * 1000;
    };
    const onSeeked = () => { lastTime = video.currentTime; };
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('seeked', onSeeked);
    const observer = new IntersectionObserver((entries) => {
      if (entries[0] && !entries[0].isIntersecting) {
        this.autoAdvancePlayedMs = 0;
        this.autoAdvanceFired = false;
      }
    }, { threshold: 0 });
    observer.observe(this.container);
    this.autoAdvanceTimeCleanup = () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('seeked', onSeeked);
      observer.disconnect();
      this.autoAdvanceTimeCleanup = undefined;
    };
  }

  public setReelAutoScroll(enabled: boolean, mode?: ReelAutoScrollMode, intervalSec?: number): void {
    this.reelAutoScroll = enabled;
    if (mode !== undefined) this.reelAutoScrollMode = mode;
    if (intervalSec !== undefined) this.reelAutoScrollIntervalMs = normalizeReelInterval(intervalSec) * 1000;
    this.detachReelAutoAdvance();
    if (enabled) this.reattachAutoAdvance();
  }

  protected reattachAutoAdvance(): void {
    this.attachReelAutoAdvance();
  }

  protected detachReelAutoAdvance(): void {
    this.getAutoAdvancePlayer()?.offLoop();
    this.autoAdvanceTimeCleanup?.();
    this.autoAdvancePlayedMs = 0;
    this.autoAdvanceFired = false;
    this.autoAdvanceAttached = false;
    if (this.autoAdvanceDwellTimerId !== undefined) {
      clearTimeout(this.autoAdvanceDwellTimerId);
      this.autoAdvanceDwellTimerId = undefined;
    }
    if (this.autoAdvanceDwellObserver) {
      this.autoAdvanceDwellObserver.disconnect();
      this.autoAdvanceDwellObserver = undefined;
    }
  }

  protected attachReelAutoAdvanceTimer(): void {
    if (this.autoAdvanceAttached || !this.reelAutoScroll) return;
    const dwellMs = this.reelAutoScrollMode === 'interval' ? this.reelAutoScrollIntervalMs : LOOP_MODE_IMAGE_DWELL_MS;
    this.autoAdvanceAttached = true;
    this.autoAdvanceDwellObserver = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
        if (this.autoAdvanceDwellTimerId === undefined && !this.autoAdvanceFired) {
          const fire = () => {
            if (this.autoAdvanceFired) return;
            if (this.hasOpenDialog() || !this.scrollToNextPost()) {
              this.autoAdvanceDwellTimerId = setTimeout(fire, 1000);
              return;
            }
            this.detachReelAutoAdvance();
          };
          this.autoAdvanceDwellTimerId = setTimeout(fire, dwellMs);
        }
      } else if (this.autoAdvanceDwellTimerId !== undefined) {
        clearTimeout(this.autoAdvanceDwellTimerId);
        this.autoAdvanceDwellTimerId = undefined;
      }
    }, { threshold: [0, 0.6, 1] });
    this.autoAdvanceDwellObserver.observe(this.container);
  }

  private watchWhileVisible(): void {
    if (this.autoObserver) return;
    this.autoObserver = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      const screen = entry?.rootBounds?.height ?? window.innerHeight;
      const visible = !!entry && (entry.intersectionRatio >= 0.6 || entry.intersectionRect.height >= screen * 0.6);
      if (visible && !this.autoTimer) {
        void this.checkTagSuggestions();
        this.scheduleFirstAutoCheck(0);
        this.autoTimer = setInterval(() => {
          void this.autoCheck();
          void this.checkTagSuggestions();
        }, 2500);
      } else if (!visible) {
        this.stopAutoWatch();
      }
    }, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] });
    this.autoObserver.observe(this.container);
  }

  private scheduleFirstAutoCheck(playedMs: number): void {
    const step = 100;
    this.autoFirstCheck = setTimeout(() => {
      const player = this.getAutoAdvancePlayer();
      const played = !player || player.isPlaying() ? playedMs + step : playedMs;
      if (played >= 500) {
        this.autoFirstCheck = undefined;
        void this.autoCheck();
      } else {
        this.scheduleFirstAutoCheck(played);
      }
    }, step);
  }

  private stopAutoWatch(): void {
    if (this.autoTimer) clearInterval(this.autoTimer);
    if (this.autoFirstCheck) clearTimeout(this.autoFirstCheck);
    this.autoTimer = undefined;
    this.autoFirstCheck = undefined;
    this.autoCheckedImage = false;
  }

  private async autoCheck(): Promise<void> {
    const player = this.getAutoAdvancePlayer();
    if (!aiAutoSuggestionsActive() || this.hasOpenDialog() || (player ? !player.isPlaying() : this.autoCheckedImage)) return;
    if (!player) this.autoCheckedImage = true;
    if (Date.now() < this.autoQuietUntil) return;
    const found = await autoSuggest(this.container, [...this.getCurrentPerformerIds(), ...this.rejectedFaces], this.getFaceItem());
    if (!found) return;
    if (found.matches.length === 0) {
      this.autoQuietUntil = Date.now() + 10_000;
      return;
    }
    if (!this.autoTimer || this.hasOpenDialog() || !this.addPerformerChip?.isConnected) return;
    this.autoOpened = true;
    if (player?.isPlaying()) {
      player.pauseManually();
      this.autoPaused = true;
    }
    this.openAddPerformerDialog(this.addPerformerChip, found);
  }

  private hasOpenDialog(): boolean {
    return this.isAddPerformerDialogOpen || this.container.querySelector('[role="dialog"][aria-hidden="false"]') !== null;
  }

  private scrollToNextPost(): boolean {
    return this.onReelAdvance?.() ?? false;
  }

  protected createHeartButton(): HTMLElement {
    const heartBtn = document.createElement('button');
    heartBtn.className = 'icon-btn icon-btn--heart';
    heartBtn.type = 'button';
    heartBtn.setAttribute('aria-label', 'Toggle favorite');
    heartBtn.title = 'Add to favorites';
    this.applyIconButtonStyles(heartBtn);
    heartBtn.style.padding = '0';
    heartBtn.style.flexShrink = '0';

    this.updateHeartButton(heartBtn);

    const clickHandler = async (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      
      if (this.isTogglingFavorite) {
        return;
      }

      this.isTogglingFavorite = true;
      heartBtn.disabled = true;
      heartBtn.style.opacity = '0.5';

      try {
        const newFavoriteState = await this.toggleFavoriteAction();
        this.isFavorite = newFavoriteState;
        await this.updateLocalTagsAfterFavoriteToggle(newFavoriteState);
        this.updateHeartButton(heartBtn);
      } catch (error) {
        console.error('Failed to toggle favorite', error);
        showToast('Failed to update favorite. Please try again.');
        this.updateHeartButton(heartBtn);
      } finally {
        this.isTogglingFavorite = false;
        heartBtn.disabled = false;
        heartBtn.style.opacity = '1';
      }
    };

    heartBtn.addEventListener('click', clickHandler);
    this.heartButton = heartBtn;
    return heartBtn;
  }

  protected updateHeartButton(button?: HTMLElement): void {
    const btn = button || this.heartButton;
    if (!btn) return;

    const inactiveColor = THEME.colors.textPrimary;
    
    if (this.isFavorite) {
      setIcon(btn, HEART_SVG_FILLED);
      btn.style.color = THEME.colors.accentPrimary;
      btn.title = 'Remove from favorites';
    } else {
      setIcon(btn, HEART_SVG_OUTLINE);
      btn.style.color = inactiveColor;
      btn.title = 'Add to favorites';
    }

  }

  protected async toggleFavorite(): Promise<void> {
    if (!this.api) {
      console.error('BasePost: No API available for toggleFavorite');
      return;
    }
    const result = await toggleImageFavorite(
      this.getImageData().image.id,
      this.getImageData().image.tags,
      this.api,
      this.isFavorite,
      FAVORITE_TAG_NAME,
    );
    this.getImageData().image.tags = result.newTags as Image['tags'];
    this.isFavorite = result.newIsFavorite;
  }

  protected createOCountButton(): HTMLElement {
    const oCountBtn = document.createElement('button');
    oCountBtn.className = 'icon-btn icon-btn--ocount';
    oCountBtn.type = 'button';
    oCountBtn.setAttribute('aria-label', 'Increment o count');
    oCountBtn.title = 'Increment o-count';
    this.applyIconButtonStyles(oCountBtn);
    oCountBtn.style.padding = '0';
    oCountBtn.style.flexShrink = '1';
    oCountBtn.style.flexDirection = 'column';
    oCountBtn.style.alignItems = 'center';
    oCountBtn.style.gap = '1px';

    this.oCountButton = oCountBtn;
    this.updateOCountButton();

    const clickHandler = async (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      
      if (!this.api) return;

      oCountBtn.disabled = true;
      oCountBtn.style.opacity = '0.5';

      try {
        await this.incrementOCountAction();
        this.updateOCountButton();
        showToast('O-count logged');
      } catch (error) {
        console.error('Failed to increment o count', error);
        showToast('Failed to update o-count. Please try again.');
      } finally {
        oCountBtn.disabled = false;
        oCountBtn.style.opacity = '1';
      }
    };

    oCountBtn.addEventListener('click', clickHandler);
    return oCountBtn;
  }

  protected updateOCountButton(): void {
    if (!this.oCountButton) return;

    const label = this.oCount > 0 ? formatViewCount(this.oCount) : '0';
    this.oCountButton.innerHTML = `${OCOUNT_SVG}<span style="font-size:10px;line-height:1;font-family:${THEME.typography.fontFamily};font-weight:500;letter-spacing:0.03em;color:${THEME.colors.textMuted};pointer-events:none">${label}</span>`;
  }

  protected checkFavoriteStatus(): void {
    const tags = this.getFavoriteTagSource();
    this.isFavorite = tags?.some((tag) => tag.name === FAVORITE_TAG_NAME) ?? false;
    
    if (this.heartButton) {
      this.updateHeartButton(this.heartButton);
    }
  }
}
