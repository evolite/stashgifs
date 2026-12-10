import { FeedSettings, Tag } from './types.js';
import { createAiStatusLine } from './utils/aiSuggestions.js';
import { createAiSearchStatusLine } from './utils/aiSearch.js';
import * as version from './version.js';
import { THEME, THEME_DEFAULTS, normalizeHexColor, normalizeReelInterval } from './utils.js';
import { THEME_PRESETS, findPresetByColors, findThemePreset, resolveThemePresetId } from './theme.js';
import type { ThemePreset } from './theme.js';
import { getShortFormMaxDuration } from './content/sceneDuration.js';
import { SIMILAR_SVG } from './icons.js';

const FIELD_WIDTH = '160px';
const NUMBER_WIDTH = '80px';

export class SettingsPage {
  private static lastSectionIndex = 0;
  private themeBasePreset?: string;
  private readonly container: HTMLElement;
  private readonly settings: FeedSettings;
  private readonly findGalleries?: (signal?: AbortSignal) => Promise<Array<{ id: string; title?: string; folder?: { path?: string } }>>;
  private readonly onSave?: (settings: Partial<FeedSettings>) => void;
  private readonly onClose?: () => void;
  private shortFormTags: Tag[];
  private modal!: HTMLElement;
  private pageStack: Array<() => void> = [];
  private summaryRefreshers: Array<() => void> = [];

  constructor(
    container: HTMLElement,
    settings: FeedSettings,
    findGalleries?: (signal?: AbortSignal) => Promise<Array<{ id: string; title?: string; folder?: { path?: string } }>>,
    onSave?: (settings: Partial<FeedSettings>) => void,
    onClose?: () => void,
    private readonly findShortFormTags?: (query: string, signal: AbortSignal) => Promise<Tag[]>
  ) {
    this.container = container;
    this.settings = settings;
    this.findGalleries = findGalleries;
    this.onSave = onSave;
    this.onClose = onClose;
    this.shortFormTags = settings.shortFormTags ?? [];
    this.render();
  }

  static mount(...args: ConstructorParameters<typeof SettingsPage>): SettingsPage {
    return new SettingsPage(...args);
  }

  private attachTooltip(trigger: HTMLElement, tooltipText: string): void {
    const tooltip = document.createElement('div');
    tooltip.textContent = tooltipText;
    tooltip.style.position = 'fixed';
    tooltip.style.padding = '8px 12px';
    tooltip.style.backgroundColor = THEME.colors.overlay;
    tooltip.style.color = THEME.colors.textPrimary;
    tooltip.style.fontSize = THEME.typography.sizeMeta;
    tooltip.style.fontFamily = THEME.typography.fontFamily;
    tooltip.style.borderRadius = THEME.radius.button;
    tooltip.style.whiteSpace = 'pre-wrap';
    tooltip.style.maxWidth = '300px';
    tooltip.style.width = 'max-content';
    tooltip.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.4)';
    tooltip.style.pointerEvents = 'none';
    tooltip.style.opacity = '0';
    tooltip.style.transition = 'opacity 0.2s';
    tooltip.style.zIndex = '10001';
    tooltip.style.lineHeight = '1.5';
    this.container.appendChild(tooltip);

    const updatePosition = () => {
      const rect = trigger.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const containerRect = this.container.getBoundingClientRect();
      let left = rect.left + rect.width / 2 - tooltipRect.width / 2;
      let top = rect.top - tooltipRect.height - 8;
      if (left < containerRect.left + 10) left = containerRect.left + 10;
      if (left + tooltipRect.width > containerRect.right - 10) left = containerRect.right - tooltipRect.width - 10;
      if (top < containerRect.top + 10) top = rect.bottom + 8;
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${top}px`;
    };

    trigger.addEventListener('mouseenter', () => { updatePosition(); tooltip.style.opacity = '1'; });
    trigger.addEventListener('mouseleave', () => { tooltip.style.opacity = '0'; });
  }

  private createToggleSwitch(checked: boolean, onChange?: (checked: boolean) => void): { container: HTMLElement; input: HTMLInputElement } {
    const container = document.createElement('label');
    container.style.position = 'relative';
    container.style.display = 'inline-block';
    container.style.width = '50px';
    container.style.height = '44px';
    container.style.flexShrink = '0';
    container.style.cursor = 'pointer';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.style.opacity = '0';
    input.style.width = '0';
    input.style.height = '0';
    input.style.position = 'absolute';

    const slider = document.createElement('span');
    slider.style.position = 'absolute';
    slider.style.top = '8px';
    slider.style.left = '0';
    slider.style.right = '0';
    slider.style.bottom = '8px';
    slider.style.backgroundColor = checked ? THEME.colors.accentPrimary : THEME.colors.border;
    slider.style.transition = 'background-color 0.3s ease';
    slider.style.borderRadius = '28px';
    slider.style.cursor = 'pointer';

    const thumb = document.createElement('span');
    thumb.style.position = 'absolute';
    thumb.style.height = '22px';
    thumb.style.width = '22px';
    thumb.style.left = checked ? '26px' : '3px';
    thumb.style.top = '3px';
    thumb.style.backgroundColor = THEME.colors.textPrimary;
    thumb.style.borderRadius = '50%';
    thumb.style.transition = 'left 0.3s ease, box-shadow 0.3s ease';
    thumb.style.boxShadow = '0 2px 4px rgba(0, 0, 0, 0.2)';
    thumb.style.cursor = 'pointer';

    const updateVisualState = () => {
      const isChecked = input.checked;
      slider.style.backgroundColor = isChecked ? THEME.colors.accentPrimary : THEME.colors.border;
      thumb.style.left = isChecked ? '26px' : '3px';
    };

    container.addEventListener('mouseenter', () => {
      if (!input.checked) {
        slider.style.backgroundColor = THEME.colors.surfaceHover;
      }
    });
    container.addEventListener('mouseleave', () => {
      updateVisualState();
    });

    input.addEventListener('change', () => {
      updateVisualState();
      if (onChange) {
        onChange(input.checked);
      }
    });

    const observer = new MutationObserver(() => {
      updateVisualState();
    });
    observer.observe(input, { attributes: true, attributeFilter: ['checked'] });

    container.appendChild(input);
    container.appendChild(slider);
    slider.appendChild(thumb);

    return { container, input };
  }

  private render(): void {
    this.container.innerHTML = '';
    this.container.style.position = 'fixed';
    this.container.style.top = '0';
    this.container.style.left = '0';
    this.container.style.width = '100%';
    this.container.style.height = '100%';
    this.container.style.backgroundColor = THEME.colors.overlay;
    this.container.style.zIndex = '10000';
    this.container.style.display = 'flex';
    this.container.style.alignItems = 'center';
    this.container.style.justifyContent = 'center';
    this.container.style.padding = '20px';
    this.container.style.boxSizing = 'border-box';
    this.container.style.fontFamily = THEME.typography.fontFamily;
    this.container.classList.add('sg-settings-overlay');
    this.pageStack = [];
    this.summaryRefreshers = [];

    const colors = THEME.colors;
    const type = THEME.typography;
    const responsiveStyle = document.createElement('style');
    responsiveStyle.textContent = `
      .sg-unrated-toggle > input:focus-visible + span {
        outline: 2px solid ${colors.accentPrimary};
        outline-offset: 3px;
      }
      .sg-settings-body { flex: 1 1 auto; min-height: 0; display: flex; gap: 28px; }
      .sg-settings-nav { flex: 0 0 190px; display: flex; flex-direction: column; gap: 12px; min-height: 0; }
      .sg-settings-nav-list { display: flex; flex-direction: column; gap: 2px; overflow-y: auto; }
      .sg-settings-nav-item { position: relative; display: flex; align-items: center; gap: 8px; flex-shrink: 0; min-height: 40px; padding: 0 12px; border: none; border-radius: ${THEME.radius.button}; background: transparent; color: ${colors.textSecondary}; font-family: inherit; font-size: ${type.sizeBody}; text-align: left; white-space: nowrap; cursor: pointer; transition: background 0.15s ease, color 0.15s ease; }
      .sg-settings-nav-item:hover { background: ${colors.surfaceHover}; color: ${colors.textPrimary}; }
      .sg-settings-nav-item[aria-current="page"] { background: ${colors.surface}; color: ${colors.textPrimary}; font-weight: ${type.weightBodyStrong}; }
      .sg-settings-nav-item[aria-current="page"]::before { content: ''; position: absolute; left: 0; top: 10px; bottom: 10px; width: 3px; border-radius: 2px; background: ${colors.accentPrimary}; }
      .sg-settings-nav-item .sg-ai-badge { width: 22px; height: 22px; margin-left: -4px; }
      .sg-settings-nav-item .sg-ai-badge::before, .sg-settings-nav-item .sg-ai-badge::after { inset: 3px; }
      .sg-settings-nav-item .sg-ai-badge svg { width: 18px; height: 18px; }
      .sg-settings-content { flex: 1 1 auto; min-width: 0; overflow-y: auto; padding-right: 4px; }
      .sg-settings-pane { padding-bottom: 24px; }
      .sg-settings-pane-title { display: flex; align-items: center; gap: 8px; margin: 0 0 4px; color: ${colors.textPrimary}; font-size: ${type.sizeTitle}; font-weight: ${type.weightTitle}; }
      .sg-settings-group { padding: 4px 0 8px; border-top: 1px solid ${colors.border}; }
      .sg-settings-pane-title + .sg-settings-group { border-top: none; }
      .sg-settings-group-title { margin: 16px 0 2px; color: ${colors.textMuted}; font-size: ${type.sizeMeta}; font-weight: ${type.weightBodyStrong}; letter-spacing: 0.06em; text-transform: uppercase; }
      .sg-settings-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 52px; padding: 4px 0; }
      .sg-settings-label { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .sg-settings-label-name { color: ${colors.textPrimary}; font-size: ${type.sizeBody}; }
      .sg-settings-label-hint { color: ${colors.textMuted}; font-size: ${type.sizeMeta}; line-height: 1.35; }
      .sg-settings-more { margin-left: 6px; color: ${colors.textMuted}; cursor: help; }
      .sg-settings-empty { padding: 32px 0; color: ${colors.textMuted}; font-size: ${type.sizeBody}; text-align: center; }
      .sg-search-miss { display: none !important; }
      @media (max-width: 600px) {
        .sg-settings-overlay { padding: 0 !important; }
        .sg-settings-modal { max-width: none !important; height: 100% !important; max-height: none !important; border-radius: 0 !important; box-shadow: none !important; }
        .sg-settings-body { flex-direction: column; gap: 12px; }
        .sg-settings-nav { flex: 0 0 auto; gap: 10px; }
        .sg-settings-nav-list { flex-direction: row; gap: 6px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
        .sg-settings-nav-item { min-height: 36px; border-radius: 18px; background: ${colors.surface}; }
        .sg-settings-nav-item[aria-current="page"] { background: ${colors.accentWeak}; box-shadow: inset 0 0 0 1px ${colors.accentPrimary}; }
        .sg-settings-nav-item[aria-current="page"]::before { display: none; }
      }
      @media (max-width: 400px) {
        .sg-settings-modal div:has(> .sg-field-wide) { flex-wrap: wrap !important; row-gap: 6px; }
        .sg-field-wide { width: 100% !important; }
      }`;
    this.container.appendChild(responsiveStyle);

    const modal = document.createElement('div');
    this.modal = modal;
    modal.classList.add('sg-settings-modal');
    modal.style.cssText = `position: relative; display: flex; flex-direction: column; width: 100%; max-width: 880px; height: 90vh; max-height: 90vh; overflow: hidden; box-sizing: border-box; padding: ${THEME.spacing.cardPadding}; border-radius: ${THEME.radius.card}; background: ${colors.backgroundSecondary}; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);`;

    const header = document.createElement('div');
    header.style.cssText = 'display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;';
    const title = document.createElement('h2');
    title.textContent = 'Settings';
    title.style.cssText = `margin: 0; color: ${colors.textPrimary}; font-size: ${type.sizeTitle}; font-weight: ${type.weightTitle};`;
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = '✕';
    closeButton.setAttribute('aria-label', 'Close settings');
    closeButton.style.cssText = `display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; padding: 0; border: none; background: transparent; color: ${colors.textSecondary}; font-size: ${THEME.icon.sizeLarge}; cursor: pointer;`;
    closeButton.addEventListener('click', () => this.close());
    header.append(title, closeButton);

    const body = document.createElement('div');
    body.className = 'sg-settings-body';
    const nav = document.createElement('nav');
    nav.className = 'sg-settings-nav';
    nav.setAttribute('aria-label', 'Settings sections');
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.placeholder = 'Search settings';
    searchInput.setAttribute('aria-label', 'Search settings');
    this.applyFieldStyle(searchInput, '100%');
    const navList = document.createElement('div');
    navList.className = 'sg-settings-nav-list';
    nav.append(searchInput, navList);
    const content = document.createElement('div');
    content.className = 'sg-settings-content';
    const emptyResult = document.createElement('div');
    emptyResult.className = 'sg-settings-empty';
    emptyResult.hidden = true;
    body.append(nav, content);
    modal.append(header, body);

    type Group = { el: HTMLElement; rows: Array<{ el: HTMLElement; text: string }> };
    type Section = { pane: HTMLElement; nav: HTMLButtonElement; groups: Group[] };
    const sections: Section[] = [];
    let activeSection: Section | undefined;

    const aiBadge = (): HTMLElement => {
      const badge = document.createElement('span');
      badge.className = 'sg-ai-badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.innerHTML = SIMILAR_SVG;
      return badge;
    };

    const showSection = (section: Section) => {
      activeSection = section;
      SettingsPage.lastSectionIndex = sections.indexOf(section);
      for (const other of sections) {
        other.pane.style.display = other === section ? '' : 'none';
        if (other === section) other.nav.setAttribute('aria-current', 'page');
        else other.nav.removeAttribute('aria-current');
      }
      content.scrollTop = 0;
    };

    const applySearch = () => {
      const query = searchInput.value.trim().toLowerCase();
      if (!query) {
        emptyResult.hidden = true;
        for (const section of sections) {
          for (const group of section.groups) {
            group.el.classList.remove('sg-search-miss');
            for (const row of group.rows) row.el.classList.remove('sg-search-miss');
          }
        }
        if (activeSection) showSection(activeSection);
        return;
      }
      let anyMatch = false;
      for (const section of sections) {
        let sectionMatch = false;
        for (const group of section.groups) {
          let groupMatch = false;
          for (const row of group.rows) {
            const match = row.text.includes(query);
            row.el.classList.toggle('sg-search-miss', !match);
            groupMatch ||= match;
          }
          group.el.classList.toggle('sg-search-miss', !groupMatch);
          sectionMatch ||= groupMatch;
        }
        section.pane.style.display = sectionMatch ? '' : 'none';
        section.nav.removeAttribute('aria-current');
        anyMatch ||= sectionMatch;
      }
      emptyResult.textContent = `No settings match “${searchInput.value.trim()}”`;
      emptyResult.hidden = anyMatch;
      content.scrollTop = 0;
    };
    searchInput.addEventListener('input', applySearch);

    const addSection = (label: string, withAiBadge = false): Section => {
      const navItem = document.createElement('button');
      navItem.type = 'button';
      navItem.className = 'sg-settings-nav-item';
      if (withAiBadge) navItem.appendChild(aiBadge());
      navItem.append(label);
      navList.appendChild(navItem);
      const pane = document.createElement('section');
      pane.className = 'sg-settings-pane';
      const heading = document.createElement('h3');
      heading.className = 'sg-settings-pane-title';
      if (withAiBadge) heading.appendChild(aiBadge());
      heading.append(label);
      pane.appendChild(heading);
      content.appendChild(pane);
      const section: Section = { pane, nav: navItem, groups: [] };
      sections.push(section);
      navItem.addEventListener('click', () => {
        if (searchInput.value) {
          searchInput.value = '';
          applySearch();
        }
        showSection(section);
      });
      return section;
    };

    const addGroup = (section: Section, groupTitle?: string): Group => {
      const el = document.createElement('div');
      el.className = 'sg-settings-group';
      if (groupTitle) {
        const heading = document.createElement('div');
        heading.className = 'sg-settings-group-title';
        heading.textContent = groupTitle;
        el.appendChild(heading);
      }
      section.pane.appendChild(el);
      const group: Group = { el, rows: [] };
      section.groups.push(group);
      return group;
    };

    const addRow = (group: Group, label: string, hint: string, control: HTMLElement, more?: string): HTMLElement => {
      const block = document.createElement('div');
      const row = document.createElement('div');
      row.className = 'sg-settings-row';
      const text = document.createElement('div');
      text.className = 'sg-settings-label';
      const name = document.createElement('span');
      name.className = 'sg-settings-label-name';
      name.textContent = label;
      if (more) {
        const info = document.createElement('span');
        info.className = 'sg-settings-more';
        info.textContent = 'ⓘ';
        info.setAttribute('aria-label', more);
        this.attachTooltip(info, more);
        name.appendChild(info);
      }
      text.appendChild(name);
      if (hint) {
        const hintEl = document.createElement('span');
        hintEl.className = 'sg-settings-label-hint';
        hintEl.textContent = hint;
        text.appendChild(hintEl);
      }
      const field = control.matches('input, select') ? control : control.querySelector('input, select');
      if (field && !field.hasAttribute('aria-label')) field.setAttribute('aria-label', label);
      row.append(text, control);
      block.appendChild(row);
      group.el.appendChild(block);
      group.rows.push({ el: block, text: `${label} ${hint} ${more ?? ''}`.toLowerCase() });
      return block;
    };

    const addToggle = (group: Group, label: string, hint: string, checked: boolean, refKey: string, more?: string) => {
      const { container, input } = this.createToggleSwitch(checked, () => this.saveSettings());
      (this as any)[refKey] = input;
      return { block: addRow(group, label, hint, container, more), input };
    };

    const saveSoon = (field: HTMLInputElement) => {
      let timer: ReturnType<typeof setTimeout>;
      field.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => this.saveSettings(), 500);
      });
    };

    const numberInput = (value: number, min: number, max: number, refKey: string): HTMLInputElement => {
      const input = document.createElement('input');
      input.type = 'number';
      input.value = String(value);
      input.min = String(min);
      input.max = String(max);
      this.applyFieldStyle(input, NUMBER_WIDTH);
      saveSoon(input);
      (this as any)[refKey] = input;
      return input;
    };

    const addNumber = (group: Group, label: string, hint: string, value: number, range: [number, number], refKey: string, more?: string): HTMLElement =>
      addRow(group, label, hint, numberInput(value, range[0], range[1], refKey), more);

    const selectInput = (options: ReadonlyArray<readonly [string, string]>, current: string, refKey: string): HTMLSelectElement => {
      const select = document.createElement('select');
      this.applyFieldStyle(select, FIELD_WIDTH);
      for (const [value, label] of options) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        option.selected = value === current;
        select.appendChild(option);
      }
      (this as any)[refKey] = select;
      return select;
    };

    const showWhen = (blocks: HTMLElement[], ...inputs: HTMLInputElement[]) => {
      const sync = () => {
        const on = inputs.every((input) => input.checked);
        for (const block of blocks) block.style.display = on ? '' : 'none';
      };
      for (const input of inputs) input.addEventListener('change', sync);
      sync();
    };

    const buildInfoLabel = (labelText: string, tooltipText: string): HTMLElement => {
      const label = document.createElement('span');
      label.textContent = labelText;
      label.style.cssText = `color: ${colors.textSecondary}; font-size: ${type.sizeBody}; cursor: help;`;
      this.attachTooltip(label, tooltipText);
      return label;
    };

    const subRowStyle = 'padding: 4px 0; display: flex; justify-content: space-between; align-items: center; gap: 12px;';
    const isMobile = window.matchMedia('(max-width: 600px)').matches;
    const buildOptionsGroup = (groupTitle: string, open: boolean, summarize: () => string, ...children: HTMLElement[]) => {
      const label = document.createElement('span');
      const refresh = () => {
        const summary = summarize();
        label.textContent = summary ? `Options · ${summary}` : 'Options';
      };
      this.summaryRefreshers.push(refresh);
      refresh();
      if (isMobile) {
        const page = this.createPage(groupTitle);
        page.body.append(...children);
        const button = this.buildDrillButton(label, page.open);
        button.style.marginBottom = '8px';
        return button;
      }
      const details = document.createElement('details');
      details.open = open;
      details.style.cssText = `margin: -6px 0 8px; padding: 0 0 4px 12px; border-left: 2px solid ${colors.border};`;
      const summary = document.createElement('summary');
      summary.style.cssText = `min-height: 32px; box-sizing: border-box; padding: 7px 0; cursor: pointer; color: ${colors.textSecondary}; font-size: ${type.sizeMeta};`;
      summary.appendChild(label);
      details.append(summary, ...children);
      return details;
    };
    const plural = (n: number, one: string, many = one + 's') => {
      if (n === 0) return '';
      return `${n} ${n === 1 ? one : many}`;
    };
    const summaryOf = (...parts: Array<string | false>) => parts.filter(Boolean).join(' · ');
    const buildContentOptionToggle = (label: string, help: string, checked: boolean) => {
      const row = document.createElement('div');
      row.style.cssText = subRowStyle;
      const toggle = this.createToggleSwitch(checked, () => this.saveSettings());
      toggle.input.setAttribute('aria-label', label);
      row.append(buildInfoLabel(label, help), toggle.container);
      return { row, input: toggle.input };
    };

    const ai = addSection('AI', true);
    const aiFaces = addGroup(ai, 'Performers');
    const aiSuggest = addToggle(aiFaces, 'Suggest performers', 'Suggests who is in the frame when you add a performer.',
      this.settings.aiPerformerSuggestions === true, 'aiPerformerSuggestionsToggle',
      'Needs the StashNet plugin and its Immich machine-learning container.');
    const aiStatus = createAiStatusLine(() => aiSuggest.input.checked);
    aiStatus.element.style.margin = '0 0 10px';
    aiSuggest.block.appendChild(aiStatus.element);
    aiSuggest.input.addEventListener('change', aiStatus.refresh);
    aiStatus.refresh();
    const aiAuto = addToggle(aiFaces, 'Find faces automatically', 'Pauses and suggests when someone new is recognised.',
      this.settings.aiAutoSuggestions === true, 'aiAutoSuggestionsToggle',
      "While a post plays, check who's in it every few seconds; when someone new is recognised, pause and show the suggestions.");
    const aiThreshold = addNumber(aiFaces, 'Pop up from (%)', 'How sure a match must be. Lower finds more, but is wrong more often.',
      this.settings.aiAutoThreshold ?? 40, [25, 95], 'aiThresholdInput');
    showWhen([aiAuto.block], aiSuggest.input);
    showWhen([aiThreshold], aiSuggest.input, aiAuto.input);
    const aiSearchGroup = addGroup(ai, 'Search');
    const aiSearch = addToggle(aiSearchGroup, 'Visual search', 'Search by what is in the picture, and show More like this on posts.',
      this.settings.aiSearch === true, 'aiSearchToggle',
      'Search by what is in the picture ("red dress on a beach") from the search bar. Needs StashNet and its search index.');
    const aiSearchStatus = createAiSearchStatusLine(() => aiSearch.input.checked);
    aiSearchStatus.element.style.margin = '0 0 10px';
    aiSearch.block.appendChild(aiSearchStatus.element);
    aiSearch.input.addEventListener('change', aiSearchStatus.refresh);
    aiSearchStatus.refresh();

    const feed = addSection('Feed');
    const contentGroup = addGroup(feed, 'Content');
    const markers = addToggle(contentGroup, 'Markers', 'Scene marker clips.', this.settings.includeMarkersInFeed !== false, 'includeMarkersToggle');
    const markerPlayback = buildContentOptionToggle(
      'Play from marker to end',
      'Play the scene from the marker timestamp until the scene ends, even when HD Video is off.',
      this.settings.playMarkersToEnd === true,
    );
    (this as any).playMarkersToEndToggle = markerPlayback.input;
    markers.block.appendChild(buildOptionsGroup('Marker options', this.settings.playMarkersToEnd === true,
      () => summaryOf(markerPlayback.input.checked && 'play to end'),
      markerPlayback.row));

    const shorts = addToggle(contentGroup, 'Shorts', 'Short videos, played in full.', this.settings.includeShortForm !== false, 'shortFormIncludeToggle');
    const durationCutoff = document.createElement('div');
    durationCutoff.style.cssText = `margin: 0 0 8px; padding-bottom: 8px; border-bottom: 1px solid ${colors.border};`;
    const durationCutoffRow = document.createElement('div');
    durationCutoffRow.style.cssText = subRowStyle;
    const maxDurationLabel = document.createElement('label');
    maxDurationLabel.htmlFor = 'stashgifs-video-length-cutoff';
    maxDurationLabel.textContent = 'Video length cutoff (seconds)';
    maxDurationLabel.style.cssText = `color: ${colors.textPrimary}; font-size: ${type.sizeBody};`;
    const maxDurationInput = document.createElement('input');
    maxDurationInput.id = maxDurationLabel.htmlFor;
    maxDurationInput.type = 'number';
    maxDurationInput.value = String(getShortFormMaxDuration(this.settings.shortFormMaxDuration));
    maxDurationInput.min = '1';
    maxDurationInput.max = '600';
    this.applyFieldStyle(maxDurationInput, NUMBER_WIDTH);
    maxDurationInput.style.flexShrink = '0';
    const durationCutoffHelp = document.createElement('div');
    durationCutoffHelp.id = 'stashgifs-video-length-cutoff-help';
    durationCutoffHelp.textContent = 'Shorts are below this length. Random and Scene Previews use scenes at or above it.';
    durationCutoffHelp.style.cssText = `margin-top: 4px; color: ${colors.textMuted}; font-size: ${type.sizeMeta};`;
    maxDurationInput.setAttribute('aria-describedby', durationCutoffHelp.id);
    saveSoon(maxDurationInput);
    maxDurationInput.addEventListener('change', () => this.saveSettings());
    durationCutoffRow.append(maxDurationLabel, maxDurationInput);
    durationCutoff.append(durationCutoffRow, durationCutoffHelp);
    (this as any).maxDurationInput = maxDurationInput;

    const shortFormScope = document.createElement('div');
    shortFormScope.style.cssText = 'display: grid; gap: 8px; padding: 4px 0;';
    const scopeHelp = document.createElement('span');
    scopeHelp.textContent = 'If you set a folder or pick tags, shorts must match the folder or at least one selected tag.';
    scopeHelp.style.cssText = `color: ${colors.textMuted}; font-size: ${type.sizeMeta};`;
    const shortFormFolderLabel = document.createElement('label');
    shortFormFolderLabel.htmlFor = 'stashgifs-short-form-folder';
    shortFormFolderLabel.textContent = 'Short video folder';
    shortFormFolderLabel.style.cssText = `color: ${colors.textSecondary}; font-size: ${type.sizeBody};`;
    const shortFormFolderInput = document.createElement('input');
    shortFormFolderInput.id = shortFormFolderLabel.htmlFor;
    shortFormFolderInput.type = 'text';
    shortFormFolderInput.placeholder = '/media/shorts';
    shortFormFolderInput.value = this.settings.shortFormFolder ?? '';
    shortFormFolderInput.spellcheck = false;
    this.applyFieldStyle(shortFormFolderInput, '100%');
    shortFormFolderInput.addEventListener('change', () => this.saveSettings());
    shortFormFolderInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') shortFormFolderInput.blur();
    });
    (this as any).shortFormFolderInput = shortFormFolderInput;
    const shortFormTagPicker = this.buildPicker({
      label: 'Short video tags',
      title: 'Short video tags',
      emptyText: 'None',
      getSelected: () => this.shortFormTags,
      setSelected: (tags) => {
        this.shortFormTags = tags.map(({ id, name }) => ({ id, name }));
        this.saveSettings();
      },
      search: async (query, signal) => await this.findShortFormTags?.(query, signal) ?? [],
    });
    shortFormScope.append(scopeHelp, shortFormTagPicker, shortFormFolderLabel, shortFormFolderInput);
    shorts.block.appendChild(buildOptionsGroup('Shorts options', false,
      () => summaryOf(
        `under ${getShortFormMaxDuration(Math.trunc(maxDurationInput.valueAsNumber))}s`,
        plural(this.shortFormTags.length, 'tag'),
        shortFormFolderInput.value.trim() !== '' && 'folder',
      ),
      durationCutoff, shortFormScope));

    const images = addToggle(contentGroup, 'Images', 'Images, GIFs and image videos.', this.settings.includeImagesInFeed !== false, 'includeImagesToggle');
    const fileTypesSubRow = document.createElement('div');
    fileTypesSubRow.style.cssText = subRowStyle;
    fileTypesSubRow.appendChild(buildInfoLabel('File types', 'Image and video formats to include.\nComma-separated, e.g. jpg, png, gif, mp4, m4v, webm.\nLeaving blank uses the default set.'));
    const fileTypesInput = document.createElement('input');
    fileTypesInput.type = 'text';
    fileTypesInput.value = (this.settings.enabledFileTypes || ['.jpg', '.png', '.gif', '.mp4', '.m4v', '.webm'])
      .map(ext => ext.replace(/^\./, '')).join(', ');
    fileTypesInput.placeholder = 'jpg, png, gif, mp4';
    this.applyFieldStyle(fileTypesInput, FIELD_WIDTH);
    saveSoon(fileTypesInput);
    fileTypesSubRow.appendChild(fileTypesInput);
    (this as any).fileTypesInput = fileTypesInput;

    const gallerySelectorWrapper = document.createElement('div');
    gallerySelectorWrapper.style.cssText = 'padding: 4px 0;';
    gallerySelectorWrapper.style.display = this.settings.imagesInGalleryOnly ? 'block' : 'none';
    const galleryOnlySubRow = document.createElement('div');
    galleryOnlySubRow.style.cssText = subRowStyle;
    galleryOnlySubRow.appendChild(buildInfoLabel('Gallery only', 'Only show images that belong to a Stash gallery.'));
    const { container: galleryOnlyToggleContainer, input: galleryOnlyToggle } = this.createToggleSwitch(
      this.settings.imagesInGalleryOnly === true,
      (checked) => {
        gallerySelectorWrapper.style.display = checked ? 'block' : 'none';
        this.saveSettings();
      }
    );
    galleryOnlyToggle.setAttribute('aria-label', 'Gallery only');
    galleryOnlySubRow.appendChild(galleryOnlyToggleContainer);

    const selectedGalleryIds = new Set<string>(this.settings.galleryIds ?? []);
    let allGalleries: Array<{ id: string; title?: string; folder?: { path?: string } }> = [];
    const galleryName = (g: { id: string; title?: string; folder?: { path?: string } }) => g.title || g.folder?.path || g.id;
    let galleriesLoad: Promise<void> | undefined;
    const loadGalleries = () => {
      galleriesLoad ??= (this.findGalleries?.() ?? Promise.resolve([]))
        .then((galleries) => { allGalleries = galleries; })
        .catch((error: unknown) => { galleriesLoad = undefined; throw error; });
      return galleriesLoad;
    };
    void loadGalleries().catch(() => { /* retried when the picker searches */ });
    gallerySelectorWrapper.appendChild(this.buildPicker({
      label: 'Galleries',
      title: 'Galleries',
      emptyText: 'Any gallery',
      getSelected: () => [...selectedGalleryIds].map((id) => {
        const gallery = allGalleries.find((g) => g.id === id);
        return { id, name: gallery ? galleryName(gallery) : id };
      }),
      setSelected: (items) => {
        selectedGalleryIds.clear();
        for (const item of items) selectedGalleryIds.add(item.id);
        this.saveSettings();
      },
      search: async (query) => {
        await loadGalleries();
        const needle = query.toLowerCase();
        return allGalleries
          .map((g) => ({ id: g.id, name: galleryName(g) }))
          .filter((item) => !needle || item.name.toLowerCase().includes(needle));
      },
    }));
    images.block.appendChild(buildOptionsGroup('Image options', this.settings.imagesInGalleryOnly === true,
      () => summaryOf(
        plural(fileTypesInput.value.split(',').filter((ext) => ext.trim()).length, 'type'),
        galleryOnlyToggle.checked && (plural(selectedGalleryIds.size, 'gallery', 'galleries') || 'gallery only'),
      ),
      fileTypesSubRow, galleryOnlySubRow, gallerySelectorWrapper));
    (this as any).galleryOnlyToggle = galleryOnlyToggle;
    (this as any).gallerySelectedIds = selectedGalleryIds;

    const random = addToggle(contentGroup, 'Random', 'Long scenes from a random spot. Tag filters and search do not apply.', this.settings.includeRandomInFeed === true, 'includeRandomToggle');
    const randomMarkers = buildContentOptionToggle('Marked scenes', 'Also include scenes that have markers, played from a random position.', this.settings.randomIncludeScenesWithMarkers === true);
    (this as any).randomIncludeScenesWithMarkersToggle = randomMarkers.input;
    const randomSnippetDurationRow = document.createElement('div');
    randomSnippetDurationRow.style.cssText = subRowStyle;
    randomSnippetDurationRow.appendChild(buildInfoLabel('Snippet duration (seconds)', 'How long each random clip plays.'));
    const randomSnippetDurationInput = numberInput(this.settings.randomSnippetDuration || 20, 1, 600, 'randomSnippetDurationInput');
    randomSnippetDurationInput.setAttribute('aria-label', 'Snippet duration (seconds)');
    randomSnippetDurationRow.appendChild(randomSnippetDurationInput);
    random.block.appendChild(buildOptionsGroup('Random options', this.settings.randomIncludeScenesWithMarkers === true,
      () => summaryOf(
        `${randomSnippetDurationInput.value || 20}s clips`,
        randomMarkers.input.checked && 'marked scenes',
      ),
      randomMarkers.row, randomSnippetDurationRow));

    addToggle(contentGroup, 'Scene previews', 'Hover-preview clips from long scenes.', this.settings.includeScenePreviews === true, 'includeScenePreviewsToggle');

    const playbackGroup = addGroup(feed, 'Playback');
    const hdVideo = addToggle(playbackGroup, 'HD video', 'Full scenes from Stash instead of preview clips.', this.settings.hdMode !== false, 'hdVideoToggle',
      'Enables seek-to-marker, random start positions, and full resolution, but uses more bandwidth and may load slower on slow connections.');
    const maxResolutionSelect = selectInput(
      [['0', 'Off'], ['2160', '2160p (4K)'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['240', '240p']],
      String(this.settings.maxResolution ?? 0), 'maxResolutionSelect');
    maxResolutionSelect.addEventListener('change', () => this.saveSettings());
    const maxResolution = addRow(playbackGroup, 'Maximum resolution', 'Taller scenes are transcoded down to this.', maxResolutionSelect,
      'Scenes taller than this are streamed from Stash at the capped resolution instead of full 2K/4K/6K. Reduces buffering on high-res scenes. Does not affect preview clips.');
    showWhen([maxResolution], hdVideo.input);

    const autoScroll = addToggle(playbackGroup, 'Auto-scroll', 'Move on to the next post by itself.', this.settings.reelAutoScroll === true, 'reelAutoScrollToggle');
    const autoScrollMode = selectInput([['loop', 'After each loop'], ['interval', 'Minimum time']], this.settings.reelAutoScrollMode ?? 'loop', 'reelAutoScrollModeSelect');
    const autoScrollModeBlock = addRow(playbackGroup, 'Move on', 'Minimum time lets short clips loop until the time is up.', autoScrollMode);
    const autoScrollIntervalBlock = addNumber(playbackGroup, 'Minimum seconds', '', normalizeReelInterval(this.settings.reelAutoScrollInterval), [1, 600], 'reelAutoScrollIntervalInput');
    const syncAutoScrollRows = () => {
      autoScrollModeBlock.style.display = autoScroll.input.checked ? '' : 'none';
      autoScrollIntervalBlock.style.display = autoScroll.input.checked && autoScrollMode.value === 'interval' ? '' : 'none';
    };
    autoScroll.input.addEventListener('change', syncAutoScrollRows);
    autoScrollMode.addEventListener('change', () => { syncAutoScrollRows(); this.saveSettings(); });
    syncAutoScrollRows();

    const filters = addSection('Filters');
    const orientationFilter = this.settings.orientationFilter ?? [];
    const hasOrientationFilter = orientationFilter.length > 0;
    const showGroup = addGroup(filters, 'Show');
    addToggle(showGroup, 'Portrait', 'Include portrait posts.', !hasOrientationFilter || orientationFilter.includes('portrait'), 'portraitToggle');
    addToggle(showGroup, 'Landscape', 'Include landscape posts.', !hasOrientationFilter || orientationFilter.includes('landscape'), 'landscapeToggle');
    const unratedToggle = this.createToggleSwitch(this.settings.unratedOnly === true, () => this.saveSettings());
    unratedToggle.container.classList.add('sg-unrated-toggle');
    (this as any).unratedOnlyToggle = unratedToggle.input;
    addRow(showGroup, 'Unrated only', 'Only content without a rating. Markers use their scene’s rating.', unratedToggle.container);
    const excludedTagsInput = document.createElement('input');
    excludedTagsInput.type = 'text';
    excludedTagsInput.value = (this.settings.excludedTagNames || []).join(', ');
    excludedTagsInput.placeholder = 'VR, POV';
    this.applyFieldStyle(excludedTagsInput, FIELD_WIDTH);
    saveSoon(excludedTagsInput);
    (this as any).excludedTagsInput = excludedTagsInput;
    addRow(showGroup, 'Excluded tags', 'Hide posts with any of these tags.', excludedTagsInput);

    const matchingGroup = addGroup(filters, 'Tag matching');
    addToggle(matchingGroup, 'Include sub-hierarchy', 'Tag and studio searches include child tags and studios.', this.settings.includeSubtags ?? false, 'includeSubtagsToggle');
    addToggle(matchingGroup, 'Scene / image tags', 'Also match the scene’s tags, and show them on marker posts.', this.settings.showSceneTags === true, 'showSceneTagsToggle',
      'Each tag matches one source only. Priority: marker → scene → performer (images: image → performer).');
    addToggle(matchingGroup, 'Performer tags', 'Also match performers’ tags, and show them on posts.', this.settings.showPerformerTags === true, 'showPerformerTagsToggle',
      'Each tag matches one source only. Priority: marker → scene → performer. Performer is lowest, so shared tags match elsewhere first.');

    const historyGroup = addGroup(filters, 'History');
    addToggle(historyGroup, 'Watch history', 'Update play count and resume time in Stash.', this.settings.trackWatchHistory !== false, 'trackWatchHistoryToggle');
    addNumber(historyGroup, 'Recency bias', 'Hide this many recently seen posts. 0 turns it off.', this.settings.seenHistorySize ?? 500, [0, 2000], 'seenHistorySizeInput',
      'Not applied when a saved filter is selected. Default: 500.');
    addNumber(historyGroup, 'Content limit', 'Most items per content type to page through.', this.settings.contentLimit ?? 5000, [100, 50000], 'contentLimitInput',
      'Lower values improve performance for large libraries. Default: 5000.');

    const post = addSection('Post');
    const headerGroup = addGroup(post, 'Header');
    addToggle(headerGroup, 'Title', 'Scene or image title above the performers.', this.settings.showSceneTitle === true, 'sceneTitleToggle');
    addNumber(headerGroup, 'Tag limit', 'Tags shown before they fold into • • •.', this.settings.tagDisplayLimit ?? 10, [1, 100], 'tagDisplayLimitInput');

    const buttonsGroup = addGroup(post, 'Buttons');
    addToggle(buttonsGroup, 'Bookmark', 'Adds the scene to your “Stashgifs bookmark” tag.', this.settings.showBookmarkButton === true, 'showBookmarkToggle');
    addToggle(buttonsGroup, 'O-count', '', this.settings.showOCountButton !== false, 'showOCountToggle');
    addToggle(buttonsGroup, 'View count', '', this.settings.showViewCountBadge !== false, 'showViewCountToggle');
    addToggle(buttonsGroup, 'Rating', '', this.settings.showRatingButton !== false, 'showRatingToggle');
    addToggle(buttonsGroup, 'Rating hotkeys', 'Number keys rate the current post, Backspace clears.', this.settings.enableRatingHotkeys !== false, 'ratingHotkeysToggle',
      'Press 1-5 (or 1-9 and 0 for 10 on a 10-point scale).');

    const performersGroup = addGroup(post, 'Performers');
    addNumber(performersGroup, 'Name limit', 'Names shown before the rest fold into • • •.', this.settings.performerDisplayLimit ?? 3, [1, 100], 'performerDisplayLimitInput');
    addToggle(performersGroup, 'Verified badge', 'On performers with a Stash ID.', this.settings.showVerifiedCheckmarks !== false, 'showVerifiedCheckmarksToggle');
    addToggle(performersGroup, 'Age', 'Age at production (*) when the date is known.', this.settings.showProductionAge === true, 'showProductionAgeToggle');
    addToggle(performersGroup, 'Studio', 'Studio logo and name next to the performers.', this.settings.showStudioChips !== false, 'showStudioChipsToggle');
    addToggle(performersGroup, 'Tier badges', 'Laurel badge on avatars, based on rating.', this.settings.showPerformerEmbellishment === true, 'showPerformerEmbellishmentToggle');
    addToggle(performersGroup, 'Male performers', '', this.settings.showMalePerformers !== false, 'showMalePerformersToggle');
    addToggle(performersGroup, 'Female performers', '', this.settings.showFemalePerformers !== false, 'showFemalePerformersToggle');
    addToggle(performersGroup, 'Other performers', 'Trans, intersex, non-binary.', this.settings.showOtherGenderPerformers !== false, 'showOtherGenderPerformersToggle',
      'Performers without a gender set are always shown.');

    const controls = addSection('Controls');
    const searchBarGroup = addGroup(controls, 'Search bar');
    addToggle(searchBarGroup, 'Auto-hide search bar', 'Hides when you scroll down, comes back when you scroll up.', this.settings.autoHideSearchBar !== false, 'autoHideSearchBarToggle');
    addToggle(searchBarGroup, 'Marker title search', 'Find markers by title; marker posts show their title.', this.settings.searchMarkersByName === true, 'searchMarkersByNameToggle',
      'Adds a Title section to the search bar. Marker posts then show the marker title instead of its tags.');
    const inputGroup = addGroup(controls, 'Keys and screen');
    addNumber(inputGroup, 'Arrow-key seek (seconds)', 'How far ← and → jump in the current video.', this.settings.arrowSeekSeconds ?? 5, [1, 600], 'arrowSeekInput');
    addToggle(inputGroup, 'Hide browser bars', 'Phones: your first swipe slides the address bar away.', this.settings.hideBrowserBars !== false, 'hideBrowserBarsToggle',
      'Experimental. Not needed in the home-screen app.');

    const appearance = addSection('Appearance');
    const themeGroup = addGroup(appearance, 'Theme');
    this.themeBasePreset = resolveThemePresetId(this.settings);
    const presetSelect = selectInput(
      [...THEME_PRESETS.map((preset) => [preset.id, preset.label] as const), ['custom', 'Custom'] as const],
      '', 'themePresetSelect');
    addRow(themeGroup, 'Preset', 'A ready-made palette.', presetSelect);
    const addColorRow = (label: string, hint: string, value: string, refKey: string) => {
      const control = document.createElement('div');
      control.style.cssText = 'display: flex; align-items: center; gap: 10px;';
      const valueLabel = document.createElement('span');
      valueLabel.style.cssText = `color: ${colors.textMuted}; font-size: ${type.sizeMeta};`;
      const input = document.createElement('input');
      input.type = 'color';
      input.value = value;
      input.style.cssText = `width: 44px; height: 44px; padding: 0; cursor: pointer; border-radius: ${THEME.radius.button}; border: 1px solid ${colors.border}; background: ${colors.surface};`;
      control.append(valueLabel, input);
      addRow(themeGroup, label, hint, control);
      (this as any)[refKey] = input;
      const update = () => { valueLabel.textContent = input.value.toUpperCase(); };
      update();
      return { input, update };
    };
    const colorRows = [
      addColorRow('Background', 'Behind everything.', normalizeHexColor(this.settings.themeBackground, THEME_DEFAULTS.backgroundPrimary), 'themeBackgroundInput'),
      addColorRow('Primary', 'Card surfaces.', normalizeHexColor(this.settings.themePrimary, THEME_DEFAULTS.surface), 'themePrimaryInput'),
      addColorRow('Secondary', 'Inputs and panels.', normalizeHexColor(this.settings.themeSecondary, THEME_DEFAULTS.backgroundSecondary), 'themeSecondaryInput'),
      addColorRow('Accent', 'Highlights and icons.', normalizeHexColor(this.settings.themeAccent, THEME_DEFAULTS.accentPrimary), 'themeAccentInput'),
    ];
    const [backgroundRow, primaryRow, secondaryRow, accentRow] = colorRows;
    const setPresetSelectValue = () => {
      presetSelect.value = findPresetByColors({
        background: backgroundRow.input.value,
        surface: primaryRow.input.value,
        surfaceSecondary: secondaryRow.input.value,
        accent: accentRow.input.value,
      })?.id ?? 'custom';
    };
    const setThemeInputs = (preset: ThemePreset) => {
      this.themeBasePreset = preset.id;
      backgroundRow.input.value = preset.tokens.background;
      primaryRow.input.value = preset.tokens.surface;
      secondaryRow.input.value = preset.tokens.surfaceSecondary;
      accentRow.input.value = preset.tokens.accent;
      for (const row of colorRows) row.update();
      setPresetSelectValue();
      this.saveSettings();
    };
    presetSelect.addEventListener('change', () => {
      const selectedPreset = findThemePreset(presetSelect.value);
      if (selectedPreset) setThemeInputs(selectedPreset);
    });
    for (const row of colorRows) {
      row.input.addEventListener('input', () => {
        row.update();
        setPresetSelectValue();
        this.saveSettings();
      });
    }
    setPresetSelectValue();
    const resetButton = document.createElement('button');
    resetButton.type = 'button';
    resetButton.textContent = 'Reset';
    this.applyButtonStyle(resetButton);
    resetButton.addEventListener('click', () => {
      const defaultPreset = findThemePreset('default');
      if (defaultPreset) setThemeInputs(defaultPreset);
    });
    addRow(themeGroup, 'Reset theme', 'Back to the default colours.', resetButton);

    const about = addSection('About');
    const aboutBody = document.createElement('div');
    aboutBody.style.cssText = `display: grid; gap: 10px; padding-top: 8px; color: ${colors.textSecondary}; font-size: ${type.sizeBody};`;
    const versionText = document.createElement('div');
    versionText.textContent = `Version ${version.VERSION} (${version.BUILD_HASH ?? 'dev'})`;
    const feedbackText = document.createElement('div');
    feedbackText.textContent = 'Suggestions or requests are welcome:';
    feedbackText.style.color = colors.textMuted;
    const links = document.createElement('div');
    links.style.cssText = 'display: flex; flex-wrap: wrap; gap: 8px;';
    for (const [label, href] of [
      ['💬 Discourse', 'https://discourse.stashapp.cc/t/stashgifs-social-media-style-browsing-experience'],
      ['💻 GitHub', 'https://github.com/evolite/stashgifs'],
      ['☕ Buy Me a Coffee', 'https://buymeacoffee.com/evolite'],
    ] as const) {
      const link = document.createElement('a');
      link.textContent = label;
      link.href = href;
      link.target = '_blank';
      link.rel = 'noreferrer';
      link.style.cssText = `display: inline-flex; align-items: center; min-height: 40px; padding: 0 14px; border-radius: ${THEME.radius.button}; background: ${colors.surface}; color: ${colors.textPrimary}; text-decoration: none;`;
      links.appendChild(link);
    }
    aboutBody.append(versionText, feedbackText, links);
    about.pane.appendChild(aboutBody);

    content.appendChild(emptyResult);
    showSection(sections[SettingsPage.lastSectionIndex] ?? ai);

    this.container.appendChild(modal);

    this.container.addEventListener('click', (e) => {
      if (e.target === this.container) {
        this.close();
      }
    });

    modal.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    const escapeHandler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const closeTopPage = this.pageStack.at(-1);
      if (closeTopPage) {
        closeTopPage();
        return;
      }
      if (searchInput.value) {
        searchInput.value = '';
        applySearch();
        return;
      }
      this.close();
      document.removeEventListener('keydown', escapeHandler);
    };
    document.addEventListener('keydown', escapeHandler);
  }

  private applyFieldStyle(field: HTMLInputElement | HTMLSelectElement, width: string): void {
    field.style.cssText = `width: ${width}; min-width: 0; min-height: 44px; box-sizing: border-box; padding: 6px 10px; border-radius: ${THEME.radius.button}; border: 1px solid ${THEME.colors.border}; background: ${THEME.colors.surface}; color: ${THEME.colors.textPrimary}; font-size: 16px;`;
    field.classList.toggle('sg-field-wide', width === FIELD_WIDTH);
    if (field instanceof HTMLSelectElement) field.style.cursor = 'pointer';
    else if (field.type === 'number') field.style.textAlign = 'right';
  }

  private createPage(title: string, onClose?: () => void): { body: HTMLElement; open: () => void } {
    const page = document.createElement('div');
    page.setAttribute('role', 'dialog');
    page.setAttribute('aria-modal', 'true');
    page.setAttribute('aria-label', title);
    page.style.cssText = `position: absolute; inset: 0; z-index: 1; display: none; flex-direction: column; box-sizing: border-box; padding: ${THEME.spacing.cardPadding}; background: ${THEME.colors.backgroundSecondary};`;

    const header = document.createElement('div');
    header.style.cssText = 'display: flex; align-items: center; gap: 12px; margin-bottom: 16px;';
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = '‹ Back';
    back.setAttribute('aria-label', 'Back to settings');
    this.applyButtonStyle(back);
    const heading = document.createElement('h3');
    heading.textContent = title;
    heading.style.cssText = `margin: 0; color: ${THEME.colors.textPrimary}; font-size: ${THEME.typography.sizeTitle}; font-weight: ${THEME.typography.weightTitle};`;
    header.append(back, heading);

    const body = document.createElement('div');
    body.style.cssText = 'flex: 1 1 auto; min-height: 0; overflow-y: auto;';
    page.append(header, body);
    this.modal.appendChild(page);

    const close = () => {
      page.style.display = 'none';
      this.pageStack = this.pageStack.filter((entry) => entry !== close);
      onClose?.();
    };
    back.addEventListener('click', close);
    return {
      body,
      open: () => {
        page.style.display = 'flex';
        this.pageStack.push(close);
        back.focus();
      },
    };
  }

  private buildDrillButton(content: HTMLElement, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.cssText = `width: 100%; min-height: 44px; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 0 12px; box-sizing: border-box; cursor: pointer; text-align: left; border: none; border-radius: ${THEME.radius.card}; background: ${THEME.colors.surface}; color: ${THEME.colors.textSecondary}; font-size: ${THEME.typography.sizeBody};`;
    const chevron = document.createElement('span');
    chevron.textContent = '›';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.style.fontSize = '20px';
    button.append(content, chevron);
    button.addEventListener('click', onClick);
    return button;
  }

  private buildPicker(opts: {
    label: string;
    title: string;
    emptyText: string;
    getSelected: () => Tag[];
    setSelected: (items: Tag[]) => void;
    search: (query: string, signal: AbortSignal) => Promise<Tag[]>;
  }): HTMLButtonElement {
    let request: AbortController | undefined;
    const page = this.createPage(opts.title, () => request?.abort());

    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Search';
    search.setAttribute('aria-label', 'Search ' + opts.title.toLowerCase());
    this.applyFieldStyle(search, '100%');
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    status.style.cssText = `display: block; margin: 8px 0; color: ${THEME.colors.textMuted}; font-size: ${THEME.typography.sizeMeta};`;
    const list = document.createElement('ul');
    list.setAttribute('aria-label', opts.title);
    list.style.cssText = 'list-style: none; margin: 0; padding: 0;';
    page.body.append(search, status, list);

    const rowText = document.createElement('span');
    rowText.style.cssText = 'display: flex; justify-content: space-between; gap: 12px; flex: 1; min-width: 0;';
    const rowLabel = document.createElement('span');
    rowLabel.textContent = opts.label;
    const rowValue = document.createElement('span');
    rowValue.style.color = THEME.colors.textMuted;
    rowText.append(rowLabel, rowValue);
    const refreshRow = () => {
      const count = opts.getSelected().length;
      rowValue.textContent = count > 0 ? `${count} selected` : opts.emptyText;
    };
    refreshRow();

    let results: Tag[] = [];
    const renderList = () => {
      const selected = opts.getSelected();
      const selectedIds = new Set(selected.map((item) => item.id));
      const items = [...selected, ...results.filter((item) => !selectedIds.has(item.id))];
      list.replaceChildren(...items.map((item) => {
        const entry = document.createElement('li');
        const label = document.createElement('label');
        label.style.cssText = `display: flex; align-items: center; gap: 12px; min-height: 44px; cursor: pointer; color: ${THEME.colors.textPrimary}; font-size: ${THEME.typography.sizeBody}; border-bottom: 1px solid ${THEME.colors.border};`;
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = selectedIds.has(item.id);
        checkbox.style.cssText = `width: 20px; height: 20px; flex-shrink: 0; margin: 0; accent-color: ${THEME.colors.accentPrimary};`;
        checkbox.addEventListener('change', () => {
          const current = opts.getSelected();
          opts.setSelected(checkbox.checked ? [...current, item] : current.filter((other) => other.id !== item.id));
          refreshRow();
        });
        const name = document.createElement('span');
        name.textContent = item.name;
        name.style.overflowWrap = 'anywhere';
        label.append(checkbox, name);
        entry.appendChild(label);
        return entry;
      }));
    };

    const runSearch = () => {
      request?.abort();
      const current = new AbortController();
      request = current;
      status.textContent = 'Searching…';
      const timer = setTimeout(async () => {
        try {
          results = await opts.search(search.value.trim(), current.signal);
          if (current.signal.aborted) return;
          renderList();
          status.textContent = results.length === 0 ? 'No matches' : '';
        } catch {
          if (!current.signal.aborted) status.textContent = 'Could not load. Change the search to retry.';
        }
      }, 250);
      current.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    };
    search.addEventListener('input', runSearch);

    return this.buildDrillButton(rowText, () => {
      page.open();
      renderList();
      runSearch();
    });
  }

  private applyButtonStyle(button: HTMLButtonElement): void {
    button.style.cssText = `min-height: 44px; padding: 0 16px; border-radius: ${THEME.radius.button}; cursor: pointer; font-size: ${THEME.typography.sizeBody}; font-weight: ${THEME.typography.weightBodyStrong}; transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;`;
    button.style.border = `1px solid ${THEME.colors.border}`;
    button.style.background = THEME.colors.backgroundSecondary;
    button.style.color = THEME.colors.textSecondary;
  }

  private getFormInput(name: string): HTMLInputElement | undefined {
    return (this as any)[name] as HTMLInputElement | undefined;
  }

  private collectFormInputs(): Record<string, HTMLInputElement> | undefined {
    const inputNames = [
      'fileTypesInput', 'maxDurationInput', 'includeMarkersToggle', 'playMarkersToEndToggle', 'includeRandomToggle',
      'randomIncludeScenesWithMarkersToggle', 'randomSnippetDurationInput', 'includeImagesToggle', 'searchMarkersByNameToggle',
      'shortFormIncludeToggle', 'shortFormFolderInput', 'includeScenePreviewsToggle', 'reelAutoScrollToggle', 'autoHideSearchBarToggle', 'hideBrowserBarsToggle', 'hdVideoToggle',
      'portraitToggle', 'landscapeToggle',
      'themeBackgroundInput', 'themePrimaryInput', 'themeSecondaryInput', 'themeAccentInput',
      'showVerifiedCheckmarksToggle', 'showProductionAgeToggle', 'showStudioChipsToggle', 'showPerformerEmbellishmentToggle', 'sceneTitleToggle', 'showSceneTagsToggle', 'showPerformerTagsToggle',
      'showMalePerformersToggle', 'showFemalePerformersToggle', 'showOtherGenderPerformersToggle',
      'showBookmarkToggle', 'showOCountToggle', 'showRatingToggle', 'ratingHotkeysToggle', 'arrowSeekInput', 'showViewCountToggle',
      'excludedTagsInput', 'unratedOnlyToggle',
      'includeSubtagsToggle', 'trackWatchHistoryToggle', 'seenHistorySizeInput', 'contentLimitInput', 'tagDisplayLimitInput',
      'performerDisplayLimitInput', 'aiPerformerSuggestionsToggle', 'aiAutoSuggestionsToggle', 'aiThresholdInput', 'aiSearchToggle',
    ];
    const inputs: Record<string, HTMLInputElement> = {};
    for (const name of inputNames) {
      const el = this.getFormInput(name);
      if (!el) return undefined;
      inputs[name] = el;
    }
    return inputs;
  }

  private parseOrientationFilter(portraitChecked: boolean, landscapeChecked: boolean): Array<'portrait' | 'landscape'> | undefined {
    const selected: Array<'portrait' | 'landscape'> = [];
    if (portraitChecked) selected.push('portrait');
    if (landscapeChecked) selected.push('landscape');
    return selected.length === 0 || selected.length === 2 ? undefined : selected;
  }

  private saveSettings(): void {
    const inputs = this.collectFormInputs();
    if (!inputs) return;

    const extensions = inputs.fileTypesInput.value
      .split(',')
      .map(ext => ext.trim())
      .filter(ext => ext.length > 0)
      .map(ext => ext.startsWith('.') ? ext : `.${ext}`);

    const maxDuration = Math.trunc(inputs.maxDurationInput.valueAsNumber);
    const validMaxDuration = getShortFormMaxDuration(maxDuration);

    const randomSnippetDuration = Number.parseInt(inputs.randomSnippetDurationInput.value, 10);
    const validRandomSnippetDuration = !Number.isNaN(randomSnippetDuration) && randomSnippetDuration > 0 ? randomSnippetDuration : 20;

    const aiThreshold = Number.parseInt(inputs.aiThresholdInput.value, 10);
    const validAiThreshold = Number.isNaN(aiThreshold) ? 40 : Math.min(95, Math.max(25, aiThreshold));
    const arrowSeekSeconds = Number.parseInt(inputs.arrowSeekInput.value, 10);
    const validArrowSeekSeconds = !Number.isNaN(arrowSeekSeconds) && arrowSeekSeconds > 0 ? Math.min(arrowSeekSeconds, 600) : 5;

    const excludedTagNames = inputs.excludedTagsInput.value
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name.length > 0);

    const galleryOnlyToggle = this.getFormInput('galleryOnlyToggle');
    const gallerySelectedIds = (this as any).gallerySelectedIds as Set<string> | undefined;

    const newSettings: Partial<FeedSettings> = {
      hdMode: inputs.hdVideoToggle.checked,
      maxResolution: Number(((this as any).maxResolutionSelect as HTMLSelectElement)?.value) || 0,
      includeMarkersInFeed: inputs.includeMarkersToggle.checked,
      playMarkersToEnd: inputs.playMarkersToEndToggle.checked,
      includeRandomInFeed: inputs.includeRandomToggle.checked,
      randomIncludeScenesWithMarkers: inputs.randomIncludeScenesWithMarkersToggle.checked,
      randomSnippetDuration: validRandomSnippetDuration,
      includeImagesInFeed: inputs.includeImagesToggle.checked,
      searchMarkersByName: inputs.searchMarkersByNameToggle.checked,
      enabledFileTypes: extensions.length > 0 ? extensions : ['.jpg', '.png', '.gif', '.mp4', '.m4v', '.webm'],
      includeShortForm: inputs.shortFormIncludeToggle.checked,
      shortFormMaxDuration: validMaxDuration,
      shortFormTags: this.shortFormTags,
      shortFormFolder: inputs.shortFormFolderInput.value.trim(),
      includeScenePreviews: inputs.includeScenePreviewsToggle.checked,
      reelAutoScroll: inputs.reelAutoScrollToggle.checked,
      reelAutoScrollMode: ((this as any).reelAutoScrollModeSelect as HTMLSelectElement | undefined)?.value === 'interval' ? 'interval' : 'loop',
      reelAutoScrollInterval: normalizeReelInterval(Number.parseInt(((this as any).reelAutoScrollIntervalInput as HTMLInputElement | undefined)?.value ?? '', 10)),
      autoHideSearchBar: inputs.autoHideSearchBarToggle.checked,
      hideBrowserBars: inputs.hideBrowserBarsToggle.checked,
      orientationFilter: this.parseOrientationFilter(inputs.portraitToggle.checked, inputs.landscapeToggle.checked),
      themeBackground: inputs.themeBackgroundInput.value,
      themePrimary: inputs.themePrimaryInput.value,
      themeSecondary: inputs.themeSecondaryInput.value,
      themeAccent: inputs.themeAccentInput.value,
      themePreset: this.themeBasePreset,
      showVerifiedCheckmarks: inputs.showVerifiedCheckmarksToggle.checked,
      showProductionAge: inputs.showProductionAgeToggle.checked,
      showStudioChips: inputs.showStudioChipsToggle.checked,
      aiPerformerSuggestions: inputs.aiPerformerSuggestionsToggle.checked,
      aiAutoSuggestions: inputs.aiAutoSuggestionsToggle.checked,
      aiSearch: inputs.aiSearchToggle.checked,
      aiAutoThreshold: validAiThreshold,
      showPerformerEmbellishment: inputs.showPerformerEmbellishmentToggle.checked,
      showMalePerformers: inputs.showMalePerformersToggle.checked,
      showFemalePerformers: inputs.showFemalePerformersToggle.checked,
      showOtherGenderPerformers: inputs.showOtherGenderPerformersToggle.checked,
      showSceneTitle: inputs.sceneTitleToggle.checked,
      showSceneTags: inputs.showSceneTagsToggle.checked,
      showPerformerTags: inputs.showPerformerTagsToggle.checked,
      showBookmarkButton: inputs.showBookmarkToggle.checked,
      showOCountButton: inputs.showOCountToggle.checked,
      showRatingButton: inputs.showRatingToggle.checked,
      enableRatingHotkeys: inputs.ratingHotkeysToggle.checked,
      arrowSeekSeconds: validArrowSeekSeconds,
      showViewCountBadge: inputs.showViewCountToggle.checked,
      excludedTagNames,
      unratedOnly: inputs.unratedOnlyToggle.checked,
      includeSubtags: inputs.includeSubtagsToggle.checked,
      imagesInGalleryOnly: galleryOnlyToggle?.checked ?? false,
      galleryIds: gallerySelectedIds ? [...gallerySelectedIds] : [],
      trackWatchHistory: inputs.trackWatchHistoryToggle.checked,
      seenHistorySize: Math.max(0, Math.min(2000, Number.parseInt(inputs.seenHistorySizeInput.value, 10) || 0)),
      contentLimit: Math.max(100, Math.min(50000, Number.parseInt(inputs.contentLimitInput.value, 10) || 5000)),
      tagDisplayLimit: Math.max(1, Math.min(100, Number.parseInt(inputs.tagDisplayLimitInput.value, 10) || 10)),
      performerDisplayLimit: Math.max(1, Math.min(100, Number.parseInt(inputs.performerDisplayLimitInput.value, 10) || 3)),
    };

    if (this.onSave) {
      this.onSave(newSettings);
    }
    for (const refresh of this.summaryRefreshers) refresh();
  }

  private close(): void {
    for (const closePage of this.pageStack) closePage();
    if (this.onClose) {
      this.onClose();
    }
    this.container.innerHTML = '';
    this.container.style.display = 'none';
  }
}
