(function () {
  const WHATS_NEW = {"version":"11.26.4","items":["On TV browsers, sound no longer turns itself off after a few posts.","The top bar hides more reliably as you scroll down."]};
  const api = window.PluginApi;
  if (!api) return;
  const React = api.React;
  const h = React.createElement;
  const { useState, useEffect, useRef, useCallback, useMemo, useContext } = React;
  const { Link, useLocation } = api.libraries.ReactRouterDOM;
  const { Button, Nav, Badge, Overlay, Popover, Modal, Form, Card, Collapse } = api.libraries.Bootstrap;
  const { gql, useApolloClient } = api.libraries.Apollo;
  const Solid = api.libraries.FontAwesomeSolid;
  const useIntl = api.libraries.Intl?.useIntl ?? (() => null);
  const FontAwesomeIcon = api.libraries.ReactFontAwesome.FontAwesomeIcon;

  const PATH = "/plugins/stashgifs";
  const REPO_URL = "https://github.com/evolite/stashgifs";
  const ISSUES_URL = `${REPO_URL}/issues`;
  const NEW_ISSUE_URL = `${ISSUES_URL}/new`;
  const RELEASES_URL = `${REPO_URL}/releases`;
  const DOCS_URL = "https://evolite.github.io/stashgifs/";
  const releaseUrl = (version) => `${RELEASES_URL}/tag/v${version}`;
  const DISCOURSE_URL = "https://discourse.stashapp.cc/t/stashgifs/4259";
  const STASHNET_TOPIC = "https://discourse.stashapp.cc/t/stashnet/23089";
  const STASH_PLUGINS_PATH = "/settings?tab=plugins";
  const stashPath = {
    scene: (id, seconds) => `/scenes/${id}?t=${Math.floor(seconds)}`,
    image: (id) => `/images/${id}`,
    performer: (id) => `/performers/${id}`,
    studio: (id) => `/studios/${id}`,
    tag: (id) => `/tags/${id}`,
    performerImage: (id, fallback = false) => `/performer/${id}/image${fallback ? "?default=true" : ""}`,
  };
  const stashBoxUrl = (origin, kind, id) => `${origin}/${kind}/${encodeURIComponent(id)}`;
  const PAGE = 12;
  const RECENT_SEEN = 100;
  const RECENT_PLAY_MS = 7 * 24 * 60 * 60 * 1000;
  const ML_PAGE = 100;
  const MIN_STASHNET_API = 2;
  const EXTRA_FEEDS = 2;
  const PERFORMER_GAP = 8;
  const SCENE_GAP = 30;
  const MAX_HELD = 16;
  const HISTORY_KEEP = 40;
  const NEAR = 2;
  const FAR = 6;
  const SNIPPET = 20;
  const SETTINGS_KEY = "stashgifs-settings";
  const HD_KEY = "stashgifs-useHDMode";
  const LAST_FEED_KEY = "stashgifs-page-last-feed";
  const MUTE_KEY = "stashgifs-globalMuteState";
  const soundMode = (settings) => settings?.startSound ?? (settings?.startWithSound === true ? "sound" : "muted");
  const startsMuted = (mode) => (mode === "remember" ? localStorage.getItem(MUTE_KEY) !== "false" : mode !== "sound");
  const rememberMuted = (muted) => localStorage.setItem(MUTE_KEY, String(muted));
  const SEEN_KEY = "stashgifs-seen-ids";
  const SEEN_MAX = 500;
  const FAVORITE_TAG = "StashGifs Favorite";
  const BOOKMARK_TAG = "Stashgifs bookmark";
  const MARKER_TAG = "StashGifs Marker";
  const RECENT_MARKER_TAGS_KEY = "stashgifs-recent-marker-tags";
  const RECENT_MARKER_TAGS = 6;
  const newSeed = () => Math.floor(Math.random() * 2 ** 31);

  const PERFORMER_PARTS = "id name gender image_path birthdate rating100 stash_ids { stash_id } tags { id name }";
  const SCENE_FIELDS = `id title date rating100 organized o_counter play_count last_played_at paths { stream preview screenshot } files { duration path video_codec height } sceneStreams { url mime_type label } studio { id name image_path } performers { ${PERFORMER_PARTS} } tags { id name }`;
  const MARKERS = gql(`query StashGifsMarkers($filter: FindFilterType, $markerFilter: SceneMarkerFilterType, $ids: [ID!]) {
    findSceneMarkers(filter: $filter, scene_marker_filter: $markerFilter, ids: $ids) {
      scene_markers {
        id title seconds end_seconds stream screenshot
        primary_tag { id name }
        tags { id name }
        scene { ${SCENE_FIELDS} }
      }
    }
  }`);
  const SCENES = gql(`query StashGifsScenes($filter: FindFilterType, $sceneFilter: SceneFilterType, $ids: [ID!]) {
    findScenes(filter: $filter, scene_filter: $sceneFilter, ids: $ids) { scenes { ${SCENE_FIELDS} } }
  }`);
  const IMAGES = gql(`query StashGifsImages($filter: FindFilterType, $imageFilter: ImageFilterType, $ids: [ID!]) {
    findImages(filter: $filter, image_filter: $imageFilter, ids: $ids) {
      images {
        id title date rating100 organized o_counter
        paths { image thumbnail preview }
        studio { id name image_path }
        performers { ${PERFORMER_PARTS} }
        tags { id name }
        visual_files { ... on VideoFile { path video_codec duration } ... on ImageFile { path } }
      }
    }
  }`);
  const RATE = gql(`mutation StashGifsRate($id: ID!, $rating: Int) {
    sceneUpdate(input: { id: $id, rating100: $rating }) { id rating100 }
  }`);
  const IMAGE_RATE = gql(`mutation StashGifsImageRate($id: ID!, $rating: Int) {
    imageUpdate(input: { id: $id, rating100: $rating }) { id rating100 }
  }`);
  const ORGANIZE = gql(`mutation StashGifsOrganize($id: ID!, $organized: Boolean) {
    sceneUpdate(input: { id: $id, organized: $organized }) { id organized }
  }`);
  const IMAGE_ORGANIZE = gql(`mutation StashGifsImageOrganize($id: ID!, $organized: Boolean) {
    imageUpdate(input: { id: $id, organized: $organized }) { id organized }
  }`);
  const ADD_O = gql(`mutation StashGifsAddO($id: ID!) { sceneAddO(id: $id) { count } }`);
  const ADD_PLAY = gql(`mutation StashGifsAddPlay($id: ID!) { sceneAddPlay(id: $id) { count } }`);
  const SAVE_ACTIVITY = gql(`mutation StashGifsSaveActivity($id: ID!, $played: Float) {
    sceneSaveActivity(id: $id, playDuration: $played) }`);
  const IMAGE_O = gql(`mutation StashGifsImageO($id: ID!) { imageIncrementO(id: $id) }`);
  const SCENE_TAGS = gql(`mutation StashGifsSceneTags($id: ID!, $tags: [ID!]) {
    sceneUpdate(input: { id: $id, tag_ids: $tags }) { id tags { id name } }
  }`);
  const SCENE_STUDIO = gql(`mutation StashGifsSceneStudio($id: ID!, $studio: ID) {
    sceneUpdate(input: { id: $id, studio_id: $studio }) { id studio { id name image_path } }
  }`);
  const IMAGE_STUDIO = gql(`mutation StashGifsImageStudio($id: ID!, $studio: ID) {
    imageUpdate(input: { id: $id, studio_id: $studio }) { id studio { id name image_path } }
  }`);
  const FIND_STUDIO = gql(`query StashGifsFindStudio($filter: StudioFilterType) {
    findStudios(studio_filter: $filter, filter: { per_page: 1 }) { studios { id name image_path } }
  }`);
  const CREATE_STUDIO = gql(`mutation StashGifsCreateStudio($input: StudioCreateInput!) { studioCreate(input: $input) { id name image_path } }`);
  const STUDIO_FAMILY = gql(`query StashGifsStudioFamily($id: ID!) { findStudio(id: $id) { id image_path parent_studio { id } child_studios { id } } }`);
  const IMAGE_TAGS = gql(`mutation StashGifsImageTags($id: ID!, $tags: [ID!]) {
    imageUpdate(input: { id: $id, tag_ids: $tags }) { id tags { id name } }
  }`);
  const PERFORMER_FIELDS = `performers { ${PERFORMER_PARTS} }`;
  const SCENE_PERFORMERS = gql(`mutation StashGifsScenePerformers($id: ID!, $performers: [ID!]) {
    sceneUpdate(input: { id: $id, performer_ids: $performers }) { id ${PERFORMER_FIELDS} }
  }`);
  const IMAGE_PERFORMERS = gql(`mutation StashGifsImagePerformers($id: ID!, $performers: [ID!]) {
    imageUpdate(input: { id: $id, performer_ids: $performers }) { id ${PERFORMER_FIELDS} }
  }`);
  const SAVED_FILTER = gql(`query StashGifsSavedFilter($id: ID!) {
    findSavedFilter(id: $id) { id name mode object_filter find_filter { q page per_page sort direction } }
  }`);
  const PLUGIN_CONFIG = gql(`query StashGifsConfig { configuration { plugins } }`);
  const CONFIGURE = gql(`mutation StashGifsConfigure($input: Map!) { configurePlugin(plugin_id: "stashgifs", input: $input) }`);
  const FIND_TAG = gql(`query StashGifsFindTag($name: String!) {
    findTags(tag_filter: { name: { value: $name, modifier: EQUALS } }, filter: { per_page: 1 }) { tags { id name } }
  }`);
  const CREATE_TAG = gql(`mutation StashGifsCreateTag($name: String!) { tagCreate(input: { name: $name }) { id name } }`);
  const CREATE_MARKER = gql(`mutation StashGifsCreateMarker($input: SceneMarkerCreateInput!) {
    sceneMarkerCreate(input: $input) { id primary_tag { id name } }
  }`);
  const TITLE_UPDATES = {
    scene: gql(`mutation StashGifsSceneTitle($id: ID!, $title: String) { sceneUpdate(input: { id: $id, title: $title }) { id title } }`),
    image: gql(`mutation StashGifsImageTitle($id: ID!, $title: String) { imageUpdate(input: { id: $id, title: $title }) { id title } }`),
    marker: gql(`mutation StashGifsMarkerTitle($id: ID!, $title: String) { sceneMarkerUpdate(input: { id: $id, title: $title }) { id title } }`),
  };
  const MARKER_TAGS = gql(`mutation StashGifsMarkerTags($id: ID!, $tags: [ID!]) {
    sceneMarkerUpdate(input: { id: $id, tag_ids: $tags }) { id tags { id name } }
  }`);

  const ITEM_TAGS = gql(`query StashGifsItemTags($markers: [ID!], $images: [ID!], $withMarkers: Boolean!, $withImages: Boolean!) {
    findSceneMarkers(ids: $markers, filter: { per_page: -1 }) @include(if: $withMarkers) { scene_markers { id primary_tag { id name } tags { id name } } }
    findImages(ids: $images, filter: { per_page: -1 }) @include(if: $withImages) { images { id tags { id name } } }
  }`);
  const MARKER_TITLES = gql(`query StashGifsMarkerTitles($q: String!) {
    findSceneMarkers(filter: { q: $q, per_page: 20 }) { scene_markers { id title } }
  }`);
  const SUGGEST = gql(`query StashGifsSuggest($q: String, $sort: String, $direction: SortDirectionEnum) {
    findTags(filter: { q: $q, per_page: 25, sort: $sort, direction: $direction }) { tags { id name } }
    findPerformers(filter: { q: $q, per_page: 25, sort: $sort, direction: $direction }) { performers { id name image_path } }
    findStudios(filter: { q: $q, per_page: 25, sort: $sort, direction: $direction }) { studios { id name } }
  }`);

  const PERSON_FIELDS = PERFORMER_PARTS;
  const PERFORMER_IDS = gql(`query StashGifsPerformerIds($filter: PerformerFilterType) {
    findPerformers(performer_filter: $filter, filter: { per_page: 40, sort: "id" }) { performers { id } }
  }`);
  const FIND_PERFORMER = gql(`query StashGifsFindPerformer($filter: PerformerFilterType) {
    findPerformers(performer_filter: $filter, filter: { per_page: 1 }) { performers { ${PERSON_FIELDS} } }
  }`);
  const PERFORMER_BY_ID = gql(`query StashGifsPerformerById($id: ID!) { findPerformer(id: $id) { ${PERFORMER_PARTS} } }`);
  const CREATE_PERFORMER = gql(`mutation StashGifsCreatePerformer($input: PerformerCreateInput!) {
    performerCreate(input: $input) { ${PERSON_FIELDS} }
  }`);
  const PERFORMER_CREATED = gql(`query StashGifsPerformerCreated($id: ID!) { findPerformer(id: $id) { id created_at } }`);
  const PERFORMER_PICTURE = gql(`mutation StashGifsPerformerPicture($id: ID!, $image: String) {
    performerUpdate(input: { id: $id, image: $image }) { id image_path }
  }`);
  const PERFORMER_LOOKS = gql(`query StashGifsPerformerLooks($id: ID!, $performer: [ID!]) {
    findPerformer(id: $id) { id image_path tattoos piercings hair_color eye_color ethnicity fake_tits birthdate country career_start career_end alias_list height_cm measurements }
    findImages(image_filter: { performers: { value: $performer, modifier: INCLUDES } }, filter: { per_page: 3, sort: "random" }) { images { id paths { thumbnail } } }
    findScenes(scene_filter: { performers: { value: $performer, modifier: INCLUDES } }, filter: { per_page: 1, sort: "random" }) { scenes { id paths { screenshot } } }
  }`);
  const SCRAPE_PERFORMER = gql(`query StashGifsScrapePerformer($endpoint: String!, $id: String!) {
    scrapeSinglePerformer(source: { stash_box_endpoint: $endpoint }, input: { query: $id }) {
      remote_site_id images gender tattoos piercings hair_color eye_color ethnicity fake_tits birthdate death_date country career_start career_end aliases
      height weight measurements penis_length circumcised urls details tags { stored_id }
    }
  }`);

  const VOLUME_KEY = "stashgifs-page-volume";
  const storedVolume = () => {
    const value = Number(localStorage.getItem(VOLUME_KEY));
    return Number.isFinite(value) && value > 0 && value <= 1 ? value : 1;
  };

  const readJSON = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };
  const localSettings = () => readJSON(SETTINGS_KEY, {}) || {};
  const sameJSON = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function migrated(stored) {
    const { shortFormTag, randomLongScenesOnly, postButtonsOff, ...settings } = stored || {};
    if (settings.shortFormTags === undefined && shortFormTag !== undefined) settings.shortFormTags = shortFormTag ? [shortFormTag] : [];
    if (!settings.originalQuality) {
      delete settings.maxResolution;
      settings.originalQuality = true;
      localStorage.setItem(HD_KEY, "true");
    }
    if (!settings.feedsEmptied) {
      delete settings.feeds;
      delete settings.defaultFilter;
      settings.feedsEmptied = true;
    }
    if (settings.aiStudioSuggestions === undefined && settings.aiTagSuggestions !== undefined) settings.aiStudioSuggestions = settings.aiTagSuggestions;
    if (!settings.postDefaults2) {
      Object.assign(settings, {
        showSceneTitle: false, showStudioChips: false, showOCountButton: true, showRatingButton: true, showOpenButton: true,
        showBookmarkButton: false, showMarkerButton: false, showViewCountBadge: false,
      });
      settings.postDefaults2 = true;
    }
    if (!settings.ageDefault) {
      settings.showProductionAge = true;
      settings.ageDefault = true;
    }
    return settings;
  }

  function firstSettings(fromStash) {
    if (fromStash && typeof fromStash === "object") return migrated(fromStash);
    const local = localSettings();
    if (local.originalQuality && local.feedsEmptied && local.postDefaults2) return local;
    const found = migrated(local);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(found));
    return found;
  }

  function useSettings(client) {
    const fromStash = useStashConfiguration().data?.configuration?.plugins?.stashgifs?.settings;
    const [settings, setSettings] = useState(() => firstSettings(fromStash));
    const [loaded, setLoaded] = useState(false);
    const timer = useRef(null);
    useEffect(() => {
      let live = true;
      client.query({ query: PLUGIN_CONFIG, fetchPolicy: "no-cache" })
        .then((result) => {
          const stored = result.data.configuration.plugins?.stashgifs;
          if (!live || !stored?.settings || typeof stored.settings !== "object") return;
          const reset = !stored.settings.originalQuality;
          const emptied = !stored.settings.feedsEmptied;
          const buttonsOff = !stored.settings.postDefaults2;
          const found = migrated(stored.settings);
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(found));
          if (!reset && typeof stored.hdMode === "boolean") localStorage.setItem(HD_KEY, String(stored.hdMode));
          setSettings((old) => (sameJSON(old, found) ? old : found));
          if (reset || emptied || buttonsOff) save({});
        })
        .catch(() => {})
        .finally(() => { if (live) setLoaded(true); });
      return () => { live = false; };
    }, [client]);
    const save = useCallback((patch) => setSettings((old) => {
      const next = { ...old, ...patch };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        client.query({ query: PLUGIN_CONFIG, fetchPolicy: "no-cache" })
          .then((result) => result.data.configuration.plugins?.stashgifs || {})
          .then((stored) => {
            const input = {
              ...stored,
              settings: next,
              hdMode: localStorage.getItem(HD_KEY) !== "false",
              globalMuteState: localStorage.getItem(MUTE_KEY) !== "false",
              _version: 1,
            };
            return client.mutate({ mutation: CONFIGURE, variables: { input } });
          })
          .catch(() => {});
      }, 600);
      return next;
    }), [client]);
    return [settings, save, loaded];
  }

  const DISPLAY_KEYS = new Set(["showStudioChips", "showMalePerformers", "showFemalePerformers", "showOtherGenderPerformers",
    "showOCountButton", "showMarkerButton", "showOpenButton", "showOrganizedButton", "showRatingButton", "showViewCountBadge", "showProductionAge", "showSceneTitle", "showBookmarkButton",
    "showPerformerEmbellishment", "performerFaceSize", "autoHideSearchBar", "themeBackground", "themePrimary", "themeSecondary", "themeAccent", "themePreset", "postButtonOrder"])

  // UI size in percent, saved in this browser: 0 hides the buttons, post info and search bar; 100 is normal.
  const UI_SCALE_KEY = "stashgifs-page-ui-size";
  const savedUiScale = () => {
    const value = Number(localStorage.getItem(UI_SCALE_KEY) ?? 100);
    return Number.isFinite(value) ? Math.min(200, Math.max(0, value)) : 100;
  };
  const applyUiScale = (percent) => {
    const root = document.documentElement;
    root.style.setProperty("--sg-ui-scale", String(percent / 100));
    root.classList.toggle("sg-ui-off", percent === 0);
  };

  // Size of the performer photos on posts, in px (a plugin setting): 0 hides them, leaving a small ? for Who's this?.
  const FACE_SIZE = 64;
  const FACE_SIZE_MAX = 128;
  const faceSizeOf = (settings) => {
    const value = Number(settings.performerFaceSize ?? FACE_SIZE);
    return Number.isFinite(value) ? Math.min(FACE_SIZE_MAX, Math.max(0, value)) : FACE_SIZE;
  };
  const applyFaceSize = (px) => {
    const root = document.documentElement;
    root.style.setProperty("--sg-face-size", `${px}px`);
    root.classList.toggle("sg-faces-off", px === 0);
  };

  // The post's button column, by the setting that shows each, in the default order.
  const POST_BUTTONS = [["heart", "heart"], ["showBookmarkButton", "bookmark"], ["showMarkerButton", "marker"], ["showViewCountBadge", "views"],
    ["showOCountButton", "oCount"], ["showRatingButton", "rating"], ["showOrganizedButton", "organized"], ["showOpenButton", "open"]];
  const orderOf = (saved, keys) => [...(Array.isArray(saved) ? saved.filter((key) => keys.includes(key)) : []), ...keys]
    .filter((key, at, all) => all.indexOf(key) === at);
  const buttonOrder = (settings) => orderOf(settings.postButtonOrder, POST_BUTTONS.map(([key]) => key))
    .map((key) => POST_BUTTONS.find(([setting]) => setting === key)[1]);

  const clampSetting = (value, low, high, fallback) => Math.min(high, Math.max(low, Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback));
  const autoAddScore = (settings) => clampSetting(settings.aiAutoAddScore, 70, 99, 90);
  const autoAddShare = (settings) => clampSetting(settings.aiAutoAddShare, 50, 100, 80);

  function displayOf(settings) {
    return {
      studio: settings.showStudioChips === true,
      male: settings.showMalePerformers !== false,
      female: settings.showFemalePerformers !== false,
      other: settings.showOtherGenderPerformers !== false,
      oCount: settings.showOCountButton !== false,
      markerButton: settings.showMarkerButton === true,
      openButton: settings.showOpenButton !== false,
      organizedButton: settings.showOrganizedButton === true,
      rating: settings.showRatingButton !== false,
      views: settings.showViewCountBadge === true,
      age: settings.showProductionAge !== false,
      check: settings.showVerifiedCheck !== false,
      title: settings.showSceneTitle === true,
      order: buttonOrder(settings),
      markerTitles: settings.searchMarkersByName === true,
      tagSuggest: settings.aiTagSuggestions === true,
      tagAuto: settings.aiTagSuggestions === true && settings.aiAutoAddTags === true ? autoAddShare(settings) / 100 : null,
      studioSuggest: settings.aiStudioSuggestions === true,
      studioAuto: settings.aiStudioSuggestions === true && settings.aiAutoStudio === true,
      bookmark: settings.showBookmarkButton === true,
      tiers: settings.showPerformerEmbellishment === true,
      sceneTags: settings.showSceneTags === true,
      performerTags: settings.showPerformerTags === true,
    };
  }

  function useFeedSettings(settings) {
    const rest = Object.fromEntries(Object.entries(settings).filter(([key]) => !DISPLAY_KEYS.has(key)));
    const key = JSON.stringify(rest);
    return useMemo(() => rest, [key]);
  }

  function shownPerformers(performers, display, keep = null) {
    return performers.filter((performer) => {
      if (keep !== null && performer.id === keep) return true;
      const gender = performer.gender?.toUpperCase();
      if (!gender) return true;
      if (gender === "MALE") return display.male;
      if (gender === "FEMALE") return display.female;
      return display.other;
    });
  }

  function postTags(post, tags, display, favoriteId) {
    const first = post.kind === "marker" ? [post.shownTags[0]] : [];
    const extra = [
      ...(post.kind === "marker" && display.sceneTags ? post.scene?.tags || [] : []),
      ...(display.performerTags ? post.performers.flatMap((performer) => performer.tags || []) : []),
    ];
    const unique = new Map();
    for (const tag of [...first, ...tags, ...extra]) if (tag && tag.id !== favoriteId && !unique.has(tag.id)) unique.set(tag.id, tag);
    return [...unique.values()];
  }

  const seenIds = () => new Set(readJSON(SEEN_KEY, []));
  const seenOrder = () => new Map(readJSON(SEEN_KEY, []).map((key, index) => [key, index]));
  function markSeen(key) {
    const seen = readJSON(SEEN_KEY, []).filter((entry) => entry !== key);
    seen.push(key);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(seen.slice(-SEEN_MAX)));
    } catch {}
  }

  function component(name) {
    return api.components[name];
  }

  function Icon({ icon, className }) {
    const Native = component("Icon");
    return Native ? h(Native, { icon, className }) : h(FontAwesomeIcon, { icon, className });
  }

  const CAPS_KEY = "stashgifs-page-caps";
  function useRatingSystem() {
    const options = useStashConfiguration().data?.configuration?.ui?.ratingSystemOptions;
    const decimal = options?.type === "decimal";
    const precision = String(options?.starPrecision || "full").toLowerCase();
    return { options, decimal, precision, wholeStars: !decimal && precision === "full" };
  }

  function useStashActivity() {
    const ui = useStashConfiguration().data?.configuration?.ui || {};
    return { track: ui.trackActivity !== false, minimumPercent: Number(ui.minimumPlayPercent) || 0 };
  }

  const numberFormatOf = (prefs) => ({ notation: prefs.abbreviate ? "compact" : "standard", maximumFractionDigits: prefs.abbreviate ? 1 : 3 });

  function useStashPrefs() {
    const config = useStashConfiguration().data?.configuration;
    const face = config?.interface || {};
    const ui = config?.ui || {};
    return {
      studioAsText: face.showStudioAsText === true, abbreviate: ui.abbreviateCounters === true, sfw: face.sfwContentMode === true,
      childTags: ui.showChildTagContent === true, childStudios: ui.showChildStudioContent === true,
    };
  }

  const PERF_LOG = localStorage.getItem("stashgifs-page-perf") === "1";
  const perf = (...parts) => { if (PERF_LOG) console.info("[StashGifs]", ...parts); };

  const once = (run, keep) => {
    let found;
    return () => {
      found ??= run();
      return found.then(keep);
    };
  };
  const wrapStep = (length, step) => (index) => (length < 2 ? index : (index + step + length) % length);

  const visible = (colour) => Boolean(colour) && colour !== "transparent" && !/^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(colour);
  const channels = (colour) => {
    const [r, g, b, a = 1] = (String(colour).match(/[\d.]+/g) || []).map(Number);
    return Number.isFinite(b) ? { r, g, b, a } : null;
  };
  const colourful = (colour) => {
    const c = channels(colour);
    return c && c.a > 0.05 && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 50;
  };
  const solid = (colour) => {
    const c = channels(colour);
    return c ? `rgb(${c.r}, ${c.g}, ${c.b})` : null;
  };
  const firstStop = (image) => /rgba?\([^)]*\)/.exec(String(image))?.[0];
  const readableOn = (colour) => {
    const c = channels(colour);
    return c && 0.299 * c.r + 0.587 * c.g + 0.114 * c.b > 150 ? "#000" : "#fff";
  };

  const THEME_PROBE = '<button class="btn btn-primary">x</button><button class="btn btn-danger">x</button>'
    + '<div class="custom-control custom-switch"><input type="checkbox" class="custom-control-input" checked><label class="custom-control-label"></label></div>'
    + '<div class="progress"><div class="progress-bar"></div></div><span class="text-primary">x</span><span class="text-muted">x</span>'
    + '<div class="card">x</div><div class="modal-content">x</div><div class="dropdown-menu">x</div>';

  function themeLook() {
    const box = document.createElement("div");
    box.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;left:-9999px";
    box.innerHTML = THEME_PROBE;
    document.body.append(box);
    const read = (selector, pseudo) => getComputedStyle(box.querySelector(selector), pseudo);
    const button = read(".btn-primary");
    const toggle = read(".custom-control-label", "::before");
    const knob = read(".custom-control-label", "::after");
    const bar = read(".progress-bar");
    const card = read(".card");
    const surfaces = [card.backgroundColor, read(".modal-content").backgroundColor, read(".dropdown-menu").backgroundColor, getComputedStyle(document.body).backgroundColor];
    const found = {
      accentFromButton: channels(button.backgroundColor)?.a >= 0.6 && colourful(button.backgroundColor),
      accents: [button.backgroundColor, toggle.backgroundColor, firstStop(toggle.backgroundImage), firstStop(knob.backgroundImage), bar.backgroundColor, firstStop(bar.backgroundImage), button.color, button.borderTopColor, read(".text-primary").color],
      onButton: button.color,
      muted: read(".text-muted").color,
      danger: read(".btn-danger").backgroundColor,
      text: card.color,
      radius: card.borderTopLeftRadius,
    };
    box.remove();
    const accent = solid(found.accentFromButton ? found.accents[0] : found.accents.find(colourful) ?? (visible(found.accents[0]) && found.accents[0]));
    const surface = surfaces.find((colour) => channels(colour)?.a >= 0.6);
    return Object.fromEntries(Object.entries({
      "--sg-accent": accent,
      "--sg-on-accent": accent && (found.accentFromButton && visible(found.onButton) ? found.onButton : readableOn(accent)),
      "--sg-surface": surface && solid(surface),
      "--sg-text": visible(found.text) && found.text,
      "--sg-muted": visible(found.muted) && found.muted,
      "--sg-danger": colourful(found.danger) && solid(found.danger),
      "--sg-radius": Number.isFinite(Number.parseFloat(found.radius)) && found.radius,
    }).filter(([, value]) => value));
  }

  const LITE_KEY = "stashgifs-page-lite";
  const liteChoice = () => ["on", "off"].find((choice) => choice === localStorage.getItem(LITE_KEY)) ?? "auto";
  const LAYOUT_KEY = "stashgifs-page-layout";
  const PHONE_QUERY = "(pointer: coarse) and (max-width: 760px), (pointer: coarse) and (max-height: 500px)";
  const layoutChoice = () => ["phone", "desktop"].find((choice) => choice === localStorage.getItem(LAYOUT_KEY)) ?? "auto";
  const LayoutMode = React.createContext("desktop");
  const onPhone = () => Boolean(window.matchMedia?.(PHONE_QUERY).matches);

  function useLayout() {
    const [choice, setChoice] = useState(layoutChoice);
    const [touch, setTouch] = useState(onPhone);
    useEffect(() => {
      const query = window.matchMedia?.(PHONE_QUERY);
      if (!query) return undefined;
      const changed = () => setTouch(query.matches);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    }, []);
    const change = useCallback((next) => {
      if (next === "auto") localStorage.removeItem(LAYOUT_KEY);
      else localStorage.setItem(LAYOUT_KEY, next);
      setChoice(next);
    }, []);
    const auto = touch ? "phone" : "desktop";
    return { layout: choice === "auto" ? auto : choice, layoutChoice: choice, onLayout: change };
  }

  function isLiteDevice() {
    const choice = liteChoice();
    return choice === "on" || (choice === "auto" && slowDevice());
  }

  let liteDevice;
  function slowDevice() {
    if (liteDevice !== undefined) return liteDevice;
    const cores = navigator.hardwareConcurrency || 8;
    const memory = navigator.deviceMemory || 8;
    let software = false;
    try {
      const gl = document.createElement("canvas").getContext("webgl");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      const name = info ? info.UNMASKED_RENDERER_WEBGL : gl?.RENDERER;
      const renderer = gl ? String(gl.getParameter(name)) : "";
      software = !gl || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      software = true;
    }
    const asked = ["(prefers-reduced-motion: reduce)", "(prefers-reduced-data: reduce)", "(prefers-reduced-transparency: reduce)"].some((query) => window.matchMedia?.(query).matches);
    liteDevice = software || cores <= 2 || memory <= 2 || navigator.connection?.saveData === true || asked;
    return liteDevice;
  }

  const stillMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("sg-lite");

  const pickOther = (pool, last) => {
    const options = pool.length > 1 ? pool.filter((entry) => entry !== last) : pool;
    return options[Math.floor(Math.random() * options.length)];
  };

  const typing = (target) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

  const NOT_TEXT = /^(checkbox|radio|range|button|submit|reset|color|file|image)$/;
  const editingText = (element) => element instanceof HTMLElement
    && (element.isContentEditable || element.tagName === "TEXTAREA" || element.tagName === "SELECT" || (element.tagName === "INPUT" && !NOT_TEXT.test(element.type)));

  function useInteracting() {
    const [on, setOn] = useState(false);
    useEffect(() => {
      let frame = 0;
      const check = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const focused = document.activeElement;
          setOn((editingText(focused) && !focused.closest(".sg-search")) || document.body.classList.contains("modal-open") || Boolean(document.querySelector("body > .popover:not(.hover-popover-content)")));
        });
      };
      document.addEventListener("focusin", check);
      document.addEventListener("focusout", check);
      const observer = new MutationObserver(check);
      observer.observe(document.body, { childList: true, attributes: true, attributeFilter: ["class"] });
      check();
      return () => {
        cancelAnimationFrame(frame);
        document.removeEventListener("focusin", check);
        document.removeEventListener("focusout", check);
        observer.disconnect();
      };
    }, []);
    return on;
  }

  const { useLayoutEffect } = React;
  const MORE_ROOM = 96;

  function useFit(box, count) {
    const [fit, setFit] = useState(Infinity);
    const [width, setWidth] = useState(0);
    useEffect(() => {
      const element = box.current;
      if (!element) return undefined;
      const watcher = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
      watcher.observe(element);
      return () => watcher.disconnect();
    }, []);
    useLayoutEffect(() => setFit(Infinity), [count, width]);
    useLayoutEffect(() => {
      if (fit !== Infinity) return;
      const row = box.current?.querySelector(".react-select__value-container");
      if (!row) return;
      const edge = row.getBoundingClientRect().right - MORE_ROOM;
      const chips = [...row.querySelectorAll(".react-select__multi-value")];
      const fits = chips.findIndex((chip) => chip.getBoundingClientRect().right > edge);
      setFit(fits === -1 ? chips.length : fits);
    }, [fit]);
    return fit;
  }

  function SelectBox({ Select, multi, values, onChange, placeholder, people, className = "" }) {
    const box = useRef(null);
    const [open, setOpen] = useState(false);
    const fit = useFit(box, multi && !open ? values.length : -1);
    const shown = multi && !open ? values.slice(0, fit) : values;
    const hidden = values.slice(shown.length);
    const leave = (event) => { if (!box.current?.contains(event.relatedTarget)) setOpen(false); };
    return h("div", {
      ref: box, className: `sg-select${multi ? " sg-select-multi" : ""}${open ? " sg-open" : ""}${people ? " sg-select-people" : ""} ${className}`,
      onFocus: multi ? () => setOpen(true) : undefined, onBlur: multi ? leave : undefined,
    },
      h(Select, {
        isMulti: multi, ...(!multi && { creatable: false }), values: shown, noSelectionString: placeholder, menuPlacement: "top",
        onSelect: (items) => onChange(multi ? [...items, ...hidden] : items),
      }),
      hidden.length > 0 && h("button", {
        type: "button", className: "sg-select-more", title: `Show all ${values.length} ${people ? "performers" : "tags"}`,
        onClick: () => box.current?.querySelector("input")?.focus(),
      }, `+${hidden.length} more`));
  }

  function TitleBox({ value, placeholder, onSave }) {
    const [text, setText] = useState(value);
    useEffect(() => setText(value), [value]);
    return h("div", { className: "sg-select sg-edit sg-edit-inline sg-edit-title" },
      h("input", {
        type: "text", className: "sg-field", value: text, placeholder, "aria-label": placeholder,
        onChange: (event) => setText(event.target.value),
        onBlur: (event) => onSave(event.target.value),
        onKeyDown: (event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setText(value);
        },
      }));
  }

  // stashnet-client: start (kit/stashnet-client.js of the StashNet repo, copied by kit/sync.py: edit it there, not here)
  const STASHNET_PATH = "/plugins/stashnet";  // StashNet's page, for a link to it
  const STASHNET_DOCS = "https://evolite.github.io/stashnet/";
  const STASHNET_ASK = 'mutation StashNetAsk($args: Map) { runPluginOperation(plugin_id: "stashnet", args: $args) }';

  // { ask(args), health(), can(capability, minApi) } over `run(query, variables)`, which returns the mutation's
  // data (the tool-page kit's gql, or Apollo's client.mutate(...).then((r) => r.data)). health() is asked once and
  // shared until refresh is true; a failed ask isn't kept.
  function stashNetClient(run) {
    const ask = (args) => run(STASHNET_ASK, { args }).then((data) => data.runPluginOperation);
    let asked = null;
    const health = (refresh = false) => {
      if (refresh || !asked) asked = ask({ mode: "health" }).catch((e) => { asked = null; throw e; });
      return asked;
    };
    // whether StashNet's health answer offers a capability (a mode or a feature): detect features from the answer,
    // and only raise minApi for a change that breaks
    const can = (answer, capability, minApi = 2) =>
      (answer?.api ?? 0) >= minApi && (answer?.capabilities || []).includes(capability);
    return { ask, health, can };
  }

  // Every problem StashNet answers with (docs: developers/plugin-api-troubleshooting), in plain words with where to
  // fix it. The words name StashNet's own pages, so any plugin can show them.
  const STASHNET_PROBLEMS = {
    needs_numpy: ["StashNet couldn't install numpy, which it needs. It installs it once, with internet.", "getting-started/installation/"],
    ml_unreachable: ["StashNet can't reach the ML server. Is it running? Its address is in StashNet's plugin settings.", "getting-started/configuration/"],
    faces_model: ["The ML server can't run the performer model.", "getting-started/configuration/"],
    search_model: ["The ML server can't run the search model.", "getting-started/configuration/"],
    ocr_model: ["The ML server can't run the text reading model. Update it.", "features/text-reading/"],
    gallery_empty: ["StashNet has learned no performers yet. Run Update performer gallery on the StashNet page, or add a performer index.", "features/performers/"],
    not_learned: ["StashNet doesn't know this performer's face yet. Give them a clear profile picture or add them to scenes, then run Update performer gallery on the StashNet page.", "features/performers/"],
    no_face: ["No face is clear enough in this picture.", "features/performers/"],
    index_empty: ["StashNet has indexed nothing yet. Run Update search index on the StashNet page.", "features/similar/"],
    nothing_liked: ["Nothing rated, O-counted or hearted is in StashNet's search index yet.", "features/similar/#for-you"],
    has_markers: ["This scene already has markers. Suggestions are only made for scenes without.", null],
    no_markers: ["StashNet has no markers to learn from: too few in its search index share a primary tag. Add markers, then run Update search index on the StashNet page, or ask for tags by name.", "features/visual-search/"],
    unreadable: ["No picture can be read from this item: its file is gone or broken.", null],
    not_indexed: ["This was added since StashNet's last index update. Run Update search index on the StashNet page.", "features/similar/"],
    not_checked: ["StashNet hasn't checked your tags yet. Press Check tags.", "developers/plugin-api/#doubts"],
    not_video: ["This is a still image, or a scene without a file.", null],
    ocr_off: ["Text reading is off. Turn it on under Features on the StashNet page.", "features/text-reading/"],
    faces_off: ["Performers is off. Turn it on under Features on the StashNet page.", "features/performers/"],
    search_off: ["Visual search is off. Turn it on under Features on the StashNet page.", "features/similar/"],
    nothing_read: ["StashNet hasn't read any text yet. Run Read text on the StashNet page.", "features/text-reading/"],
    not_read: ["This was added or changed since StashNet last read text. Run Read text on the StashNet page.", "features/text-reading/"],
    too_long: ["This is longer than Text reading's longest scene or clip, so its text isn't read.", "features/text-reading/"],
    type_not_indexed: ["That kind isn't in StashNet's search index. Add it under Features → Visual search → Index.", "features/similar/"],
    index_unreachable: ["Couldn't download the index. Check the link.", "developers/index-format/"],
    not_an_index: ["That file isn't a performer index or a catalog.", "developers/index-format/"],
    wrong_model: ["That index was made with another model, so StashNet can't use it.", "developers/index-format/"],
    index_damaged: ["The download was damaged: it doesn't match the catalog. Try again later.", "developers/index-format/"],
    site_taken: ["Another performer index already uses that site.", "developers/index-format/"],
    catalog_unreachable: ["That catalog can't be reached right now, or isn't a catalog. Try again later.", "developers/index-format/"],
    not_removable: ["StashNet didn't add that folder, so it leaves it alone. Remove it by hand.", "developers/index-format/"],
    not_a_url: ["That isn't a web address: it starts with http:// or https://.", null],
  };

  // { text, docs } for a problem StashNet answered with; one it doesn't know yet (a newer StashNet) gets a general
  // sentence and the troubleshooting page, never the code itself
  function stashNetProblem(problem) {
    const [text, docs] = STASHNET_PROBLEMS[problem] || ["StashNet can't answer this right now. Its page says why.", "developers/plugin-api-troubleshooting/"];
    return { text, docs: docs && `${STASHNET_DOCS}${docs}` };
  }
  // stashnet-client: end

  const stashNetQueries = new Map();
  const stashNets = new WeakMap();
  function stashNetOf(client) {
    if (!stashNets.has(client)) {
      stashNets.set(client, stashNetClient((query, variables) => {
        if (!stashNetQueries.has(query)) stashNetQueries.set(query, gql(query));
        return client.mutate({ mutation: stashNetQueries.get(query), variables }).then((result) => result.data);
      }));
    }
    return stashNets.get(client);
  }
  const STASHNET_WAIT_MS = 60000;
  const askStashNet = (client, args) => {
    let timer;
    const late = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("StashNet didn't answer. Check that it's running in Stash, then try again.")), STASHNET_WAIT_MS);
    });
    return Promise.race([stashNetOf(client).ask(args), late]).finally(() => clearTimeout(timer));
  };

  const FACE_PROBLEMS = {
    plugin_missing: "Performer suggestions need the StashNet plugin.",
    plugin_disabled: "StashNet is turned off in Stash.",
    plugin_outdated: "This StashNet is too old for StashGifs.",
    plugin_unavailable: "Stash can't run the StashNet plugin. Reload plugins in Stash (Settings → Plugins).",
  };
  const faceProblem = (problem) => FACE_PROBLEMS[problem] ?? stashNetProblem(problem).text;
  const feedProblem = faceProblem;
  const COLD_START = new Set(["nothing_liked", "index_empty"]);
  const TAG_LIMIT = 8;

  const StashNetMissing = React.createContext(false);
  const stashNetMissing = (net) => Boolean(net?.fresh && net.problems?.all === "missing");

  function StashNetLink({ className, onClick, children, ...rest }) {
    return React.useContext(StashNetMissing)
      ? h("a", { href: STASHNET_TOPIC, target: "_blank", rel: "noopener noreferrer", className, onClick, ...rest }, children)
      : h(Link, { to: STASHNET_PATH, className, onClick, ...rest }, children);
  }

  const MlBadge = () => h(StashNetLink, { className: "sg-ml-badge", onClick: (event) => event.stopPropagation() }, h("span", { className: "sg-ml-text" }, "StashNet"));

  function withStashNetLinks(text) {
    return text.split(/(StashNet)/).map((part, index) => (part === "StashNet"
      ? h(StashNetLink, { key: index, className: "sg-stashnet-link" }, part)
      : part));
  }

  const NOTHING_READY = { forYou: false, similar: false, search: false, identify: false, text: false, studio: false };
  const STASHNET_GONE = {
    missing: "StashNet isn't installed, is turned off in Stash, or didn't answer.",
    outdated: "This StashNet is too old for StashGifs. Update it in Stash (Settings → Plugins).",
  };
  const readyProblem = (problem) => (problem ? STASHNET_GONE[problem] ?? stashNetProblem(problem).text : null);

  function readiness(health) {
    if (!health) return { ...NOTHING_READY, problems: { all: "missing" } };
    if ((health.api ?? 0) < MIN_STASHNET_API) return { ...NOTHING_READY, problems: { all: "outdated" } };
    const list = health.capabilities || [];
    const faces = health.faces?.problem ?? null;
    const search = health.search?.problem ?? null;
    const ocr = health.search?.ocr;
    const text = ocr?.on !== true ? "ocr_off" : ocr.problem ?? null;
    const all = ["needs_numpy", "ml_unreachable"].includes(faces) ? faces : null;
    return {
      forYou: list.includes("for_you") && !search, similar: list.includes("similar") && !search, search: list.includes("search") && !search,
      identify: list.includes("identify") && !faces, text: list.includes("text") && !text, studio: list.includes("studio") && !all,
      problems: { all, search, faces, text },
    };
  }

  const ANSWER_MS = 10 * 60 * 1000;
  const ANSWERS_KEEP = 200;
  const answers = new Map();
  function askCached(client, args, keepMs = ANSWER_MS) {
    const key = JSON.stringify(args);
    const kept = answers.get(key);
    if (kept && Date.now() - kept.at < keepMs) return kept.asked;
    const asked = askStashNet(client, args).then((answer) => {
      if (!answer || answer.problem) answers.delete(key);
      return answer;
    }, (error) => {
      answers.delete(key);
      throw error;
    });
    answers.delete(key);
    answers.set(key, { at: Date.now(), asked });
    if (answers.size > ANSWERS_KEEP) answers.delete(answers.keys().next().value);
    return asked;
  }

  const SIMILAR_TYPES = ["scene", "marker", "image"];
  const SIMILAR_LIMIT = 80;
  const similarTo = (client, item) => askCached(client, { mode: "similar", item, types: SIMILAR_TYPES, limit: SIMILAR_LIMIT, offset: 0 })
    .then((answer) => answer?.results || [], () => []);

  const PLUGINS_ON = gql(`query StashGifsPlugins { plugins { id enabled } }`);
  const stashNetInstalled = (client) => client.query({ query: PLUGINS_ON, fetchPolicy: "network-only" })
    .then(({ data }) => data.plugins.some((plugin) => plugin.id === "stashnet" && plugin.enabled), () => true);

  const HEALTH_MS = 30 * 60 * 1000;
  const HEALTH_RETRY_MS = 15 * 1000;
  function useStashNet(client) {
    const [caps, setCaps] = useState(() => {
      const kept = readJSON(CAPS_KEY, null);
      if (!kept) return undefined;
      const missing = kept.problems?.all === "missing";  // kept by an older StashGifs: ask again
      return !missing && Date.now() - (kept.checkedAt || 0) < HEALTH_MS ? { ...kept, fresh: true } : kept;
    });
    const [round, setRound] = useState(0);
    useEffect(() => {
      if (caps?.fresh) return undefined;
      let live = true;
      let timer;
      // no answer (StashNet updating or reloading, Stash busy) is shown but never kept, and asked again soon
      const ask = async () => {
        if (!await stashNetInstalled(client)) return readiness(null);
        const health = await askCached(client, { mode: "health" }, HEALTH_MS);
        if (!health) throw new Error("no answer");
        return readiness(health);
      };
      const check = (wait) => {
        ask().then((found) => {
          try { localStorage.setItem(CAPS_KEY, JSON.stringify({ ...found, checkedAt: Date.now() })); } catch { }
          if (live) setCaps({ ...found, fresh: true });
        }).catch(() => {
          if (!live) return;
          setCaps({ ...readiness(null), fresh: true });
          timer = setTimeout(() => check(Math.min(wait * 2, HEALTH_MS)), wait);
        });
      };
      check(HEALTH_RETRY_MS);
      return () => { live = false; clearTimeout(timer); };
    }, [client, round]);
    // ask StashNet again now, past the kept answer (Settings → Check again)
    const recheck = useCallback(() => {
      answers.delete(JSON.stringify({ mode: "health" }));
      setCaps((was) => (was ? { ...was, fresh: false } : was));
      setRound((n) => n + 1);
    }, []);
    return useMemo(() => caps && { ...caps, recheck }, [caps, recheck]);
  }

  const TAG_LOOKALIKES = 25;
  const TAG_SPREAD = 0.02;
  const TAG_MIN_SHARE = 0.15;
  const TAG_SHOWN = 5;

  async function suggestTags(client, item) {
    const self = (hit) => hit.type === item.type && String(hit.id) === String(item.id);
    const hits = (await similarTo(client, item)).filter((hit) => (hit.type === "marker" || hit.type === "image") && !self(hit)).slice(0, TAG_LOOKALIKES);
    if (hits.length === 0) return [];
    const markers = hits.filter((hit) => hit.type === "marker").map((hit) => hit.id);
    const images = hits.filter((hit) => hit.type === "image").map((hit) => hit.id);
    const { data } = await client.query({
      query: ITEM_TAGS, variables: { markers, images, withMarkers: markers.length > 0, withImages: images.length > 0 },
    });
    const tagsOf = new Map([
      ...(data.findSceneMarkers?.scene_markers || []).map((marker) => [`marker:${marker.id}`, [marker.primary_tag, ...marker.tags].filter(Boolean)]),
      ...(data.findImages?.images || []).map((image) => [`image:${image.id}`, image.tags]),
    ]);
    const best = hits[0].score;
    const totals = new Map();
    let weight = 0;
    for (const hit of hits) {
      const score = Math.exp((hit.score - best) / TAG_SPREAD);
      weight += score;
      for (const tag of new Map((tagsOf.get(`${hit.type}:${hit.id}`) || []).map((tag) => [tag.id, tag])).values()) {
        const entry = totals.get(tag.id) ?? { id: tag.id, name: tag.name, share: 0 };
        entry.share += score;
        totals.set(tag.id, entry);
      }
    }
    return [...totals.values()].map((tag) => ({ ...tag, share: tag.share / weight })).sort((a, b) => b.share - a.share);
  }

  const GUESS_QUERIES = {
    tag: gql(`query StashGifsGuessTags { findTags(filter: { per_page: 30, sort: "scenes_count", direction: DESC }) { tags { name } } }`),
    performer: gql(`query StashGifsGuessPerformers { findPerformers(filter: { per_page: 30, sort: "scenes_count", direction: DESC }) { performers { name } } }`),
  };
  const guessWords = {};
  const loadGuessWords = (client, kind) => (guessWords[kind] ??= client.query({ query: GUESS_QUERIES[kind] })
    .then(({ data }) => (kind === "tag" ? data.findTags.tags : data.findPerformers.performers).map((entry) => entry.name).filter((name) => name.length <= 18))
    .catch(() => []));

  const guessPause = (calm, partly) => {
    if (!calm) return 700;
    return partly ? 500 + Math.random() * 400 : 1300 + Math.random() * 700;
  };

  function typist(setText, start = "", held = null) {
    const state = { text: start, timer: null, live: true, guessing: false };
    const sleep = (ms) => new Promise((resolve) => { state.timer = setTimeout(resolve, ms); });
    const whileHeld = async () => {
      if (!state.live || !state.guessing || !held?.current) return;
      await sleep(150);
      return whileHeld();
    };
    const wait = async (ms) => {
      await sleep(ms);
      await whileHeld();
    };
    const show = (next) => {
      state.text = next;
      setText(next);
    };
    const type = async (word, pace = 60, length = 1) => {
      if (length > word.length || !state.live) return;
      show(word.slice(0, length));
      await wait(pace + Math.random() * pace);
      return type(word, pace, length + 1);
    };
    const erase = async () => {
      if (state.text.length === 0 || !state.live) return;
      show(state.text.slice(0, -1));
      await wait(30);
      return erase();
    };
    const guessRound = async (pool, last, calm) => {
      const word = pickOther(pool, last);
      const partly = calm && word.length > 5 && Math.random() < 0.5;
      await type(partly ? word.slice(0, Math.max(3, Math.round(word.length * (0.35 + Math.random() * 0.45)))) : word, calm ? 110 : 60);
      await wait(guessPause(calm, partly));
      await erase();
      await wait(calm ? 500 + Math.random() * 600 : 250);
      return word;
    };
    const guessLoop = (words, fallback, calm = false) => new Promise((resolve) => {
      const pool = words.length > 0 ? words : [fallback];
      state.guessing = true;
      const next = (last) => {
        if (!state.live) return resolve();
        guessRound(pool, last, calm).then(next, resolve);
      };
      next(null);
    });
    const stop = () => {
      state.live = false;
      clearTimeout(state.timer);
    };
    return { live: () => state.live, wait, show, type, erase, guessLoop, stop };
  }

  function GuessText({ kind, active, paused = false, still: stillText, target }) {
    const client = useApolloClient();
    const [typed, setTyped] = useState("");
    const typedRef = useRef("");
    const held = useRef(paused);
    held.current = paused;
    const still = stillMotion();
    const [settling, setSettling] = useState(false);
    useEffect(() => {
      if (active || still || target || !typedRef.current) return undefined;
      const rest = stillText.replace(/\?$/, "");
      if (typedRef.current === rest) return undefined;
      setSettling(true);
      const writer = typist((text) => {
        typedRef.current = text;
        setTyped(text);
      }, typedRef.current);
      void (async () => {
        await writer.erase();
        await writer.wait(120);
        await writer.type(rest, 45);
        if (writer.live()) setSettling(false);
      })();
      return () => {
        writer.stop();
        setSettling(false);
      };
    }, [active, still, target]);
    useEffect(() => {
      if (!active || still) return undefined;
      const writer = typist((text) => {
        typedRef.current = text;
        setTyped(text);
      }, typedRef.current, held);
      void (async () => {
        await writer.erase();
        if (target) {
          await writer.wait(150);
          await writer.type(target);
          return;
        }
        const words = await loadGuessWords(client, kind);
        if (kind === "performer" && writer.live()) {
          await writer.wait(150);
          await writer.type(stillText.replace(/\?$/, ""), 70);
          await writer.wait(1400);
          await writer.erase();
          await writer.wait(400);
        }
        if (writer.live()) await writer.guessLoop(words, stillText, kind === "performer");
      })();
      return writer.stop;
    }, [client, kind, active, still, target]);
    if ((!active && !settling) || still) return h("span", null, kind === "performer" && target && !target.endsWith("?") ? `${target}?` : target || stillText);
    return h("span", { "aria-label": target || stillText },
      h("span", { "aria-hidden": "true" }, typed),
      !settling && h("span", { className: `sg-tag-caret${paused && !target ? " sg-held" : ""}`, "aria-hidden": "true" }),
      kind === "performer" && typed && !typed.endsWith("?") && h("span", { "aria-hidden": "true" }, "?"));
  }


  function SuggestedTags({ looking, paused = false, tags, onAdd, renderAdded, divided }) {
    const held = useRef(paused);
    held.current = paused;
    const client = useApolloClient();
    const [typed, setTyped] = useState("");
    const [cursor, setCursor] = useState(looking ? "hash" : null);
    const [revealed, setRevealed] = useState(() => new Set());
    const revealedRef = useRef(revealed);
    const typedRef = useRef("");
    const tagsRef = useRef(tags);
    tagsRef.current = tags;
    const still = stillMotion();
    const tagsKey = tags.map((tag) => tag.id).join(",");
    useEffect(() => {
      if (still) return undefined;
      const writer = typist((text) => {
        typedRef.current = text;
        setTyped(text);
      }, typedRef.current, held);
      const { live, wait, show, type, erase } = writer;
      void (async () => {
        await erase();
        if (looking) {
          setCursor("hash");
          await writer.guessLoop(await loadGuessWords(client, "tag"), "looking");
          return;
        }
        const reveal = async (index) => {
          const tag = tagsRef.current[index];
          if (!tag || !live()) return;
          if (!revealedRef.current.has(tag.id)) {
            setCursor("hash");
            await type(tag.name);
            if (!live()) return;
            revealedRef.current = new Set([...revealedRef.current, tag.id]);
            setRevealed(revealedRef.current);
            show("");
            await wait(250);
          }
          return reveal(index + 1);
        };
        await reveal(0);
        if (!live()) return;
        await wait(200);
        if (!live()) return;
        setCursor((was) => (was ? "caret" : null));
        await wait(450);
        if (live()) setCursor(null);
      })();
      return writer.stop;
    }, [client, looking, tagsKey, still]);
    const wrap = (key, child) => h("span", { key, className: "sg-tag" }, h(Badge, { className: "tag-item", variant: "secondary" }, child));
    const shown = still && !looking ? tags : tags.filter((tag) => revealed.has(tag.id));
    const typing = still ? looking : Boolean(cursor);
    if (shown.length === 0 && !typing) return null;
    return h(React.Fragment, null,
      divided && h("span", { className: "sg-tag-divider", "aria-hidden": "true" }, "|"),
      shown.map((tag) => (tag.added ? renderAdded(tag) : wrap(`suggested:${tag.id}`, h("button", {
        type: "button", className: "sg-tag-suggested", onClick: () => onAdd(tag),
        title: `Suggested from similar posts (${Math.round(tag.share * 100)}% of them have it). Click to add.`, "aria-label": `Add suggested tag ${tag.name}`,
      }, h("span", { className: "sg-ml-text" }, "#"), tag.name)))),
      typing && wrap("typing", h("span", {
        className: "sg-tag-suggested sg-tag-guess", title: looking ? "Looking for tags in what is on screen" : undefined,
        "aria-label": looking ? "Looking for tags" : undefined,
      }, cursor !== "caret" && h("span", { className: "sg-ml-text" }, "#"), h("span", { "aria-hidden": "true" }, still ? "…" : typed), h("span", { className: `sg-tag-caret${paused && looking ? " sg-held" : ""}`, "aria-hidden": "true" }))));
  }

  const firstItem = (answer) => (answer && !answer.problem ? answer.items?.[0] ?? null : null);
  const readText = (client, item) => askCached(client, { mode: "text", item: { type: item.type, id: item.id }, names: ["performer"] }).then(firstItem, () => null);
  const readStudio = (client, item) => askCached(client, { mode: "studio", item: { type: item.type, id: item.id } }).then(firstItem, () => null);
  const hasStudio = (read) => Boolean(read) && "guess" in read;

  const readItemOf = (post) => {
    if (post.kind === "image") return { type: "image", id: post.image.id };
    return post.scene ? { type: "scene", id: post.scene.id } : null;
  };

  async function checkedGuess(client, read, studio) {
    const guess = read?.guess?.sure && read.guess.id !== studio?.id ? read.guess : null;
    if (!guess) return null;
    const family = await client.query({ query: STUDIO_FAMILY, variables: { id: guess.id } }).catch(() => null);
    const found = family?.data?.findStudio;
    if (studio && !read.studio?.host) {
      const related = found && (found.parent_studio?.id === studio.id || found.child_studios.some((child) => child.id === studio.id));
      if (related || guess.how !== "watermark") return null;
    }
    return found?.image_path ? { ...guess, image_path: found.image_path } : guess;
  }

  async function readPost(client, item, studio) {
    let read = await readText(client, item);
    if (!hasStudio(read)) read = (await readStudio(client, item)) ?? read;
    const guess = await checkedGuess(client, read, studio);
    const known = read?.new_studio;
    const newStudio = !guess && known && !sameName(known.name, studio?.name) ? { ...known, id: null } : null;
    return { studio: guess ?? newStudio, replaces: guess && read.studio && !read.studio.host ? read.studio : null, replacesHost: Boolean(guess && read.studio?.host) };
  }

  async function resolveStudio(client, wanted) {
    if (wanted.id) return { studio: { id: wanted.id, name: wanted.name, image_path: wanted.image_path }, created: false };
    const find = async (filter) => (await client.query({ query: FIND_STUDIO, variables: { filter }, fetchPolicy: "network-only" }))
      .data.findStudios.studios[0];
    const byName = (name) => find({ name: { value: name, modifier: "EQUALS" } });
    const existing = (wanted.stash_id && await find({ stash_ids_endpoint: { endpoint: wanted.endpoint, stash_ids: [wanted.stash_id], modifier: "EQUALS" } }))
      || await byName(wanted.name);
    if (existing) return { studio: existing, created: false };
    const parent = wanted.parent ? await byName(wanted.parent) : null;
    const input = {
      name: wanted.name, urls: (wanted.sites || []).map((site) => `https://${site}`),
      stash_ids: wanted.stash_id ? [{ endpoint: wanted.endpoint, stash_id: wanted.stash_id }] : [], ...(parent && { parent_id: parent.id }),
    };
    return { studio: (await client.mutate({ mutation: CREATE_STUDIO, variables: { input } })).data.studioCreate, created: true };
  }

  const yearsSince = (date) => {
    const born = new Date(date);
    if (Number.isNaN(born.getTime())) return null;
    const now = new Date();
    return now.getFullYear() - born.getFullYear() - (now < new Date(now.getFullYear(), born.getMonth(), born.getDate()) ? 1 : 0);
  };
  const DETAIL_FIELDS = {
    tattoos: (p) => p.tattoos,
    piercings: (p) => p.piercings,
    hair: (p) => p.hair_color,
    eyes: (p) => p.eye_color,
    ethnicity: (p) => p.ethnicity,
    breasts: (p) => p.fake_tits,
    height: (p) => {
      if (p.height_cm) return `${p.height_cm} cm`;
      return p.height && /^\d+$/.test(p.height) ? `${p.height} cm` : p.height;
    },
    measurements: (p) => p.measurements,
    born: (p) => p.birthdate,
    country: (p) => p.country,
    active: (p) => (p.career_start || p.career_end) && `${p.career_start || "?"}–${p.career_end || ""}`,
    aliases: (p) => (Array.isArray(p.alias_list) ? p.alias_list.join(", ") : p.aliases),
  };
  const breastsOf = (value) => {
    if (/^(true|yes|fake|augmented)$/i.test(value)) return "fake";
    if (/^(false|no|natural)$/i.test(value)) return "natural";
    return value;
  };

  function performerDetails(sources) {
    return Object.fromEntries(Object.entries(DETAIL_FIELDS).flatMap(([field, read]) => {
      const value = sources.map((source) => read(source)).find((found) => found != null && String(found).trim() !== "");
      return value == null ? [] : [[field, String(value).trim()]];
    }));
  }

  const SWATCHES = [
    [/black|dark/, "#1b1410"], [/brown|brunette|chestnut/, "#6b4423"], [/blond|gold/, "#e3c47a"], [/red|auburn|ginger/, "#a5442a"],
    [/gr[ae]y|silver/, "#9a9a9a"], [/white/, "#eeeeee"], [/blue/, "#3d7cc9"], [/green/, "#4f8a4b"], [/hazel|amber/, "#8e7344"],
    [/pink/, "#e88bb4"], [/purple|violet/, "#7a4fb0"],
  ];
  const swatchOf = (colour) => SWATCHES.find(([pattern]) => pattern.test(String(colour).toLowerCase()))?.[1] ?? null;

  const SPOTS = [
    [/lower back|tramp/, [[40, 80]]], [/back|spine/, [[40, 58]]], [/neck|throat/, [[40, 29]]], [/ear/, [[28, 15], [52, 15]]],
    [/lip|tongue|mouth|nose|face|eyebrow|cheek|chin|labret|septum|monroe/, [[40, 18]]], [/head/, [[40, 10]]],
    [/shoulder/, [[23, 36], [57, 36]]], [/nipple|breast|chest|boob/, [[34, 46], [46, 46]]], [/rib|side/, [[29, 58], [51, 58]]],
    [/navel|belly|stomach|tummy|abdomen/, [[40, 66]]], [/hip|pelvi|groin|pubic|vagina|clit|hood|labia/, [[40, 84]]],
    [/wrist|forearm/, [[17, 74], [63, 74]]], [/hand|finger|knuckle/, [[17, 88], [63, 88]]], [/arm|bicep/, [[17, 52], [63, 52]]],
    [/ankle|foot|feet|toe/, [[32, 160], [48, 160]]], [/calf|shin|knee|leg/, [[32, 128], [48, 128]]], [/thigh|butt|ass/, [[32, 102], [48, 102]]],
  ];
  function marksOf(text) {
    if (!text || /^(none|no|n\/a|-)$/i.test(text.trim())) return [];
    const parts = text.includes(";") ? text.split(";") : text.split(/,(?=\s*(?:left|right|upper|lower|both)\b)/i);
    return parts.map((part) => part.trim()).filter(Boolean).map((part) => {
      const lower = part.toLowerCase();
      const spot = SPOTS.find(([pattern]) => pattern.test(lower));
      let side = null;
      if (/\bleft\b/.test(lower)) side = 1;
      else if (/\bright\b/.test(lower)) side = 0;
      let points = [];
      if (spot) points = side == null || spot[1].length === 1 ? spot[1] : [spot[1][side]];
      const [where, ...what] = part.split(/,\s*|:\s*/);
      const label = what.length > 0 && spot?.[0].test(where.toLowerCase()) ? `${where} · ${what.join(", ")}` : part;
      return { label: label.charAt(0).toUpperCase() + label.slice(1), points };
    });
  }

  function countryOf(code) {
    const text = String(code).trim();
    if (!/^[A-Za-z]{2}$/.test(text)) return text;
    const upper = text.toUpperCase();
    const flag = String.fromCodePoint(...[...upper].map((letter) => 0x1f1a5 + letter.codePointAt(0)));
    let name = upper;
    try { name = new Intl.DisplayNames([navigator.language || "en"], { type: "region" }).of(upper) || upper; } catch { }
    return `${flag} ${name}`;
  }

  function BodyMap({ marks }) {
    return h("svg", { className: "sg-sheet-body", viewBox: "0 0 80 170", "aria-hidden": "true" },
      h("g", { className: "sg-sheet-figure" },
        h("circle", { cx: 40, cy: 15, r: 12 }), h("rect", { x: 26, y: 30, width: 28, height: 58, rx: 11 }),
        h("rect", { x: 12, y: 32, width: 10, height: 56, rx: 5 }), h("rect", { x: 58, y: 32, width: 10, height: 56, rx: 5 }),
        h("rect", { x: 27, y: 86, width: 11, height: 78, rx: 5.5 }), h("rect", { x: 42, y: 86, width: 11, height: 78, rx: 5.5 })),
      marks.flatMap((mark, index) => mark.points.map(([cx, cy]) => h("circle", { key: `${index}:${cx}:${cy}`, cx, cy, r: mark.kind === "tattoo" ? 4.5 : 3.2, className: `sg-sheet-dot sg-sheet-${mark.kind}` }))));
  }

  function PerformerSheet({ title, source, details }) {
    const age = details.born ? yearsSince(details.born) : null;
    const body = [details.measurements, details.breasts && breastsOf(details.breasts)].filter(Boolean).join(" · ");
    const stats = [["Age", age != null ? String(age) : details.born], ["From", details.country && countryOf(details.country)], ["Height", details.height], ["Body", body], ["Ethnicity", details.ethnicity], ["Active", details.active]]
      .filter(([, value]) => value);
    const looks = [["Hair", details.hair], ["Eyes", details.eyes]].filter(([, value]) => value);
    const marks = [...marksOf(details.tattoos).map((mark) => ({ ...mark, kind: "tattoo" })), ...marksOf(details.piercings).map((mark) => ({ ...mark, kind: "piercing" }))];
    return h(React.Fragment, null,
      h("h3", null, title),
      h("p", null, source),
      h("div", { className: "sg-sheet-top" },
        marks.some((mark) => mark.points.length > 0) && h(BodyMap, { marks }),
        h("div", { className: "sg-sheet-stats" },
          stats.map(([label, value]) => h("div", { key: label, className: "sg-sheet-stat" }, h("span", null, label), h("b", null, value))),
          looks.length > 0 && h("div", { className: "sg-sheet-chips" }, looks.map(([label, value]) => h("span", { key: label, className: "sg-sheet-chip" },
            swatchOf(value) && h("span", { className: "sg-sheet-swatch", style: { background: swatchOf(value) } }), h("span", { className: "sg-sheet-label" }, label), ` ${value}`))))),
      marks.length > 0 && h("div", { className: "sg-sheet-chips" }, marks.map((mark, index) => h("span", { key: index, className: "sg-sheet-chip", title: mark.kind === "tattoo" ? "Tattoo" : "Piercing" },
        h("span", { className: `sg-sheet-key sg-sheet-${mark.kind}` }), mark.label))),
      details.aliases && h("p", { className: "sg-sheet-aka" }, "Also known as ", h("span", null, details.aliases)));
  }

  const MAX_EDGE = 1280;
  const FACE_LIMIT = 3;
  const ON_SCREEN_SURE = 0.9;
  const onScreenScore = (score) => (score >= 0.6 ? 0.99 : Math.max(score, ON_SCREEN_SURE));
  const LOOK_AGAIN_MS = 3000;
  const AUTO_GAP = 2000;
  const AUTO_AT = [2500, 5000, 9000];
  const nothingFound = new Set();
  const QUIET_AFTER_CLOSE = 30_000;

  function captureFrame(root) {
    if (!root) return null;
    const video = [...root.querySelectorAll("video")].find((element) => element.readyState >= 2 && element.videoWidth > 0);
    const image = [...root.querySelectorAll("img.sg-poster")]
      .filter((element) => element.complete && element.naturalWidth > 0)
      .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight)[0];
    const source = video ?? image;
    if (!source) return null;
    const width = video ? video.videoWidth : image.naturalWidth;
    const height = video ? video.videoHeight : image.naturalHeight;
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  const jpegOf = (canvas, quality) => canvas.toDataURL("image/jpeg", quality).split(",")[1];

  function cropFace(frame, box) {
    if (box.length < 4) return null;
    const [x1, y1, x2, y2] = box;
    const side = Math.min(Math.max(x2 - x1, y2 - y1) * 1.3, frame.width, frame.height);
    if (!side || side <= 0) return null;
    const left = Math.min(Math.max(0, (x1 + x2) / 2 - side / 2), frame.width - side);
    const top = Math.min(Math.max(0, (y1 + y2) / 2 - side / 2), frame.height - side);
    const out = document.createElement("canvas");
    out.width = 256;
    out.height = 256;
    out.getContext("2d")?.drawImage(frame, left, top, side, side, 0, 0, 256, 256);
    return { src: out.toDataURL("image/jpeg", 0.9), whole: false };
  }

  async function unknownFaces(client, root, threshold = 0) {
    const video = root?.querySelector("video");
    if (video && !(video.readyState >= 2 && video.videoWidth > 0)) return [];
    const frame = captureFrame(root);
    if (!frame) return [];
    const result = await askStashNet(client, { mode: "identify", image: jpegOf(frame, 0.9), exclude_ids: [], limit: 1 });
    const area = ([x1, y1, x2, y2]) => (x2 - x1) * (y2 - y1);
    return (result?.faces || [])
      .filter((found) => (found.box || []).length >= 4 && !(found.matches || []).some((match) => (match.handle ? onScreenScore(match.score) : match.score) >= threshold))
      .sort((a, b) => area(b.box) - area(a.box))
      .map((found) => ({ box: found.box, src: cropFace(frame, found.box)?.src }))
      .filter((found) => found.src);
  }

  const sameFace = (a, b) => {
    const [x, y] = [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2];
    return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
  };

  function smallFrame(frame) {
    const out = document.createElement("canvas");
    out.width = 320;
    out.height = Math.round(320 * frame.height / frame.width);
    out.getContext("2d")?.drawImage(frame, 0, 0, out.width, out.height);
    return { src: out.toDataURL("image/jpeg", 0.85), whole: true };
  }

  const sameName = (a, b) => Boolean(a && b) && a.trim().toLowerCase() === b.trim().toLowerCase();
  function onPost(match, people) {
    const ids = new Set((match.stash_ids || []).map((id) => id.stash_id));
    return people.some((person) => person.id === match.id || sameName(person.name, match.name)
      || (person.stash_ids || []).some((id) => ids.has(id.stash_id)));
  }

  function bestMatches(found, frame, exclude, people = []) {
    const skip = new Set(exclude);
    const whole = smallFrame(frame);
    const crops = found.map((face) => cropFace(frame, face.box || [])
      || (face.picture ? { src: `data:image/jpeg;base64,${face.picture}`, whole: false } : null));
    const others = crops.filter(Boolean);
    const best = new Map();
    found.forEach((face, index) => {
      const own = crops[index];
      const frames = own ? [own, ...others.filter((crop) => crop !== own), whole] : [whole, ...others];
      for (const found of face.matches || []) {
        const match = found.handle ? { ...found, face: found.score, score: onScreenScore(found.score) } : found;
        if (skip.has(match.id) || onPost(match, people) || (best.get(match.id)?.score ?? -1) >= match.score) continue;
        best.set(match.id, { ...match, frames });
      }
    });
    return [...best.values()].sort((a, b) => b.score - a.score).slice(0, FACE_LIMIT);
  }

  const NO_FRAME = "Wait for the media to load, then try again.";

  async function identifyFaces(client, root, exclude, item, people, reading) {
    const frame = captureFrame(root);
    if (!frame) throw new Error(NO_FRAME);
    return identifyFrame(client, frame, exclude, item, people, reading);
  }

  const textKey = (text) => String(text || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const NOTHING_WRITTEN = { people: [], text: "", seen: [], profiles: [], cam: false };
  const READ_MAX = 120;
  const READ_LINES = 6;
  const hostKey = (url) => {
    try { return textKey(new URL(url).hostname.replace(/^www\./, "")); } catch { return ""; }
  };
  const seenOn = (read, links = []) => {
    const handles = [...new Map((read.handles || []).map((handle) => [handle.handle, handle])).values()].map(({ handle, host, url }) => ({ handle, host, url }));
    const handleKeys = new Set(handles.map((handle) => textKey(handle.handle)));
    const lines = distinctLines(read.text || []).filter((line) => !handleKeys.has(textKey(line))).slice(0, READ_LINES)
      .map((line) => (line.length > READ_MAX ? `${line.slice(0, READ_MAX - 1)}…` : line));
    const handleUrls = new Set(handles.map((handle) => handle.url).filter(Boolean));
    const sites = [...new Map(links.filter((link) => link.url && !handleUrls.has(link.url)).map((link) => [link.url, link])).values()];
    return handles.length > 0 || lines.length > 0 ? [{ handles, lines, sites }] : [];
  };
  const marked = (line, name) => {
    const words = new Set(textKey(name).length > 0 ? String(name).split(/\s+/).map(textKey).filter((word) => word.length >= 3) : []);
    if (words.size === 0) return line;
    return line.split(/(\s+)/).map((part, index) => (words.has(textKey(part)) ? h("mark", { key: index }, part) : part));
  };
  const external = () => h(Icon, { icon: Solid.faArrowUpRightFromSquare || Solid.faExternalLinkAlt });
  const siteFor = (seen, line) => {
    const key = textKey(line);
    return seen[0].sites.find((link) => { const host = hostKey(link.url); return host && (key === host || (key.length >= 4 && host.startsWith(key))); });
  };
  const readLines = (seen, name) => seen.length > 0 && seen[0].lines.length > 0 && seen[0].lines.map((line, index) => {
    const site = siteFor(seen, line);
    return h("p", { key: index }, site
      ? h("a", { href: site.url, target: "_blank", rel: "noopener noreferrer", title: `Open ${site.name || site.url}` }, marked(line, name), " ", external())
      : marked(line, name));
  });
  const readLinks = (seen, profiles = []) => {
    const links = [
      ...profiles.map((profile) => ({ url: profile.url, label: `@${profile.handle}`, host: profile.host })),
      ...(seen[0]?.handles || []).filter((handle) => handle.url).map((handle) => ({ url: handle.url, label: `@${handle.handle}`, host: handle.host })),
      ...(seen[0]?.sites || []).map((link) => ({ url: link.url, label: link.kind === "studio" ? new URL(link.url).hostname.replace(/^www\./, "") : link.name || hostKey(link.url) })),
    ];
    return [...new Map(links.filter((link) => link.url).map((link) => [link.url, link])).values()];
  };
  const LINKS_SHOWN = 3;
  function LinkRow({ links }) {
    const [all, setAll] = useState(false);
    if (links.length === 0) return null;
    const shown = all ? links : links.slice(0, LINKS_SHOWN);
    return h("div", { className: `sg-faces-links${all ? " sg-all" : ""}` },
      shown.map((link) => h(Badge, { key: link.url, className: "tag-item sg-faces-link", variant: "secondary" },
        h("a", { href: link.url, target: "_blank", rel: "noopener noreferrer", title: `Open ${link.url}` },
          h("span", { className: "sg-faces-link-label" }, link.label), link.host && h("span", { className: "sg-faces-link-host" }, link.host), external()))),
      !all && links.length > LINKS_SHOWN && h(Badge, { className: "tag-item sg-faces-link sg-faces-more", variant: "secondary" },
        h("button", { type: "button", onClick: () => setAll(true), "aria-label": `Show ${links.length - LINKS_SHOWN} more links` }, `+${links.length - LINKS_SHOWN}`)));
  }
  const editDistance = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      row = next;
    }
    return row[b.length];
  };
  const alike = (a, b) => a.includes(b) || b.includes(a) || editDistance(a, b) <= Math.max(1, Math.floor(Math.min(a.length, b.length) / 5));
  const distinctLines = (lines) => lines.map((line) => line.replace(/\s+/g, " ").trim()).reduce((kept, line) => {
    const key = textKey(line);
    return !key || kept.some((other) => alike(textKey(other), key)) ? kept : [...kept, line];
  }, []);
  const withSeen = (matches, seen, cam) => Object.assign(matches, { seen: seen || [], cam: cam === true });


  const NAME_SCORES = { handle: 0.6, name: 0.5, alias: 0.45 };
  const nameScore = (person) => NAME_SCORES[person.via] - (person.shared ? 0.1 : 0);

  async function writtenPerformers(client, item) {
    if (item?.type !== "scene" && item?.type !== "image") return NOTHING_WRITTEN;
    const read = await readText(client, item);
    if (!read) return NOTHING_WRITTEN;
    const studioLinks = hasStudio(read) ? [] : (await readStudio(client, item))?.links || [];
    const links = [...(read.links || []), ...studioLinks];
    const found = (read.found || []).filter((entry) => entry.kind === "performer");
    const fullName = (entry) => entry.key === textKey(entry.name);
    const insideLonger = (entry) => found.some((other) => other !== entry && other.key.length > entry.key.length && other.key.includes(entry.key));
    const hits = [
      ...found.filter((entry) => fullName(entry) || (entry.key.length >= 8 && !insideLonger(entry)))
        .map((entry) => ({ id: String(entry.id), name: entry.name, via: fullName(entry) ? "name" : "alias", key: entry.key })),
      ...(read.handles || []).filter((handle) => handle.performer)
        .map((handle) => ({ id: String(handle.performer.id), name: handle.performer.name, via: "handle", handle: handle.handle, key: textKey(handle.handle) })),
    ];
    const owners = (key) => new Set(hits.filter((hit) => hit.key === key).map((hit) => hit.id)).size;
    const people = new Map();
    for (const hit of hits.map((hit) => ({ ...hit, shared: owners(hit.key) > 1 }))) {
      if (!people.has(hit.id) || nameScore(hit) > nameScore(people.get(hit.id))) people.set(hit.id, hit);
    }
    const profiles = (read.handles || []).filter((handle) => handle.url).map((handle) => ({
      handle: handle.handle, host: handle.host, url: handle.url, id: handle.performer ? String(handle.performer.id) : null,
      stashIds: (handle.new_performer?.stash_ids || []).map((id) => id.stash_id),
    }));
    return { people: [...people.values()], text: textKey((read.text || []).join(" ")), seen: seenOn(read, links), profiles, cam: read.cam === true };
  }

  const profilesOf = (match, profiles) => {
    const ids = new Set((match.stash_ids || []).map((id) => id.stash_id));
    const found = profiles.filter((profile) => (match.local && profile.id === String(match.id)) || profile.stashIds.some((id) => ids.has(id)));
    return found.length > 0 ? { ...match, profiles: found } : match;
  };

  function withWritten(matches, written, frame, exclude, people, sureScore) {
    const named = new Set(written.people.map((person) => person.id));
    const nameShown = (match) => Boolean(match.handle) || (match.local && named.has(String(match.id)))
      || (textKey(match.name).length >= 6 && written.text.includes(textKey(match.name)));
    const flagged = matches.map((match) => (nameShown(match) ? { ...match, written: true } : match))
      .filter((match) => match.written || match.score >= sureScore);
    const sure = flagged.some((match) => match.score >= sureScore);
    const skip = new Set([...exclude.map(String), ...flagged.filter((match) => match.local).map((match) => String(match.id))]);
    const extra = sure ? [] : written.people.filter((person) => !skip.has(person.id) && !onPost({ ...person, stash_ids: [] }, people))
      .map((person) => ({ id: person.id, name: person.name, ...(person.handle && { handle: person.handle }), local: true, score: nameScore(person), nameOnly: true, written: true, frames: [smallFrame(frame)] }))
      .sort((a, b) => b.score - a.score);
    const lifted = flagged.map((match) => (match.written && match.score != null ? { ...match, face: match.face ?? match.score, score: onScreenScore(match.face ?? match.score) } : match));
    const ordered = [...lifted.filter((match) => match.written), ...extra, ...lifted.filter((match) => !match.written)].slice(0, FACE_LIMIT);
    return withSeen(ordered.map((match) => profilesOf(match, written.profiles)), written.seen, written.cam);
  }

  async function lookedFor(client, frame, found, people) {
    const all = people.length === 0 ? found : (await askStashNet(client, { mode: "identify", image: jpegOf(frame, 0.9), exclude_ids: [], limit: FACE_LIMIT }).catch(() => null))?.faces ?? found;
    const area = ([x1, y1, x2, y2]) => (x2 - x1) * (y2 - y1);
    const faces = all
      .filter((face) => face.box?.length >= 4 && !(face.matches || []).some((match) => onPost(match, people)))
      .sort((a, b) => area(b.box) - area(a.box))
      .slice(0, FACE_LIMIT)
      .map((face) => ({ box: face.box }));
    return { faces, width: frame.width, height: frame.height };
  }

  async function identifyFrame(client, frame, exclude, item, people, reading) {
    let result;
    const written = reading?.text ? writtenPerformers(client, item) : Promise.resolve(NOTHING_WRITTEN);
    try {
      result = await askStashNet(client, { mode: "identify", image: jpegOf(frame, 0.9), exclude_ids: exclude, limit: FACE_LIMIT, ...(item && { item }), ...(reading?.genders && { genders: reading.genders }) });
    } catch (error) {
      console.warn("ML performer suggestions failed", error);
      const health = await askStashNet(client, { mode: "health" }).catch(() => null);
      throw new Error(faceProblem(health?.problem ?? health?.faces?.problem ?? "plugin_unavailable"));
    }
    if (result?.problem) throw new Error(faceProblem(result.problem));
    const threshold = reading?.threshold ?? 0;
    const matches = bestMatches(result?.faces || [], frame, exclude, people);
    const shown = withWritten(matches, await written, frame, exclude, people, threshold);
    if (shown.length === 0) shown.looked = await lookedFor(client, frame, result?.faces || [], people);
    return shown;
  }

  async function autoFaces(client, root, exclude, item, people = [], reading = null) {
    const frame = captureFrame(root);
    if (!frame) return null;
    const skip = new Set(exclude);
    const quick = await askStashNet(client, { mode: "identify", image: jpegOf(frame, 0.85), exclude_ids: exclude, limit: FACE_LIMIT, ...(reading?.genders && { genders: reading.genders }) });
    if (!(quick?.faces || []).some((face) => (face.matches || []).some((match) => !skip.has(match.id) && !onPost(match, people)))) return null;
    return identifyFaces(client, root, exclude, item, people, reading);
  }

  const SITE_LABELS = { "stashdb.org": "StashDB", "fansdb.cc": "FansDB" };
  function siteOf(endpoint) {
    try {
      const url = new URL(endpoint);
      return { origin: url.origin, label: SITE_LABELS[url.hostname] ?? url.hostname };
    } catch {
      return null;
    }
  }
  const matchName = (match) => (match.disambiguation ? `${match.name} (${match.disambiguation})` : match.name);
  function matchSource(match) {
    if (match.local) return "In your Stash";
    const sites = (match.stash_ids || []).map((id) => siteOf(id.endpoint)?.label).filter(Boolean).join(" + ");
    return sites ? `New from ${sites}` : "New";
  }
  function matchLinks(match) {
    const sites = (match.stash_ids || []).flatMap((id) => {
      const site = siteOf(id.endpoint);
      return site ? [{ label: site.label, href: stashBoxUrl(site.origin, "performers", id.stash_id), icon: `${site.origin}/favicon.ico` }] : [];
    });
    return match.local ? [{ label: "Stash", to: stashPath.performer(match.id) }, ...sites] : sites;
  }
  const scoreHue = (score) => Math.round(Math.min(1, Math.max(0, (score - 0.25) / 0.4)) * 120);
  const scoreColor = (score) => `hsl(${scoreHue(score)}, 65%, 42%)`;
  const scoreText = (score) => `hsl(${scoreHue(score)}, 80%, 65%)`;

  const scrapeSite = (client, { endpoint, stash_id: stashId }) => client.query({ query: SCRAPE_PERFORMER, variables: { endpoint, id: stashId }, fetchPolicy: "no-cache" })
    .then(({ data }) => data.scrapeSinglePerformer.find((candidate) => candidate.remote_site_id === stashId));

  const GENDERS = ["MALE", "FEMALE", "TRANSGENDER_MALE", "TRANSGENDER_FEMALE", "INTERSEX", "NON_BINARY"];
  const CIRCUMCISED = ["CUT", "UNCUT"];
  const SCRAPED_TEXT = ["birthdate", "death_date", "country", "ethnicity", "hair_color", "eye_color", "measurements", "fake_tits", "career_start", "career_end", "tattoos", "piercings", "details"];
  const oneOf = (list, value) => list.find((entry) => entry === value?.toUpperCase().replace(/[\s-]+/g, "_"));
  function scrapedInput(people, name) {
    const first = (field) => people.map((person) => String(person[field] ?? "").trim()).find(Boolean);
    const amount = (field) => Number.parseFloat(first(field)) || undefined;
    const whole = (field) => Math.round(amount(field) ?? 0) || undefined;
    const every = (read) => [...new Set(people.flatMap(read).filter(Boolean))];
    const aliases = new Map(every((person) => (person.aliases || "").split(",").map((alias) => alias.trim())).map((alias) => [alias.toLowerCase(), alias]));
    aliases.delete(name.toLowerCase());
    const input = {
      ...Object.fromEntries(SCRAPED_TEXT.map((field) => [field, first(field)])),
      gender: oneOf(GENDERS, first("gender")),
      circumcised: oneOf(CIRCUMCISED, first("circumcised")),
      height_cm: whole("height"),
      weight: whole("weight"),
      penis_length: amount("penis_length"),
      alias_list: [...aliases.values()],
      urls: every((person) => person.urls || []),
      tag_ids: every((person) => (person.tags || []).map((tag) => tag.stored_id)),
    };
    return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined && value.length !== 0));
  }

  async function createPerformer(client, match, stashIds) {
    const basic = { name: match.name, disambiguation: match.disambiguation || undefined, image: match.image_url, stash_ids: stashIds.map(({ endpoint, stash_id }) => ({ endpoint, stash_id })) };
    const create = async (input) => (await client.mutate({ mutation: CREATE_PERFORMER, variables: { input } })).data.performerCreate;
    const settled = await Promise.allSettled(stashIds.map((id) => scrapeSite(client, id)));
    const people = settled.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []));
    if (people.length > 0) {
      try {
        return { performer: await create({ ...scrapedInput(people, match.name), ...basic }), created: true };
      } catch (error) {
        console.warn("Creating the performer with scraped details failed", error);
      }
    }
    return { performer: await create(basic), created: true, bare: stashIds.length > 0 };
  }

  async function resolveMatch(client, match) {
    const find = async (filter) => (await client.query({ query: FIND_PERFORMER, variables: { filter }, fetchPolicy: "network-only" }))
      .data.findPerformers.performers[0];
    if (match.local) {
      const known = await client.query({ query: PERFORMER_BY_ID, variables: { id: match.id } }).then(({ data }) => data.findPerformer, () => null);
      return { performer: known ?? { id: match.id, name: match.name, image_path: stashPath.performerImage(match.id) }, created: false };
    }
    const stashIds = match.stash_ids || [];
    for (const stashId of stashIds) {
      const existing = await find({ stash_ids_endpoint: { endpoint: stashId.endpoint, stash_ids: [stashId.stash_id], modifier: "EQUALS" } });
      if (existing) return { performer: existing, created: false };
    }
    if (stashIds.length === 0) {
      const existing = await find({ name: { value: match.name, modifier: "EQUALS" } });
      if (existing) return { performer: existing, created: false };
    }
    return createPerformer(client, match, stashIds);
  }

  const lookCache = new Map();
  function matchLooks(client, match) {
    const key = match.local ? `local:${match.id}` : match.id;
    if (!lookCache.has(key)) lookCache.set(key, loadMatchLooks(client, match));
    return lookCache.get(key);
  }
  function loadMatchLooks(client, match) {
    const own = match.local
      ? client.query({ query: PERFORMER_LOOKS, variables: { id: match.id, performer: [match.id] } }).then(({ data }) => ({
        person: data.findPerformer,
        pictures: [data.findPerformer?.image_path],
        extra: [...data.findImages.images.map((image) => image.paths.thumbnail), ...data.findScenes.scenes.map((scene) => scene.paths.screenshot)],
      }))
      : Promise.resolve({ person: null, pictures: [match.image_url], extra: [] });
    const sites = (match.stash_ids || []).map((id) => scrapeSite(client, id)
      .then((found) => ({ person: found, pictures: found?.images ?? [], extra: [] })));
    const gather = (results) => ({
      pictures: [...new Set([...results.flatMap((result) => result.pictures), ...results.flatMap((result) => result.extra)]
        .filter((url) => url && !url.includes("default=true")))].slice(0, 12),
      details: performerDetails(results.map((result) => result.person).filter(Boolean)),
    });
    const all = Promise.allSettled([own, ...sites]).then((settled) => gather(settled.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []))));
    return { first: own.then((result) => gather([result]), () => gather([])), all };
  }

  const portraitPools = new Map();
  function portraitPool(client, genders) {
    const key = genders?.length ? [...genders].sort((a, b) => a.localeCompare(b)).join(",") : "any";
    if (!portraitPools.has(key)) {
      const filter = genders?.length ? { gender: { value_list: genders, modifier: "INCLUDES" } } : undefined;
      portraitPools.set(key, client.query({ query: PERFORMER_IDS, variables: { filter } })
        .then(({ data }) => data.findPerformers.performers.map((performer) => performer.id), () => []));
    }
    return portraitPools.get(key);
  }
  async function defaultPortrait(client, match, genders) {
    if (match.local) return stashPath.performerImage(match.id, true);
    let pool = await portraitPool(client, genders);
    if (pool.length === 0 && genders?.length) pool = await portraitPool(client, null);
    if (pool.length === 0) return null;
    const hash = [...String(match.name || "")].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) >>> 0, 7);
    return stashPath.performerImage(pool[hash % pool.length], true);
  }

  function GalleryPicture({ picture, placeholder, loaded, onLoaded, contain, name, empty }) {
    if (picture) {
      const photoClass = ["sg-gallery-photo", "sg-performer-photo", contain && "sg-contain", loaded === picture && "sg-ready"].filter(Boolean).join(" ");
      return [
        placeholder && loaded !== picture && h("img", { key: "placeholder", src: placeholder, alt: "", className: "sg-gallery-placeholder sg-performer-photo", draggable: false }),
        h("img", {
          key: picture, src: picture, alt: name || "", draggable: false, className: photoClass,
          onLoad: () => onLoaded(picture), onError: () => onLoaded(picture),
        }),
      ];
    }
    if (placeholder) return h("img", { src: placeholder, alt: "", className: "sg-gallery-placeholder sg-performer-photo", draggable: false });
    return h("span", { className: empty ? "sg-gallery-letter sg-empty" : "sg-gallery-letter" }, (name || "?").charAt(0).toUpperCase(),
      empty && h("span", { className: "sg-gallery-none" }, "No photo"));
  }

  function Gallery({ pictures, index, onStep, contain, score, sources, name, placeholder, empty }) {
    const swipe = useRef(null);
    const [loaded, setLoaded] = useState(null);
    const many = pictures.length > 1;
    const picture = pictures[index];
    const onWheel = (event) => {
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(delta) >= 4) onStep(delta > 0 ? 1 : -1);
    };
    const onPointerUp = (event) => {
      if (swipe.current === null) return;
      const moved = event.clientX - swipe.current;
      swipe.current = null;
      if (Math.abs(moved) > 40) onStep(moved < 0 ? 1 : -1);
    };
    return h("div", { className: "sg-gallery", onWheel, onPointerDown: (event) => { swipe.current = event.clientX; }, onPointerUp },
      h("div", { className: "sg-gallery-frame" }, h(GalleryPicture, { picture, placeholder, loaded, onLoaded: setLoaded, contain, name, empty })),
      (many || sources) && h("div", { className: "sg-gallery-shade" }),
      many && h("span", { className: "sg-gallery-count" }, `${index + 1} / ${pictures.length}`),
      sources && h("div", { className: "sg-gallery-sources" }, sources),
      many && h("button", { type: "button", className: "sg-gallery-step sg-prev", onClick: () => onStep(-1), "aria-label": "Previous picture" }, "‹"),
      many && h("button", { type: "button", className: "sg-gallery-step sg-next", onClick: () => onStep(1), "aria-label": "Next picture" }, "›"),
      score != null && h("span", { className: "sg-score", style: { background: scoreColor(score) }, title: "How closely the face matches" }, `${Math.round(score * 100)}%`));
  }

  function MatchSources({ match }) {
    return [
      !match.local && h("span", { key: "new", className: "sg-source", title: "Not in your Stash yet" }, "New"),
      ...matchLinks(match).map((link) => {
        const where = link.label === "Stash" ? "In your Stash" : "From " + link.label;
        const title = `${where}: open ${match.name}`;
        const content = link.icon ? h(SiteIcon, { src: link.icon, label: link.label }) : link.label;
        return link.to
          ? h(Link, { key: link.label, to: link.to, className: "sg-source", title }, content)
          : h("a", { key: link.label, href: link.href, target: "_blank", rel: "noopener noreferrer", className: "sg-source", title }, content);
      }),
    ];
  }

  function SiteIcon({ src, label }) {
    const [failed, setFailed] = useState(false);
    return failed ? label : h("img", { src, alt: label, onError: () => setFailed(true) });
  }

  function FacesFooter({ answering, loading, undoButton, onMaybe, onClose, onNo, onYes }) {
    if (!answering) return h("div", { className: "sg-faces-actions" }, undoButton, h(Button, { variant: "secondary", className: "sg-faces-close", onClick: onClose }, "OK"));
    return h("div", { className: loading ? "sg-faces-answer sg-faces-waiting" : "sg-faces-answer" },
      h("div", { className: "sg-faces-later" },
        undoButton,
        h(Button, { variant: "link", className: "sg-faces-maybe", onClick: onMaybe, disabled: loading, title: "Let me check (M)" }, "Let me check")),
      h("div", { className: "sg-faces-split" },
        h(Button, { variant: "secondary", className: "sg-faces-no", onClick: onNo, disabled: loading, title: "No (N)" }, h(Icon, { icon: Solid.faXmark }), " No"),
        h(Button, { variant: "primary", className: "sg-faces-yes", onClick: onYes, disabled: loading, title: "Yes (Y)" }, h(Icon, { icon: Solid.faCheck }), " Yes")));
  }

  function nobodyText(error, declined, tagged, marked) {
    if (error) return ["Can't check faces", withStashNetLinks(error)];
    if (declined) return ["That was everyone", "Said No by mistake? Undo brings them back."];
    if (marked === 0) return ["No face found", "None is clear enough in this frame."];
    if (marked === 1) return [tagged > 0 ? "No one else recognised" : "No one recognised", "This is the face I looked for. Think you can do better?"];
    if (marked > 1) return [tagged > 0 ? "No one else recognised" : "No one recognised", "These are the faces I looked for. Think you can do better?"];
    if (tagged === 1) return ["The performer is already added", "Do you disagree?"];
    if (tagged > 0) return ["All performers are already added", "Do you disagree?"];
    return ["No one recognised", "Think you can do better?"];
  }

  function zoomOn({ faces, width, height }) {
    const edge = (at, pick) => pick(...faces.map((face) => face.box[at]));
    const [left, top, right, bottom] = [edge(0, Math.min), edge(1, Math.min), edge(2, Math.max), edge(3, Math.max)];
    const tall = Math.min(height, Math.max(height / 2, (bottom - top) * 2.2, (right - left) * 2));
    const wide = Math.min(width, Math.max(tall * 0.8, (right - left) * 1.3));
    const x = Math.min(Math.max(0, (left + right - wide) / 2), width - wide);
    return [x, Math.max(0, (top + bottom) / 2 - tall * 0.3), wide, tall];
  }

  function FaceMarks({ frame, looked }) {
    return h("svg", { className: "sg-faces-marks", viewBox: zoomOn(looked).join(" "), preserveAspectRatio: "xMidYMin meet", "aria-hidden": "true" },
      h("image", { href: frame, width: looked.width, height: looked.height }),
      looked.faces.map(({ box: [x1, y1, x2, y2] }) => h("rect", { key: `${x1}:${y1}`, x: x1, y: y1, width: x2 - x1, height: y2 - y1 })));
  }

  function FacesNobody({ error, declined, tagged, looked, onEdit }) {
    const [title, why] = nobodyText(error, declined, tagged, looked?.faces.length);
    const kind = "sg-faces-ring sg-faces-unknown";
    const ring = !error && onEdit
      ? h("button", { type: "button", className: `${kind} sg-faces-ask`, onClick: onEdit, title: "Add a performer", "aria-label": "Add a performer" }, "?")
      : h("div", { className: kind, "aria-hidden": "true" }, "?");
    const who = h("div", { className: "sg-faces-who", role: "status" },
      h("h2", { className: "sg-faces-name" }, title),
      h("span", { className: "sg-faces-source sg-faces-why" }, why));
    return h("div", { className: "sg-faces-caption" }, ring, who);
  }

  function chipTitleOf(shown, score) {
    const handle = shown.handle ? "@" + shown.handle : "";
    if (shown.nameOnly) return `${handle || "Name"} on screen, no face match = ${score}%`;
    if (shown.written) return `Face match ${Math.round(shown.face * 100)}% + ${handle || "name"} on screen = ${score}%`;
    return `Face match ${score}%, name not read on screen`;
  }

  function FacesMatchCaption({ shown, frame, noPhoto, onFrame, onMaybe, undoButton, onNo, onYes }) {
    const scored = shown.score != null;
    const score = scored ? Math.round(shown.score * 100) : 100;
    const ring = scored ? scoreColor(shown.score) : "var(--sg-accent, var(--primary, #137cbd))";
    const handleText = shown.handle ? `@${shown.handle} on screen` : "Name on screen";
    const why = [scored && `${score}% confidence`, shown.written && handleText].filter(Boolean).join(" · ");
    const chipTitle = chipTitleOf(shown, score) + (noPhoto ? ", no photo found" : "");
    return h("div", { className: "sg-faces-caption" },
      frame && h("div", {
        className: "sg-faces-face", title: why,
        style: { background: `conic-gradient(${ring} ${score * 3.6}deg, rgba(255, 255, 255, 0.25) 0)` },
      },
        h("button", {
          type: "button", className: "sg-faces-inset", onClick: onFrame,
          title: shown.frames.length > 1 ? "The face in this frame (, and . for more)" : "The face in this frame",
          "aria-label": "The face in this frame",
        }, h("img", { src: frame.src, alt: "", className: frame.whole ? "sg-contain" : "", draggable: false }))),
      h("div", { className: "sg-faces-who" },
        h("h2", { className: "sg-faces-name", title: `${matchName(shown)} · ${matchSource(shown)}` }, shown.name,
          shown.disambiguation && h("span", { className: "sg-faces-disambiguation" }, `(${shown.disambiguation})`)),
        h("div", { className: "sg-faces-chips" }, scored && h("span", {
          className: "sg-faces-chip", style: { color: scoreText(shown.score) }, tabIndex: 0, title: chipTitle,
        }, `${score}% confidence`),
          h(Button, { variant: "link", className: "sg-faces-check", onClick: onMaybe, title: "Let me check (M)" }, "Let me check"),
          undoButton)),
      h("div", { className: "sg-faces-round" },
        h(Button, { variant: "secondary", className: "sg-faces-no", onClick: onNo, title: "No (N)", "aria-label": "No (N)" }, h(Icon, { icon: Solid.faXmark })),
        h(Button, { variant: "primary", className: "sg-faces-yes", onClick: onYes, title: "Yes (Y)", "aria-label": "Yes (Y)" }, h(Icon, { icon: Solid.faCheck }))));
  }

  function useMatchLooks(client, shown, genders, startRef) {
    const [lookUrl, setLookUrl] = useState(null);
    const [looks, setLooks] = useState([]);
    const [lookedAll, setLookedAll] = useState(false);
    const [details, setDetails] = useState({});
    const [portrait, setPortrait] = useState(null);
    useEffect(() => {
      const start = startRef.current;
      setLookUrl(start && shown && start.id === shown.id ? start.url : null);
      setLookedAll(false);
      if (!shown) return undefined;
      startRef.current = null;
      const quick = shown.image_url || (shown.local ? stashPath.performerImage(shown.id) : null);
      setLooks(quick ? [quick] : []);
      setDetails({});
      setPortrait(null);
      let live = true;
      defaultPortrait(client, shown, genders).then((src) => { if (live) setPortrait(src); }, () => {});
      const show = (found) => {
        if (!live) return;
        if (found.pictures.length > 0) setLooks(found.pictures);
        if (Object.keys(found.details).length > 0) setDetails(found.details);
      };
      const looking = matchLooks(client, shown);
      looking.first.then(show, () => {});
      looking.all.then((found) => {
        if (!live) return;
        show(found);
        if (found.pictures.length === 0) setLooks([]);
        setLookedAll(true);
      }, () => live && setLookedAll(true));
      return () => { live = false; };
    }, [client, shown]);
    return { looks, lookUrl, setLookUrl, lookedAll, details, portrait };
  }

  function FacesTool({ kind, info, onInfo, label, children }) {
    return h("button", {
      type: "button", className: info === kind ? "sg-faces-info sg-on" : "sg-faces-info", onClick: () => onInfo((was) => (was === kind ? false : kind)),
      "aria-expanded": String(info === kind), "aria-label": label, title: label,
    }, children);
  }

  function FacesTools({ hasDetails, lines, info, onInfo }) {
    const reading = info === "read";
    const readIcon = reading ? Solid.faClosedCaptioning : (Regular.faClosedCaptioning || Solid.faClosedCaptioning);
    return h("div", { className: "sg-faces-tools" },
      hasDetails && h(FacesTool, { kind: "info", info, onInfo, label: info === "info" ? "Hide details (I)" : "Details (I)" }, "i"),
      lines && h(FacesTool, { kind: "read", info, onInfo, label: reading ? "Hide what was read on screen" : "Read on screen" }, h(Icon, { icon: readIcon })));
  }

  const matchProfiles = (shown) => (shown ? shown.profiles : []);
  const flipInfo = (was) => (was === "info" ? false : "info");

  function FaceDialog({ load, preview, genders, onAdd, onReject, onUnreject, onNo, onClose, onLater, onEdit, tagged = 0, onShown, declinedBefore = [], startAt = null }) {
    const client = useApolloClient();
    const [state, setState] = useState({ matches: null, error: null });
    const [frameAt, setFrameAt] = useState(0);
    const startRef = useRef(startAt);
    const [info, setInfo] = useState(false);
    const [declined, setDeclined] = useState(declinedBefore);
    const [seen, setSeen] = useState([]);
    const [camRead, setCamRead] = useState(false);

    useEffect(() => {
      let live = true;
      load().then((matches) => {
        if (!live) return;
        setSeen(matches?.seen || []);
        setCamRead(matches?.cam === true);
        setState({ matches, error: null });
      }, (error) => live && setState({ matches: null, error: error.message }));
      return () => { live = false; };
    }, [load]);

    const matches = state.matches || [];
    const shown = matches[0];
    const lines = readLines(seen, shown?.name);
    const linkRow = h(LinkRow, { key: `links:${shown?.id ?? "none"}`, links: readLinks(seen, matchProfiles(shown)) });
    useEffect(() => {
      for (const match of matches.slice(1)) {
        matchLooks(client, match).first.then((found) => {
          if (found.pictures[0]) new Image().src = found.pictures[0];
        }, () => {});
      }
    }, [client, state.matches]);

    const { looks, lookUrl, setLookUrl, lookedAll, details, portrait } = useMatchLooks(client, shown, genders, startRef);
    const lookAt = Math.max(0, looks.indexOf(lookUrl));
    useEffect(() => setFrameAt(0), [shown?.frames]);
    useEffect(() => { onShown?.(shown ? { ...shown, image_url: lookUrl || shown.image_url || looks[0], lookUrl } : null); }, [shown, looks, lookUrl]);

    const yes = () => shown && onAdd(shown);
    const no = () => {
      if (shown) {
        onReject(shown.id);
        return onNo(withSeen(matches.slice(1), seen, camRead), [...declined, shown]);
      }
      if (shown || declined.length > 0) onClose();
    };
    const undo = () => {
      const last = declined.at(-1);
      if (!last) return;
      onUnreject(last.id);
      setDeclined(declined.slice(0, -1));
      setState({ matches: [last, ...matches], error: null });
    };
    const away = () => (shown && onLater ? onLater() : onClose());
    const actions = useRef({});
    const close = () => {
      if (info) setInfo(false);
      else away();
    };
    const toggleInfo = () => {
      if (Object.keys(details).length > 0) setInfo(flipInfo);
    };
    actions.current = { yes, no, undo, maybe: onLater || onClose, close, info: toggleInfo, look: (step) => setLookUrl(looks[wrapStep(looks.length, step)(lookAt)] ?? null), frame: (step) => setFrameAt(wrapStep(shown?.frames.length ?? 0, step)) };

    useEffect(() => {
      const onKey = (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (typing(event.target) && (event.target.value || event.key !== "Escape")) return;
        const run = actions.current;
        const handlers = { y: run.yes, n: run.no, u: run.undo, m: run.maybe, i: run.info, Escape: run.close, ArrowLeft: () => run.look(-1), ArrowRight: () => run.look(1), ",": () => run.frame(-1), ".": () => run.frame(1) };
        const handler = handlers[event.key.length === 1 ? event.key.toLowerCase() : event.key];
        event.stopPropagation();
        if (!handler) return;
        event.preventDefault();
        handler();
      };
      window.addEventListener("keydown", onKey, true);
      return () => window.removeEventListener("keydown", onKey, true);
    }, []);

    const loading = !state.error && !state.matches;
    const answering = loading || shown;
    const undoButton = declined.length > 0 && h(Button, {
      variant: "link", className: "sg-faces-undo", onClick: undo,
      title: `Undo No on ${matchName(declined.at(-1))} (U)`, "aria-label": `Undo No on ${matchName(declined.at(-1))} (U)`,
    }, h(Icon, { icon: Solid.faRotateLeft }), " Undo");
    const footer = shown && !loading ? null : h(FacesFooter, { answering, loading, undoButton, onMaybe: onLater || onClose, onClose, onNo: no, onYes: yes });
    const tools = (hasDetails) => (hasDetails || lines) && h(FacesTools, { key: "tools", hasDetails, lines, info, onInfo: setInfo });
    const readPanel = info === "read" && lines && h("div", { key: "read", className: "sg-faces-details sg-faces-read" }, h("h3", null, "Read on screen"), lines);
    const card = (photo, bottom, ...overlays) => h("div", { className: "sg-faces-card" },
      preview && h("img", { key: "backdrop", className: "sg-faces-backdrop", src: preview, alt: "", "aria-hidden": "true", draggable: false }),
      photo, ...overlays, h("div", { className: "sg-faces-bottom" }, ...bottom, footer));
    const looked = state.matches?.looked;
    const marks = preview && declined.length === 0 && looked?.faces.length > 0;
    const still = (bottom, scanning = false) => card(h("div", { className: marks ? "sg-faces-still sg-faces-marked" : "sg-faces-still" },
      marks ? h(FaceMarks, { frame: preview, looked }) : preview && h("img", { src: preview, alt: "", draggable: false }),
      scanning && h("div", { className: "sg-faces-sweep", "aria-hidden": "true" })), bottom, tools(false), readPanel);
    const noPhoto = lookedAll && looks.length === 0;
    const placeholder = noPhoto ? null : portrait;
    let body;
    if (loading) {
      body = still([
        h("div", { key: "caption", className: "sg-faces-caption" },
          h("div", { className: "sg-faces-ring", "aria-hidden": "true" }),
          h("div", { className: "sg-faces-who", role: "status" },
            h("h2", { className: "sg-faces-name" }, "Looking…"))),
      ], true);
    } else if (!shown) {
      body = still([!state.error && linkRow, h(FacesNobody, {
        key: "caption", error: state.error, declined: declined.length > 0, tagged, looked, onEdit,
      })
      ]);
    } else {
      const frame = shown.frames[frameAt] ?? shown.frames[0];
      body = card(h(Gallery, { pictures: looks, index: lookAt, onStep: actions.current.look, name: shown.name, placeholder, empty: noPhoto, sources: h(MatchSources, { match: shown }) }), [
        linkRow,
        h(FacesMatchCaption, { key: "caption", shown, frame, noPhoto, onFrame: () => actions.current.frame(1), onMaybe: onLater || onClose, undoButton, onNo: no, onYes: yes }),
      ], tools(Object.keys(details).length > 0), readPanel,
        info === "info" && Object.keys(details).length > 0 && h("div", { key: "details", className: "sg-faces-details" },
          h(PerformerSheet, { title: matchName(shown), source: matchSource(shown), details })));
    }

    return h(Modal, { show: true, onHide: away, centered: true, keyboard: false, restoreFocus: false, className: "sg-faces", "aria-label": "Who's this?" },
      h("div", { className: "sg-faces-body", "aria-busy": String(loading) }, body));
  }


  function useWhosThis({ client, post, faces, active, held, box, video, playback, playbackRef, hasPlayback, people, editingRef, closedAt, onSetPaused, onAutoAdd }) {
    const [asking, setAsking] = useState(null);
    const askingRef = useRef(asking);
    askingRef.current = asking;
    const rejected = useRef(new Set());
    useEffect(() => { if (!active) rejected.current.clear(); }, [active]);
    const quietUntil = useRef(0);
    const [checking, setChecking] = useState(false);
    const autoPaused = useRef(false);
    const peopleRef = useRef(people);
    peopleRef.current = people;
    const excludedFaces = () => [...peopleRef.current.map((performer) => performer.id), ...rejected.current];
    const fresh = (matches) => Object.assign(withSeen(matches.filter((match) => !rejected.current.has(match.id)), matches.seen, matches.cam), { looked: matches.looked });
    const askFaces = () => {
      if (askingRef.current?.later) {
        setAsking({ ...askingRef.current, later: false });
        return;
      }
      const frame = captureFrame(box.current);
      const exclude = excludedFaces();
      const item = faceItemOf(post, video.current, playback);
      setAsking({
        preview: frame ? frame.toDataURL("image/jpeg", 0.8) : null,
        load: once(() => (frame ? identifyFrame(client, frame, exclude, item, peopleRef.current, faces) : Promise.reject(new Error(NO_FRAME))), fresh),
      });
    };
    const [suggested, setSuggested] = useState(null);
    const closeFaces = (keepName = false) => {
      closedAt.current = Date.now();
      if (!keepName) setSuggested(null);
      setAsking((was) => {
        if (was?.auto) quietUntil.current = Date.now() + QUIET_AFTER_CLOSE;
        return null;
      });
      if (autoPaused.current) {
        autoPaused.current = false;
        onSetPaused(post.key, false);
      }
    };
    const lookAgain = useRef(null);
    const [searchingAgain, setSearchingAgain] = useState(false);
    const stopLookingAgain = () => {
      clearTimeout(lookAgain.current);
      setSearchingAgain(false);
    };
    useEffect(() => () => clearTimeout(lookAgain.current), []);
    const noFace = (rest, declined) => {
      const preview = askingRef.current?.preview ?? null;
      closeFaces();
      stopLookingAgain();
      if (rest.length === 0) return;
      const wait = LOOK_AGAIN_MS + Math.random() * LOOK_AGAIN_MS;
      quietUntil.current = Date.now() + wait + AUTO_GAP;
      setSearchingAgain(true);
      lookAgain.current = setTimeout(() => {
        setSearchingAgain(false);
        if (askingRef.current || editingRef.current) return;
        const element = video.current;
        if (element && !element.paused) {
          autoPaused.current = true;
          onSetPaused(post.key, true);
        }
        setAsking({ load: () => Promise.resolve(fresh(rest)), preview, declined, auto: true });
      }, wait);
    };
    const checkLater = () => {
      closedAt.current = Date.now();
      setAsking((was) => was && { ...was, later: true });
      if (autoPaused.current) {
        autoPaused.current = false;
        onSetPaused(post.key, false);
      }
    };
    useEffect(() => {
      if (!faces?.auto || !active || held || nothingFound.has(post.key)) return undefined;
      let live = true;
      let played = 0;
      let attempt = 0;
      let busy = false;
      const step = 250;
      setChecking(true);
      const stop = () => {
        clearInterval(timer);
        setChecking(false);
      };
      const playing = (element) => element && !element.paused && element.readyState >= 2;
      const otherwiseBusy = () => askingRef.current || editingRef.current || Date.now() < quietUntil.current;
      const noneFound = () => {
        attempt += 1;
        if (attempt < AUTO_AT.length) return;
        nothingFound.add(post.key);
        stop();
      };
      const found = (element, faceList) => {
        stop();
        if (askingRef.current) return;
        const sure = faces.autoAdd != null && peopleRef.current.length === 0
          ? fresh(faceList).find((match) => match.local && !match.nameOnly && match.score >= faces.autoAdd) : null;
        if (sure && onAutoAdd?.current?.(sure)) return;
        if (element && !element.paused) {
          autoPaused.current = true;
          onSetPaused(post.key, true);
        }
        setAsking({ load: () => Promise.resolve(fresh(faceList)), auto: true });
      };
      const timer = setInterval(async () => {
        if (busy) return;
        const element = video.current;
        if (hasPlayback && !playing(element)) return;
        played += step;
        if (played < AUTO_AT[attempt]) return;
        if (otherwiseBusy()) {
          stop();
          return;
        }
        busy = true;
        try {
          const faceList = await autoFaces(client, box.current, excludedFaces(), faceItemOf(post, element, playbackRef.current), peopleRef.current, faces);
          if (!live) return;
          if (faceList?.length) found(element, faceList);
          else noneFound();
        } catch (error) {
          console.debug("ML auto check failed", error);
          if (live) stop();
        } finally {
          busy = false;
        }
      }, step);
      return () => {
        live = false;
        clearInterval(timer);
        setChecking(false);
      };
    }, [faces, active, held, hasPlayback, client, post, onSetPaused]);
    useEffect(() => {
      if (active) return;
      stopLookingAgain();
      setAsking(null);
      setSuggested(null);
    }, [active]);
    return { asking, askFaces, closeFaces, noFace, checkLater, suggested, setSuggested, searchingAgain, checking, rejected };
  }

  function faceItemOf(post, element, playback) {
    if (post.kind === "image") return { type: "image", id: post.image.id };
    if (!post.scene) return undefined;
    const item = { type: "scene", id: post.scene.id, ...(post.start != null && { start: post.start }), ...(post.end != null && { end: post.end }) };
    if (!element || !playback || post.kind === "preview" || !Number.isFinite(element.currentTime)) return item;
    return { ...item, at: playback.clip ? post.start + element.currentTime : element.currentTime + playback.offset };
  }

  const SAVED_RESOLUTIONS = {
    "144p": "VERY_LOW", "240p": "LOW", "360p": "R360P", "480p": "STANDARD", "540p": "WEB_HD", "720p": "STANDARD_HD",
    "1080p": "FULL_HD", "1440p": "QUAD_HD", "4k": "FOUR_K", "5k": "FIVE_K", "6k": "SIX_K", "7k": "SEVEN_K", "8k": "EIGHT_K", "8k+": "HUGE",
  };
  const TEXT_CRITERIA = new Set(["title", "details", "path", "url", "code", "photographer", "checksum", "name"]);
  const ID_CRITERIA = new Set(["tags", "scene_tags", "performer_tags", "studios", "galleries", "parent_folder", "scene_performers", "performers", "groups", "movies", "scenes"]);
  const NUMBER_ID_CRITERIA = new Set(["scene_performers", "performers"]);
  const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const isNestedFilter = (key) => key === "AND" || key === "OR" || key === "NOT" || key.endsWith("_filter");

  const listOf = (saved) => {
    if (Array.isArray(saved?.items)) return saved.items;
    if (Array.isArray(saved)) return saved;
    return saved == null ? [] : [saved];
  };

  function idsIn(saved) {
    return listOf(saved).map((item) => Number.parseInt(String(item?.id ?? item?.value ?? item), 10)).filter((id) => !Number.isNaN(id));
  }

  function idCriterion(key, saved) {
    const typed = (ids) => (NUMBER_ID_CRITERIA.has(key) ? ids : ids.map(String));
    if (Array.isArray(saved)) {
      const ids = idsIn(saved);
      return ids.length > 0 ? { value: typed(ids), modifier: "INCLUDES" } : undefined;
    }
    if (!isPlainObject(saved)) return undefined;
    const ids = idsIn(saved.value);
    if (ids.length === 0) return undefined;
    const inner = isPlainObject(saved.value) ? saved.value : {};
    const excludes = idsIn(saved.excludes ?? inner.excludes ?? inner.excluded);
    const rawDepth = saved.depth ?? inner.depth ?? saved.include_subtags ?? inner.include_subtags;
    const depth = rawDepth === true ? 1 : Number.parseInt(String(rawDepth), 10);
    return {
      value: typed(ids), modifier: saved.modifier ?? inner.modifier ?? "INCLUDES",
      ...(excludes.length > 0 && { excludes: typed(excludes) }),
      ...(Number.isFinite(depth) && { depth }),
    };
  }

  const BOOLEAN_CRITERIA = new Set(["organized", "performer_favorite", "interactive"]);
  const STRING_CRITERIA = new Set(["has_markers", "is_missing"]);
  const DUPLICATION_FIELDS = ["distance", "phash", "url", "stash_id", "title"];
  const bareValue = (saved) => (isPlainObject(saved) && "value" in saved ? saved.value : saved);
  const asBoolean = (value) => {
    if (value === true || value === "true") return true;
    if (value === false || value === "false") return false;
    return undefined;
  };

  const asText = (value) => (value == null || value === "" ? undefined : String(asBoolean(value) ?? value));
  const orientationOf = (value) => {
    const list = (Array.isArray(value) ? value : [value]).filter(Boolean).map((item) => String(item).toUpperCase());
    return list.length > 0 ? { value: list } : undefined;
  };
  const duplicationOf = (value) => {
    const fields = isPlainObject(value) ? { phash: value.duplicated, ...value } : { phash: asBoolean(value) };
    const picked = Object.fromEntries(DUPLICATION_FIELDS.filter((field) => fields[field] != null).map((field) => [field, fields[field]]));
    return Object.keys(picked).length > 0 ? picked : undefined;
  };

  function criterionReader(key) {
    if (BOOLEAN_CRITERIA.has(key)) return asBoolean;
    if (STRING_CRITERIA.has(key)) return asText;
    return key === "orientation" ? orientationOf : duplicationOf;
  }

  function plainCriterion(key, saved) {
    return criterionReader(key)(bareValue(saved));
  }

  function rangeCriterion(key, base, value) {
    if (!("value" in value)) return undefined;
    const blank = value.value == null;
    if (blank && base.modifier !== "IS_NULL" && base.modifier !== "NOT_NULL") return undefined;
    const empty = TEXT_CRITERIA.has(key) ? "" : 0;
    return { ...base, value: blank ? empty : value.value, ...(value.value2 != null && { value2: value.value2 }) };
  }

  const CAPTION_CODES = {
    Deutsche: "de", English: "en", "Español": "es", "Français": "fr", Italiano: "it", "日本": "ja", "한국인": "ko",
    "Holandés": "nl", "Português": "pt", "Русский": "ru", Unknown: "00",
  };
  const SHAPED_CRITERIA = {
    captions: ({ value, modifier }) => ({ value: CAPTION_CODES[value] ?? value ?? "", modifier }),
    stash_id_endpoint: ({ value, modifier }) => ({ endpoint: value?.endpoint ?? "", stash_id: value?.stashID ?? value?.stash_id ?? "", modifier }),
    phash_distance: ({ value, modifier }) => ({ value: value?.value ?? value ?? "", modifier, ...(value?.distance != null && { distance: value.distance }) }),
  };

  function valueCriterion(key, saved) {
    if (saved == null) return undefined;
    if (BOOLEAN_CRITERIA.has(key) || STRING_CRITERIA.has(key) || key === "orientation" || key === "duplicated") return plainCriterion(key, saved);
    if (saved === "true" || saved === "false") return saved === "true";
    if (!isPlainObject(saved) || !("modifier" in saved || "value" in saved)) return saved;
    const { modifier, value } = saved;
    const base = modifier ? { modifier } : {};
    if (isPlainObject(value)) return rangeCriterion(key, base, value);
    if (key === "resolution" && typeof value === "string") return { ...base, value: SAVED_RESOLUTIONS[value.toLowerCase()] ?? value };
    return { ...base, value };
  }

  function criterionFor(key, value) {
    if (ID_CRITERIA.has(key)) return idCriterion(key, value);
    if (Object.hasOwn(SHAPED_CRITERIA, key) && isPlainObject(value)) return SHAPED_CRITERIA[key](value);
    if (!isNestedFilter(key)) return valueCriterion(key, value);
    return isPlainObject(value) ? savedObjectFilter(value) : undefined;
  }

  function savedObjectFilter(saved) {
    if (!isPlainObject(saved)) return {};
    const { folder, ...rest } = saved;
    const input = folder ? { ...rest, files_filter: { ...rest.files_filter, parent_folder: folder } } : rest;
    const out = {};
    for (const [key, value] of Object.entries(input)) {
      const next = criterionFor(key, value);
      if (next !== undefined) out[key] = next;
    }
    return out;
  }

  const LIKES_KEY = "stashgifs-foryou-likes";
  const LIKES_MAX = 200;
  const ECHO_SHARE = 0.3;

  function engagement(seconds, duration) {
    if (seconds < 1) return 0;
    if (!duration || duration <= 0) {
      if (seconds >= 8) return 1;
      return seconds < 2 ? -0.5 : 0;
    }
    const watched = seconds / duration;
    if (watched >= 1.5) return 1.5;
    if (watched >= 0.8 || seconds >= 30) return 1;
    return seconds < 3 && watched < 0.3 ? -1 : 0;
  }

  const WATCH_KEY = "stashgifs-watch-lengths";
  const WATCH_KEPT = 100;
  const WATCH_MIN = 20;
  const WATCH_TOP = 0.2;
  const LENGTHS = [10, 30, 120, 600];

  function lengthGroup(duration) {
    if (!duration || duration <= 0) return "image";
    const at = LENGTHS.findIndex((limit) => duration < limit);
    return String(at < 0 ? LENGTHS.length : at);
  }

  function watchedWell(seconds, duration, score) {
    const groups = readJSON(WATCH_KEY, {}) || {};
    const group = lengthGroup(duration);
    const past = groups[group] || [];
    groups[group] = [...past, seconds].slice(-WATCH_KEPT);
    try {
      localStorage.setItem(WATCH_KEY, JSON.stringify(groups));
    } catch {
      return score >= 1;
    }
    if (past.length < WATCH_MIN) return score >= 1;
    const sorted = [...past].sort((a, b) => a - b);
    return score > 0 && seconds > sorted[Math.floor(sorted.length * (1 - WATCH_TOP))];
  }

  function noteLike(post) {
    if (!post.similar) return;
    const key = `${post.similar.type}:${post.similar.id}`;
    const list = (readJSON(LIKES_KEY, []) || []).filter((like) => `${like.type}:${like.id}` !== key);
    list.push({ type: post.similar.type, id: String(post.similar.id), signal: "like" });
    try {
      localStorage.setItem(LIKES_KEY, JSON.stringify(list.slice(-LIKES_MAX)));
    } catch {
      return;
    }
  }
  function sentLikes(sent) {
    const done = new Set(sent.map((like) => `${like.type}:${like.id}`));
    try {
      localStorage.setItem(LIKES_KEY, JSON.stringify((readJSON(LIKES_KEY, []) || []).filter((like) => !done.has(`${like.type}:${like.id}`))));
    } catch {
      return;
    }
  }

  function mlTypes(content) {
    const types = [];
    if (content.markers) types.push("marker");
    if (content.images) types.push("image");
    if (content.shortform || content.snippets || content.previews) types.push("scene");
    return types.length > 0 ? types : ["marker", "image", "scene"];
  }

  function mlShares(types) {
    return Object.fromEntries(types.map((type) => [type, 1 / types.length]));
  }

  function pickByShare(hits, used, take, shares) {
    const want = Object.fromEntries(Object.entries(shares).map(([type, share]) => [type, Math.round(take * share)]));
    const out = [];
    for (let i = 0; i < hits.length && out.length < take; i++) {
      if (used.has(i) || !want[hits[i].type] || want[hits[i].type] <= 0) continue;
      want[hits[i].type] -= 1;
      used.add(i);
      out.push(hits[i]);
    }
    for (let i = 0; i < hits.length && out.length < take; i++) {
      if (used.has(i)) continue;
      used.add(i);
      out.push(hits[i]);
    }
    return out;
  }

  function withFileTypes(filter, content) {
    if (content.fileTypes.includes("*")) return filter;
    const path = { path: { value: pathRegex(content.fileTypes), modifier: "MATCHES_REGEX" } };
    return { ...filter, AND: filter.AND ? { ...path, AND: filter.AND } : path };
  }

  const idsOf = (pairs) => (pairs || []).map(([id]) => String(id));

  const performersOf = (post) => post.performers.map((performer) => performer.id);

  const entryOf = (post) => ({ people: performersOf(post), scene: post.scene?.id ?? null });

  const gapFor = (known, cap, share, least) => Math.min(cap, Math.max(Math.floor(known / share), Math.min(least, known - 1)));

  function learnWho(state, pool, pinned) {
    state.scenes ||= new Set();
    state.people ||= new Set();
    for (const post of pool) {
      if (post.scene?.id) state.scenes.add(post.scene.id);
      for (const id of performersOf(post)) if (!pinned.has(id)) state.people.add(id);
    }
  }

  const tooClose = (entry, recent, gaps, pinned) => {
    const scenes = gaps.scene > 0 ? recent.slice(-gaps.scene) : [];
    const people = gaps.person > 0 ? recent.slice(-gaps.person) : [];
    if (entry.scene !== null && scenes.some((seen) => seen.scene === entry.scene)) return true;
    return entry.people.some((id) => !pinned.has(id) && people.some((seen) => seen.people.includes(id)));
  };

  function spreadPerformers(state, incoming, last, pinned) {
    const waiting = new Set(state.held.map((post) => post.key));
    const pool = [...state.held, ...incoming.filter((post) => !waiting.has(post.key))];
    learnWho(state, pool, pinned);
    const gaps = { scene: gapFor(state.scenes.size, SCENE_GAP, 3, 10), person: gapFor(state.people.size, PERFORMER_GAP, 2, 5) };
    const show = [];
    const held = [];
    for (const post of pool) {
      const recent = [...state.history, ...show.map(entryOf)];
      (tooClose(entryOf(post), recent, gaps, pinned) ? held : show).push(post);
    }
    const minimum = last || incoming.length === 0 ? pool.length : Math.ceil(incoming.length / 2);
    while (held.length > 0 && (show.length < minimum || held.length > MAX_HELD)) show.push(held.shift());
    state.held = held;
    state.history = [...state.history, ...show.map(entryOf)].slice(-HISTORY_KEEP);
    return show;
  }

  const PER_SOURCE = 8;
  const FETCH_SIZE = 200;
  const DEFAULT_SHORT_MAX = 120;
  const DEFAULT_FILE_TYPES = [".jpg", ".png", ".gif", ".mp4", ".m4v"];

  function contentOf(settings, excluded, prefs = {}) {
    const imagesOnly = settings.imagesOnly === true;
    const fileTypes = Array.isArray(settings.enabledFileTypes) ? settings.enabledFileTypes : DEFAULT_FILE_TYPES;
    const shortMax = Number(settings.shortFormMaxDuration) > 0 ? Number(settings.shortFormMaxDuration) : DEFAULT_SHORT_MAX;
    return {
      markers: !imagesOnly && settings.includeMarkersInFeed !== false,
      images: imagesOnly || ((settings.includeImagesInFeed ?? true) && fileTypes.length > 0),
      shortform: !imagesOnly && settings.includeShortForm !== false,
      snippets: !imagesOnly && settings.includeRandomInFeed === true,
      previews: !imagesOnly && settings.includeScenePreviews === true,
      shortMax,
      snippetLength: Number(settings.randomSnippetDuration) > 0 ? Number(settings.randomSnippetDuration) : SNIPPET,
      withMarkers: settings.randomIncludeScenesWithMarkers === true,
      shuffleSaved: settings.shuffleSavedFilters !== false,
      fileTypes: fileTypes.length > 0 ? fileTypes : DEFAULT_FILE_TYPES,
      galleryOnly: settings.imagesInGalleryOnly === true,
      galleryIds: Array.isArray(settings.galleryIds) ? settings.galleryIds.map(String) : [],
      shortTags: Array.isArray(settings.shortFormTags) ? settings.shortFormTags.filter((tag) => tag?.id).map((tag) => String(tag.id)) : [],
      shortFolder: typeof settings.shortFormFolder === "string" ? settings.shortFormFolder : "",
      tagDepth: prefs.childTags ? -1 : 0,
      studioDepth: prefs.childStudios ? -1 : 0,
      sceneTags: settings.excludeSceneTags !== false,
      performerTags: settings.excludePerformerTags === true,
      excluded: excluded || [],
      unrated: settings.unratedOnly === true,
    };
  }

  const spreadKinds = (posts) => mixContent(posts.filter((post) => post.kind !== "image"), [], posts.filter((post) => post.kind === "image"));

  function pathRegex(fileTypes) {
    const extensions = fileTypes.map((ext) => String(ext).trim().toLowerCase().replace(/^[*.]+/, "")).filter((ext) => /^[a-z0-9]+$/.test(ext));
    return extensions.length > 0 ? String.raw`(?i)\.(${extensions.join("|")})$` : "a^";
  }

  function folderPattern(folder) {
    const path = folder.trim();
    if (!path) return null;
    const windows = /^(?:[a-z]:[\\/]|[\\/]{2})/i.test(path);
    const separator = windows ? String.raw`[/\\]` : "/";
    const segments = windows ? path.split(/[\\/]/) : path.split("/");
    while (segments.at(-1) === "") segments.pop();
    const prefix = segments.map((segment) => segment.replace(/[.*+?^()|[\]\\{}$]/g, String.raw`\$&`)).join(separator);
    return (windows ? "(?i)" : "") + "^" + prefix + separator;
  }

  function wanted(tags, performers, studios, search, markerName) {
    return {
      markerName: markerName || search?.markerName || null,
      tagIds: [...new Set([...idsOf(search?.tags), ...tags.map((tag) => tag.id)])],
      performerIds: [...new Set([...idsOf(search?.performers), ...performers.map((performer) => performer.id)])],
      studioIds: [...new Set([...idsOf(search?.studios), ...studios.map((studio) => studio.id)])],
    };
  }

  function tagCriterion(ids, content) {
    if (ids.length === 0 && content.excluded.length === 0) return null;
    const criterion = { value: ids, modifier: ids.length > 0 ? "INCLUDES_ALL" : "INCLUDES", depth: ids.length > 0 ? content.tagDepth : -1 };
    if (content.excluded.length > 0) criterion.excludes = content.excluded;
    return criterion;
  }

  const UNRATED = { rating100: { value: 0, modifier: "IS_NULL" }, OR: { rating100: { value: 0, modifier: "EQUALS" } } };
  const unrated = (filter, on) => (!on || filter.OR || filter.NOT ? filter : { ...filter, AND: filter.AND ? unrated(filter.AND, true) : UNRATED });

  const excludeOnly = (content) => (content.excluded.length > 0 ? tagCriterion([], content) : null);

  function sceneFilter(want, content) {
    const filter = {};
    const tags = tagCriterion(want.tagIds, content);
    if (tags) filter.tags = tags;
    if (content.performerTags && content.excluded.length > 0) filter.performer_tags = excludeOnly(content);
    if (want.performerIds.length > 0) filter.performers = { value: want.performerIds, modifier: "INCLUDES_ALL" };
    if (want.studioIds.length > 0) filter.studios = { value: want.studioIds, modifier: "INCLUDES", depth: content.studioDepth };
    return filter;
  }

  function markerFilter(want, content) {
    const filter = {};
    const tags = tagCriterion(want.tagIds, content);
    if (tags) filter.tags = tags;
    if (content.sceneTags && content.excluded.length > 0) filter.scene_tags = excludeOnly(content);
    if (want.performerIds.length > 0) filter.performers = { value: want.performerIds, modifier: "INCLUDES_ALL" };
    const scene = {};
    if (want.studioIds.length > 0) scene.studios = { value: want.studioIds, modifier: "INCLUDES", depth: content.studioDepth };
    if (content.performerTags && content.excluded.length > 0) scene.performer_tags = excludeOnly(content);
    const sceneOnly = unrated(scene, content.unrated);
    if (Object.keys(sceneOnly).length > 0) filter.scene_filter = sceneOnly;
    return filter;
  }

  function isExcluded(post, content) {
    if (content.excluded.length === 0) return false;
    const banned = new Set(content.excluded);
    const tags = [
      ...post.ownTags, ...post.shownTags,
      ...(post.kind === "marker" && !content.sceneTags ? [] : post.scene?.tags || []),
      ...(content.performerTags ? post.performers.flatMap((performer) => performer.tags || []) : []),
    ];
    return tags.some((tag) => banned.has(tag.id));
  }

  function shortFormFilter(want, content) {
    return unrated(shortFormBase(want, content), content.unrated);
  }

  function shortFormBase(want, content) {
    const filter = { ...sceneFilter(want, content), file_count: { value: 0, modifier: "GREATER_THAN" }, duration: { value: content.shortMax, modifier: "LESS_THAN" } };
    if (content.shortTags.length > 0 && filter.tags) return filter;
    const folder = folderPattern(content.shortFolder);
    const path = folder && { value: folder, modifier: "MATCHES_REGEX" };
    if (content.shortTags.length > 0) {
      filter.AND = { tags: { value: content.shortTags, modifier: "INCLUDES", depth: 0 } };
      if (path) filter.AND.OR = { path };
    } else if (path) {
      filter.path = path;
    }
    return filter;
  }

  function longSceneFilter(want, content, snippets) {
    const filter = { ...sceneFilter(want, content), duration: { value: Math.ceil(content.shortMax) - 1, modifier: "GREATER_THAN" } };
    if (snippets && !content.withMarkers) filter.has_markers = "false";
    return unrated(filter, content.unrated);
  }

  function imageFilter(want, content) {
    const filter = content.fileTypes.includes("*") ? {} : { path: { value: pathRegex(content.fileTypes), modifier: "MATCHES_REGEX" } };
    const tags = tagCriterion(want.tagIds, content);
    if (tags) filter.tags = tags;
    if (content.performerTags && content.excluded.length > 0) filter.performer_tags = excludeOnly(content);
    if (want.performerIds.length > 0) filter.performers = { value: want.performerIds, modifier: "INCLUDES_ALL" };
    if (want.studioIds.length > 0) filter.studios = { value: want.studioIds, modifier: "INCLUDES", depth: content.studioDepth };
    if (content.galleryOnly) filter.galleries = { value: content.galleryIds, modifier: content.galleryIds.length > 0 ? "INCLUDES" : "NOT_NULL" };
    return unrated(filter, content.unrated);
  }

  function fromMarker(marker) {
    const scene = marker.scene;
    return {
      key: `marker:${marker.id}`, kind: "marker", seenKey: `marker:${marker.id}`, markerTitle: marker.title || null,
      title: marker.title || scene.title || marker.primary_tag.name, date: scene.date || null,
      scene, start: marker.seconds, end: marker.end_seconds ?? null, clip: marker.stream, poster: marker.screenshot,
      shownTags: [marker.primary_tag, ...marker.tags.filter((tag) => tag.id !== marker.primary_tag.id)],
      ownTags: marker.tags, tagLinkType: "scene_marker",
      target: { type: "marker", id: marker.id }, similar: { type: "marker", id: marker.id },
      performers: scene.performers || [], studio: scene.studio, link: stashPath.scene(scene.id, marker.seconds),
      rating100: scene.rating100 ?? null, organized: scene.organized === true, oCount: scene.o_counter ?? 0, playCount: scene.play_count ?? 0, lastPlayed: Date.parse(scene.last_played_at) || 0,
    };
  }

  const sceneTitle = (scene) => scene?.title || scene?.files?.[0]?.path?.split(/[\\/]/).pop() || "Untitled";

  function fromScene(scene, kind, start, length) {
    return {
      key: `${kind}:${scene.id}:${Math.floor(start)}`, kind, seenKey: null,
      title: sceneTitle(scene), date: scene.date || null,
      scene, start, end: length ? start + length : null, clip: kind === "preview" ? scene.paths.preview : null, poster: scene.paths.screenshot,
      shownTags: scene.tags || [], ownTags: scene.tags || [], tagLinkType: "scene",
      target: { type: "scene", id: scene.id }, similar: { type: "scene", id: scene.id, at: Math.floor(start) },
      performers: scene.performers || [], studio: scene.studio, link: stashPath.scene(scene.id, start),
      rating100: scene.rating100 ?? null, organized: scene.organized === true, oCount: scene.o_counter ?? 0, playCount: scene.play_count ?? 0, lastPlayed: Date.parse(scene.last_played_at) || 0,
    };
  }

  const sceneDuration = (scene) => scene.files?.[0]?.duration ?? 0;
  const PLAY_AFTER = 3;
  const ACTIVITY_EVERY = 30;
  const randomStart = (scene) => {
    const duration = sceneDuration(scene);
    return duration > 0 ? Math.floor(Math.random() * Math.floor(duration * 0.9)) : 0;
  };

  function fromImage(image) {
    const isVideo = (image.visual_files || []).some((file) => file.video_codec);
    return {
      key: `image:${image.id}`, kind: "image", seenKey: `image:${image.id}`,
      title: image.title || "", date: image.date || null,
      scene: null, image, isVideo, media: image.paths.image, poster: image.paths.thumbnail,
      shownTags: image.tags || [], ownTags: image.tags || [], tagLinkType: "image",
      target: { type: "image", id: image.id }, similar: { type: "image", id: image.id },
      performers: image.performers || [], studio: image.studio, link: stashPath.image(image.id),
      rating100: image.rating100 ?? null, organized: image.organized === true, oCount: image.o_counter ?? 0, playCount: null,
    };
  }

  function shuffled(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function mixContent(videos, previews, images) {
    return [videos, previews, images]
      .flatMap((group) => group.map((item, index) => ({ item, key: (index + Math.random()) / group.length })))
      .sort((a, b) => a.key - b.key)
      .map((entry) => entry.item);
  }

  function mixIn(base, extra) {
    const out = [...base];
    for (const item of extra) out.splice(Math.floor(Math.random() * (out.length + 1)), 0, item);
    return out;
  }

  function useExcludedTags(client, settings) {
    const names = useMemo(() => {
      const list = Array.isArray(settings.excludedTagNames) ? settings.excludedTagNames : ["VR"];
      const unique = new Map();
      for (const name of list.map((entry) => String(entry).trim()).filter(Boolean)) {
        if (!unique.has(name.toLowerCase())) unique.set(name.toLowerCase(), name);
      }
      return [...unique.values()];
    }, [settings]);
    const cacheKey = `stashgifs-page-excluded:${names.join("|").toLowerCase()}`;
    const [ids, setIds] = useState(() => (names.length === 0 ? [] : JSON.parse(sessionStorage.getItem(cacheKey) || "null")));
    useEffect(() => {
      if (names.length === 0 || ids !== null) return undefined;
      let live = true;
      void Promise.all(names.map((name) => client.query({ query: FIND_TAG, variables: { name } })
        .then((result) => result.data.findTags.tags[0]?.id ?? null)
        .catch(() => null)))
        .then((found) => {
          const resolved = found.filter(Boolean);
          sessionStorage.setItem(cacheKey, JSON.stringify(resolved));
          if (live) setIds(resolved);
        });
      return () => { live = false; };
    }, [client, cacheKey, ids, names]);
    return ids;
  }

  const DRIFT_LOOKUP_MS = 1000;
  const DRIFT_LOOKALIKES = 4;
  const DRIFT_STEERED = 24;
  const KIND_NAMES = { marker: "Markers", scene: "Scenes", image: "Images" };
  const NEXT_WAY = { to: "away", away: null };

  function facetsOf(post) {
    return [
      ...(post.performers || []).map((performer) => ({ key: `performer:${performer.id}`, group: "Performers", name: performer.name })),
      ...(post.shownTags || []).map((tag) => ({ key: `tag:${tag.id}`, group: "Tags", name: tag.name })),
      ...(post.studio ? [{ key: `studio:${post.studio.id}`, group: "Studio", name: post.studio.name }] : []),
    ];
  }

  const kindOf = (post) => post.similar?.type;

  function steerTypes(types, steer) {
    const kinds = steer.filter((pick) => pick.group === "Kind");
    const wanted = kinds.filter((pick) => pick.way === "to").map((pick) => pick.kind);
    const shunned = new Set(kinds.filter((pick) => pick.way === "away").map((pick) => pick.kind));
    const kept = types.filter((type) => !shunned.has(type) && (!wanted.length || wanted.includes(type)));
    return kept.length ? kept : types;
  }

  function pickSteered(found, steer) {
    if (!found.length) return null;
    const ways = new Map(steer.filter((pick) => pick.group !== "Kind").map((pick) => [pick.key, pick.way]));
    if (!ways.size) return found[0];
    const scored = found.map((post) => {
      const keys = facetsOf(post).map((facet) => ways.get(facet.key));
      return { post, away: keys.includes("away"), towards: keys.filter((way) => way === "to").length };
    });
    const kept = scored.filter((entry) => !entry.away);
    const pool = kept.length ? kept : scored;
    return pool.reduce((best, entry) => (entry.towards > best.towards ? entry : best)).post;
  }

  function steerChoices(post, steer, kinds) {
    const choices = new Map();
    for (const pick of steer) choices.set(pick.key, pick);
    for (const facet of post ? facetsOf(post) : []) if (!choices.has(facet.key)) choices.set(facet.key, facet);
    if (kinds.length > 1) {
      for (const kind of kinds) {
        const key = `kind:${kind}`;
        if (!choices.has(key)) choices.set(key, { key, group: "Kind", name: KIND_NAMES[kind], kind });
      }
    }
    const ways = new Map(steer.map((pick) => [pick.key, pick.way]));
    return ["Performers", "Tags", "Studio", "Kind"]
      .map((group) => [group, [...choices.values()].filter((choice) => choice.group === group).map((choice) => ({ ...choice, way: ways.get(choice.key) || null }))])
      .filter(([, list]) => list.length);
  }

  function turnSteer(steer, choice) {
    const way = choice.way ? NEXT_WAY[choice.way] : "to";
    const rest = steer.filter((pick) => pick.key !== choice.key);
    return way ? [...rest, { key: choice.key, group: choice.group, name: choice.name, kind: choice.kind, way }] : rest;
  }

  // On phones the panel is a bottom sheet. The search bar's blur would make it fixed to the bar instead of the screen
  // (it grew upwards, off the top), so the sheet is rendered into <body>.
  const sheetOnPhone = (panel) => (window.matchMedia?.("(max-width: 640px)").matches && api.ReactDOM?.createPortal
    ? api.ReactDOM.createPortal(panel, document.body) : panel);

  function DriftChip({ drift, steer, onSteer }) {
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    const panel = useRef(null);
    useEffect(() => {
      if (!open) return undefined;
      const close = (event) => { if (!box.current?.contains(event.target) && !panel.current?.contains(event.target)) setOpen(false); };
      const escape = (event) => { if (event.key === "Escape") setOpen(false); };
      document.addEventListener("pointerdown", close);
      document.addEventListener("keydown", escape);
      return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
    }, [open]);
    useEffect(() => { if (!drift) setOpen(false); }, [drift]);
    if (!drift) return null;
    const sections = steerChoices(drift.post, steer, drift.kinds);
    const title = steer.length ? `Drifting, steered by ${steer.length}` : "Drifting: auto-scroll goes on to posts like this one";
    return h("span", { ref: box, className: "sg-drift" },
      h("button", {
        type: "button", className: `sg-drift-chip${open ? " sg-open" : ""}`, title, "aria-label": "Steer the drift",
        "aria-expanded": String(open), onClick: () => setOpen((was) => !was),
      },
        h("span", { className: "sg-drift-face", style: drift.post.poster ? { backgroundImage: `url("${drift.post.poster}"), var(--sg-ml-colours)` } : undefined }),
        h("span", { className: "sg-drift-name sg-ml-text" }, "Drifting"),
        steer.length > 0 && h("span", { className: "sg-drift-count" }, steer.length)),
      open && sheetOnPhone(h("div", { ref: panel, className: "sg-drift-panel sg-glass", role: "dialog", "aria-label": "Steer the drift" },
        h("div", { className: "sg-drift-head" },
          h("b", null, "Steer the drift"),
          h("span", { className: "sg-drift-hint" }, "Tap: towards · again: away · again: off")),
        sections.map(([group, list]) => h("div", { key: group, className: "sg-drift-group" },
          h("div", { className: "sg-drift-group-name" }, group),
          h("div", { className: "sg-drift-choices" }, list.map((choice) => h("button", {
            key: choice.key, type: "button", className: choice.way ? `sg-drift-choice sg-${choice.way}` : "sg-drift-choice",
            "aria-pressed": String(Boolean(choice.way)),
            title: { to: `Towards ${choice.name}`, away: `Away from ${choice.name}` }[choice.way] ?? choice.name,
            onClick: () => onSteer(turnSteer(steer, choice)),
          }, choice.way === "to" ? `→ ${choice.name}` : choice.name))))))));
  }

  const readyFor = (post, next) => {
    if (next.poster) new Image().src = next.poster;
    return { key: post.key, next };
  };

  function useDrift({ active, activeRef, itemsRef, drifts, lookAlike, placeAfter, kinds, steer, onDrift, goNext }) {
    const drift = useRef({ on: false, auto: false, ready: null });
    const steerRef = useRef(steer);
    steerRef.current = steer;
    const onDriftRef = useRef(onDrift);
    onDriftRef.current = onDrift;
    useEffect(() => () => onDriftRef.current?.(null), []);
    useEffect(() => {
      const state = drift.current;
      if (!state.auto) state.on = false;
      state.auto = false;
      state.ready = null;
      const post = itemsRef.current.find((item) => item.key === active);
      state.on = state.on && drifts && Boolean(post);
      onDriftRef.current?.(state.on ? { post, kinds } : null);
      if (!drifts || !post?.similar) return undefined;
      let gone = false;
      const timer = setTimeout(async () => {
        const next = await lookAlike(post, steerRef.current);
        if (next && !gone) state.ready = readyFor(post, next);
      }, state.on ? 0 : DRIFT_LOOKUP_MS);
      return () => { gone = true; clearTimeout(timer); };
    }, [active, drifts, lookAlike, kinds]);
    useEffect(() => {
      const state = drift.current;
      const post = itemsRef.current.find((item) => item.key === activeRef.current);
      if (!state.on || !post?.similar || !steer?.length) return;
      lookAlike(post, steer).then((next) => { if (next && activeRef.current === post.key) state.ready = readyFor(post, next); });
    }, [steer]);
    return useCallback(() => {
      const state = drift.current;
      const ready = state.ready?.key === activeRef.current ? state.ready : null;
      state.on = Boolean(ready) && placeAfter(ready.key, ready.next);
      state.auto = true;
      if (state.on) requestAnimationFrame(goNext);
      else goNext();
    }, [goNext, placeAfter]);
  }

  const GESTURE_GAP_MS = 150;
  const RATE_WINDOW_MS = 50;
  const SETTLE_MS = 700;
  const GLIDE_MS = 110;

  function scrollSpeedOf(settings) {
    if (settings.scrollSpeed) return settings.scrollSpeed;
    return settings.fastScroll === true ? "fast" : "default";
  }

  function wheelGestures() {
    let gesture = null;
    let samples = [];
    return (event) => {
      const size = Math.abs(event.deltaY);
      samples = samples.filter(([at]) => event.timeStamp - at < RATE_WINDOW_MS).concat([[event.timeStamp, size]]);
      const rate = samples.reduce((sum, [, one]) => sum + one, 0) / RATE_WINDOW_MS;
      const direction = Math.sign(event.deltaY);
      const fresh = !gesture || event.timeStamp - gesture.at > GESTURE_GAP_MS || direction !== gesture.direction
        || (gesture.low <= gesture.peak / 4 && rate >= Math.max(0.5, gesture.low * 2));
      if (fresh) gesture = { direction, peak: rate, low: rate };
      else if (rate >= gesture.peak) Object.assign(gesture, { peak: rate, low: rate });
      else gesture.low = Math.min(gesture.low, rate);
      gesture.at = event.timeStamp;
      return fresh ? direction : 0;
    };
  }

  function scrollsInside(target, scroller) {
    for (let element = target; element && element !== scroller; element = element.parentElement) {
      if (element.scrollHeight > element.clientHeight && /auto|scroll/.test(getComputedStyle(element).overflowY)) return true;
    }
    return false;
  }

  function glide(element, top, frame, done) {
    const from = element.scrollTop;
    let began = null;
    const draw = (now) => {
      began ??= now;
      const share = Math.min(1, (now - began) / GLIDE_MS);
      element.scrollTop = from + (top - from) * (1 - (1 - share) ** 3);
      if (share < 1) frame.current = requestAnimationFrame(draw);
      else done();
    };
    frame.current = requestAnimationFrame(draw);
  }

  function useStepScroll(scroller, speed) {
    const pending = useRef(null);
    const timer = useRef(null);
    const frame = useRef(0);
    const settle = useCallback(() => {
      cancelAnimationFrame(frame.current);
      clearTimeout(timer.current);
      pending.current = null;
      if (scroller.current) scroller.current.style.scrollSnapType = "";
    }, []);
    const step = useCallback((direction) => {
      const element = scroller.current;
      const page = element?.clientHeight;
      if (!page) return;
      const from = pending.current ?? Math.round(element.scrollTop / page);
      const last = Math.round((element.scrollHeight - page) / page);
      const next = Math.min(last, Math.max(0, from + direction));
      if (Math.abs(next * page - element.scrollTop) < 1) {
        settle();
        return;
      }
      pending.current = next;
      element.style.scrollSnapType = "none";
      cancelAnimationFrame(frame.current);
      const still = speed === "instant" || isLiteDevice() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (speed === "fast" && !still) glide(element, next * page, frame, settle);
      else element.scrollTo({ top: next * page, behavior: still ? "instant" : "smooth" });
      clearTimeout(timer.current);
      timer.current = setTimeout(settle, SETTLE_MS);
    }, [speed, settle]);
    useEffect(() => {
      const element = scroller.current;
      if (!element) return undefined;
      const gestured = wheelGestures();
      const onWheel = (event) => {
        if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || scrollsInside(event.target, element)) return;
        event.preventDefault();
        const direction = gestured(event);
        if (direction) step(direction);
      };
      const onScrollEnd = () => {
        if (pending.current !== null && Math.abs(pending.current * element.clientHeight - element.scrollTop) < 1) settle();
      };
      element.addEventListener("wheel", onWheel, { passive: false });
      element.addEventListener("scrollend", onScrollEnd);
      element.addEventListener("touchstart", settle, { passive: true });
      return () => {
        element.removeEventListener("wheel", onWheel);
        element.removeEventListener("scrollend", onScrollEnd);
        element.removeEventListener("touchstart", settle);
        settle();
      };
    }, [step, settle]);
    return step;
  }

  const KEEP_MS = 30 * 60 * 1000;
  const kept = { page: null, feed: null };
  const keptFresh = (entry) => entry && Date.now() - entry.at < KEEP_MS;

  const loadError = (error) => {
    const offline = error?.name === "ApolloError" || error instanceof TypeError || !(error instanceof Error);
    return offline ? "Couldn't load more posts. Check that Stash is running, then try again." : error.message;
  };

  const seekStep = (event) => {
    if (event.shiftKey) return 5;
    return event.ctrlKey || event.altKey ? 60 : 10;
  };

  function startNextRound(current) {
    const keep = Math.min(SCENE_GAP, Math.floor(current.order.length / 3));
    current.shown = new Set(keep > 0 ? current.order.slice(-keep) : []);
    current.order = [];
    current.sources = {};
    current.round += 1;
  }

  function afterPage(current, page, ml) {
    const next = page.next.filter((post) => !current.shown.has(post.key));
    if (!page.finished || ml || (current.order.length === 0 && next.length === 0)) return { next, finished: page.finished };
    if (next.length === 0) startNextRound(current);
    else current.pendingLoop = true;
    return { next, finished: false };
  }

  function recordShown(current, next) {
    for (const post of next) {
      current.shown.add(post.key);
      current.order.push(post.key);
    }
    const round = current.round;
    if (current.pendingLoop) {
      current.pendingLoop = false;
      startNextRound(current);
    }
    return round ? next.map((post) => ({ ...post, key: `${post.key}~${round}` })) : next;
  }

  const keepsOwnOrder = (content, feed, current) => {
    const sort = current.saved?.find_filter?.sort;
    return Boolean(!content.shuffleSaved && feed.savedFilter && sort && !sort.startsWith("random"));
  };

  function useFeed(client, feed, { tags, performers, studios, markerName, seed, settings, excluded }) {
    const prefs = useStashPrefs();
    const content = useMemo(() => contentOf(settings, excluded, prefs), [settings, excluded, prefs.childTags, prefs.childStudios]);
    const signature = useMemo(() => JSON.stringify([feed, idsOf(tags.map((t) => [t.id])), idsOf(performers.map((p) => [p.id])), idsOf(studios.map((s) => [s.id])), markerName, seed, content]),
      [feed, tags, performers, studios, markerName, seed, content]);
    const restored = keptFresh(kept.feed) && kept.feed.signature === signature ? kept.feed : null;
    const [items, setItems] = useState(() => restored?.items ?? []);
    const [loading, setLoading] = useState(false);
    const [done, setDone] = useState(() => restored?.done ?? false);
    const [error, setError] = useState(null);
    const state = useRef(restored ? restored.current : null);

    useEffect(() => {
      if (state.current?.signature === signature) return;
      state.current = { signature, page: 0, hits: null, busy: false, held: [], history: [], shown: new Set(), sources: {}, round: 0, order: [] };
      setItems([]);
      setDone(false);
      setError(null);
    }, [client, signature]);

    useEffect(() => {
      if (state.current?.signature !== signature) return;
      kept.feed = { signature, items, done, current: state.current, scrollTop: kept.feed?.signature === signature ? kept.feed.scrollTop : 0, at: Date.now() };
    }, [signature, items, done]);

    const query = useCallback((doc, variables) => client.query({ query: doc, variables, fetchPolicy: "network-only" }).then((result) => result.data), [client]);

    const byIds = useCallback(async (hits) => {
      const of = (type) => hits.filter((hit) => hit.type === type).map((hit) => hit.id);
      const [markerIds, imageIds, sceneIds] = [of("marker"), of("image"), of("scene")];
      const [markers, images, scenes] = await Promise.all([
        markerIds.length ? query(MARKERS, { ids: markerIds }).then((data) => data.findSceneMarkers.scene_markers) : [],
        imageIds.length ? query(IMAGES, { ids: imageIds }).then((data) => data.findImages.images) : [],
        sceneIds.length ? query(SCENES, { ids: sceneIds }).then((data) => data.findScenes.scenes) : [],
      ]);
      const found = new Map();
      for (const marker of markers) found.set(`marker:${marker.id}`, fromMarker(marker));
      for (const image of images) found.set(`image:${image.id}`, fromImage(image));
      const sceneById = new Map(scenes.map((scene) => [scene.id, scene]));
      return hits.flatMap((hit) => {
        if (hit.type === "scene") {
          const scene = sceneById.get(hit.id);
          return scene ? [fromScene(scene, "snippet", hit.at ?? randomStart(scene), content.snippetLength)] : [];
        }
        const post = found.get(`${hit.type}:${hit.id}`);
        return post ? [post] : [];
      });
    }, [query, content]);

    const source = useCallback(async (current, name, enabled, fetchPage, want = PER_SOURCE) => {
      const status = current.sources[name] ?? (current.sources[name] = { page: 0, more: enabled, held: [], shown: null });
      if (status.held.length === 0 && status.more) {
        const first = status.shown === null;
        if (!first) status.page += 1;
        const size = first ? want : FETCH_SIZE;
        const { list, got } = await fetchPage({ page: first ? 1 : status.page, per_page: size, sort: `random_${(seed + (current.round || 0) * 7919) % 2147483647}`, direction: "ASC" });
        status.more = got === size;
        status.held = status.page === 1 ? list.filter((post) => !status.shown.has(post.key)) : list;
        if (first) status.shown = new Set(list.map((post) => post.key));
      }
      const next = status.held.splice(0, want);
      status.done = !status.more && status.held.length === 0;
      return next;
    }, [content, seed]);

    const loadSaved = useCallback(async (current) => {
      if (!current.saved) {
        const saved = (await query(SAVED_FILTER, { id: feed.savedFilter.id })).findSavedFilter;
        if (!saved) throw new Error("This Stash filter was deleted. Pick another feed in Settings → Feeds.");
        current.saved = saved;
      }
      const { mode, object_filter: objectFilter, find_filter: findFilter } = current.saved;
      const objectFilterInput = savedObjectFilter(objectFilter);
      const ownSort = !content.shuffleSaved && findFilter?.sort && !findFilter.sort.startsWith("random") ? findFilter.sort : null;
      const sorted = (page) => ({
        ...page, q: findFilter?.q || undefined,
        sort: ownSort || page.sort, direction: ownSort ? (findFilter.direction || "DESC") : page.direction,
      });
      const markerFilter = content.unrated ? { ...objectFilterInput, scene_filter: unrated(objectFilterInput.scene_filter || {}, true) } : objectFilterInput;
      const pages = {
        SCENES: ["scenes", (page) => query(SCENES, { filter: sorted(page), sceneFilter: unrated(objectFilterInput, content.unrated) })
          .then((data) => ({
            list: content.previews && !content.snippets
              ? data.findScenes.scenes.filter((scene) => scene.paths.preview).map((scene) => fromScene(scene, "preview", 0, 0))
              : data.findScenes.scenes.filter((scene) => sceneDuration(scene) > 0).map((scene) => fromScene(scene, "snippet", randomStart(scene), content.snippetLength)),
            got: data.findScenes.scenes.length,
          }))],
        IMAGES: ["images", (page) => query(IMAGES, { filter: sorted(page), imageFilter: unrated(withFileTypes(objectFilterInput, content), content.unrated) })
          .then((data) => ({ list: data.findImages.images.map(fromImage), got: data.findImages.images.length }))],
        MARKERS: ["markers", (page) => query(MARKERS, { filter: sorted(page), markerFilter })
          .then((data) => ({ list: data.findSceneMarkers.scene_markers.map(fromMarker), got: data.findSceneMarkers.scene_markers.length }))],
      };
      const [kind, load] = pages[mode] ?? pages.MARKERS;
      const list = await source(current, kind, true, load);
      return { next: list, finished: Object.values(current.sources).every((status) => status.done) };
    }, [source, query, content, feed]);

    const loadPlain = useCallback(async (current) => {
      const want = wanted(tags, performers, studios, feed.search, markerName);
      const titled = want.markerName?.trim().toLowerCase();
      const others = !titled;
      const [markers, shortform, snippets, previews, images] = await Promise.all([
        source(current, "markers", content.markers || !others, (page) => query(MARKERS, { filter: titled ? { ...page, q: want.markerName } : page, markerFilter: markerFilter(want, content) })
          .then((data) => ({
            list: data.findSceneMarkers.scene_markers.filter((marker) => !titled || (marker.title || "").trim().toLowerCase() === titled).map(fromMarker),
            got: data.findSceneMarkers.scene_markers.length,
          }))),
        source(current, "shortform", content.shortform && others, (page) => query(SCENES, { filter: page, sceneFilter: shortFormFilter(want, content) })
          .then((data) => ({
            list: data.findScenes.scenes.filter((scene) => sceneDuration(scene) > 0).map((scene) => fromScene(scene, "shortform", 0, 0)),
            got: data.findScenes.scenes.length,
          }))),
        source(current, "snippets", content.snippets && others, (page) => query(SCENES, { filter: page, sceneFilter: longSceneFilter(want, content, true) })
          .then((data) => ({
            list: data.findScenes.scenes.map((scene) => fromScene(scene, "snippet", randomStart(scene), content.snippetLength)),
            got: data.findScenes.scenes.length,
          }))),
        source(current, "previews", content.previews && others, (page) => query(SCENES, { filter: page, sceneFilter: longSceneFilter(want, content, false) })
          .then((data) => ({
            list: data.findScenes.scenes.filter((scene) => scene.paths.preview).map((scene) => fromScene(scene, "preview", 0, 0)),
            got: data.findScenes.scenes.length,
          }))),
        source(current, "images", content.images && others, (page) => query(IMAGES, { filter: page, imageFilter: imageFilter(want, content) })
          .then((data) => ({ list: data.findImages.images.map(fromImage), got: data.findImages.images.length }))),
      ]);
      const next = mixContent(shuffled([...markers, ...shortform, ...snippets]), previews, images);
      const finished = Object.values(current.sources).every((status) => status.done);
      return { next, finished };
    }, [source, query, content, tags, performers, studios, markerName, feed, seed]);

    const fetchHits = useCallback(async (current) => {
      const types = mlTypes(content);
      const page = { types, limit: ML_PAGE, offset: current.fetched };
      const likes = feed.key === "foryou" ? readJSON(LIKES_KEY, []) || [] : [];
      let args = { mode: "similar", item: feed.item, ...page };
      if (feed.text) args = { mode: "search", text: feed.text, ...page };
      if (feed.key === "foryou") args = { mode: "for_you", ...page, seed, ...(likes.length > 0 && { react: likes }) };
      const answer = await (feed.key === "foryou" ? askStashNet : askCached)(client, args);
      if (answer && likes.length > 0) sentLikes(likes);
      if (answer?.problem && feed.key === "foryou" && COLD_START.has(answer.problem)) {
        current.cold = true;
        return;
      }
      if (answer?.problem) throw new Error(feedProblem(answer.problem));
      const results = answer?.results || [];
      current.fetched += results.length;
      current.total = results.length ? answer?.total : current.fetched;
      const self = feed.item ? `${feed.item.type}:${feed.item.id}` : null;
      const hits = results.filter((hit) => types.includes(hit.type) && `${hit.type}:${hit.id}` !== self);
      if (feed.key === "foryou") {
        const seen = seenIds();
        const isSeen = (hit) => seen.has(`${hit.type}:${hit.id}`);
        current.hits.push(...hits.filter((hit) => !isSeen(hit)), ...hits.filter(isSeen));
      } else {
        current.hits.push(...hits);
      }
    }, [client, feed, content, seed]);

    const loadMl = useCallback(async (current) => {
      if (current.cold) return loadPlain(current);
      const explore = feed.key === "foryou" ? Math.round(PAGE * feed.explore) : 0;
      const take = PAGE - explore;
      const more = () => current.total !== undefined && current.fetched < current.total;
      if (!current.hits) {
        current.hits = [];
        current.used = new Set();
        current.fetched = 0;
        await fetchHits(current);
        if (current.cold) return loadPlain(current);
      }
      const shares = mlShares(mlTypes(content));
      const unused = (type) => current.hits.filter((hit, i) => !current.used.has(i) && (!type || hit.type === type)).length;
      const short = () => unused() < take || Object.entries(shares).some(([type, share]) => unused(type) < Math.round(take * share));
      if (short() && more()) await fetchHits(current);
      const echoes = feed.key === "foryou" ? (current.echo || []).splice(0, Math.round(take * ECHO_SHARE)) : [];
      const picked = [...echoes, ...pickByShare(current.hits, current.used, take - echoes.length, shares)];
      const hitsDone = unused() === 0 && !more();
      current.pool = current.pool || [];
      const randomPage = async () => {
        if (explore === 0 || hitsDone) return [];
        const imageWeight = content.images ? 1 : 0;
        const markerWeight = content.markers ? 1 : 0;
        if (imageWeight + markerWeight === 0) return [];
        const images = Math.round(explore * imageWeight / (imageWeight + markerWeight));
        const anything = wanted([], [], [], null, null);
        current.explore = current.explore || { sources: {} };
        const [markers, imagePosts] = await Promise.all([
          source(current.explore, "markers", explore - images > 0, (page) => query(MARKERS, { filter: page, markerFilter: markerFilter(anything, content) })
            .then((data) => ({ list: data.findSceneMarkers.scene_markers.map(fromMarker), got: data.findSceneMarkers.scene_markers.length })), explore - images),
          source(current.explore, "images", images > 0, (page) => query(IMAGES, { filter: page, imageFilter: imageFilter(anything, content) })
            .then((data) => ({ list: data.findImages.images.map(fromImage), got: data.findImages.images.length })), images),
        ]);
        return [...markers, ...imagePosts];
      };
      const [found, random] = await Promise.all([byIds(picked), randomPage()]);
      let next = found.filter((post) => !isExcluded(post, content));
      if (feed.key === "foryou") {
        const seen = seenOrder();
        const newShare = Math.min(50, Math.max(0, Number(settings.forYouNew ?? 20))) / 100;
        const staleness = (post) => {
          const local = post.seenKey ? seen.get(post.seenKey) : undefined;
          const played = post.kind !== "image" && post.playCount > 0;
          if (local === undefined && !played) return [0, 0];
          if (local === undefined) return post.lastPlayed < Date.now() - RECENT_PLAY_MS ? [1, post.lastPlayed] : null;
          return local < seen.size - RECENT_SEEN ? [2, local] : null;
        };
        current.pool.push(...next);
        const fresh = current.pool.map((post, rank) => ({ post, rank, age: staleness(post) }))
          .filter(({ age }) => age)
          .sort((a, b) => a.age[0] - b.age[0] || a.age[1] - b.age[1] || a.rank - b.rank)
          .slice(0, Math.round(PAGE * newShare))
          .map(({ post }) => post);
        const taken = new Set(fresh);
        current.pool = current.pool.filter((post) => !taken.has(post));
        next = [...current.pool.splice(0, Math.max(0, take - fresh.length)), ...fresh];
      }
      const finished = hitsDone && !(current.pool || []).length;
      if (finished && feed.key === "foryou") current.cold = true;
      const have = new Set(next.map((post) => post.key));
      return { next: spreadKinds(mixIn(next, random.filter((post) => !have.has(post.key)))), finished: finished && !current.cold };
    }, [feed, content, seed, byIds, query, settings, fetchHits, loadPlain, source]);

    const loadPage = useCallback((current) => {
      if (feed.ml) return loadMl(current);
      return feed.savedFilter ? loadSaved(current) : loadPlain(current);
    }, [feed, loadMl, loadPlain, loadSaved]);

    const loadMore = useCallback(async () => {
      const current = state.current;
      if (!feed || !current || current.busy || done || excluded === null) return;
      current.busy = true;
      setLoading(true);
      const started = performance.now();
      try {
        let next = [];
        let finished = false;
        for (let tries = 0; tries < 4 && next.length === 0 && !finished; tries++) {
          const page = await loadPage(current);
          if (state.current !== current) return;
          if (feed.ml && !current.cold) current.page += 1;
          ({ next, finished } = afterPage(current, page, feed.ml));
        }
        const pinned = new Set([...performers.map((performer) => performer.id), ...idsOf(feed.search?.performers)]);
        if (!keepsOwnOrder(content, feed, current)) next = spreadPerformers(current, next, finished, pinned);
        const shownNow = recordShown(current, next);
        setItems((previous) => [...previous, ...shownNow]);
        setDone(finished);
        perf(`${feed.key} page of ${next.length} loaded in ${Math.round(performance.now() - started)} ms`);
      } catch (e) {
        console.error("StashGifs: couldn't load posts", e);
        if (state.current === current) setError(loadError(e));
      } finally {
        current.busy = false;
        if (state.current === current) setLoading(false);
      }
    }, [feed, done, loadPage, performers, excluded]);

    const liked = useCallback(async (post) => {
      const current = state.current;
      if (feed?.key !== "foryou" || !current?.hits || !post.similar) return;
      const types = mlTypes(content);
      const results = await similarTo(client, post.similar);
      if (state.current !== current) return;
      const hits = results.filter((hit) => types.includes(hit.type) && !current.shown.has(`${hit.type}:${hit.id}`)).slice(0, 6);
      current.echo ||= [];
      current.echo.push(...hits);
    }, [client, feed, content]);

    const kinds = useMemo(() => mlTypes(content), [content]);
    const lookAlike = useCallback(async (post, steer = []) => {
      const current = state.current;
      if (!current || !post.similar) return false;
      const types = steerTypes(kinds, steer);
      const results = await similarTo(client, post.similar);
      const hits = results.filter((hit) => types.includes(hit.type) && !current.shown.has(`${hit.type}:${hit.id}`))
        .slice(0, steer.length ? DRIFT_STEERED : DRIFT_LOOKALIKES);
      const found = hits.length && state.current === current ? await byIds(hits).catch(() => []) : [];
      const next = pickSteered(found.filter((item) => !current.shown.has(item.key) && !isExcluded(item, content)), steer);
      return next && state.current === current ? next : null;
    }, [client, content, kinds, byIds]);
    const placeAfter = useCallback((key, next) => {
      const current = state.current;
      if (!current || current.shown.has(next.key)) return false;
      current.shown.add(next.key);
      setItems((list) => {
        const at = list.findIndex((item) => item.key === key);
        return at < 0 ? list : [...list.slice(0, at + 1), next, ...list.slice(at + 1)];
      });
      return true;
    }, []);

    return { items, loading, done, error, retry: () => setError(null), loadMore, liked, lookAlike, placeAfter, kinds, signature, restored: Boolean(restored) };
  }

  function useActivePost(rootRef) {
    const [active, setActive] = useState(null);
    const ratios = useRef(new Map());
    const observer = useRef(null);
    useEffect(() => () => observer.current?.disconnect(), []);
    const register = useCallback((element) => {
      if (!element) return () => {};
      if (!observer.current) {
        observer.current = new IntersectionObserver((entries) => {
          for (const entry of entries) ratios.current.set(entry.target.dataset.post, entry.intersectionRatio);
          let best = null;
          let bestRatio = 0.6;
          for (const [id, ratio] of ratios.current) {
            if (ratio >= bestRatio) {
              best = id;
              bestRatio = ratio;
            }
          }
          if (best) setActive(best);
        }, { root: rootRef.current, threshold: [0, 0.25, 0.6, 0.8, 1] });
      }
      observer.current.observe(element);
      return () => {
        observer.current?.unobserve(element);
        ratios.current.delete(element.dataset.post);
      };
    }, [rootRef]);
    return { active, register };
  }

  function useFavoriteTag(client) {
    return useNamedTag(client, FAVORITE_TAG);
  }

  function useNamedTag(client, name) {
    const cached = useRef(null);
    const [known, setKnown] = useState(null);
    useEffect(() => {
      let live = true;
      client.query({ query: FIND_TAG, variables: { name } })
        .then((result) => {
          const tag = result.data.findTags.tags[0];
          if (tag && live) {
            cached.current = tag.id;
            setKnown(tag.id);
          }
        })
        .catch(() => {});
      return () => { live = false; };
    }, [client]);
    const ensure = useCallback(async () => {
      if (cached.current) return cached.current;
      const result = await client.mutate({ mutation: CREATE_TAG, variables: { name } });
      cached.current = result.data.tagCreate.id;
      setKnown(cached.current);
      return cached.current;
    }, [client, name]);
    return { favoriteId: known, ensureFavorite: ensure };
  }

  const MemoPost = React.memo(Post);
  const MemoFeed = React.memo(Feed);

  function FeedNote({ error, loading, empty, filtered, onRetry }) {
    let note = "You've seen everything here.";
    if (error) note = h(React.Fragment, null, h("span", { className: "text-danger" }, withStashNetLinks(error)), " ", h(Button, { variant: "link", size: "sm", onClick: onRetry }, "Try again"));
    else if (loading) {
      const LoadingIndicator = component("LoadingIndicator");
      note = LoadingIndicator ? h(LoadingIndicator, { message: "" }) : null;
    }
    else if (empty) note = filtered ? "Nothing matches these filters. Remove one above to see more." : "Nothing here yet.";
    return h("div", { className: "sg-reel-note" }, note);
  }

  function Feed({ feed, tags, performers, studios, markerName, seed, hd, autoScroll, sound, settings, display, excluded, canSimilar, canRead, onFilter, held, faces, steer, onDrift }) {
    const client = useApolloClient();
    const { items, loading, done, error, retry, loadMore, liked, lookAlike, placeAfter, kinds, signature, restored } = useFeed(client, feed, { tags, performers, studios, markerName, seed, settings, excluded });
    const { favoriteId, ensureFavorite } = useFavoriteTag(client);
    const { favoriteId: bookmarkId, ensureFavorite: ensureBookmark } = useNamedTag(client, BOOKMARK_TAG);
    const scroller = useRef(null);
    const { active, register } = useActivePost(scroller);
    const { muted, volume, toggleMute, soundBlocked } = sound;
    const [pausedId, setPausedId] = useState(null);
    const sentinel = useRef(null);
    const actions = useRef(new Map());
    const activity = useStashActivity();
    const tracking = settings.trackWatchHistory !== false && activity.track;
    const minimumPercent = activity.minimumPercent;

    useEffect(() => setPausedId(null), [active]);
    const activePost = items.find((post) => post.key === active);
    useEffect(() => { if (activePost?.seenKey && tracking) markSeen(activePost.seenKey); }, [activePost, tracking]);
    const likedRef = useRef(liked);
    likedRef.current = liked;
    useEffect(() => {
      if (!activePost || !tracking) return undefined;
      const post = activePost;
      const watch = { seconds: 0, duration: post.end ? post.end - post.start : null };
      const sceneId = post.kind === "image" || post.kind === "preview" ? null : post.scene?.id;
      const history = { played: 0, sent: 0, counted: false, at: null };
      const needed = Math.max((sceneDuration(post.scene || {}) * minimumPercent) / 100, Math.min(PLAY_AFTER, (watch.duration || PLAY_AFTER * 2) / 2));
      const save = () => {
        const played = history.played - history.sent;
        if (!sceneId || played <= 0) return;
        history.sent = history.played;
        client.mutate({ mutation: SAVE_ACTIVITY, variables: { id: sceneId, played } }).catch(() => {});
      };
      const timer = setInterval(() => {
        if (document.hidden) return;
        const video = scroller.current?.querySelector(`[data-post="${CSS.escape(post.key)}"] video`);
        if (video?.paused) return;
        if (!post.end && Number.isFinite(video?.duration)) watch.duration = video.duration;
        watch.seconds += 1;
        if (!video || video.currentTime === history.at) return;
        const moved = history.at !== null;
        history.at = video.currentTime;
        if (!moved) return;
        history.played += 1;
        if (sceneId && post.kind !== "marker" && !history.counted && history.played >= needed) {
          history.counted = true;
          client.mutate({ mutation: ADD_PLAY, variables: { id: sceneId } }).catch(() => {});
        }
        if (history.played - history.sent >= ACTIVITY_EVERY) save();
      }, 1000);
      return () => {
        clearInterval(timer);
        save();
        const score = engagement(watch.seconds, watch.duration);
        const well = watch.seconds >= 1 && watchedWell(watch.seconds, watch.duration, score);
        if (!score) return;
        if (well) noteLike(post);
        if (score > 0) likedRef.current(post);
      };
    }, [activePost?.key, tracking, minimumPercent]);
    const restoredScroll = useRef(restored ? kept.feed.scrollTop : 0);
    useEffect(() => {
      if (!scroller.current) return;
      scroller.current.scrollTop = restoredScroll.current;
      restoredScroll.current = 0;
    }, [signature]);
    useEffect(() => {
      const element = scroller.current;
      if (!element) return undefined;
      const onScroll = () => { if (kept.feed?.signature === signature) kept.feed.scrollTop = element.scrollTop; };
      element.addEventListener("scroll", onScroll, { passive: true });
      return () => element.removeEventListener("scroll", onScroll);
    }, [signature]);

    useEffect(() => {
      const element = sentinel.current;
      if (!element || done || error) return;
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      }, { root: scroller.current, rootMargin: "600% 0px" });
      observer.observe(element);
      return () => observer.disconnect();
    }, [loadMore, done, error, items.length]);

    const move = useStepScroll(scroller, scrollSpeedOf(settings));
    const goNext = useCallback(() => move(1), [move]);
    const itemsRef = useRef(items);
    itemsRef.current = items;
    const activeRef = useRef(active);
    activeRef.current = active;
    const drifts = canSimilar && settings.autoScrollDrift === true && Boolean(autoScroll);
    const autoNext = useDrift({ active, activeRef, itemsRef, drifts, lookAlike, placeAfter, kinds, steer, onDrift, goNext });
    const [unplayable, setUnplayable] = useState(() => new Set());
    const skipUnplayable = useCallback((key) => {
      const list = itemsRef.current;
      const passed = list.findIndex((post) => post.key === key) < list.findIndex((post) => post.key === activeRef.current);
      if (!passed) setUnplayable((was) => (was.has(key) ? was : new Set(was).add(key)));
    }, []);
    const limit = hd ? Number(settings.maxResolution) || 0 : 480;
    useEffect(() => setUnplayable((was) => {
      if (was.size === 0) return was;
      const list = itemsRef.current;
      const at = list.findIndex((post) => post.key === activeRef.current);
      return new Set([...was].filter((key) => list.findIndex((post) => post.key === key) < at));
    }), [limit]);
    const togglePause = useCallback(() => setPausedId((id) => (id === activeRef.current ? null : activeRef.current)), []);
    const setPaused = useCallback((key, on) => setPausedId((id) => {
      if (on) return key;
      return id === key ? null : id;
    }), []);

    const { decimal } = useRatingSystem();
    const sequence = useRef({ key: null, digits: "", timer: null });
    useEffect(() => {
      const seq = sequence.current;
      const finish = () => {
        clearTimeout(seq.timer);
        seq.key = null;
        seq.digits = "";
      };
      const rateKey = (current, key) => {
        if (key === "`") return current?.rate(null) ?? true;
        if (!decimal) {
          const stars = Number(key);
          if (stars <= 5) current?.rate(stars === 0 ? null : stars * 20);
          return true;
        }
        seq.digits += key;
        if (seq.digits.length < 2) return false;
        const value = seq.digits === "00" ? 100 : Number(seq.digits);
        current?.rate(value === 0 ? null : value);
        return true;
      };
      const feedKeys = { " ": togglePause, Enter: togglePause, k: togglePause, m: toggleMute, ArrowDown: () => move(1), j: () => move(1), ArrowUp: () => move(-1) };
      const feedKey = (key) => {
        if (!Object.hasOwn(feedKeys, key)) return false;
        if (key.startsWith("Arrow") || key === "j") document.activeElement?.closest(".sg-reel-bar")?.querySelector(":focus")?.blur();
        feedKeys[key]();
        return true;
      };
      const postKey = (key, current) => {
        if (!current) return false;
        const run = {
          o: () => current.addO(),
          f: () => current.toggleFavorite(),
          e: () => current.toggleEdit(),
          b: current.toggleBookmark && (() => current.toggleBookmark()),
          v: current.toggleOrganized && (() => current.toggleOrganized()),
        }[key];
        if (run) {
          run();
          return true;
        }
        if (decimal && /^\d$/.test(key)) current.rate(key === "0" ? 100 : Number(key) * 10);
        else if (/^[1-5]$/.test(key)) current.rate(Number(key) * 20);
        else return false;
        return true;
      };
      const sequenceKey = (event, current) => {
        if (seq.key === "r" && /^[\d`]$/.test(event.key)) {
          event.preventDefault();
          if (rateKey(current, event.key)) finish();
          return true;
        }
        if (seq.key !== "p" || (event.key !== "n" && event.key !== "p")) return false;
        event.preventDefault();
        finish();
        move(event.key === "n" ? 1 : -1);
        return true;
      };
      const onKey = (event) => {
        if (held || typing(event.target) || event.metaKey) return;
        const current = actions.current.get(active);
        if (sequenceKey(event, current)) return;
        finish();
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          current?.seekBy(event.key === "ArrowLeft" ? -seekStep(event) : seekStep(event));
          event.preventDefault();
          return;
        }
        if (event.ctrlKey || event.altKey) return;
        if (event.key === "Enter" && event.target.closest?.("button, a")) return;
        if (event.key === "r" || event.key === "p") {
          seq.key = event.key;
          seq.timer = setTimeout(finish, 1500);
          event.preventDefault();
          return;
        }
        if (feedKey(event.key) || postKey(event.key, current)) event.preventDefault();
      };
      window.addEventListener("keydown", onKey);
      return () => {
        window.removeEventListener("keydown", onKey);
        finish();
      };
    }, [active, togglePause, toggleMute, move, held, decimal]);

    const at = Math.max(0, items.findIndex((post) => post.key === active));
    const shown = unplayable.size ? items.filter((post) => !unplayable.has(post.key)) : items;
    const centre = Math.max(0, shown.findIndex((post) => items.indexOf(post) >= at));

    return h("div", { className: "sg-reel-scroller", ref: scroller },
      shown.map((post, index) => h(MemoPost, {
        key: post.key, post, active: active === post.key, upNext: index === centre + 1, near: Math.abs(index - centre) <= NEAR, far: Math.abs(index - centre) > FAR, paused: pausedId === post.key || held, muted, volume,
        hd, maxRes: limit, toEnd: settings.playMarkersToEnd === true, autoScroll: held ? false : autoScroll, display,
        favoriteId, ensureFavorite, canSimilar, canRead, bookmarkId, ensureBookmark, onFilter, held, faces,
        onTogglePause: togglePause, onSetPaused: setPaused, onSoundBlocked: soundBlocked, onDone: autoNext, onUnplayable: skipUnplayable, register, actions,
      })),
      (error || done || loading) && h(FeedNote, { key: shown.length, error, loading, empty: items.length === 0, filtered: tags.length + performers.length + studios.length > 0 || Boolean(markerName), onRetry: retry }),
      !done && !error && h("div", { ref: sentinel, className: "sg-sentinel" }));
  }

  const canPlay = (mime) => {
    try {
      return Boolean(document.createElement("video").canPlayType(mime));
    } catch {
      return false;
    }
  };

  function directPlayable(scene) {
    const codec = (scene.files || []).find((file) => file.video_codec)?.video_codec?.toLowerCase();
    if (!codec || codec.includes("264") || codec.includes("avc")) return true;
    if (codec.includes("hevc") || codec.includes("265")) return canPlay('video/mp4; codecs="hvc1"') || canPlay('video/mp4; codecs="hev1"');
    if (codec.includes("av1") || codec.includes("av01")) return canPlay('video/mp4; codecs="av01.0.05M.08"');
    if (codec.includes("vp9")) return canPlay('video/webm; codecs="vp9"');
    if (codec.includes("vp8")) return canPlay('video/webm; codecs="vp8"');
    return true;
  }

  const RESOLUTIONS = [[240, "LOW"], [480, "STANDARD"], [720, "STANDARD_HD"], [1080, "FULL_HD"], [Infinity, "FOUR_K"]];
  const withResolution = (url, cap) => {
    const [base, hash] = url.split("#");
    const [path, query = ""] = base.split("?");
    const params = [...query.split("&").filter((param) => param && !param.startsWith("resolution=")), `resolution=${cap}`];
    const tail = hash ? "#" + hash : "";
    return `${path}?${params.join("&")}${tail}`;
  };
  const sourceCache = new WeakMap();
  function sceneSources(scene, maxRes) {
    const cached = sourceCache.get(scene) ?? new Map();
    sourceCache.set(scene, cached);
    if (!cached.has(maxRes)) cached.set(maxRes, buildSources(scene, maxRes));
    return cached.get(maxRes);
  }
  function buildSources(scene, maxRes) {
    const streams = scene.sceneStreams || [];
    const label = (stream) => (stream.label || "").toLowerCase();
    const mime = (stream) => (stream.mime_type || "").toLowerCase();
    const isDirect = (stream) => label(stream).includes("direct");
    const isHls = (stream) => mime(stream).includes("mpegurl") || label(stream).includes("hls");
    const isDash = (stream) => mime(stream).includes("dash") || label(stream).includes("dash");
    const nativeHls = canPlay("application/vnd.apple.mpegurl");
    const direct = streams.filter(isDirect).map((stream) => ({ url: stream.url, transcoded: false }));
    const files = streams.filter((stream) => !isDirect(stream) && !isHls(stream) && !isDash(stream))
      .filter((stream) => canPlay(stream.mime_type || "video/mp4"))
      .map((stream) => ({ url: stream.url, transcoded: true }));
    const hls = nativeHls ? streams.filter(isHls).map((stream) => ({ url: stream.url, transcoded: false })) : [];
    const height = scene.files?.[0]?.height ?? 0;
    if (maxRes > 0 && height > maxRes && files.length > 0) {
      const cap = RESOLUTIONS.find(([px]) => maxRes <= px)[1];
      return [...files, ...hls].map((source) => ({ ...source, url: withResolution(source.url, cap) }));
    }
    const ordered = directPlayable(scene) ? [...direct, ...files, ...hls] : [...files, ...hls, ...direct];
    if (ordered.length === 0 && scene.paths.stream) ordered.push({ url: scene.paths.stream, transcoded: false });
    return ordered;
  }

  const withStart = (url, seconds) => {
    if (!seconds) return url;
    const [base, hash] = url.split("#");
    const tail = hash ? "#" + hash : "";
    return `${base}${base.includes("?") ? "&" : "?"}start=${Math.floor(seconds)}${tail}`;
  };

  function playbackOf(post, useScene, toEnd, sourceIndex, maxRes, resumeAt = null) {
    if (post.kind === "image") return post.isVideo ? { src: post.media, from: 0, to: null, native: true, offset: 0 } : null;
    if (post.kind === "preview") return { src: post.clip, from: 0, to: null, native: true, offset: 0 };
    if (post.kind === "marker" && !useScene) return { src: post.clip, from: 0, to: null, native: true, offset: 0, clip: true };
    let from = post.start;
    let to = post.end;
    if (post.kind === "shortform") {
      from = 0;
      to = null;
    } else if (post.kind === "marker" && to == null && !toEnd) {
      to = post.start + SNIPPET;
    }
    const sources = sceneSources(post.scene, maxRes);
    const source = sources[sourceIndex];
    if (!source) return { failed: true };
    const native = from === 0 && to == null;
    if (source.transcoded) {
      const start = resumeAt ?? from;
      return { src: withStart(source.url, start), from, to, native: native && start === from, offset: start, transcoded: true, more: sourceIndex + 1 < sources.length };
    }
    return { src: from > 0 ? `${source.url}#t=${from}` : source.url, from, to, native, offset: 0, more: sourceIndex + 1 < sources.length };
  }

  const PLAYER_POOL = 8;
  const PLAYER_EVENTS = { click: "onClick", timeupdate: "onTimeUpdate", ended: "onEnded", playing: "onPlaying", error: "onError", loadeddata: "onLoadedData", waiting: "onWaiting", canplay: "onCanPlay", pause: "onPause" };
  const players = new Set();
  const idlePlayers = [];
  const unlocked = new WeakSet();

  function newPlayer() {
    const element = document.createElement("video");
    players.add(element);
    return element;
  }

  function unlockPlayers() {
    while (players.size < PLAYER_POOL) idlePlayers.push(newPlayer());
    for (const element of players) {
      if (unlocked.has(element)) continue;
      unlocked.add(element);
      if (element.getAttribute("src") && !element.paused) element.play().catch(() => {});
      else element.load();
    }
  }

  document.addEventListener("click", unlockPlayers, true);
  document.addEventListener("keydown", unlockPlayers, true);

  function PooledVideo({ videoRef, src, poster, loop, preload, ...handlers }) {
    const host = useRef(null);
    const player = useRef(null);
    const latest = useRef(handlers);
    latest.current = handlers;
    useLayoutEffect(() => {
      const element = idlePlayers.pop() ?? newPlayer();
      const listeners = Object.entries(PLAYER_EVENTS).map(([type, name]) => [type, (event) => latest.current[name]?.(event)]);
      player.current = element;
      Object.assign(element, { playsInline: true, muted: true, loop, preload, poster, src });
      element.setAttribute("playsinline", "");
      for (const [type, listener] of listeners) element.addEventListener(type, listener);
      host.current.appendChild(element);
      videoRef(element);
      return () => {
        for (const [type, listener] of listeners) element.removeEventListener(type, listener);
        element.pause();
        videoRef(null);
        element.remove();
        element.removeAttribute("src");
        element.load();
        player.current = null;
        idlePlayers.push(element);
      };
    }, [src]);
    useLayoutEffect(() => { Object.assign(player.current, { loop, preload, poster }); }, [loop, preload, poster]);
    return h("span", { className: "sg-player", ref: host });
  }

  const LOGO_MIN_RATIO = 1.6;
  const realImage = (path) => (path && !path.includes("default=true") ? path : null);
  const studioLogo = (studio) => realImage(studio.image_path);

  const FACES_KEPT = 200;
  const keptFaces = new Map();
  const keepFace = (src) => {
    const image = keptFaces.get(src) ?? Object.assign(new Image(), { src });
    keptFaces.delete(src);
    keptFaces.set(src, image);
    if (keptFaces.size > FACES_KEPT) keptFaces.delete(keptFaces.keys().next().value);
  };

  const sameImage = (a, b) => Boolean(realImage(a) && realImage(b)) && a.split("?")[0] === b.split("?")[0];
  const keepImage = (saved, shown) => (saved && shown && String(saved.id) === String(shown.id) && sameImage(saved.image_path, shown.image_path)
    ? { ...saved, image_path: shown.image_path } : saved);

  function StudioLogo({ studio, pop = false }) {
    const src = studioLogo(studio);
    const [shape, setShape] = useState(null);
    const known = shape?.src === src ? shape.kind : null;
    const { studioAsText } = useStashPrefs();
    if (!src || known === "broken" || studioAsText) return h("span", { className: `sg-studio-mark sg-studio-text${pop ? " sg-studio-pop" : ""}`, title: studio.name }, h("span", { className: "sg-studio-name sg-drop-media sg-ready" }, studio.name));
    return h("span", { className: `sg-studio-mark${known === "square" ? " sg-studio-square" : ""}${pop ? " sg-studio-pop" : ""}` }, h("img", {
      className: `sg-studio-logo sg-drop-media${known ? " sg-ready" : ""}`, src, alt: studio.name, title: studio.name,
      onLoad: (event) => setShape({ src, kind: event.currentTarget.naturalWidth >= LOGO_MIN_RATIO * event.currentTarget.naturalHeight ? "wide" : "square" }),
      onError: () => setShape({ src, kind: "broken" }),
    }));
  }

  function ageOf(birthdate, date) {
    const born = birthdate ? new Date(birthdate) : null;
    if (!born || Number.isNaN(born.getTime())) return null;
    const at = date ? new Date(date) : new Date();
    if (Number.isNaN(at.getTime())) return null;
    const beforeBirthday = at < new Date(at.getFullYear(), born.getMonth(), born.getDate());
    const age = at.getFullYear() - born.getFullYear() - Number(beforeBirthday);
    if (age < 0) return null;
    return date ? `${age}*` : String(age);
  }

  function MoreToggle({ count, noun, onClick }) {
    const label = `Show ${count} more ${noun}`;
    return h(Button, { variant: "link", className: "sg-more", onClick, title: label, "aria-label": label }, `${count} more`);
  }

  const plainClick = (event) => event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
  const filterOnClick = (onFilter, kind, item) => onFilter && ((event) => {
    if (!plainClick(event)) return;
    event.preventDefault();
    event.stopPropagation();
    onFilter(kind, item);
  });

  const HOVER_CARDS = {
    performer: { query: "useFindPerformerQuery", field: "findPerformer", card: "PerformerCard", prop: "performer" },
    studio: { query: "useFindStudioQuery", field: "findStudio", card: "StudioCard", prop: "studio" },
    tag: { query: "useFindTagQuery", field: "findTag", card: TagHoverCard, prop: "tag", loading: "sg-tag-card sg-hover-card-loading" },
  };

  const TAG_COUNTS = [["scene_count", Solid.faPlayCircle, "scenes"], ["image_count", Solid.faImage, "images"], ["scene_marker_count", Solid.faMapMarkerAlt, "markers"]];

  function TagHoverCard({ tag }) {
    const intl = useIntl();
    const prefs = useStashPrefs();
    const numberFormat = numberFormatOf(prefs);
    const image = realImage(tag.image_path);
    const counts = TAG_COUNTS.filter(([field]) => tag[field] > 0);
    return h(Link, { to: stashPath.tag(tag.id), className: "sg-tag-card" },
      h("span", { className: image ? "sg-tag-card-picture" : "sg-tag-card-picture sg-tag-card-blank" },
        image ? h("img", { src: image, alt: "" }) : h(Icon, { icon: Solid.faTag })),
      h("span", { className: "sg-tag-card-name", title: tag.name }, tag.name),
      counts.length > 0 && h("span", { className: "sg-tag-card-counts" }, counts.map(([field, icon, noun]) => {
        const value = intl ? intl.formatNumber(tag[field], numberFormat) : Number(tag[field]).toLocaleString(undefined, numberFormat);
        return h("span", { key: field, title: `${value} ${noun}` }, h(Icon, { icon }), value);
      })));
  }

  function HoverCardContent({ kind, id }) {
    const spec = HOVER_CARDS[kind];
    const { data } = api.GQL[spec.query]({ variables: { id } });
    const Card = typeof spec.card === "string" ? component(spec.card) : spec.card;
    const item = data?.[spec.field];
    if (!item || !Card) return h("div", { className: spec.loading ?? "tag-popover-card-placeholder sg-hover-card-loading" });
    if (typeof spec.card !== "string") return h(Card, { [spec.prop]: item });
    return h("div", { className: "tag-popover-card sg-hover-card" }, h(Card, { [spec.prop]: item, zoomIndex: 0 }));
  }

  function HoverCard({ kind, id, className = "sg-hover", children }) {
    const HoverPopover = component("HoverPopover");
    const spec = HOVER_CARDS[kind];
    if (!HoverPopover || !id || typeof api.GQL?.[spec.query] !== "function") return children;
    return h(HoverPopover, {
      className, placement: "top", enterDelay: 500, leaveDelay: 100,
      content: h(HoverCardContent, { kind, id }),
    }, children);
  }

  const TAG_LINKS = { scene: "makeTagScenesUrl", image: "makeTagImagesUrl", scene_marker: "makeTagSceneMarkersUrl" };

  function TagChip({ tag, linkType }) {
    const makeUrl = api.utils?.NavUtils?.[TAG_LINKS[linkType] ?? "makeTagScenesUrl"];
    const to = makeUrl ? makeUrl(tag) : stashPath.tag(tag.id);
    return h(Badge, { className: "tag-item tag-link", variant: "secondary", "data-sort-name": tag.name },
      h(Link, { to }, h(HoverCard, { kind: "tag", id: tag.id, className: null }, tag.name)));
  }

  function PerformerFace({ performer, tiers, check, dropped }) {
    const photo = realImage(performer.image_path);
    const [done, setDone] = useState(null);
    let status = done?.src === photo ? done.kind : null;
    if (keptFaces.has(photo)) status = "ready";
    const showPhoto = photo && status !== "broken";
    const rated = tiers && performer.rating100 > 0;
    const verified = check !== false && (performer.stash_ids || []).length > 0;
    return h("span", { className: "sg-face" },
      h("span", { className: `sg-face-initial sg-drop-media${showPhoto ? "" : " sg-ready"}`, "aria-hidden": "true" }, performer.name.charAt(0).toUpperCase()),
      showPhoto && h("img", {
        className: `sg-performer-image sg-performer-photo sg-drop-media${status ? " sg-ready" : ""}`, src: photo, alt: "", fetchpriority: dropped ? "auto" : "low",
        onLoad: () => {
          keepFace(photo);
          setDone({ src: photo, kind: "ready" });
        },
        onError: () => setDone({ src: photo, kind: "broken" }),
      }),
      rated && h(RatingRing, { rating100: performer.rating100 }),
      verified && h("span", { className: "sg-verified", title: "Verified", "aria-label": "Verified" }, h(Icon, { icon: Solid.faCheck })));
  }

  const STACK = 3;
  const JUST_CREATED_MS = 120_000;

  function PerformerGroup({ performers, date, showAge, tiers, check, onFilter, droppedId, all, onMore, onAsk, ml }) {
    const link = (performer, child) => h(HoverCard, { key: performer.id, kind: "performer", id: performer.id },
      h(Link, { to: stashPath.performer(performer.id), onClickCapture: filterOnClick(onFilter, "performers", performer), "aria-label": performer.name }, child));
    const dropped = performers.find((performer) => performer.id === droppedId);
    const stacked = performers.slice(0, STACK);
    if (dropped && !stacked.includes(dropped)) stacked[STACK - 1] = dropped;
    const named = all || performers.length <= STACK ? performers : performers.slice(0, STACK - 1);
    const hidden = performers.length - named.length;
    const name = (performer) => {
      const age = showAge ? ageOf(performer.birthdate, date) : null;
      return h(React.Fragment, { key: performer.id },
        link(performer, performer.id === droppedId ? h("span", { className: "sg-dropped-name" }, performer.name) : performer.name),
        age && h("span", { className: "sg-performer-age" }, `(${age})`));
    };
    const joiner = (index) => {
      if (index === 0) return null;
      return index === named.length - 1 && !hidden ? " and " : ", ";
    };
    const joined = named.flatMap((performer, index) => [joiner(index), name(performer)]);
    return h("span", { className: "sg-people" },
      h("span", { className: "sg-face-stack" }, stacked.map((performer, index) => h("span", {
        key: performer.id, className: performer.id === droppedId ? "sg-dropped sg-drop" : undefined, style: { zIndex: STACK - index },
      }, link(performer, h(PerformerFace, { performer, tiers, check, dropped: performer.id === droppedId })))),
        h("span", { key: "ask" }, h("button", {
          type: "button", className: `sg-ask-face${ml ? " sg-ml-ring" : ""}`, onClick: onAsk, title: ml ? "Who's this?" : "Add performer (E)", "aria-label": ml ? "Who's this?" : "Add performer",
        }, h("span", { className: ml ? "sg-ml-text" : undefined }, "?")))),
      h("span", { className: "sg-people-names" },
        joined,
        hidden > 0 && h(React.Fragment, null, " and ", h(MoreToggle, { count: hidden, noun: "performers", onClick: onMore }))));
  }

  const STAR_STEPS = { full: 1, half: 0.5, quarter: 0.25, tenth: 0.1 };
  const ratingShown = (value100, options) => {
    if (value100 == null || value100 <= 0) return "";
    if (options?.type === "decimal") return String(Number((value100 / 10).toFixed(1)));
    const step = STAR_STEPS[String(options?.starPrecision || "full").toLowerCase()] ?? 1;
    return String(Number((Math.round(value100 / 20 / step) * step).toFixed(2)));
  };

  const Regular = api.libraries.FontAwesomeRegular;
  const SWEAT_DROPS = "M22.855.758L7.875 7.024l12.537 9.733c2.633 2.224 6.377 2.937 9.77 1.518c4.826-2.018 7.096-7.576 5.072-12.413C33.232 1.024 27.68-1.261 22.855.758zm-9.962 17.924L2.05 10.284L.137 23.529a7.993 7.993 0 0 0 2.958 7.803a8.001 8.001 0 0 0 9.798-12.65zm15.339 7.015l-8.156-4.69l-.033 9.223c-.088 2 .904 3.98 2.75 5.041a5.462 5.462 0 0 0 7.479-2.051c1.499-2.644.589-6.013-2.04-7.523z";

  const AppIcon = ({ icon }) => h("span", { className: "sg-app-icon", "aria-hidden": "true" }, h(Icon, { icon }));

  function OCountIcon({ sfw }) {
    const SweatDrops = component("SweatDrops");
    if (sfw) return h(AppIcon, { icon: Solid.faThumbsUp });
    return h("span", { className: "sg-app-icon", "aria-hidden": "true" }, SweatDrops ? h(SweatDrops)
      : h("svg", { viewBox: "0 0 36 36", focusable: "false" }, h("path", { fill: "currentColor", d: SWEAT_DROPS })));
  }

  const recentMarkerTags = () => {
    const list = readJSON(RECENT_MARKER_TAGS_KEY, []);
    return Array.isArray(list) ? list.filter((tag) => tag?.id && tag.name) : [];
  };
  const rememberMarkerTag = (tag) => {
    const next = [{ id: tag.id, name: tag.name }, ...recentMarkerTags().filter((was) => String(was.id) !== String(tag.id))].slice(0, 20);
    localStorage.setItem(RECENT_MARKER_TAGS_KEY, JSON.stringify(next));
  };

  async function tagNamed(client, name) {
    const found = (await client.query({ query: FIND_TAG, variables: { name } })).data.findTags.tags[0];
    return found ? found.id : (await client.mutate({ mutation: CREATE_TAG, variables: { name } })).data.tagCreate.id;
  }

  function useMediaBar(box) {
    useEffect(() => {
      const el = box.current;
      if (!el) return undefined;
      const fit = () => {
        const media = el.querySelector("video, img.sg-poster:not(.sg-under)");
        const wide = media?.videoWidth || media?.naturalWidth;
        const high = media?.videoHeight || media?.naturalHeight;
        const shown = wide && high ? Math.min(el.clientWidth, (el.clientHeight * wide) / high) : el.clientWidth;
        el.style.setProperty("--sg-bar", `${Math.max(0, (el.clientWidth - shown) / 2)}px`);
      };
      fit();
      const watcher = new ResizeObserver(fit);
      watcher.observe(el);
      el.addEventListener("loadedmetadata", fit, true);
      el.addEventListener("load", fit, true);
      return () => {
        watcher.disconnect();
        el.removeEventListener("loadedmetadata", fit, true);
        el.removeEventListener("load", fit, true);
      };
    }, []);
  }

  function MarkerButton({ post }) {
    const client = useApolloClient();
    const toast = api.hooks.useToast();
    const [open, setOpen] = useState(false);
    const [made, setMade] = useState(null);
    const [busy, setBusy] = useState(false);
    const target = useRef(null);
    const TagSelect = component("TagSelect");
    const make = async (tag) => {
      if (!tag || busy) return;
      setBusy(true);
      try {
        const own = await tagNamed(client, MARKER_TAG).catch(() => null);
        const input = {
          title: "", scene_id: post.scene.id, primary_tag_id: tag.id, tag_ids: own ? [own] : [],
          seconds: Math.round(post.start * 10) / 10, end_seconds: post.end == null ? null : Math.round(post.end * 10) / 10,
        };
        await client.mutate({ mutation: CREATE_MARKER, variables: { input } });
        rememberMarkerTag(tag);
        setMade(tag.name);
        setOpen(false);
        toast.success(`Marker made: ${tag.name}`);
      } catch (e) {
        toast.error(e);
      } finally {
        setBusy(false);
      }
    };
    const hide = (event) => {
      if (event?.target?.closest?.(".react-select__menu")) return;
      setOpen(false);
    };
    const recent = recentMarkerTags().slice(0, RECENT_MARKER_TAGS);
    return h(React.Fragment, null,
      h(Button, {
        ref: target, variant: "secondary", className: `minimal sg-round sg-mark${made ? " sg-on" : ""}`,
        onClick: () => setOpen((was) => !was), title: made ? `Marker made: ${made}. Click to make another` : "Make a marker of this clip", "aria-expanded": String(open),
      }, h(AppIcon, { icon: Solid.faLocationDot || Solid.faMapMarkerAlt })),
      h(Overlay, { target: target.current, show: open, placement: "left", rootClose: true, onHide: hide },
        (props) => h(Popover, { ...props, id: "sg-mark-popover", className: "sg-rating-popover sg-mark-popover sg-glass" },
          h(Popover.Content, null,
            h("div", { className: "sg-mark-title" }, "Make a marker"),
            recent.length > 0 && h("div", { className: "sg-mark-recent" },
              recent.map((tag) => h(Button, { key: tag.id, variant: "secondary", size: "sm", disabled: busy, onClick: () => make(tag) }, tag.name))),
            TagSelect && h("div", { className: "sg-select" }, h(TagSelect, {
              isMulti: false, values: [], isDisabled: busy, noSelectionString: "Pick its tag",
              onSelect: (items) => make(items[0]),
            }))))));
  }

  const pressed = (on, add, remove, key) => ({ title: `${on ? remove : add} (${key})`, "aria-label": on ? remove : add, "aria-pressed": String(on) });
  const counted = (count, number) => h(Badge, { pill: true, variant: "primary", className: "sg-count" }, count > 0 ? number(count) : "");

  function HeartButtons({ favorite, onFavorite }) {
    return h(Button, {
      variant: "secondary", className: favorite ? "minimal sg-round sg-favorite sg-on" : "minimal sg-round sg-favorite", onClick: onFavorite,
      ...pressed(favorite, "Add to favorites", "Remove from favorites", "F"),
      }, h(AppIcon, { icon: favorite ? Solid.faHeart : Regular.faHeart }));
  }

  function EditPen({ onEdit }) {
    return h(Button, {
      variant: "secondary", size: "sm", className: "minimal sg-edit-pen", onClick: onEdit,
      title: "Edit tags, performers and studio (E)", "aria-label": "Edit tags, performers and studio",
    }, h(Icon, { icon: Solid.faPen }));
  }

  function OrganizedButton({ organized, onOrganized }) {
    return h(Button, {
      variant: "secondary", className: organized ? "minimal sg-round sg-organized sg-on" : "minimal sg-round sg-organized", onClick: onOrganized,
      ...pressed(organized, "Mark as organized", "Unmark as organized", "V"),
    }, h(AppIcon, { icon: Solid.faBox }));
  }

  function ViewsButton({ views, number }) {
    const times = views === 1 ? "time" : "times";
    return h(Button, { variant: "secondary", className: "minimal sg-round sg-views", tabIndex: -1, title: `Played ${number(views)} ${times}` },
      h(AppIcon, { icon: Regular.faEye }), counted(views, number));
  }

  function OpenButton({ post, isImage }) {
    const label = isImage ? "Open the image in Stash" : "Open the scene in Stash";
    return h(Link, { className: "btn btn-secondary minimal sg-round sg-open", to: post.link, title: label, "aria-label": label }, h(AppIcon, { icon: Solid.faUpRightFromSquare }));
  }

  const oLabelOf = (sfw) => (sfw ? "Like" : "Add O");

  function ActionButtons(props) {
    const { post, display, number } = props;
    const buttons = {
      heart: () => h(HeartButtons, props),
      bookmark: () => props.bookmarkable && h(Button, {
        variant: "secondary", className: props.bookmarked ? "minimal sg-round sg-bookmark sg-on" : "minimal sg-round sg-bookmark", onClick: props.onBookmark,
        ...pressed(props.bookmarked, "Add to bookmarks", "Remove from bookmarks", "B"),
      }, h(AppIcon, { icon: props.bookmarked ? Solid.faBookmark : Regular.faBookmark })),
      marker: () => display.markerButton && post.kind === "snippet" && h(MarkerButton, { post }),
      views: () => display.views && props.views != null && h(ViewsButton, { views: props.views, number }),
      oCount: () => display.oCount && h(Button, { variant: "secondary", className: "minimal sg-round sg-o", onClick: props.onO, title: `${oLabelOf(props.sfw)} (O)`, "aria-label": oLabelOf(props.sfw) },
        h(OCountIcon, { sfw: props.sfw }), counted(props.oCount, number)),
      rating: () => display.rating && h(RatingButton, { value100: props.rating, onChange: props.onRate }),
      organized: () => display.organizedButton && h(OrganizedButton, props),
      open: () => display.openButton && h(OpenButton, { post, isImage: props.isImage }),
    };
    return h("div", { className: "sg-reel-actions" }, display.order.map((name) => h(React.Fragment, { key: name }, buttons[name]())));
  }

  function RatingButton({ value100, onChange }) {
    const [open, setOpen] = useState(false);
    const side = useRef(null);
    useEffect(() => {
      if (!open) return undefined;
      const away = (event) => { if (!side.current?.contains(event.target)) setOpen(false); };
      const escape = (event) => { if (event.key === "Escape") setOpen(false); };
      document.addEventListener("pointerdown", away, true);
      document.addEventListener("keydown", escape, true);
      return () => {
        document.removeEventListener("pointerdown", away, true);
        document.removeEventListener("keydown", escape, true);
      };
    }, [open]);
    const { options, wholeStars } = useRatingSystem();
    const RatingSystem = component("RatingSystem");
    const shown = ratingShown(value100, options);
    const choose = (next) => {
      onChange(next);
      if (wholeStars) setOpen(false);
    };
    return h("div", { ref: side, className: "sg-side sg-rate-side" },
      h(Button, {
        variant: "secondary", className: `minimal sg-round sg-rate${shown ? " sg-on" : ""}`,
        onClick: () => setOpen((was) => !was), title: options?.type === "decimal" ? "Rate (1–9, 0)" : "Rate (1–5)", "aria-label": "Rate", "aria-expanded": String(open),
      }, h(AppIcon, { icon: shown ? Solid.faStar : Regular.faStar }), h(Badge, { pill: true, variant: "primary", className: "sg-count" }, shown)),
      h("div", { className: `sg-side-pop sg-rate-pop sg-glass${open ? " sg-open" : ""}`, role: "dialog", "aria-label": "Rating" },
        RatingSystem && h(RatingSystem, { value: value100 ?? null, onSetRating: choose })));
  }

  const RING_RADIUS = 22.5;
  const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
  const RING_CURVE = 3;

  function RatingRing({ rating100 }) {
    const label = `Rated ${rating100}`;
    if (rating100 >= 100) return h("span", { className: "sg-rating-ring sg-rating-full", role: "img", "aria-label": label });
    const step = Math.max(1, Math.round(rating100 / 5)) / 20;
    const filled = RING_LENGTH * Math.max(0.03, Math.expm1(RING_CURVE * step) / Math.expm1(RING_CURVE));
    return h("svg", { className: "sg-rating-ring", width: 52, height: 52, viewBox: "0 0 52 52", role: "img", "aria-label": label },
      h("g", { transform: "translate(26 26) rotate(90)" },
        h("circle", { r: RING_RADIUS, className: "sg-rating-track" }),
        h("circle", { r: RING_RADIUS, className: "sg-rating-fill", strokeDasharray: `${filled.toFixed(2)} ${RING_LENGTH.toFixed(2)}` })));
  }

  const preloadOf = (frozenPaused, soon) => {
    if (frozenPaused) return "none";
    return soon ? "auto" : "metadata";
  };

  function PostMedia({ post, poster, near, active, upNext, failed, still, playback, videoRef, frozenPaused, onClick, onTimeUpdate, onEnded, onPlaying, onError }) {
    const [waiting, setWaiting] = useState(false);
    const [drawnSrc, setDrawnSrc] = useState(null);
    if (playback && near && (active || !playback.transcoded)) {
      const preload = preloadOf(frozenPaused, active || upNext);
      const ready = () => setWaiting(false);
      const media = {
        src: playback.src, poster, loop: playback.native, preload, onClick, onTimeUpdate, onEnded, onError,
        onLoadedData: () => setDrawnSrc(playback.src),
        onWaiting: () => setWaiting(true), onCanPlay: ready, onPause: ready,
        onPlaying: (event) => {
          ready();
          onPlaying(event);
        },
      };
      const video = h(PooledVideo, { videoRef, ...media });
      const LoadingIndicator = component("LoadingIndicator");
      const spinner = active && waiting && LoadingIndicator ? h("div", { className: "sg-buffering" }, h(LoadingIndicator, { message: "" })) : null;
      return h(React.Fragment, null, h("img", { className: `sg-poster sg-under${drawnSrc === playback.src ? " sg-drawn" : ""}`, src: poster, alt: "" }), video, spinner);
    }
    if (failed) {
      return h(React.Fragment, null,
        h("img", { className: "sg-poster", src: post.poster, alt: "" }),
        h("div", { className: "sg-failed" }, "This video can't be played here."));
    }
    if (still && near) return h("img", { className: "sg-poster sg-image", src: post.media, alt: post.title });
    return h("img", { className: "sg-poster", src: post.poster, alt: "", loading: "lazy" });
  }

  const guessedStudio = (readOut, studio) => {
    const guess = readOut?.studio;
    if (!guess || guess.id === studio?.id || sameName(guess.name, studio?.name)) return null;
    return guess;
  };
  const newStudioSiteOf = (guess) => (guess && !guess.id && guess.stash_id ? siteOf(guess.endpoint) : null);
  const bookmarkOf = (post, display, tags, sceneTags, bookmarkId) => {
    const bookmarkTags = post.target.type === "scene" ? tags : sceneTags;
    return {
      bookmarkable: display.bookmark && Boolean(post.scene),
      bookmarkTags,
      bookmarked: Boolean(bookmarkId) && bookmarkTags.some((tag) => tag.id === bookmarkId),
    };
  };
  const tagsBusy = (suggested, active) => suggested === "busy" || (suggested === null && active);
  const newTagsOf = (suggested, kept, haveTags) => {
    if (!Array.isArray(suggested)) return [];
    return suggested.filter((tag) => kept(tag) || (!haveTags.has(String(tag.id)) && tag.share >= TAG_MIN_SHARE)).slice(0, TAG_SHOWN)
      .map((tag) => (kept(tag) ? { ...tag, added: true } : tag));
  };

  function useHeartBurst(box, active, favorite, toggleFavorite) {
    const [burst, setBurst] = useState(null);
    useEffect(() => { if (!active) setBurst(null); }, [active]);
    const love = (event) => {
      const rect = box.current.getBoundingClientRect();
      setBurst({ key: Date.now(), x: event.clientX - rect.left, y: event.clientY - rect.top });
      if (!favorite) toggleFavorite();
    };
    return [burst, love];
  }

  function HeartBurst({ at }) {
    if (!at) return null;
    return h("span", { key: at.key, className: "sg-heart", style: { left: at.x, top: at.y }, "aria-hidden": "true" }, h(Icon, { icon: Solid.faHeart }));
  }

  function PausedButton({ show, onClick }) {
    if (!show) return null;
    return h("button", { type: "button", className: "sg-paused", onClick, "aria-label": "Play" }, h(Icon, { icon: Solid.faPlay }));
  }

  function LaterFace({ asking, suggested, onClick }) {
    if (!asking?.later || !suggested?.image_url) return null;
    const label = `Is this ${suggested.name}? Click to answer`;
    return h("button", { type: "button", className: "sg-faces-mini sg-glass", onClick, title: label, "aria-label": label },
      h("img", { className: "sg-performer-photo", src: suggested.image_url, alt: "" }));
  }

  function Progress({ show, onClick, onPointerDown, onPointerMove, fill }) {
    if (!show) return null;
    return h("div", { className: "sg-progress", onClick, onPointerDown, onPointerMove, role: "slider", "aria-label": "Seek", "aria-valuemin": 0, "aria-valuemax": 100 },
      h("div", { className: "sg-progress-fill", ref: fill }));
  }

  const AUTO_ADD_CAP = 50;
  let autoAddCount = 0;
  const autoAddAllowed = () => autoAddCount < AUTO_ADD_CAP;

  function AutoAdded({ note, onUndo, onDismiss }) {
    if (!note) return null;
    return h("div", { className: "sg-auto-added sg-glass", role: "status" },
      h("span", null, note.text),
      h("button", { type: "button", className: "sg-auto-undo", onClick: onUndo }, "Undo"),
      h("button", { type: "button", className: "sg-auto-undo", onClick: onDismiss, "aria-label": "Dismiss" }, "OK"));
  }

  function usePost({ post, active, upNext, near, far, paused, muted, volume, hd, maxRes, toEnd, autoScroll, display, favoriteId, ensureFavorite, canSimilar, canRead,
    bookmarkId, ensureBookmark, onFilter, held, faces, onTogglePause, onSetPaused, onSoundBlocked, onDone, onUnplayable, register, actions }) {
    const client = useApolloClient();
    const toast = api.hooks.useToast();
    const intl = useIntl();
    const prefs = useStashPrefs();
    const numberFormat = numberFormatOf(prefs);
    const number = (value) => (intl ? intl.formatNumber(value ?? 0, numberFormat) : Number(value ?? 0).toLocaleString(undefined, numberFormat));
    const [rating, setRating] = useState(post.rating100);
    const [oCount, setOCount] = useState(post.oCount);
    const [organized, setOrganized] = useState(post.organized);
    const [tags, setTags] = useState(post.ownTags);
    const [sceneTags, setSceneTags] = useState(post.scene?.tags || []);
    const [allTags, setAllTags] = useState(false);
    const [adopted, setAdopted] = useState(() => new Set());
    const [allPeople, setAllPeople] = useState(false);
    const [people, setPeople] = useState(post.performers);
    useEffect(() => {
      Object.assign(post, { rating100: rating, oCount, organized, ownTags: tags, performers: people });
      if (post.scene) post.scene.organized = organized;
      if (post.scene) post.scene.tags = post.target.type === "scene" ? tags : sceneTags;
    }, [post, rating, oCount, organized, tags, sceneTags, people]);
    const [editing, setEditing] = useState(false);
    useEffect(() => { if (!active) setEditing(false); }, [active]);
    const [broken, setBroken] = useState(false);
    const [dead, setDead] = useState(false);
    const [sourceIndex, setSourceIndex] = useState(0);
    const video = useRef(null);
    const shownAt = useRef(0);
    useEffect(() => { if (active) shownAt.current = performance.now(); }, [active]);
    const onPlaying = useCallback(() => {
      if (!shownAt.current) return;
      perf(`${post.key} first frame after ${Math.round(performance.now() - shownAt.current)} ms`);
      shownAt.current = 0;
    }, [post.key]);
    const videoRef = useCallback((element) => {
      const old = video.current;
      video.current = element;
      if (!element && old) {
        old.removeAttribute("src");
        old.load();
      }
    }, []);
    const box = useRef(null);
    useMediaBar(box);
    const [suggestedTags, setSuggestedTags] = useState(null);
    const tagSuggest = display.tagSuggest && canSimilar && Boolean(post.similar);
    const mounted = useRef(true);
    useEffect(() => {
      mounted.current = true;
      return () => { mounted.current = false; };
    }, []);
    useEffect(() => {
      if (!tagSuggest || !active || paused || suggestedTags !== null) return undefined;
      const timer = setTimeout(() => {
        setSuggestedTags("busy");
        suggestTags(client, post.similar)
          .then((found) => mounted.current && setSuggestedTags(found))
          .catch((error) => {
            console.debug("Tag suggestions failed", error);
            if (mounted.current) setSuggestedTags([]);
          });
      }, 2000);
      return () => clearTimeout(timer);
    }, [tagSuggest, active, paused, suggestedTags]);
    const [autoNote, setAutoNote] = useState(null);
    const noteAuto = (text, undo) => {
      autoAddCount += 1;
      setAutoNote({ text, undo });
    };
    const undoAuto = async () => {
      const note = autoNote;
      setAutoNote(null);
      await note?.undo();
    };
    const [studio, setStudio] = useState(post.studio);
    const [readOut, setReadOut] = useState(null);
    const readItem = readItemOf(post);
    const reading = canRead && readItem && display.studioSuggest;
    useEffect(() => {
      if (!reading || !active || paused || readOut !== null) return undefined;
      const timer = setTimeout(() => {
        setReadOut("busy");
        readPost(client, readItem, studio)
          .then((found) => mounted.current && setReadOut(found))
          .catch(() => mounted.current && setReadOut({ studio: null }));
      }, 2000);
      return () => clearTimeout(timer);
    }, [reading, active, paused, readOut]);
    const autoTagsDone = useRef(false);
    useEffect(() => {
      if (display.tagAuto == null || !Array.isArray(suggestedTags) || autoTagsDone.current || organized || !autoAddAllowed()) return;
      autoTagsDone.current = true;
      const have = new Set(tags.map((tag) => String(tag.id)));
      const picked = suggestedTags.filter((tag) => tag.share >= display.tagAuto && !have.has(String(tag.id))).slice(0, TAG_SHOWN);
      if (picked.length === 0) return;
      const before = tags;
      void addTags([...tags, ...picked]).then((saved) => saved && noteAuto(`Added ${picked.map((tag) => tag.name).join(", ")}`, () => saveTags(before)));
    }, [suggestedTags]);
    const studioGuess = display.studioSuggest ? guessedStudio(readOut, studio) : null;
    const [studioAdded, setStudioAdded] = useState(false);

    const optimistic = async (set, before, next, save) => {
      set(next);
      try {
        await save();
        return true;
      } catch (e) {
        set(before);
        toast.error(e);
        return false;
      }
    };
    const [title, setTitle] = useState(() => (post.target.type === "marker" ? post.markerTitle : (post.scene ?? post.image)?.title) || "");
    const fallbackTitle = { marker: post.scene?.title || post.shownTags[0]?.name || sceneTitle(post.scene), image: "" }[post.target.type] ?? sceneTitle(post.scene);
    const shownTitle = title || fallbackTitle;
    const saveTitle = (next) => {
      const clean = next.trim();
      if (clean !== title) void optimistic(setTitle, title, clean, () => client.mutate({ mutation: TITLE_UPDATES[post.target.type], variables: { id: post.target.id, title: clean } }));
    };
    const saveStudio = async (next) => {
      const isImage = readItem.type === "image";
      const result = await client.mutate({ mutation: isImage ? IMAGE_STUDIO : SCENE_STUDIO, variables: { id: readItem.id, studio: next?.id ?? null } });
      setStudio(keepImage((isImage ? result.data.imageUpdate : result.data.sceneUpdate).studio, next));
    };
    const newStudioSite = newStudioSiteOf(studioGuess);
    const takeStudio = async () => {
      const before = studio;
      try {
        const { studio: next, created } = await resolveStudio(client, studioGuess);
        if (created) toast.success(`Added ${next.name} to Stash`);
        setStudio(next);
        setStudioAdded(true);
        await saveStudio(next);
        return next;
      } catch (e) {
        setStudioAdded(false);
        setStudio(before);
        toast.error(e);
        return null;
      }
    };
    const pickStudio = async (next) => {
      setStudioAdded(Boolean(next) && next.id !== studio?.id);
      if (!await optimistic(setStudio, studio, next, () => saveStudio(next))) setStudioAdded(false);
    };
    const autoStudioTried = useRef(false);
    useEffect(() => {
      if (!display.studioAuto || !studioGuess?.id || studioGuess.how !== "watermark" || (studio && !readOut.replacesHost) || autoStudioTried.current) return;
      autoStudioTried.current = true;
      void takeStudio().then((next) => next && toast.success(`Studio set to ${next.name} (watermark)`));
    }, [display.studioAuto, studioGuess?.id, studio]);
    const fill = useRef(null);
    const lastTime = useRef(0);
    const [frozen, setFrozen] = useState(null);
    useEffect(() => { if (!active) setFrozen(null); }, [active]);
    const resolved = playbackOf(post, hd || broken, toEnd, sourceIndex, maxRes, frozen?.at);
    const failed = dead || Boolean(resolved?.failed);
    const playback = failed ? null : resolved;
    const playbackRef = useRef(playback);
    playbackRef.current = playback;
    const isImage = post.kind === "image";
    const favorite = Boolean(favoriteId) && tags.some((tag) => tag.id === favoriteId);

    const layout = useContext(LayoutMode);
    useEffect(() => register(box.current), [register, far, layout]);
    useEffect(() => { setSourceIndex(0); setDead(false); }, [hd]);
    useEffect(() => {
      if (!failed) return;
      console.debug("StashGifs skipped a post that can't play", post.key);
      onUnplayable?.(post.key);
    }, [failed]);

    useEffect(() => {
      const element = video.current;
      if (!element) return;
      element.muted = muted;
      element.volume = volume;
      if (!active || paused) {
        element.pause();
        return undefined;
      }
      let live = true;
      element.play().catch((error) => {
        if (!live || error?.name !== "NotAllowedError" || element.muted) return;
        element.muted = true;
        element.play().catch(() => {});
        onSoundBlocked?.(error);
      });
      return () => { live = false; };
    }, [active, paused, muted, volume, playback?.src, near]);

    useEffect(() => {
      const element = video.current;
      if (!active || !paused || !playback?.transcoded || !element || element.readyState < 2) return;
      const frame = captureFrame(box.current);
      setFrozen({ at: playback.offset + element.currentTime, src: frame ? frame.toDataURL("image/jpeg", 0.9) : null });
    }, [active, paused, playback?.src]);
    const restart = (element) => {
      if (playback.offset !== playback.from && playback.transcoded) setFrozen(null);
      else element.currentTime = playback.from - playback.offset;
    };

    const still = !playback && !failed;
    const editingRef = useRef(editing);
    editingRef.current = editing;
    const hasPlayback = Boolean(playback);
    const closedAt = useRef(0);
    const autoAddPerformer = useRef(null);
    const { asking, askFaces, closeFaces, noFace, checkLater, suggested, setSuggested, searchingAgain, checking, rejected } = useWhosThis({
      client, post, faces, active, held, box, video, playback, playbackRef, hasPlayback, people, editingRef, closedAt, onSetPaused, onAutoAdd: autoAddPerformer,
    });
    useEffect(() => {
      if (!active || paused || !autoScroll || !still || editing || asking) return undefined;
      const timer = setTimeout(onDone, autoScroll.seconds * 1000);
      return () => clearTimeout(timer);
    }, [active, paused, autoScroll, onDone, still, editing, asking]);

    const span = () => {
      const element = video.current;
      const duration = element && Number.isFinite(element.duration) ? element.duration : 0;
      if (!playback || playback.native) return { from: 0, length: duration };
      const start = playback.from - playback.offset;
      return { from: start, length: (playback.to != null ? playback.to - playback.offset : duration) - start };
    };
    const played = useRef(0);
    useEffect(() => { played.current = 0; }, [active]);
    const finishedOnce = () => {
      if (!autoScroll || !active || editing || asking) return;
      if (autoScroll.mode === "loop" || played.current >= autoScroll.seconds) onDone();
    };
    const onTimeUpdate = (event) => {
      const element = event.currentTarget;
      const delta = element.currentTime - lastTime.current;
      if (active && delta > 0 && delta < 1) played.current += delta;
      if (!playback.native && playback.to != null && element.currentTime + playback.offset >= playback.to) {
        restart(element);
        finishedOnce();
      } else if (playback.native && element.currentTime + 0.5 < lastTime.current) {
        finishedOnce();
      }
      lastTime.current = element.currentTime;
      const { from, length } = span();
      if (fill.current && length > 0) fill.current.style.transform = `scaleX(${Math.min(1, Math.max(0, (element.currentTime - from) / length))})`;
    };
    const onEnded = (event) => {
      if (!playback.native) {
        restart(event.currentTarget);
        if (active && !paused) event.currentTarget.play().catch(() => {});
      }
      finishedOnce();
    };
    const seek = (event) => {
      const element = video.current;
      const { from, length } = span();
      if (!element || length <= 0) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const share = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0;
      const clamped = Math.min(1, Math.max(0, share));
      element.currentTime = from + clamped * length;
      lastTime.current = element.currentTime;
      if (fill.current) fill.current.style.transform = `scaleX(${clamped})`;
    };
    const grab = (event) => {
      if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
    };
    const drag = (event) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) seek(event);
    };

    const rate = (value) => {
      setRating(value);
      const mutation = isImage ? IMAGE_RATE : RATE;
      client.mutate({ mutation, variables: { id: isImage ? post.image.id : post.scene.id, rating: value } })
        .catch((e) => toast.error(e));
    };
    const toggleOrganized = () => optimistic(setOrganized, organized, !organized, () => client.mutate({
      mutation: isImage ? IMAGE_ORGANIZE : ORGANIZE, variables: { id: isImage ? post.image.id : post.scene.id, organized: !organized },
    }));
    const addO = () => {
      const request = isImage
        ? client.mutate({ mutation: IMAGE_O, variables: { id: post.image.id } }).then((result) => result.data.imageIncrementO)
        : client.mutate({ mutation: ADD_O, variables: { id: post.scene.id } }).then((result) => result.data.sceneAddO.count);
      request
        .then((count) => {
          setOCount(count);
          client.cache.modify({
            id: client.cache.identify(isImage ? { __typename: "Image", id: post.image.id } : { __typename: "Scene", id: post.scene.id }),
            fields: { o_counter: () => count },
          });
        })
        .catch((e) => toast.error(e));
    };
    const saveTags = (next) => optimistic(setTags, tags, next, async () => {
      const variables = { id: post.target.id, tags: next.map((tag) => tag.id) };
      if (post.target.type === "marker") {
        setTags((await client.mutate({ mutation: MARKER_TAGS, variables })).data.sceneMarkerUpdate.tags);
      } else if (post.target.type === "image") {
        setTags((await client.mutate({ mutation: IMAGE_TAGS, variables })).data.imageUpdate.tags);
      } else {
        setTags((await client.mutate({ mutation: SCENE_TAGS, variables })).data.sceneUpdate.tags);
      }
    });
    const [addedTagIds, setAddedTagIds] = useState(() => new Set());
    const addTags = (next) => {
      const had = new Set(tags.map((tag) => String(tag.id)));
      const added = next.filter((tag) => !had.has(String(tag.id))).map((tag) => String(tag.id));
      if (added.length > 0) setAddedTagIds((was) => new Set([...was, ...added]));
      return saveTags(next);
    };
    const savePerformers = (next) => optimistic(setPeople, people, next, async () => {
      const variables = { id: isImage ? post.target.id : post.scene.id, performers: next.map((performer) => performer.id) };
      const saved = isImage
        ? (await client.mutate({ mutation: IMAGE_PERFORMERS, variables })).data.imageUpdate.performers
        : (await client.mutate({ mutation: SCENE_PERFORMERS, variables })).data.sceneUpdate.performers;
      const order = next.map((performer) => String(performer.id));
      const place = (performer) => {
        const at = order.indexOf(String(performer.id));
        return at < 0 ? order.length : at;
      };
      setPeople([...saved].sort((a, b) => place(a) - place(b)).map((performer) => keepImage(performer, next.find((shown) => String(shown.id) === String(performer.id)))));
    });
    const peopleRef = useRef(people);
    peopleRef.current = people;
    const suggestedName = suggested?.name ?? null;
    const addingFrom = useRef(null);
    const [placeholderKey, setPlaceholderKey] = useState(0);
    const [droppedId, setDroppedId] = useState(null);
    useEffect(() => {
      if (addingFrom.current === null || people.length <= addingFrom.current) return;
      addingFrom.current = null;
      setSuggested(null);
      setPlaceholderKey((was) => was + 1);
    }, [people.length]);
    const tapPause = () => {
      if (Date.now() - closedAt.current > 500) onTogglePause();
    };
    useEffect(() => {
      if (!editing) return undefined;
      const away = (event) => {
        if (event.target.closest?.(".sg-edit, .react-select__menu, .modal, .popover, .sg-m-sheet")) return;
        closedAt.current = Date.now();
        setEditing(false);
      };
      document.addEventListener("pointerdown", away, true);
      return () => document.removeEventListener("pointerdown", away, true);
    }, [editing]);
    const addPicked = (next) => {
      const had = new Set(peopleRef.current.map((person) => person.id));
      const added = next.findLast((person) => !had.has(person.id));
      if (added) setDroppedId(added.id);
      const bare = next.filter((person) => !had.has(person.id) && !realImage(person.image_path));
      if (faces && bare.length > 0) void picturesFromFrame(bare);
      return savePerformers(next);
    };
    const usedFaces = useRef([]);
    const justCreated = async (person) => {
      const { data } = await client.query({ query: PERFORMER_CREATED, variables: { id: person.id }, fetchPolicy: "network-only" });
      return Date.now() - Date.parse(data.findPerformer?.created_at) < JUST_CREATED_MS;
    };
    const picturesFromFrame = async (bare) => {
      try {
        const made = await Promise.all(bare.map(justCreated));
        const created = bare.filter((_, index) => made[index]);
        if (created.length === 0) return;
        const found = (await unknownFaces(client, box.current, faces?.threshold)).filter((face) => !usedFaces.current.some((used) => sameFace(face.box, used)));
        await Promise.all(created.slice(0, found.length).map(async (person, index) => {
          usedFaces.current.push(found[index].box);
          const { image_path } = (await client.mutate({ mutation: PERFORMER_PICTURE, variables: { id: person.id, image: found[index].src } })).data.performerUpdate;
          setPeople((list) => list.map((one) => (one.id === person.id ? { ...one, image_path } : one)));
          toast.success(`Set ${person.name}'s picture from the video`);
        }));
      } catch (error) {
        console.debug("Performer picture from the video failed", error);
      }
    };
    autoAddPerformer.current = (match) => {
      if (!autoAddAllowed()) return false;
      const before = peopleRef.current;
      void resolveMatch(client, match).then(async ({ performer }) => {
        if (peopleRef.current.length > 0 || !mounted.current) return;
        if (await savePerformers([...before, performer])) noteAuto(`Added ${performer.name}`, () => savePerformers(before));
      }).catch((error) => console.debug("Auto-adding a performer failed", error));
      return true;
    };
    const addMatch = async (match) => {
      setSuggested(match);
      addingFrom.current = peopleRef.current.length;
      closeFaces(true);
      try {
        const { performer, created, bare } = await resolveMatch(client, match);
        const current = peopleRef.current;
        if (current.some((person) => person.id === performer.id)) {
          toast.success(`"${performer.name}" is already on this post`);
          return;
        }
        setDroppedId(performer.id);
        const saved = await savePerformers([...current, performer]);
        if (saved && created) toast.success(bare ? `Created "${performer.name}" in Stash, without their details: they couldn't be fetched` : `Created "${performer.name}" in Stash`);
        if (saved && faces && !realImage(performer.image_path)) void picturesFromFrame([performer]);
      } catch (e) {
        toast.error(`Couldn't add ${match.name}: ${e.message}`);
      } finally {
        addingFrom.current = null;
        setSuggested(null);
      }
    };
    const toggleFavorite = async () => {
      try {
        const tagId = await ensureFavorite();
        await saveTags(tags.some((tag) => tag.id === tagId)
          ? tags.filter((tag) => tag.id !== tagId)
          : [...tags, { id: tagId, name: FAVORITE_TAG }]);
      } catch (e) {
        toast.error(e);
      }
    };
    const { bookmarkable, bookmarkTags, bookmarked } = bookmarkOf(post, display, tags, sceneTags, bookmarkId);
    const toggleBookmark = async () => {
      if (!post.scene) return;
      try {
        const tagId = await ensureBookmark();
        const next = bookmarkTags.some((tag) => tag.id === tagId)
          ? bookmarkTags.filter((tag) => tag.id !== tagId)
          : [...bookmarkTags, { id: tagId, name: BOOKMARK_TAG }];
        if (post.target.type === "scene") {
          await saveTags(next);
          return;
        }
        const before = sceneTags;
        setSceneTags(next);
        try {
          const variables = { id: post.scene.id, tags: next.map((tag) => tag.id) };
          setSceneTags((await client.mutate({ mutation: SCENE_TAGS, variables })).data.sceneUpdate.tags);
        } catch (e) {
          setSceneTags(before);
          throw e;
        }
      } catch (e) {
        toast.error(e);
      }
    };
    const toggleEdit = () => setEditing((was) => !was);

    const seekBy = (seconds) => {
      const element = video.current;
      if (!element || !Number.isFinite(element.duration)) return;
      element.currentTime = Math.min(element.duration, Math.max(0, element.currentTime + seconds));
      lastTime.current = element.currentTime;
    };
    actions.current.set(post.key, { addO, toggleFavorite, toggleOrganized: display.organizedButton ? toggleOrganized : null, rate, toggleEdit, seekBy, toggleBookmark: bookmarkable ? toggleBookmark : null });
    useEffect(() => () => actions.current.delete(post.key), [actions, post.key]);

    const ownTagIds = new Set(tags.map((tag) => String(tag.id)));
    const kept = (tag) => adopted.has(String(tag.id)) && ownTagIds.has(String(tag.id));
    const shownTags = postTags(post, tags, display, favoriteId).filter((tag) => !kept(tag));
    const haveTags = new Set([...tags, ...shownTags].map((tag) => String(tag.id)));
    const tagsLooking = tagSuggest && tagsBusy(suggestedTags, active);
    const newTags = newTagsOf(suggestedTags, kept, haveTags);
    const suggesting = tagsLooking || Array.isArray(suggestedTags);
    const tagChip = (tag, added = false) => h("span", { key: tag.id, className: added ? "sg-tag sg-added" : "sg-tag", onClickCapture: filterOnClick(onFilter, "tags", tag) },
      h(TagChip, { tag, linkType: post.tagLinkType }));
    const suggestions = h(SuggestedTags, {
      looking: tagsLooking, paused, tags: newTags, renderAdded: (tag) => tagChip(tag, true), divided: shownTags.length > 0,
      onAdd: (tag) => {
        setAdopted((was) => new Set([...was, String(tag.id)]));
        void saveTags([...tags, { id: tag.id, name: tag.name }]);
      },
    });
    const performers = shownPerformers(people, display, droppedId);
    const TagSelect = component("TagSelect");
    const PerformerSelect = component("PerformerSelect");
    const StudioSelect = component("StudioSelect");
    const pick = (items) => items.map(({ id, name, gender, image_path: imagePath, birthdate, tags: performerTags }) => ({ id, name, gender, image_path: imagePath, birthdate, tags: performerTags }));
    const views = post.playCount;

    const poster = frozen?.src ?? post.poster;
    const onMediaError = () => {
      if (playback.clip) setBroken(true);
      else if (post.kind === "image" || post.kind === "preview") setDead(true);
      else setSourceIndex((index) => index + 1);
    };
    const mediaProps = {
      post, poster, near, active, upNext, failed, still, playback, videoRef, frozenPaused: frozen && paused,
      onTimeUpdate, onEnded, onPlaying, onError: onMediaError,
    };
    return {
      post, box, mediaProps, paused, held, playback, active, display, editing, setEditing, toggleEdit, onFilter, faces,
      autoNote, undoAuto, dismissAuto: () => setAutoNote(null),
      asking, askFaces, closeFaces, checkLater, noFace, addMatch, suggested, setSuggested, rejected, checking, searchingAgain, suggestedName,
      studio, studioGuess, studioAdded, newStudioSite, takeStudio, pickStudio, readItem, title, shownTitle, saveTitle,
      performers, people, droppedId, allPeople, setAllPeople, placeholderKey, addPicked, pick,
      tags, shownTags, allTags, setAllTags, tagChip, addedTagIds, addTags, suggesting, suggestions,
      TagSelect, PerformerSelect, StudioSelect, isImage, number, favorite, toggleFavorite, bookmarkable, bookmarked, toggleBookmark,
      views, oCount, organized, toggleOrganized, sfw: prefs.sfw, addO, rating, rate, seek, grab, drag, fill, tapPause,
    };
  }

  function Post(props) {
    const model = usePost(props);
    const phone = useContext(LayoutMode) === "phone";
    if (props.far) return h("section", { className: `sg-reel-post sg-kind-${props.post.kind}`, ref: model.box, "data-post": props.post.key });
    return h(phone ? MobilePost : DesktopPost, model);
  }

  function PostStudio({ display, studio, studioGuess, studioAdded, onFilter, onTake, newStudioSite }) {
    const instead = studio ? `make it the studio instead of ${studio.name}` : "set it as the studio";
    const studioClass = ["sg-studio", studioGuess && "sg-studio-doubted", studioAdded && "sg-added sg-drop"].filter(Boolean).join(" ");
    return h("div", { className: "sg-post-studio" },
      display.studio && studio && h(HoverCard, { kind: "studio", id: studio.id }, h(Link, {
        className: studioClass, to: stashPath.studio(studio.id), onClickCapture: filterOnClick(onFilter, "studios", studio),
      }, h(StudioLogo, { studio }))),
      studioGuess?.id && h("button", {
        type: "button", className: "sg-studio-suggested", onClick: onTake,
        title: `The watermark says ${studioGuess.name}. Click to ${instead}.`,
        "aria-label": `Set studio to ${studioGuess.name}`,
      }, h("span", { className: "sg-ml-text" }, studio ? "→" : "+"),
        h(StudioLogo, { studio: studioGuess, pop: true })),
      studioGuess && !studioGuess.id && h("span", { className: "sg-studio-pitch" },
        h("button", {
          type: "button", onClick: onTake, "aria-label": `Add ${studioGuess.name} to Stash and set it as the studio`,
          title: `The watermark says ${studioGuess.name}, not in your Stash yet. Click to add it and ${instead}.`,
        }, `+ ${studioGuess.name}`),
        h("span", { className: "sg-studio-pitch-new" }, "New"),
        newStudioSite && h("a", {
          className: "sg-studio-pitch-link", href: stashBoxUrl(newStudioSite.origin, "studios", studioGuess.stash_id), target: "_blank", rel: "noopener noreferrer",
          title: `Open ${studioGuess.name} on ${newStudioSite.label}`, "aria-label": `Open ${studioGuess.name} on ${newStudioSite.label}`,
        }, h(Icon, { icon: Solid.faArrowUpRightFromSquare || Solid.faExternalLinkAlt }))));
  }

  function PostHeading({ post, editing, display, studio, studioGuess, studioAdded, newStudioSite, onFilter, onTakeStudio, title, shownTitle, onTitle, canSetStudio, StudioSelect, onStudio }) {
    if (editing) {
      return h("div", { className: "sg-post-title sg-editing" },
        canSetStudio && StudioSelect && h(SelectBox, {
          Select: StudioSelect, values: studio ? [studio] : [], onChange: (items) => onStudio(items[0] ?? null), placeholder: "Set studio", className: "sg-edit sg-edit-inline sg-edit-studio",
        }),
        display.title && h(TitleBox, { value: title, placeholder: post.target.type === "marker" ? "Marker title" : "Title", onSave: onTitle }));
    }
    const markerTitle = post.target.type === "marker" ? title : null;
    return h("div", { className: "sg-post-title" },
      h(PostStudio, { display, studio, studioGuess, studioAdded, onFilter, onTake: onTakeStudio, newStudioSite }),
      h("div", { className: "sg-post-heading" },
        display.title && shownTitle && h(Link, { to: post.link }, shownTitle),
        display.markerTitles && markerTitle && h("button", {
          type: "button", className: "sg-marker-title", onClick: () => onFilter?.("marker", { name: markerTitle }),
          title: `Show markers named ${markerTitle}`,
        }, h(Icon, { icon: Solid.faPlay }), markerTitle)));
  }

  function AskPerformer({ faces, onAsk, active, paused, suggestedName }) {
    if (!faces) return h("button", { type: "button", onClick: onAsk, title: "Add performer (E)", "aria-label": "Add performer" }, "Add performer");
    return h("button", { type: "button", onClick: onAsk, title: "Who's this?", "aria-label": "Who's this?" },
      h(GuessText, { kind: "performer", active, paused, still: "Who's this?", target: suggestedName }));
  }

  function PerformerRow({ post, editing, display, performers, people, onFilter, droppedId, allPeople, onMore, faces, onAsk, placeholderKey, active, looking, paused, suggestedName, PerformerSelect, onPick }) {
    if (editing) {
      return h("div", { className: "sg-post-row" },
        PerformerSelect && h(SelectBox, {
          Select: PerformerSelect, multi: true, people: true, values: people, onChange: onPick, placeholder: "Add performers", className: "sg-edit sg-edit-inline",
        }));
    }
    return h("div", { className: "sg-post-row" },
      h(PerformerGroup, {
        performers, date: post.date, showAge: display.age, tiers: display.tiers, check: display.check, onFilter, droppedId, all: allPeople, onMore, onAsk, ml: Boolean(faces),
      }),
      (people.length === 0 || Boolean(faces && (suggestedName || looking))) && h("span", { key: `placeholder:${placeholderKey}`, className: placeholderKey > 0 ? "sg-performer sg-placeholder sg-appear" : "sg-performer sg-placeholder" },
        h(AskPerformer, { faces, onAsk, active: active && looking, paused, suggestedName })));
  }

  function TagRow({ editing, onEdit, shownTags, allTags, onAllTags, tagChip, addedTagIds, TagSelect, tags, onTags, suggestions }) {
    if (editing) {
      return h("div", { className: "sg-post-row" },
        TagSelect && h(SelectBox, {
          Select: TagSelect, multi: true, values: tags, onChange: onTags, placeholder: "Add tags", className: "sg-edit sg-edit-inline",
        }),
        suggestions);
    }
    const hidden = allTags ? 0 : Math.max(0, shownTags.length - TAG_LIMIT);
    return h("div", { className: "sg-post-row" },
      h(EditPen, { onEdit }),
      shownTags.slice(0, shownTags.length - hidden).map((tag) => tagChip(tag, addedTagIds.has(String(tag.id)))),
      hidden > 0 && h("button", { type: "button", className: "sg-show-all", onClick: onAllTags, title: `Show ${hidden} more tags` }, `${hidden} more`),
      suggestions);
  }

  function DesktopPost({ autoNote, undoAuto, dismissAuto, post, box, mediaProps, paused, held, playback, active, display, editing, setEditing, toggleEdit, onFilter, faces,
    asking, askFaces, closeFaces, checkLater, noFace, addMatch, suggested, setSuggested, rejected, checking, searchingAgain, suggestedName,
    studio, studioGuess, studioAdded, newStudioSite, takeStudio, pickStudio, readItem, title, shownTitle, saveTitle,
    performers, people, droppedId, allPeople, setAllPeople, placeholderKey, addPicked, pick,
    tags, shownTags, allTags, setAllTags, tagChip, addedTagIds, addTags, suggesting, suggestions,
    TagSelect, PerformerSelect, StudioSelect, isImage, number, favorite, toggleFavorite, bookmarkable, bookmarked, toggleBookmark,
    views, oCount, organized, toggleOrganized, sfw, addO, rating, rate, seek, grab, drag, fill, tapPause }) {
    const [burst, love] = useHeartBurst(box, active, favorite, toggleFavorite);
    const onClick = (event) => {
      if (!held && event.detail === 2 && event.target.closest?.("video, .sg-poster, .sg-paused")) love(event);
    };
    return h("section", { className: `sg-reel-post sg-kind-${post.kind}`, ref: box, "data-post": post.key, onClick },
      h(PostMedia, { ...mediaProps, onClick: tapPause }),
      h(PausedButton, { show: paused && playback && !held, onClick: tapPause }),
      h(HeartBurst, { at: burst }),
      h("div", { className: "sg-reel-info" },
        h(LaterFace, { asking, suggested, onClick: askFaces }),
        h(AutoAdded, { note: autoNote, onUndo: undoAuto, onDismiss: dismissAuto }),
        h("div", { className: "sg-reel-meta" },
        h(PostHeading, {
          post, editing, display, studio, studioGuess, studioAdded, newStudioSite, onFilter, onTakeStudio: takeStudio, title, shownTitle,
          onTitle: saveTitle, canSetStudio: Boolean(readItem), StudioSelect, onStudio: pickStudio,
        }),
        h(PerformerRow, {
          post, editing, display, performers, people, onFilter, droppedId, allPeople, onMore: () => setAllPeople(true), faces, onAsk: faces ? askFaces : toggleEdit,
          placeholderKey, active, looking: checking || searchingAgain, paused, suggestedName, PerformerSelect, onPick: (items) => addPicked(pick(items)),
        }),
        h(TagRow, {
          editing, onEdit: toggleEdit, shownTags, allTags, onAllTags: () => setAllTags(true), tagChip, addedTagIds, TagSelect, tags,
          onTags: (items) => addTags(pick(items)), suggestions: suggesting && suggestions,
        }))),
      h(ActionButtons, {
        post, display, isImage, number, favorite, onFavorite: toggleFavorite, bookmarkable, bookmarked, onBookmark: toggleBookmark,
        views, oCount, organized, onOrganized: toggleOrganized, sfw, onO: addO, rating, onRate: rate,
      }),
      h(Progress, { show: Boolean(playback), onClick: seek, onPointerDown: grab, onPointerMove: drag, fill }),
      asking && !asking.later && h(FaceDialog, {
        load: asking.load, preview: asking.preview, genders: faces?.genders, onAdd: addMatch, onClose: () => closeFaces(), onLater: checkLater, onNo: noFace, onEdit: () => { closeFaces(); setEditing(true); }, declinedBefore: asking.declined, tagged: people.length, onShown: setSuggested, startAt: suggested && { id: suggested.id, url: suggested.lookUrl },
        onReject: (id) => rejected.current.add(id),
        onUnreject: (id) => rejected.current.delete(id),
      }));
  }

  const DOUBLE_TAP_MS = 280;
  const SWIPE_PX = 70;
  const MOBILE_TAGS = 3;
  const MOBILE_FACES = 3;

  function useTaps({ onTap, onDoubleTap, onSwipeLeft }) {
    const last = useRef(0);
    const single = useRef(null);
    const start = useRef(null);
    useEffect(() => () => clearTimeout(single.current), []);
    const own = (event) => !event.target.closest?.("button, a, input, label, .sg-m-rail, .sg-m-info, .sg-progress, .sg-faces-mini");
    return {
      onClick: (event) => {
        if (!own(event)) return;
        const now = Date.now();
        clearTimeout(single.current);
        if (now - last.current < DOUBLE_TAP_MS) {
          last.current = 0;
          onDoubleTap(event);
          return;
        }
        last.current = now;
        single.current = setTimeout(onTap, DOUBLE_TAP_MS);
      },
      onPointerDown: (event) => { start.current = own(event) ? { x: event.clientX, y: event.clientY } : null; },
      onPointerUp: (event) => {
        const from = start.current;
        start.current = null;
        if (!from) return;
        const dx = event.clientX - from.x;
        if (dx < -SWIPE_PX && Math.abs(event.clientY - from.y) < SWIPE_PX / 2) onSwipeLeft();
      },
    };
  }

  function MobileRail({ post, display, isImage, number, favorite, toggleFavorite, bookmarkable, bookmarked, toggleBookmark, views, oCount, organized, toggleOrganized, sfw, addO, rating, rate }) {
    return h("div", { className: "sg-m-rail" },
      h(ActionButtons, {
        post, display, isImage, number, favorite, onFavorite: toggleFavorite, bookmarkable, bookmarked, onBookmark: toggleBookmark,
        views, oCount, organized, onOrganized: toggleOrganized, sfw, onO: addO, rating, onRate: rate,
      }));
  }

  function MobileFaces({ performers, faces, check, onAsk, onFilter, droppedId }) {
    return h("div", { className: "sg-m-faces" },
      performers.slice(0, MOBILE_FACES).map((performer) => h("button", {
        key: performer.id, type: "button", className: "sg-m-face", "aria-label": `Show more of ${performer.name}`, onClick: () => onFilter("performers", performer),
      }, h(PerformerFace, { performer, check, dropped: performer.id === droppedId }))),
      faces && h("button", { type: "button", className: "sg-m-face sg-m-ask", onClick: onAsk, "aria-label": "Who's this?" }, "?"));
  }

  function MobileInfo({ post, display, performers, faces, askFaces, onFilter, droppedId, studio, shownTitle, shownTags, onMore, onEdit }) {
    const names = performers.map((performer) => performer.name).join(", ");
    const hidden = Math.max(0, shownTags.length - MOBILE_TAGS);
    const when = [display.studio && studio?.name, post.date].filter(Boolean).join(" · ");
    return h("div", { className: "sg-m-info" },
      (performers.length > 0 || faces) && h(MobileFaces, { performers, faces, check: display.check, onAsk: askFaces, onFilter, droppedId }),
      names && h("button", { type: "button", className: "sg-m-line sg-m-names", onClick: onMore }, names),
      when && h("button", { type: "button", className: "sg-m-line sg-m-when", onClick: () => (studio ? onFilter("studios", studio) : onMore()) }, when),
      display.title && shownTitle && h("button", { type: "button", className: "sg-m-line sg-m-title", onClick: onMore }, shownTitle),
      h("div", { className: "sg-m-tags" },
        h(EditPen, { onEdit }),
        shownTags.slice(0, MOBILE_TAGS).map((tag) => h("button", { key: tag.id, type: "button", className: "sg-m-tag", onClick: () => onFilter("tags", tag) }, tag.name)),
        hidden > 0 && h("button", { type: "button", className: "sg-m-tag", onClick: onMore, "aria-label": `${hidden} more tags` }, `+${hidden}`)));
  }

  function MobilePost(model) {
    const { post, box, mediaProps, paused, held, playback, active, setEditing, toggleFavorite, favorite, tapPause, asking, askFaces, suggested,
      seek, grab, drag, fill, closeFaces, checkLater, noFace, addMatch, setSuggested, rejected, faces, people, autoNote, undoAuto, dismissAuto } = model;
    const [details, setDetails] = useState(false);
    const [burst, love] = useHeartBurst(box, active, favorite, toggleFavorite);
    useEffect(() => { if (!active) setDetails(false); }, [active]);
    const closeDetails = useCallback(() => {
      setDetails(false);
      setEditing(false);
    }, [setEditing]);
    const taps = useTaps({
      onTap: tapPause,
      onDoubleTap: love,
      onSwipeLeft: () => setDetails(true),
    });
    return h("section", { className: `sg-reel-post sg-m-post sg-kind-${post.kind}`, ref: box, "data-post": post.key, ...taps },
      h(PostMedia, mediaProps),
      h(PausedButton, { show: paused && playback && !held, onClick: tapPause }),
      h(HeartBurst, { at: burst }),
      h(LaterFace, { asking, suggested, onClick: askFaces }),
        h(AutoAdded, { note: autoNote, onUndo: undoAuto, onDismiss: dismissAuto }),
      h("div", { className: "sg-m-fade", "aria-hidden": "true" }),
      h(MobileInfo, { ...model, onMore: () => setDetails(true), onEdit: () => { setDetails(true); setEditing(true); } }),
      h(MobileRail, model),
      h(Progress, { show: Boolean(playback), onClick: seek, onPointerDown: grab, onPointerMove: drag, fill }),
      asking && !asking.later && h(FaceDialog, {
        load: asking.load, preview: asking.preview, genders: faces?.genders, onAdd: addMatch, onClose: () => closeFaces(), onLater: checkLater, onNo: noFace,
        onEdit: () => { closeFaces(); setDetails(true); setEditing(true); }, declinedBefore: asking.declined, tagged: people.length, onShown: setSuggested,
        startAt: suggested && { id: suggested.id, url: suggested.lookUrl },
        onReject: (id) => rejected.current.add(id),
        onUnreject: (id) => rejected.current.delete(id),
      }),
      h(MobileDetails, { ...model, open: details, onClose: closeDetails }));
  }

  function DetailsPerson({ performer, date, showAge, check, onPick }) {
    const age = showAge ? ageOf(performer.birthdate, date) : null;
    return h("button", { type: "button", className: "sg-m-row", onClick: onPick },
      h("span", { className: "sg-m-row-face" }, h(PerformerFace, { performer, check })),
      h("span", { className: "sg-m-row-text" }, performer.name, age && h("small", null, `Age ${age}`)),
      h(Icon, { icon: Solid.faChevronRight, className: "sg-m-row-go" }));
  }

  function DetailsEdit({ post, display, studio, title, saveTitle, readItem, StudioSelect, pickStudio, PerformerSelect, people, addPicked, pick, TagSelect, tags, addTags, suggesting, suggestions, onDone }) {
    return h("div", { className: "sg-m-edit" },
      h(PostHeading, { post, editing: true, display, studio, title, onTitle: saveTitle, canSetStudio: Boolean(readItem), StudioSelect, onStudio: pickStudio }),
      h(PerformerRow, { post, editing: true, display, people, PerformerSelect, onPick: (items) => addPicked(pick(items)) }),
      h(TagRow, { editing: true, TagSelect, tags, onTags: (items) => addTags(pick(items)), suggestions: suggesting && suggestions }),
      h(Button, { variant: "primary", className: "sg-m-done", onClick: onDone }, "Done"));
  }

  function StudioGuess({ studio, studioGuess, takeStudio }) {
    if (!studioGuess) return null;
    const words = studio ? `Make ${studioGuess.name} the studio` : `Set studio to ${studioGuess.name}`;
    return h("button", { type: "button", className: "sg-m-suggest", onClick: takeStudio },
      h("span", { className: "sg-ml-text" }, "Watermark"), studioGuess.id ? words : `Add ${studioGuess.name} to Stash as the studio`);
  }

  function MobileDetails(model) {
    const { open, onClose, post, display, editing, setEditing, onFilter, faces, askFaces, studio, shownTitle, performers, shownTags, suggesting, suggestions } = model;
    const filter = (kind, item) => {
      onClose();
      onFilter(kind, item);
    };
    const when = [studio?.name, post.date].filter(Boolean).join(" · ");
    const marker = display.markerButton && post.kind === "snippet";
    return h(MobileSheet, { open, onClose, label: "About this post", className: "sg-m-details" },
      editing ? h(DetailsEdit, { ...model, onDone: () => setEditing(false) }) : h(React.Fragment, null,
        h("div", { className: "sg-m-details-head" },
          h("h2", { className: "sg-m-details-title" }, shownTitle || "Untitled"),
          when && h("div", { className: "sg-m-muted" }, when)),
        h(StudioGuess, model),
        (performers.length > 0 || faces) && h("div", { className: "sg-m-section" },
          h("div", { className: "sg-m-heading" }, "Performers"),
          performers.map((performer) => h(DetailsPerson, { key: performer.id, performer, date: post.date, showAge: display.age, check: display.check, onPick: () => filter("performers", performer) })),
          faces && h("button", { type: "button", className: "sg-m-row", onClick: () => { onClose(); askFaces(); } },
            h("span", { className: "sg-m-row-face sg-m-ask" }, "?"),
            h("span", { className: "sg-m-row-text" }, "Who's this?"))),
        h("div", { className: "sg-m-section" },
          h("div", { className: "sg-m-heading" }, "Tags",
            h("button", { type: "button", className: "sg-m-link", onClick: () => setEditing(true) }, "Edit")),
          h("div", { className: "sg-m-tags sg-m-wrap" },
            shownTags.map((tag) => h("button", { key: tag.id, type: "button", className: "sg-m-tag", onClick: () => filter("tags", tag) }, tag.name))),
          suggesting && suggestions),
        h("div", { className: "sg-m-actions" },
          h(Button, { variant: "secondary", onClick: () => setEditing(true) }, h(Icon, { icon: Solid.faPen }), " Edit post"),
          h(Link, { className: "btn btn-secondary", to: post.link, onClick: onClose }, h(Icon, { icon: Solid.faUpRightFromSquare }), " Open in Stash"),
          marker && h("div", { className: "sg-m-marker" }, h(MarkerButton, { post })))));
  }

  // Browsers may keep a page silent until you click, tap or press a key on it (after a reload too). Posts try sound
  // first; when the browser refuses (or says up front it will), sound shows as off until the first click, tap or
  // key, which turns it on. The sound setting isn't changed.
  const silentUntilClick = () => {
    const policy = navigator.getAutoplayPolicy?.("mediaelement");
    return Boolean(policy) && policy !== "allowed" && navigator.userActivation?.hasBeenActive !== true;
  };
  const OWN_SOUND_KEYS = new Set(["m", "M"]);

  function useSound(settings) {
    const mode = soundMode(settings);
    const [wanted, setMuted] = useState(() => startsMuted(mode));
    useEffect(() => setMuted(startsMuted(mode)), [mode]);
    const [volume, setVolume] = useState(storedVolume);
    const [silent, setSilent] = useState(silentUntilClick);
    const silentNow = useRef(silent);
    silentNow.current = silent;
    useEffect(() => {
      if (!silent) return undefined;
      const heard = (event) => {
        if (event.type === "keydown" ? OWN_SOUND_KEYS.has(event.key) : event.target.closest?.('.sg-volume, [aria-label="Sound"]')) return;
        setSilent(false);
      };
      document.addEventListener("click", heard, true);
      document.addEventListener("keydown", heard, true);
      return () => {
        document.removeEventListener("click", heard, true);
        document.removeEventListener("keydown", heard, true);
      };
    }, [silent]);
    const changeVolume = useCallback((value) => {
      setSilent(false);
      setMuted(value === 0);
      rememberMuted(value === 0);
      if (value === 0) return;
      setVolume(value);
      localStorage.setItem(VOLUME_KEY, String(value));
    }, []);
    const toggleMute = useCallback(() => {
      if (silentNow.current) {
        setSilent(false);
        setMuted(false);
        rememberMuted(false);
        return;
      }
      setMuted((value) => {
        rememberMuted(!value);
        return !value;
      });
    }, []);
    const toast = api.hooks.useToast();
    const told = useRef(false);
    const soundBlocked = useCallback((error) => {
      setSilent(true);
      console.debug("StashGifs: the browser refused sound", {
        reason: error?.message, activated: navigator.userActivation?.hasBeenActive, policy: navigator.getAutoplayPolicy?.("mediaelement"),
      });
      if (told.current) return;
      told.current = true;
      toast.error("The browser turned the sound off. Tap the sound button to turn it back on.");
    }, [toast]);
    const muted = wanted || silent;
    return useMemo(() => ({ muted, volume, changeVolume, toggleMute, soundBlocked }), [muted, volume, changeVolume, toggleMute, soundBlocked]);
  }

  function SoundButton({ sound }) {
    const { muted, volume, changeVolume, toggleMute } = sound;
    return h("div", { className: "sg-side sg-volume" },
      h("div", { className: "sg-side-pop sg-volume-pop sg-glass" },
        h(Form.Control, {
          type: "range", min: 0, max: 1, step: 0.05, value: muted ? 0 : volume, "aria-label": "Volume",
          onChange: (event) => changeVolume(Number(event.target.value)),
        })),
      h(Button, {
        variant: "secondary", className: "minimal sg-icon-button", onClick: toggleMute,
        title: muted ? "Sound on (M)" : "Sound off (M)", "aria-label": "Sound", "aria-pressed": String(!muted),
      }, h(Icon, { icon: muted ? Solid.faVolumeXmark : Solid.faVolumeHigh })));
  }

  const TOUR_KEY = "stashgifs-tour-done";
  const TOUR_VERSION = "2";
  const finishTour = () => {
    try { localStorage.setItem(TOUR_KEY, TOUR_VERSION); } catch { }
  };
  const newToStashGifs = () => {
    try { return localStorage.getItem(TOUR_KEY) !== TOUR_VERSION; } catch { return false; }
  };
  const onScreen = (selector) => {
    const shown = (element) => {
      const box = element.getBoundingClientRect();
      return Math.max(0, Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0)) * Math.max(0, Math.min(box.right, window.innerWidth) - Math.max(box.left, 0));
    };
    const area = (element) => (element ? shown(element) : 0);
    return [...document.querySelectorAll(selector)].reduce((top, element) => (shown(element) > area(top) ? element : top), null);
  };

  const outLink = (href, text) => h("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
  const themeNoteText = () => h(React.Fragment, null, "StashGifs follows your Stash theme. If something looks off, report it on ",
    outLink(ISSUES_URL, "GitHub"), " or to your theme's maker.");
  const ThemeNote = () => h("div", { className: "sg-callout" }, h(Icon, { icon: Solid.faPalette, className: "sg-callout-icon" }), h("span", null, themeNoteText()));

  const bold = (text) => h("strong", null, text);
  const hasKeys = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const SETTINGS_TOUR = [
    ["General", "How the page opens and plays, and whether what you watch counts in Stash."],
    ["Content", "What goes into the feeds."],
    ["Interface", "What sits on top of the video, and how big.", true],
    ["Filters & search", "What never shows up, and how search finds things."],
    ["StashNet", "Everything that uses machine learning, grouped by what it does."],
    ["Shortcuts", "Every keyboard shortcut in one list."],
  ];

  const wordList = (words) => {
    const text = words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0];
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  const buttonWords = (display, sfw) => ["favorite",
    ...(display.rating ? ["rate"] : []),
    ...(display.oCount ? [sfw ? "like" : "add an O"] : []),
    ...(display.organizedButton ? ["mark as organized"] : []),
    ...(display.openButton ? ["open in Stash"] : [])];

  const TOUR_TARGETS = {
    desktop: { feeds: ".sg-tabs", search: ".sg-search", buttons: ".sg-reel-actions", info: ".sg-reel-meta", settings: ".sg-settings-button" },
    phone: { feeds: ".sg-m-feed-button", search: ".sg-m-search", buttons: ".sg-m-rail", info: ".sg-m-info", settings: ".sg-m-controls-button" },
  };

  const PHONE_TOUR = (at) => [
    { icon: Solid.faHandPointer, title: "Taps and swipes", lead: "Made for your thumb.", points: [
      [Solid.faHeart, ["Double-tap a post to heart it"]],
      [Solid.faArrowLeft, ["Swipe left for its details: performers, tags, Who's this? and editing"]],
      [Solid.faPause, ["Tap to pause, swipe up for the next post"]],
    ] },
    { icon: Solid.faSliders, target: at.settings, placement: "top", title: "Controls", lead: "Auto-scroll, HD, full screen and the settings you'd change on a phone. All settings is at the bottom of Settings.", note: h(ThemeNote) },
  ];

  function tourSteps({ search, faces, sfw, display = {}, phone = false }) {
    const at = TOUR_TARGETS[phone ? "phone" : "desktop"];
    return [
      { intro: true, icon: Solid.faHandSparkles, title: "Welcome to the new StashGifs", lead: h(React.Fragment, null,
        "It now lives under ", bold("GIFs"), " in Stash's menu, and is still in development: report anything odd on ", outLink(DISCOURSE_URL, "Discourse"), " or ", outLink(ISSUES_URL, "GitHub"), "."),
      note: h("p", { className: "sg-tour-ask" }, "Take a quick tour? It takes about a minute."), skip: "No thanks", next: "Show me" },
      { icon: Solid.faLayerGroup, target: at.feeds, placement: "bottom", title: "Feeds", lead: h(React.Fragment, null, "Endless feeds from your Stash: everything, your favorites and saved searches, and ", bold("For you"), ", which learns what you like.") },
      { icon: Solid.faMagnifyingGlass, target: at.search, placement: phone ? "top" : "bottom", title: "Search", lead: search ? "Turns the feed into any tag, performer, studio or saved filter, or anything you describe." : "Turns the feed into any tag, performer, studio or saved filter." },
      { icon: Solid.faHandPointer, target: at.buttons, placement: "left", title: "Your buttons", lead: `${wordList(buttonWords(display, sfw))}, right on the post.` },
      { icon: Solid.faTags, target: at.info, placement: "top", title: "Performers and tags", lead: h(React.Fragment, null, faces ? "Who and what is in the post, each a feed of its own, and Who's this? to fill in who's missing." : "Who and what is in the post, each a feed of its own.",
        phone && " The pen edits them.") },
      ...(phone ? PHONE_TOUR(at) : [
        { icon: Solid.faGear, target: at.settings, placement: "bottom", title: "Settings", lead: "Everything else lives here: open the gear to go on.", click: true },
        ...SETTINGS_TOUR.filter(([section]) => section !== "Shortcuts" || hasKeys()).map(([section, lead, theme]) => ({ icon: Solid.faSliders, section, target: ".sg-settings-content", anchor: ".sg-settings .modal-content", placement: "left", title: section, lead, note: theme ? h(ThemeNote) : null })),
      ]),
      { icon: Solid.faCheck, finale: true, title: "Thanks for using StashGifs!", skip: null, next: "Enjoy!",
        lead: h(React.Fragment, null, "Suggestions, praise or complaints? Tell us on ", outLink(DISCOURSE_URL, "Discourse"), " or ", outLink(ISSUES_URL, "GitHub"), ".") },
    ];
  }

  const stepWithin = (index, count) => (index >= count ? count - 2 : index);

  const tourStart = (steps) => steps.findIndex((step) => !step.intro);

  function TourCard({ steps, index, onIndex }) {
    const step = steps[index];
    const last = index === steps.length - 1;
    const first = tourStart(steps);
    const count = steps.length - first - 1;
    const back = index > first && !step.finale;
    return h(React.Fragment, null,
      h("div", { className: "sg-tour-progress", "aria-hidden": "true" }, h("span", { style: { width: `${Math.min(1, Math.max(0, index - first + 1) / count) * 100}%` } })),
      h("div", { key: index, className: `sg-tour-body${step.finale ? " sg-tour-finale" : ""}` },
        step.finale && h("div", { className: "sg-burst", "aria-hidden": "true" },
          Array.from({ length: 12 }, (_, dot) => h("span", { key: dot, style: { "--sg-burst-turn": `${dot * 30}deg` } }))),
        h("div", { className: "sg-tour-head" },
          h("span", { className: "sg-tour-icon", "aria-hidden": "true" }, h(Icon, { icon: step.icon || Solid.faCircleInfo })),
          h("strong", null, step.title),
          !step.intro && !step.finale && h("span", { className: "sg-tour-count" }, `${index - first + 1} / ${count}`)),
        h("div", { className: "sg-tour-text" },
          h("p", { className: "sg-tour-lead" }, step.lead),
          step.points?.length > 0 && h("ul", { className: "sg-tour-points" }, step.points.map(([icon, text], at) => h("li", { key: at },
            h("span", { className: "sg-tour-point-icon", "aria-hidden": "true" }, React.isValidElement(icon) ? icon : h(Icon, { icon })),
            h("span", null, ...text)))),
          step.note),
        h("div", { className: "sg-tour-foot" },
          step.skip === null ? h("span") : h(Button, { variant: "link", size: "sm", onClick: () => onIndex(null) }, step.skip ?? "Skip tour"),
          h("span", { className: "d-flex" },
            back && h(Button, { variant: "secondary", size: "sm", className: "mr-2", onClick: () => onIndex(index - 1) }, "Back"),
            h(Button, { variant: "primary", size: "sm", onClick: () => onIndex(last ? null : index + 1) }, step.next ?? (last ? "Done" : "Next"))))));
  }

  function Tour({ steps, index, onIndex }) {
    const step = steps[index];
    const [target, setTarget] = useState(undefined);
    const next = useCallback(() => onIndex(index + 1), [index, onIndex]);
    useEffect(() => {
      setTarget(undefined);
      if (!step.target) {
        setTarget(null);
        return undefined;
      }
      let frame = 0;
      let tries = 0;
      const find = () => {
        const found = onScreen(step.target);
        tries += 1;
        if (found || tries > 90) setTarget(found);
        else frame = requestAnimationFrame(find);
      };
      find();
      return () => cancelAnimationFrame(frame);
    }, [index, step.target]);
    useEffect(() => {
      if (!target) return undefined;
      target.classList.add("sg-tour-target");
      if (step.click) target.addEventListener("click", next);
      return () => {
        target.classList.remove("sg-tour-target");
        target.removeEventListener("click", next);
      };
    }, [target, next, step.click]);
    if (target === undefined) return null;
    const body = h(TourCard, { steps, index, onIndex });
    if (!target) {
      return h(Modal, { show: true, centered: true, size: "sm", onHide: () => onIndex(null), className: "sg-tour-modal", contentClassName: "sg-glass sg-tour-card" },
        h(Modal.Body, null, body));
    }
    return h(Overlay, { target: (step.anchor && document.querySelector(step.anchor)) || target, show: true, placement: step.placement, popperConfig: { modifiers: [{ name: "offset", options: { offset: [0, 14] } }, { name: "preventOverflow", options: { padding: 12, altAxis: true } }, { name: "flip", options: { padding: 12 } }] } },
      (props) => h(Popover, { ...props, id: "sg-tour", className: "sg-tour sg-tour-card sg-glass" }, h(Popover.Content, null, body)));
  }

  const { Dropdown } = api.libraries.Bootstrap;
  const FILTER_KINDS = { SCENE_MARKERS: "markers", SCENES: "scenes", IMAGES: "images" };

  function feedGroups(settings, savedFilters) {
    return [
      ["Favorites", [["favorites", "Favorites"]]],
      ["My searches", (settings.savedSearches || []).map((search) => [`search:${search.id}`, search.name])],
      ["Stash filters", (savedFilters || []).map((saved) => [`filter:${saved.id}`, `${saved.name} (${FILTER_KINDS[saved.mode]})`])],
    ].filter(([, list]) => list.length > 0);
  }

  function withFeed(settings, index, key) {
    const slots = Array.from({ length: EXTRA_FEEDS }, (_, slot) => chosenFeeds(settings)[slot] ?? "");
    slots[index] = key;
    const feeds = [...new Set(slots.filter(Boolean))];
    return feeds.length > 0 ? feeds : ["all"];
  }

  function FeedSlot({ tab, selected, groups, taken, onOpen, onPick }) {
    const current = tab?.key ?? null;
    return h(Dropdown, { className: "sg-feed-slot", onSelect: (key) => onPick(key) },
      tab && h("button", {
        type: "button", role: "tab", className: "sg-tab", title: tab.name, "aria-selected": String(selected), onClick: () => onOpen(tab.key),
      }, h("span", { className: "sg-tab-label" }, tab.name)),
      tab
        ? h(Dropdown.Toggle, { variant: "link", className: "sg-feed-toggle", title: "Change this feed", "aria-label": `Change ${tab.name}` },
          h(Icon, { icon: Solid.faChevronDown }))
        : h(Dropdown.Toggle, { variant: "link", className: "sg-tab sg-feed-add", title: "Add a feed" },
          h(Icon, { icon: Solid.faPlus }), h("span", { className: "sg-tab-label" }, "Add feed")),
      h(Dropdown.Menu, { className: "sg-feed-menu sg-glass" },
        groups.length === 1 && h(Dropdown.ItemText, { className: "sg-feed-hint" },
          "Save a search here, or a marker, scene or image filter in Stash, to pick it as a feed."),
        groups.map(([title, list], at) => h(React.Fragment, { key: title },
          at > 0 && h(Dropdown.Divider),
          h(Dropdown.Header, null, title),
          list.map(([key, name]) => h(Dropdown.Item, {
            key, eventKey: key, as: "button", className: "sg-search-item", active: key === current, disabled: key !== current && taken.includes(key),
          }, h("span", { className: "sg-tab-label" }, name), key === current && h(Icon, { icon: Solid.faCheck, className: "sg-search-check" }))))),
        tab && h(React.Fragment, null,
          h(Dropdown.Divider),
          h(Dropdown.Item, { eventKey: "", as: "button", className: "sg-search-item sg-feed-remove" }, "Remove this tab"))));
  }

  function FeedTabs({ tabs, settings, savedFilters, feedKey, onOpen, onPick }) {
    const groups = feedGroups(settings, savedFilters);
    const taken = chosenFeeds(settings);
    const fixed = tabs.filter((tab) => tab.slot === undefined);
    const slots = Array.from({ length: EXTRA_FEEDS }, (_, index) => tabs.find((candidate) => candidate.slot === index) ?? null);
    const addAt = slots.indexOf(null);
    return h("div", { className: "sg-tabs", role: "tablist" },
      slots.map((tab, index) => (tab || index === addAt) && h(FeedSlot, {
        key: index, tab, groups, taken, selected: Boolean(tab) && feedKey === tab.key, onOpen, onPick: (key) => onPick(index, key),
      })),
      h("span", { className: "sg-tabs-divider", "aria-hidden": "true" }),
      fixed.map((tab) => h("button", {
        key: tab.key, type: "button", role: "tab", className: "sg-tab", title: tab.name, "aria-selected": String(feedKey === tab.key), onClick: () => onOpen(tab.key),
      }, h("span", { className: "sg-tab-label" }, tab.name))));
  }

  function chosenFeeds(settings) {
    const extra = (keys) => [...new Set(keys)].filter((key) => key && key !== "all" && key !== "foryou").slice(0, EXTRA_FEEDS);
    if (Array.isArray(settings.feeds) && settings.feeds.length > 0) return extra(settings.feeds);
    return extra([settings.defaultFilter]);
  }

  function feedTab(settings, savedFilters, favorite, key) {
    if (key === "favorites") return favorite ? { key, name: "Favorites", search: { tags: [[favorite.id, favorite.name]] } } : null;
    if (key.startsWith("search:")) {
      const search = (settings.savedSearches || []).find((saved) => `search:${saved.id}` === key);
      return search ? { key, name: search.name, search } : null;
    }
    if (key.startsWith("filter:")) {
      const saved = (savedFilters || []).find((filter) => `filter:${filter.id}` === key);
      return saved ? { key, name: saved.name, savedFilter: { id: saved.id, mode: saved.mode } } : null;
    }
    return null;
  }

  function feedTabs(settings, forYou, savedFilters, favorite) {
    const mine = chosenFeeds(settings).map((key, slot) => ({ ...feedTab(settings, savedFilters, favorite, key), slot })).filter((tab) => tab.key);
    return [...mine, ...(forYou ? [{ key: "foryou", name: "For you" }] : []), { key: "all", name: "Feed" }];
  }

  const formatFileTypes = (types) => {
    const list = Array.isArray(types) ? types : DEFAULT_FILE_TYPES;
    return list.includes("*") ? "all" : list.map((ext) => ext.replace(/^\./, "")).join(", ");
  };
  const parseFileTypes = (text) => {
    const tokens = text.split(",").map((ext) => ext.trim().replace(/^\*(?=\.)/, "")).filter(Boolean);
    if (tokens.length === 0 || tokens.some((ext) => ext === "*" || ext.toLowerCase() === "all")) return ["*"];
    return tokens.map((ext) => (ext.startsWith(".") ? ext : `.${ext}`));
  };

  const SHORTCUTS = "Shortcuts";
  const STASHNET = "StashNet";
  const SHORTCUT_KEYS = [
    ["Move", [["↓ / J", "Next post"], ["↑", "Previous post"], ["P N / P P", "Next / previous post"]]],
    ["Play", [["Space / Enter", "Play / pause"], ["M", "Mute / unmute"], ["← / →", "Seek 10 seconds"], ["Shift + ← / →", "Seek 5 seconds"], ["Ctrl + ← / →", "Seek 1 minute"]]],
    ["Post", [["F", "Favorite"], ["B", "Bookmark"], ["V", "Organized"], "o", "rating", ["R `", "Clear the rating"], ["E", "Edit tags and performers"]]],
    ["Page", [["A", "Auto-scroll"], ["H", "HD"], [",", "Full screen"], ["Esc", "Leave full screen"], ["/", "Search"]]],
  ];

  const ratingKeys = ({ decimal, wholeStars }) => {
    if (decimal) return [["1-9, 0", "Rate 1 to 10 (0 = 10)"], ["R + two digits", "Rate the Stash way (R 7 5 = 7.5)"]];
    return [["1-5", wholeStars ? "Rate 1 to 5 stars" : "Rate 1 to 5 whole stars"], ["R + 1-5", "Rate the Stash way (R 0 clears)"]];
  };

  let lastSection = null;

  function TextSetting({ value, placeholder, onCommit }) {
    const [text, setText] = useState(value);
    useEffect(() => setText(value), [value]);
    return h(Form.Control, {
      type: "text", className: "input-control sg-settings-field", value: text, placeholder, spellCheck: false,
      onChange: (event) => setText(event.target.value),
      onBlur: () => { if (text !== value) onCommit(text); },
      onKeyDown: (event) => { if (event.key === "Enter") event.currentTarget.blur(); },
    });
  }

  function NumberInput({ value, min, max, label, onCommit }) {
    return h(Form.Control, {
      key: value, type: "number", min, max, defaultValue: value, "aria-label": label, className: "input-control sg-settings-number",
      onBlur: (event) => {
        const next = Math.min(max, Math.max(min, Number(event.target.value) || min));
        event.target.value = next;
        if (next !== value) onCommit(next);
      },
    });
  }

  function RangeSetting({ value, min, max, step, suggested: [low, high], label, onCommit, onDraft, unit = "%", zero = null }) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);
    const commit = () => { if (draft !== value) onCommit(draft); };
    const at = (number) => (number - min) / (max - min);
    return h("div", { className: "sg-range" },
      h("div", { className: "sg-range-track" },
        h(Form.Control, {
          type: "range", min, max, step, value: draft, "aria-label": label,
          onChange: (event) => { setDraft(Number(event.target.value)); onDraft?.(Number(event.target.value)); }, onPointerUp: commit, onKeyUp: commit, onBlur: commit,
        }),
        h("span", { className: "sg-range-suggested", style: { "--from": at(low), "--to": at(high) }, title: `Suggested: ${low}–${high}${unit}` }, h("span", null, "Suggested"))),
      h("output", { className: "sg-range-value" }, draft === 0 && zero ? zero : `${draft}${unit}`));
  }

  const MIX_PRESETS = [["familiar", "Familiar", 10, 10], ["balanced", "Balanced", 20, 20], ["explore", "Explore", 30, 30]];
  const mixShare = (settings, key) => Math.min(50, Math.max(0, Number(settings[key] ?? 20) || 0));

  function ForYouMix({ settings, onSave }) {
    const fresh = mixShare(settings, "forYouNew");
    const surprise = mixShare(settings, "forYouExplore");
    const parts = [["taste", "Your taste", 100 - fresh - surprise], ["new", "Not seen lately", fresh], ["surprise", "Surprise", surprise]];
    const preset = MIX_PRESETS.find(([, , n, e]) => n === fresh && e === surprise)?.[0];
    const [custom, setCustom] = useState(!preset);
    const choose = (value) => {
      const pick = MIX_PRESETS.find(([key]) => key === value);
      setCustom(!pick);
      if (pick) onSave({ forYouNew: pick[2], forYouExplore: pick[3] });
    };
    return h("div", { className: "sg-mix" },
      h(Form.Control, { as: "select", className: "input-control sg-settings-field", value: custom ? "custom" : preset, "aria-label": "For you mix", onChange: (event) => choose(event.target.value) },
        MIX_PRESETS.map(([key, name, n, e]) => h("option", { key, value: key }, `${name} (${100 - n - e} / ${n} / ${e})`)),
        h("option", { value: "custom" }, "Custom")),
      h("div", { className: "sg-mix-bar", role: "img", "aria-label": parts.map(([, label, share]) => `${label} ${share}%`).join(", ") },
        parts.map(([key, , share]) => share > 0 && h("span", { key, className: `sg-mix-${key}`, style: { flexGrow: share } }))),
      h("ul", { className: "sg-mix-legend" }, parts.map(([key, label, share]) => h("li", { key },
        h("span", { className: `sg-mix-dot sg-mix-${key}`, "aria-hidden": "true" }), `${label} ${share}%`))),
      custom && h("div", { className: "sg-mix-custom" },
        [["forYouNew", "Not seen lately (%)", fresh], ["forYouExplore", "Surprise (%)", surprise]].map(([key, label, value]) => h("label", { key },
          h("span", null, label), h(NumberInput, { value, min: 0, max: 50, label, onCommit: (next) => onSave({ [key]: next }) })))));
  }

  function netStatus(net) {
    if (!net?.fresh) return "Checking StashNet…";
    if (net.problems?.all) return readyProblem(net.problems.all);
    return ["search", "faces"].some((need) => net.problems?.[need]) ? "StashNet is installed. Settings it can't run yet say what's missing." : "StashNet is ready.";
  }

  function MlNote({ net }) {
    const status = netStatus(net);
    const ready = status === "StashNet is ready.";
    return h("div", { className: "sg-callout" }, h(Icon, { icon: Solid.faBrain, className: "sg-callout-icon" }),
      h("div", null, "Machine learning, on your own machine. ", withStashNetLinks(status), " ",
        h(StashNetLink, { className: "sg-callout-action" }, stashNetMissing(net) ? "Get StashNet →" : "Open StashNet →"),
        net?.fresh && net.recheck && !ready && h(Button, { variant: "link", size: "sm", className: "sg-callout-check", onClick: net.recheck },
          h(Icon, { icon: Solid.faRotateRight }), " Check again")));
  }

  function settingsSections({ settings, onSave, hd, onHd, lite, onLite, layout, onLayout, uiScale, onUiScale, stashNet, rating, prefs }) {
    const on = (key, fallback) => (settings[key] ?? fallback) === true;
    const save = (key) => (value) => onSave({ [key]: value });
    const sw = (key, label, hint, fallback = false, extra = {}) => ({ key, label, hint, kind: "switch", fallback, ...extra });
    const suggestMode = () => {
      if (!on("aiPerformerSuggestions")) return "off";
      return on("aiAutoSuggestions") ? "auto" : "ask";
    };
    const row = (key, label, hint, render, extra = {}) => ({ key, label, hint, kind: "row", render, ...extra });
    const chips = (key, label, hint, items, extra = {}) => ({ key, label, hint, kind: "chips", items, ...extra });
    const keptApart = () => h(React.Fragment, null, "Your tags need to be kept apart for this: tags about the whole scene on scenes, the action in a moment on markers and images, and tags about the person on performers. ",
      h("a", { href: "https://github.com/evolite/StashTagCleaner", target: "_blank", rel: "noopener noreferrer" }, "Stash Tag Cleaner"), " can do this for you.");
    const checking = !stashNet?.fresh;
    const gone = checking ? null : stashNet.problems?.all ?? null;
    const mlOff = checking || Boolean(gone);
    const problemFor = (need) => {
      if (checking) return null;
      if (gone) return gone;
      if (!need) return null;
      const problems = stashNet.problems || {};
      if (need !== "any") return problems[need] ?? null;
      return problems.search && problems.faces ? problems.search : null;
    };
    const ml = (need, extra = {}) => {
      const problem = problemFor(need);
      const why = problem ? readyProblem(problem) : null;
      return { ...extra, ml: true, off: Boolean(extra.off) || mlOff || Boolean(problem), why: checking ? "Checking StashNet…" : why };
    };
    const number = (key, label, hint, fallback, min, max, extra = {}) => row(key, label, hint,
      () => h(NumberInput, { value: Number(settings[key] ?? fallback), min, max, label, onCommit: save(key) }), extra);
    const select = (value, options, onChange, label) => h(Form.Control, {
      as: "select", className: "input-control sg-settings-field", value, "aria-label": label, onChange: (event) => onChange(event.target.value),
    }, options.map((option) => (Array.isArray(option[1])
      ? option[1].length > 0 && h("optgroup", { key: option[0], label: option[0] }, option[1].map(([value, name]) => h("option", { key: value, value }, name)))
      : h("option", { key: option[0], value: option[0] }, option[1]))));

    const TAG_USES = [["off", "Off", false, false], ["exclude", "Exclude by", true, false], ["show", "Show", false, true], ["both", "Exclude by and show", true, true]];
    const tagUse = (excludeKey, showKey, label, excludeFallback) => row(excludeKey, label, "",
      () => select(TAG_USES.find(([, , exclude, show]) => exclude === on(excludeKey, excludeFallback) && show === on(showKey))[0], TAG_USES.map(([value, name]) => [value, name]),
        (value) => { const [, , exclude, show] = TAG_USES.find(([key]) => key === value); onSave({ [excludeKey]: exclude, [showKey]: show }); }, label),
      { sub: true });

    const TagSelect = component("TagSelect");
    const GalleryIDSelect = component("GalleryIDSelect");

    return [
      ["General", [
        ["Page", [
          row("fullScreenStart", "Start in", "Switch any time with the , key.",
            () => select(fullScreenMode(settings), [["full", "Full screen"], ["normal", "Inside Stash"], ["remember", "Last used"]], save("fullScreenStart"), "Start in")),
          row("fullScreenPhone", "Start (Mobile)", "Phones have little room for Stash's menu.",
            () => select(settings.fullScreenPhone ?? "full", [["full", "Full screen"], ["same", "Same as desktop"]], save("fullScreenPhone"), "Start (Mobile)")),
          row("layout", "Layout", "Phone: made for touch, with search and controls at the bottom. Saved in this browser.",
            () => select(layout ?? "auto", [["auto", "Auto"], ["phone", "Phone"], ["desktop", "Desktop"]], onLayout, "Layout")),
          row("liteMode", "Lite mode", "Fewer effects for slow devices. Saved in this browser.",
            () => select(lite, [["auto", "Auto"], ["on", "On"], ["off", "Off"]], onLite, "Lite mode")),
        ]],
        ["Playback", [
          row("videoQuality", "Video quality", "", () => select(hd ? String(Number(settings.maxResolution) || 0) : "preview",
            [["preview", "Preview (fastest)"], ["0", "Original"], ["2160", "Up to 4K"], ["1080", "Up to 1080p"], ["720", "Up to 720p"], ["480", "Up to 480p"]],
            (value) => { onHd(value !== "preview"); if (value !== "preview") onSave({ maxResolution: Number(value) }); }, "Video quality")),
          row("startSound", "Sound", "When the page opens. Browsers may keep it muted until you click the page.",
            () => select(soundMode(settings), [["muted", "Muted"], ["sound", "On"], ["remember", "Last used"]], save("startSound"), "Sound")),
          sw("trackWatchHistory", "Watch history", "Saves what you watch to the scene in Stash. Where you stopped isn't saved.", true, { infoTitle: "What gets saved", info: [
            "Times watched: +1 after 3 seconds, or after Stash's minimum play % if you set one",
            "Time watched: only while the video actually plays, not paused or loading",
            "Markers add time watched to their scene, but not a +1",
            "Images: nothing, Stash doesn't keep this for images",
            "Nothing at all when Stash's Track activity setting is off",
          ] }),
        ]],
      ]],
      ["Content", [
        ["Feeds", [
          sw("includeMarkersInFeed", "Markers", "", true),
          sw("playMarkersToEnd", "Play to end of scene", "", false, { sub: true, when: on("includeMarkersInFeed", true) }),
          sw("includeShortForm", "Shorts", "", true),
          row("shortFormFolder", "Folder", "Shorts must be in this folder or have one of these tags.",
            () => h(TextSetting, { value: settings.shortFormFolder || "", placeholder: "/media/shorts", onCommit: (text) => onSave({ shortFormFolder: text.trim() }) }),
            { sub: true, when: on("includeShortForm", true) }),
          row("shortFormTags", "Tags", "", () => TagSelect && h(TagSelect, {
            isMulti: true, values: settings.shortFormTags || [], noSelectionString: "None", className: "sg-settings-picker",
            onSelect: (items) => onSave({ shortFormTags: items.map(({ id, name }) => ({ id, name })) }),
          }), { sub: true, when: on("includeShortForm", true) }),
          number("shortFormMaxDuration", "Max length (seconds)", "Longer videos go to Random clips and Scene previews.", DEFAULT_SHORT_MAX, 1, 600, { sub: true, when: on("includeShortForm", true) }),
          sw("includeImagesInFeed", "Images", "", true),
          row("enabledFileTypes", "File types", "Comma-separated. Blank shows every type and is fastest.",
            () => h(TextSetting, { value: formatFileTypes(settings.enabledFileTypes), placeholder: "jpg, png, gif, mp4", onCommit: (text) => onSave({ enabledFileTypes: parseFileTypes(text) }) }),
            { sub: true, when: on("includeImagesInFeed", true) }),
          row("imagesInGalleryOnly", "Source", "",
            () => select(on("imagesInGalleryOnly") ? "galleries" : "anywhere", [["anywhere", "Anywhere"], ["galleries", "Galleries only"]], (value) => onSave({ imagesInGalleryOnly: value === "galleries" }), "Source"),
            { sub: true, when: on("includeImagesInFeed", true) }),
          row("galleryIds", "Galleries", "Blank allows any gallery.", () => GalleryIDSelect && h(GalleryIDSelect, {
            isMulti: true, ids: (settings.galleryIds || []).map(String), noSelectionString: "Any gallery", className: "sg-settings-picker",
            onSelect: (items) => onSave({ galleryIds: items.map((item) => String(item.id)) }),
          }), { sub: true, when: on("includeImagesInFeed", true) && on("imagesInGalleryOnly") }),
          sw("includeRandomInFeed", "Random clips", "Tag filters and search don't apply."),
          sw("randomIncludeScenesWithMarkers", "Clips from scenes with markers", "Off: those scenes only show through their markers.", false, { sub: true, when: on("includeRandomInFeed") }),
          number("randomSnippetDuration", "Clip length (seconds)", "", SNIPPET, 1, 600, { sub: true, when: on("includeRandomInFeed") }),
          sw("includeScenePreviews", "Scene previews", ""),
        ]],
      ]],
      ["Interface", [
        ["Scrolling", [
          row("scrollSpeed", "Scroll speed", "How posts move for the mouse wheel, trackpad and arrow keys. Touch screens don't change.",
            () => select(scrollSpeedOf(settings), [["default", "Default"], ["fast", "Fast"], ["instant", "Instant"]], save("scrollSpeed"), "Scroll speed")),
        ]],
        ["Size", [
          sw("fillScreen", "Fill screen (phones)", "Crops videos and images to fill a phone held upright.", false),
          sw("autoHideSearchBar", "Hide the search bar while scrolling (phones)", "The bar slides away as you scroll down and comes back when you scroll up, so posts use the whole screen.", false),
          row("uiScale", "UI size", "Sizes the post's buttons, its title, studio and performers, and the search bar. 0% hides them. Saved in this browser.",
            () => h(RangeSetting, { value: uiScale, min: 0, max: 200, step: 10, suggested: [80, 120], label: "UI size", onDraft: applyUiScale, onCommit: onUiScale })),
        ]],
        ["Posts", [
          chips("showOnPosts", "Buttons", "Heart is always shown: it's how you like posts. Drag the buttons to change their order.",
            [["heart", "Heart", true, false, true], ["showBookmarkButton", "Bookmark", false], ["showOCountButton", "O-count", true], ["showMarkerButton", "Make a marker", false], ["showViewCountBadge", "View count", false], ["showRatingButton", "Rating", true], ["showOrganizedButton", "Organized", false], ["showOpenButton", "Open in Stash", true]]),
          chips("showPostInfo", "Info", "",
            [["showSceneTitle", "Title", false], ["showStudioChips", "Studio", false],
              { key: "performers", label: "Performers", hint: "Performers without a gender always show. Age is at the time of the scene (marked *).", kind: "row", render: () => null },
              { key: "performerFaceSize", label: "Photo size", hint: "Off: names only, with a small ? for Who's this?. Phones show photos a quarter smaller.", kind: "row", sub: 2,
                render: () => h(RangeSetting, { value: faceSizeOf(settings), min: 0, max: FACE_SIZE_MAX, step: 8, suggested: [48, 80], label: "Photo size", unit: "px", zero: "Off", onDraft: applyFaceSize, onCommit: save("performerFaceSize") }) },
              ["showMalePerformers", "Male", true, false, false, 2], ["showFemalePerformers", "Female", true, false, false, 2], ["showOtherGenderPerformers", "Other", true, false, false, 2],
              ["showProductionAge", "Age at scene date", true, false, false, 2], ["showVerifiedCheck", "Verified check", true, false, false, 2], ["showPerformerEmbellishment", "Rating rings", false, false, false, 2]]),
        ]],
      ], h(ThemeNote)],
      ["Filters & search", [
        ["Hide", [
          sw("unratedOnly", "Unrated only", "Markers use their scene’s rating."),
          row("excludedTagNames", "Excluded tags", "", () => h(TextSetting, {
            value: (Array.isArray(settings.excludedTagNames) ? settings.excludedTagNames : ["VR"]).join(", "), placeholder: "VR, POV",
            onCommit: (text) => onSave({ excludedTagNames: text.split(",").map((name) => name.trim()).filter(Boolean) }),
          })),
          row("sceneAndPerformerTags", "Scene and performer tags", "Lets a marker use its scene's tags, and every post its performers' tags, as well as its own. Nothing changes in your Stash.",
            () => null, { warn: keptApart() }),
          tagUse("excludeSceneTags", "showSceneTags", "The marker's scene tags", true),
          tagUse("excludePerformerTags", "showPerformerTags", "Performer tags", false),
        ]],
        ["Search", [
          sw("searchMarkersByName", "Search marker titles", ""),
          sw("shuffleSavedFilters", "Shuffle Stash filters", "Plays a Stash filter in random order, whatever sort it was saved with. Off: keeps the filter's own sort.", true),
        ]],
      ]],
      ["StashNet", [
        ["Feeds", [
          row("forYouMix", "For you mix", "What For you's pages are made of. It learns from what you watch, heart and rate.",
            () => h(ForYouMix, { settings, onSave }), ml("search")),
          sw("autoScrollDrift", "Auto-scroll drifts", "Auto-scroll goes on to a post like the last one, until you scroll yourself.", false, ml("search")),
        ]],
        ["Search", [
          sw("searchPictureOnly", "Search by picture only", "What you type, like \"red dress\", finds posts that look like it, not tags or studios. Performers are still found by name.", false, ml("search")),
        ]],
        ["Performers", [
          row("performerSuggestions", "Suggest performers", "Recognises faces. When I ask: click the ? after the performers. Auto: also looks by itself a few seconds in.",
            () => select(suggestMode(), [["off", "Off"], ["ask", "When I ask"], ["auto", "Auto"]],
              (value) => onSave({ aiPerformerSuggestions: value !== "off", aiAutoSuggestions: value === "auto" }), "Suggest performers"), ml("faces")),
          row("aiAutoThreshold", "Match confidence", "Lower finds more but is wrong more often.",
            () => h(RangeSetting, { value: Math.min(95, Math.max(25, Number(settings.aiAutoThreshold) || 40)), min: 25, max: 95, step: 5, suggested: [40, 60], label: "Match confidence", onCommit: save("aiAutoThreshold") }),
            ml("faces", { sub: true, when: on("aiPerformerSuggestions") })),
          sw("aiAutoAddPerformers", "Add performers automatically", "Auto only: adds a face match you're sure of to a post that has no performers yet, and shows Undo. Only performers already in Stash.", false,
            ml("faces", { sub: true, when: on("aiAutoSuggestions") })),
          row("aiAutoAddScore", "Add from confidence", "How sure a match must be to be added without asking.",
            () => h(RangeSetting, { value: autoAddScore(settings), min: 70, max: 99, step: 1, suggested: [90, 95], label: "Add from confidence", onCommit: save("aiAutoAddScore") }),
            ml("faces", { sub: true, when: on("aiAutoAddPerformers") })),
        ]],
        ["Tags and studios", [
          sw("aiTagSuggestions", "Suggest tags", "Tags that fit what's on screen, after the post's tags. Click one to add it.", false, ml("search")),
          sw("aiAutoAddTags", "Add tags automatically", "Adds the tags that fit best to a post you haven't organized, and shows Undo.", false, ml("search", { sub: true, when: on("aiTagSuggestions") })),
          row("aiAutoAddShare", "Add from fit", "How well a tag must fit, by what similar posts have, to be added without asking.",
            () => h(RangeSetting, { value: autoAddShare(settings), min: 50, max: 100, step: 5, suggested: [80, 90], label: "Add from fit", onCommit: save("aiAutoAddShare") }),
            ml("search", { sub: true, when: on("aiAutoAddTags") })),
          sw("aiStudioSuggestions", "Suggest studios", "From watermarks, next to the studio. Click it to set it.", false, ml("text")),
          sw("aiAutoStudio", "Auto-set studio", "Fills in a missing studio, or replaces a host like RedGifs. A real studio is never changed.", false, ml("text", { sub: true, when: on("aiStudioSuggestions") })),
        ]],
      ], h(MlNote, { net: stashNet })],
      [SHORTCUTS, SHORTCUT_KEYS.map(([group, keys]) => [group, keys.flatMap((key) => ({ rating: ratingKeys(rating), o: [["O", prefs.sfw ? "Like" : "Add to o-count"]] }[key] ?? [key])).map(([display, label]) => row(`key-${label}`, label, "", () => h("kbd", { className: "sg-kbd" }, display)))])],
    ];
  }

  const controlSlot = (control, chevron = null) => h("div", { className: "sg-settings-slot" },
    control, h("span", { className: "sg-settings-chevron-col" }, chevron));

  const OpenGroup = React.createContext(null);

  function GroupList({ children }) {
    const [openId, setOpenId] = useState(null);
    const value = useMemo(() => ({ openId, setOpenId }), [openId]);
    return h(OpenGroup.Provider, { value }, children);
  }

  function SettingsGroup({ id, className, heading, label, hint, top, open: searching, children }) {
    const Setting = component("Setting");
    const Icon = component("Icon");
    const list = React.useContext(OpenGroup);
    const box = useRef(null);
    const [own, setOwn] = useState(searching);
    const open = searching ? own : list.openId === id;
    const toggle = () => {
      if (searching) setOwn((value) => !value);
      else list.setOpenId(open ? null : id);
    };
    const keepInView = () => { if (!searching) box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
    return h("div", { className: "sg-settings-group", ref: box },
      h(Setting, { id, className: `${className} sg-settings-group-head`, heading, subHeading: hint || undefined, onClick: (event) => { if (!event.target.closest("a, button")) toggle(); } },
        controlSlot(top, h(Button, { variant: "link", className: "sg-settings-chevron", "aria-expanded": open, "aria-label": open ? `Hide ${label}` : `Show ${label}`, onClick: toggle },
          Icon && h(Icon, { icon: open ? Solid.faChevronUp : Solid.faChevronDown })))),
      h(Collapse, { in: open, onEntered: keepInView }, h("div", null, children)));
  }

  function rowHint(item) {
    const warn = item.warn && h("span", { className: "sg-settings-warn" }, h(Icon, { icon: Solid.faTriangleExclamation }), " ", item.warn);
    const why = item.why && h("span", { className: "sg-settings-why" }, withStashNetLinks(item.why));
    const info = item.info && h("details", { className: "sg-settings-info" },
      h("summary", null, h(Icon, { icon: Solid.faCircleInfo }), " ", item.infoTitle ?? "Details"),
      h("ul", null, item.info.map((line) => h("li", { key: line }, line))));
    return why || warn || info ? h(React.Fragment, null, item.hint, item.hint && " ", why, warn, info) : item.hint;
  }

  function rowHeading(item) {
    const label = item.heading ?? item.label;
    const title = item.handle ? h(React.Fragment, null, item.handle, label) : label;
    return item.ml ? h(React.Fragment, null, title, " ", h(MlBadge)) : title;
  }

  const rowClass = (item) => [item.sub && "sg-settings-sub", item.sub === 2 && "sg-settings-sub2", item.off && "sg-settings-off", item.dragging && "sg-dragging"].filter(Boolean).join(" ");
  const rowChildren = (item) => (item.kind === "chips"
    ? item.items.map((entry) => {
      if (!Array.isArray(entry)) return { sub: item.sub ? 2 : true, off: item.off, ...entry };
      const [key, label, fallback, inverted = false, locked = false, sub = item.sub ? 2 : true] = entry;
      return { key, label, kind: "switch", fallback, inverted, locked, sub, off: item.off };
    })
    : item.children);

  function SettingsGroupRow({ item, children, top, settings, onSave, searching }) {
    const Setting = component("Setting");
    const rows = item.key === "showOnPosts"
      ? h(OrderedRows, { children, settings, onSave, searching })
      : h(GroupList, null, children.map((child) => h(SettingsRow, { key: child.key, item: child, settings, onSave, searching })));
    if (!Setting || !Collapse) return h(React.Fragment, null, h(SettingsRow, { item: { ...item, kind: "row", children: null, render: () => top }, settings, onSave }), rows);
    return h(SettingsGroup, {
      key: searching ? "open" : "shut", id: `sg-row-${item.key}`, className: rowClass(item), heading: rowHeading(item), label: item.label, hint: rowHint(item), top, open: searching,
    }, rows);
  }

  function SettingsRow({ item, settings, onSave, searching }) {
    const Setting = component("Setting");
    const hint = rowHint(item);
    const heading = rowHeading(item);
    const className = rowClass(item);
    const checked = item.locked || ((settings[item.key] ?? item.fallback) === true) !== Boolean(item.inverted);
    const flip = (value) => onSave({ [item.key]: value !== Boolean(item.inverted) });
    const control = () => h("fieldset", { className: "sg-settings-control", disabled: item.off || item.locked, onClick: (event) => event.stopPropagation() }, item.kind === "switch"
      ? h(Form.Check, { id: `sg-setting-${item.key}`, type: "switch", checked, onChange: (event) => flip(event.target.checked) })
      : item.render());
    const children = rowChildren(item);
    if (children?.length) return h(SettingsGroupRow, { item, children, top: item.kind === "chips" ? null : control(), settings, onSave, searching });
    if (Setting) return h(Setting, { id: `sg-row-${item.key}`, className, heading, subHeading: hint || undefined }, controlSlot(control()));
    return h("div", { className: `setting ${className}` }, h("div", null, h("h3", null, heading), hint && h("div", { className: "sub-heading" }, hint)), h("div", null, controlSlot(control())));
  }

  // The post buttons' rows, dragged by their grip (or moved with the arrow keys) into the order the post shows them.
  function OrderedRows({ children, settings, onSave, searching }) {
    const keys = POST_BUTTONS.map(([key]) => key);
    const saved = orderOf(settings.postButtonOrder, keys);
    const [drag, setDragState] = useState(null);
    const dragging = useRef(null);
    const setDrag = (next) => { dragging.current = next; setDragState(next); };
    const order = drag?.order ?? saved;
    const move = (list, key, to) => {
      const rest = list.filter((other) => other !== key);
      rest.splice(Math.max(0, Math.min(rest.length, to)), 0, key);
      return rest;
    };
    const handle = (key, label) => h("button", {
      type: "button", className: "sg-drag-handle", title: "Drag to change the order", "aria-label": `Move ${label} (arrow keys)`,
      onClick: (event) => event.stopPropagation(),
      onPointerDown: (event) => {
        event.preventDefault();
        setDrag({ key, order: saved });
        // Followed on the window: a row moved down is taken out and put back, which would drop a pointer capture.
        const follow = (moved) => {
          const now = dragging.current;
          const over = document.elementFromPoint(moved.clientX, moved.clientY)?.closest("[id^='sg-row-']")?.id.slice("sg-row-".length);
          if (now && over && over !== key && now.order.includes(over)) setDrag({ key, order: move(now.order, key, now.order.indexOf(over)) });
        };
        const stop = (ended) => {
          window.removeEventListener("pointermove", follow);
          window.removeEventListener("pointerup", stop);
          window.removeEventListener("pointercancel", stop);
          const now = dragging.current;
          if (ended.type === "pointerup" && now && now.order.join() !== saved.join()) onSave({ postButtonOrder: now.order });
          setDrag(null);
        };
        window.addEventListener("pointermove", follow);
        window.addEventListener("pointerup", stop);
        window.addEventListener("pointercancel", stop);
      },
      onKeyDown: (event) => {
        const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const to = saved.indexOf(key) + step;
        if (to < 0 || to >= saved.length) return;
        onSave({ postButtonOrder: move(saved, key, to) });
        requestAnimationFrame(() => document.querySelector(`#sg-row-${key} .sg-drag-handle`)?.focus());
      },
    }, h(Icon, { icon: Solid.faGripVertical }));
    const fixed = children.filter((child) => !keys.includes(child.key));
    const buttons = order.map((key) => children.find((child) => child.key === key)).filter(Boolean)
      .map((child) => ({ ...child, handle: handle(child.key, child.label), dragging: drag?.key === child.key }));
    return h(GroupList, null, [...fixed, ...buttons].map((child) => h(SettingsRow, { key: child.key, item: child, settings, onSave, searching })));
  }

  const entryText = (entry) => [entry[1] ?? entry.label, entry.hint || ""].join(" ");
  const matches = (item, query) => [item.label, item.hint || "", ...(item.items || []).map(entryText)].join(" ").toLowerCase().includes(query);

  const OTHER_GENDERS = ["TRANSGENDER_FEMALE", "TRANSGENDER_MALE", "INTERSEX", "NON_BINARY"];
  function shownGenders(settings) {
    const male = settings.showMalePerformers !== false;
    const female = settings.showFemalePerformers !== false;
    const other = settings.showOtherGenderPerformers !== false;
    if (male && female && other) return null;
    return [...(female ? ["FEMALE"] : []), ...(male ? ["MALE"] : []), ...(other ? OTHER_GENDERS : [])];
  }

  function facesOf(settings, caps) {
    if (!caps?.identify || settings.aiPerformerSuggestions !== true) return null;
    const threshold = Number(settings.aiAutoThreshold);
    return {
      auto: settings.aiAutoSuggestions === true,
      threshold: Math.min(95, Math.max(25, Number.isFinite(threshold) && threshold > 0 ? threshold : 40)) / 100,
      autoAdd: settings.aiAutoSuggestions === true && settings.aiAutoAddPerformers === true ? autoAddScore(settings) / 100 : null,
      text: Boolean(caps.text),
      genders: shownGenders(settings),
    };
  }

  const usePlugins = api.GQL?.usePluginsQuery ?? (() => ({}));

  const ICON_LINK = "btn btn-secondary minimal sg-icon-button";
  const mlFirst = (list, isMl) => [...list.filter(isMl), ...list.filter((entry) => !isMl(entry))];

  function SettingsDialog(props) {
    const { settings, onSave, onClose, section, onSection, onTour, update } = props;
    const version = usePlugins().data?.plugins?.find((plugin) => plugin.id === "stashgifs")?.version;
    const rating = useRatingSystem();
    const sections = settingsSections({ ...props, rating, prefs: useStashPrefs() });
    const [current, setCurrent] = useState(() => (sections.some(([name]) => name === lastSection) ? lastSection : sections[0][0]));
    const [search, setSearch] = useState("");
    const query = search.trim().toLowerCase();
    const show = (name) => {
      if (name !== SHORTCUTS) lastSection = name;
      setCurrent(name);
      setSearch("");
    };
    const open = (name) => { show(name); if (section) onSection(name); };
    useEffect(() => { if (section) show(section); }, [section]);
    const hit = (item) => !query || matches(item, query);
    const shownChildren = (item) => (item.children || []).filter((child) => child.when !== false && (hit(item) || hit(child)));
    const visible = (item) => item.when !== false && (hit(item) || shownChildren(item).length > 0);
    const nest = (items) => items.reduce((out, item) => {
      const parent = out[out.length - 1];
      if (item.sub && parent) parent.children = [...(parent.children || []), item];
      else out.push({ ...item });
      return out;
    }, []);
    const shown = (query ? sections.filter(([name]) => name !== SHORTCUTS || window.matchMedia("(hover: hover) and (pointer: fine)").matches) : sections.filter(([name]) => name === current))
      .map(([name, groups, note]) => [name, mlFirst(groups, ([, items]) => items.some((item) => item.ml))
        .map(([title, items]) => [title, mlFirst(nest(items), (item) => item.ml).filter(visible).map((item) => ({ ...item, children: shownChildren(item) }))])
        .filter(([, items]) => items.length > 0), note])
      .filter(([, groups]) => groups.length > 0);
    return h(Modal, { show: true, onHide: onClose, size: "xl", scrollable: true, enforceFocus: !section, restoreFocusOptions: { preventScroll: true }, className: section ? "sg-settings sg-settings-touring" : "sg-settings" },
      h(Modal.Header, { closeButton: true },
        h(Form.Control, {
          type: "search", className: "sg-settings-search", placeholder: "Search settings", value: search, "aria-label": "Search settings",
          onChange: (event) => setSearch(event.target.value),
        }),
        h("nav", { className: "sg-settings-links" },
          version && h("a", { className: "sg-settings-version", href: releaseUrl(version), target: "_blank", rel: "noopener noreferrer", title: "What's new in this version" }, `v${version}`),
          update && h(Link, { className: `${ICON_LINK} sg-settings-update`, to: STASH_PLUGINS_PATH, onClick: onClose, title: `Update to ${update}`, "aria-label": `Update to ${update}` }, h(Icon, { icon: Solid.faCircleArrowUp })),
          h("a", { className: ICON_LINK, href: NEW_ISSUE_URL, target: "_blank", rel: "noopener noreferrer", title: "Report an issue", "aria-label": "Report an issue" }, h(Icon, { icon: Solid.faBug })),
          h("a", { className: ICON_LINK, href: DISCOURSE_URL, target: "_blank", rel: "noopener noreferrer", title: "Discourse forum", "aria-label": "Discourse forum" }, h(Icon, { icon: Solid.faComments })),
          h(StashNetLink, { className: ICON_LINK, onClick: onClose, title: "StashNet", "aria-label": "StashNet" }, h(Icon, { icon: Solid.faWandMagicSparkles }))),
        h(Button, { variant: "outline-secondary", size: "sm", className: "sg-settings-tour", onClick: onTour }, h(Icon, { icon: Solid.faRoute }), " Take the tour")),
      h(Modal.Body, null,
        h("div", { className: "sg-settings-layout" },
          h(Nav, { variant: "pills", className: "flex-column sg-settings-nav" }, sections.filter(([name]) => name !== SHORTCUTS).map(([name]) => h(Nav.Item, { key: name },
            h(Nav.Link, { "data-section": name, active: !query && name === current, onClick: () => open(name) }, name === STASHNET ? h("span", { className: "sg-ml-text" }, name) : name))),
            h(Nav.Item, { className: "sg-settings-keys" },
              h(Nav.Link, { "data-section": SHORTCUTS, active: !query && current === SHORTCUTS, onClick: () => open(SHORTCUTS) }, h(Icon, { icon: Solid.faKeyboard }), " Shortcuts"))),
          h("div", { className: !query && current === SHORTCUTS ? "sg-settings-content sg-settings-shortcuts" : "sg-settings-content" }, h(GroupList, { key: current },
            shown.length === 0 && h("p", { className: "sg-settings-empty" }, `No settings match “${search.trim()}”.`, h("span", { className: "sg-settings-request" }, "Didn't find what you were looking for? ",
              h("a", { href: NEW_ISSUE_URL, target: "_blank", rel: "noopener noreferrer" }, "Request it"))),
            shown.map(([name, groups, note]) => h(React.Fragment, { key: name },
              query && h("h4", { className: "sg-settings-section" }, name),
              !query && note && h("div", { className: "sg-settings-note" }, note),
              groups.map(([title, items]) => h("div", { key: title, className: name === STASHNET ? "setting-section sg-settings-stashnet" : "setting-section" },
                h("h1", null, title),
                name === SHORTCUTS
                  ? h("dl", { className: "sg-shortcuts" }, items.map((item) => h(React.Fragment, { key: item.key }, h("dt", null, item.render()), h("dd", null, item.label))))
                  : h(Card, null, items.map((item) => h(SettingsRow, { key: item.key, item, settings, onSave, searching: Boolean(query) }))))))))))));
  }

  const pickRandom = (list, count) => [...list].sort(() => Math.random() - 0.5).slice(0, count);

  function bestFirst(list, text, count) {
    const wanted = text.toLowerCase();
    const rank = (name) => {
      const lower = name.toLowerCase();
      if (lower === wanted) return 0;
      if (lower.startsWith(wanted)) return 1;
      if (lower.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(wanted))) return 2;
      return 3;
    };
    return list.map((entry, order) => ({ entry, order, rank: rank(entry.name) }))
      .sort((a, b) => a.rank - b.rank || a.order - b.order).slice(0, count).map(({ entry }) => entry);
  }

  const SAVED_SECTIONS = new Set(["Favorites and saved", "Saved"]);

  function useSuggestions(client, text) {
    const [found, setFound] = useState({ text: null, tags: [], performers: [], studios: [] });
    useEffect(() => {
      const q = text.trim();
      const variables = { ...(q && { q }), sort: "scenes_count", direction: "DESC" };
      let live = true;
      const timer = setTimeout(() => {
        client.query({ query: SUGGEST, variables })
          .then(({ data }) => live && setFound(q ? {
            text: q, tags: bestFirst(data.findTags.tags, q, 6), performers: bestFirst(data.findPerformers.performers, q, 6), studios: bestFirst(data.findStudios.studios, q, 4),
          } : {
            text: q, tags: pickRandom(data.findTags.tags, 3), performers: pickRandom(data.findPerformers.performers, 3), studios: [],
          }))
          .catch(() => {});
      }, q ? 200 : 0);
      return () => {
        live = false;
        clearTimeout(timer);
      };
    }, [client, text]);
    return found;
  }


  function useMarkerTitles(client, text, on) {
    const [found, setFound] = useState({ text: null, titles: [] });
    useEffect(() => {
      const q = text.trim();
      if (!on || !q) return undefined;
      let live = true;
      const timer = setTimeout(() => {
        client.query({ query: MARKER_TITLES, variables: { q } })
          .then(({ data }) => {
            const titles = new Map();
            for (const marker of data.findSceneMarkers.scene_markers) {
              const title = marker.title?.trim();
              if (title && !titles.has(title.toLowerCase())) titles.set(title.toLowerCase(), title);
            }
            if (live) setFound({ text: q, titles: [...titles.values()].slice(0, 6) });
          })
          .catch(() => {});
      }, 200);
      return () => {
        live = false;
        clearTimeout(timer);
      };
    }, [client, text, on]);
    return on && found.text === text.trim() ? found.titles : [];
  }

  function searchSections({ q, found, titles, saved, visual, lookups, selected }) {
    const needle = q.toLowerCase();
    const entities = (kind, list, icon) => (lookups || kind === "performer" ? list : []).map((item) => ({
      kind, item, label: item.name, icon, image: item.image_path, on: selected[kind].has(String(item.id)),
    }));
    const sections = [];
    const add = (name, list) => { if (list.length > 0) sections.push([name, list]); };
    const savedOptions = (lookups ? saved : [])
      .filter((entry) => !q || entry.name.toLowerCase().includes(needle))
      .map((entry) => ({ kind: "saved", key: entry.key, label: entry.name, icon: entry.icon }));
    if (found.text === q) {
      const tags = entities("tag", found.tags, Solid.faTag);
      const performers = entities("performer", found.performers);
      if (q) {
        add("Tags", tags);
        add("Performers", performers);
        add("Studios", entities("studio", found.studios, Solid.faVideo));
      } else add("Suggested", [...tags, ...performers]);
    }
    if (!q && lookups) sections.push(["Favorites and saved", [{ kind: "favorites", label: "Favorites", icon: Solid.faHeart, on: selected.favorites }, ...savedOptions]]);
    if (q) add("Saved", savedOptions);
    if (q && visual) add("Visual search", [{ kind: "find", text: q, label: `Find “${q}”`, icon: Solid.faWandMagicSparkles }]);
    add("Marker titles", titles.map((title) => ({
      kind: "marker", key: title, label: title, icon: Solid.faPlay, on: selected.marker === title.toLowerCase(),
    })));
    return sections;
  }

  const ANYTHING = Symbol("anything");

  function useSearchIdeas(found, idle, visual) {
    const [names, setNames] = useState([]);
    const ideas = visual ? [ANYTHING] : names;
    const [turn, setTurn] = useState(0);
    useEffect(() => {
      if (found.text === "") setNames([...found.tags, ...found.performers].map((item) => item.name));
    }, [found]);
    useEffect(() => {
      if (!idle || ideas.length < 2) return undefined;
      const timer = setInterval(() => { if (!document.hidden) setTurn((value) => value + 1); }, 6000);
      return () => clearInterval(timer);
    }, [idle, ideas.length]);
    if (!ideas.length) return { turn, now: null, before: null };
    return { turn, now: ideas[turn % ideas.length], before: turn > 0 ? ideas[(turn - 1) % ideas.length] : null };
  }

  const ideaText = (value) => (value === ANYTHING
    ? ["Search ", h("b", { key: "b", className: "sg-ml-text" }, "anything")]
    : ["Try “", h("b", { key: "b" }, value), "”"]);

  const STAYS_OPEN = new Set(["tag", "performer", "studio", "marker", "favorites"]);

  function useSearch({ inputRef, visual, saved, pictureOnly, selected, markerTitles, onPick }) {
    const client = useApolloClient();
    const [text, setText] = useState("");
    const [open, setOpen] = useState(false);
    const [highlight, setHighlight] = useState(0);
    const found = useSuggestions(client, text);
    const titles = useMarkerTitles(client, text, markerTitles);
    const q = text.trim();
    const sections = searchSections({ q, found, titles, saved, visual, lookups: !(visual && pictureOnly), selected });
    const options = sections.flatMap(([, list]) => list);
    const idea = useSearchIdeas(found, !text && !open, visual);
    useEffect(() => setHighlight(0), [q, options.length]);
    const close = () => {
      setText("");
      setOpen(false);
      inputRef.current?.blur();
    };
    const pick = (option) => {
      if (!option) return;
      onPick(option);
      if (!STAYS_OPEN.has(option.kind)) close();
    };
    const nothing = Boolean(q) && found.text === q && options.every((option) => option.kind === "find");
    return { text, setText, open, setOpen, highlight, setHighlight, sections, options, idea, pick, close, nothing };
  }

  function SearchIdea({ idea }) {
    if (idea.now === null) return h("span", { className: "sg-search-idea", "aria-hidden": "true" }, "Search");
    return h("span", { className: "sg-search-idea", "aria-hidden": "true" },
      idea.before !== null && h("span", { key: `out${idea.turn}`, className: "sg-search-idea-word sg-search-idea-out" }, ...ideaText(idea.before)),
      h("span", { key: `in${idea.turn}`, className: "sg-search-idea-word" }, ...ideaText(idea.now)));
  }

  function SearchFeedChip({ feed }) {
    const nameClass = feed.ml && !feed.open ? "sg-search-feed-name sg-ml-text" : "sg-search-feed-name";
    return h(Badge, { variant: feed.open ? "primary" : "secondary", className: feed.ml ? "sg-search-feed sg-ml-chip" : "sg-search-feed" },
      h("button", { type: "button", className: nameClass, title: feed.label, onClick: feed.onShow }, feed.label),
      h("button", { type: "button", className: "sg-chip-remove", "aria-label": `Close ${feed.label}`, title: "Close", onClick: feed.onClose },
        h(Icon, { icon: Solid.faXmark })));
  }

  function SearchBox({ inputRef, feed, visual, saved, pictureOnly, selected, markerTitles, onPick, after, quiet }) {
    const { text, setText, open, setOpen, highlight, setHighlight, sections, options, idea, pick, close, nothing } = useSearch({ inputRef, visual, saved, pictureOnly, selected, markerTitles, onPick });
    const keys = {
      ArrowDown: () => setHighlight((index) => Math.min(options.length - 1, index + 1)),
      ArrowUp: () => setHighlight((index) => Math.max(0, index - 1)),
      Enter: () => pick(options[highlight]),
      Escape: close,
    };
    const onKeyDown = (event) => {
      if (!Object.hasOwn(keys, event.key)) return;
      keys[event.key]();
      event.preventDefault();
    };

    let index = -1;
    const listId = "sg-search-list";
    const showMenu = open && (options.length > 0 || nothing);
    return h("div", { className: `sg-search sg-pill${text ? " sg-has-text" : ""}${feed ? " sg-has-feed" : ""}` },
      h(Icon, { icon: Solid.faMagnifyingGlass, className: "sg-search-icon" }),
      feed && h(SearchFeedChip, { feed }),
      h("span", { className: "sg-search-field" },
      !text && !quiet && h(SearchIdea, { idea }),
      h("input", {
        ref: inputRef, type: "search", className: "sg-search-input", value: text,
        "aria-label": visual ? "Search anything" : "Search", autoComplete: "off",
        role: "combobox", "aria-expanded": String(showMenu), "aria-controls": listId, "aria-autocomplete": "list",
        "aria-activedescendant": showMenu ? `${listId}-${highlight}` : undefined,
        onChange: (event) => { setText(event.target.value); setOpen(true); },
        onFocus: () => setOpen(true),
        onBlur: () => setOpen(false),
        onKeyDown,
      })),
      showMenu && h("div", { id: listId, role: "listbox", "aria-label": "Search results", className: "dropdown-menu show sg-search-menu sg-glass", onMouseDown: (event) => event.preventDefault() },
        sections.map(([title, list], at) => h(React.Fragment, { key: title },
          at > 0 && SAVED_SECTIONS.has(title) && h("div", { className: "dropdown-divider", role: "separator" }),
          h("h6", { className: "dropdown-header", role: "presentation" }, title),
          list.map((option) => {
            index += 1;
            const mine = index;
            return h("button", {
              key: `${option.kind}:${option.item?.id ?? option.key ?? option.text}`,
              type: "button", className: `dropdown-item sg-search-item${mine === highlight ? " active" : ""}${option.on ? " sg-picked" : ""}`,
              id: `${listId}-${mine}`, role: "option", "aria-selected": String(mine === highlight), tabIndex: -1, title: option.label,
              "aria-label": option.on ? `${option.label} (on)` : undefined,
              ref: mine === highlight ? (element) => element?.scrollIntoView({ block: "nearest" }) : undefined,
              onMouseEnter: () => setHighlight(mine), onClick: () => pick(option),
            },
            option.image
              ? h("img", { className: option.kind === "performer" ? "sg-search-thumb sg-performer-photo" : "sg-search-thumb", src: option.image, alt: "" })
              : h(Icon, { icon: option.icon, className: "sg-search-item-icon" }),
            h("span", { className: option.kind === "find" ? "sg-ml-text" : undefined }, option.label),
            option.on && h(Icon, { icon: Solid.faCheck, className: "sg-search-check" }));
          }))),
        nothing && h("p", { className: "sg-search-empty" }, "Didn't find what you were looking for? ",
          h("a", { href: NEW_ISSUE_URL, target: "_blank", rel: "noopener noreferrer" }, "Request it"))),
      after);
  }


  function PanelActions({ sound, full, onFull, autoScroll, onAuto, update, whatsNew, showSettings, onSettings, onTour }) {
    const settingsClass = update && !whatsNew.pending ? "minimal sg-icon-button sg-settings-button sg-has-update" : "minimal sg-icon-button sg-settings-button";
    return h("div", { className: "sg-panel-actions" },
      h(SoundButton, { sound }),
      h(Button, {
        variant: "secondary", className: "minimal sg-icon-button", onClick: onFull,
        title: full ? "Show Stash around the feed (,)" : "Full screen (,)", "aria-label": "Full screen", "aria-pressed": String(full),
      }, h(Icon, { icon: full ? Solid.faCompress : Solid.faExpand })),
      h(Button, {
        variant: "secondary", className: "minimal sg-icon-button", active: autoScroll, onClick: onAuto,
        title: autoScroll ? "Auto-scroll on (A)" : "Auto-scroll off (A)", "aria-label": "Auto-scroll", "aria-pressed": String(autoScroll),
      }, h(Icon, { icon: Solid.faAnglesDown })),
      h(Button, {
        variant: "secondary", className: settingsClass, active: showSettings,
        title: update ? `Settings · StashGifs ${update} is available` : "Settings", "aria-label": "Settings", onClick: onSettings,
      }, h(Icon, { icon: Solid.faGear || Solid.faCog })),
      h(WhatsNew, { whatsNew, update, onTour }));
  }

  function SaveSearch({ naming, onNaming, onSave }) {
    if (!naming) {
      return h("button", { type: "button", className: "badge badge-secondary sg-pill sg-chip sg-save-search", onClick: () => onNaming(true), title: "Save this search" },
        h(Icon, { icon: Solid.faBookmark }), "Save");
    }
    return h("input", {
      type: "text", className: "form-control sg-pill sg-save-name", placeholder: "Name this search", autoFocus: true, "aria-label": "Name this search",
      onKeyDown: (event) => {
        if (event.key === "Enter") onSave(event.currentTarget.value);
        else if (event.key === "Escape") onNaming(false);
        else return;
        event.preventDefault();
      },
      onBlur: () => onNaming(false),
    });
  }

  const CHIP_JOINS = { performer: ["with", "and"], studio: ["by", "or"] };
  const chipJoin = (before, kind) => before && CHIP_JOINS[kind]?.[before === kind ? 1 : 0];

  function FilterChips({ chips, naming, onNaming, onSave }) {
    return h("div", { className: "sg-chips" },
      chips.map(({ item, kind, remove }, index) => {
        const join = chipJoin(chips[index - 1]?.kind, kind);
        return h(React.Fragment, { key: `${kind}:${item.id}` },
          join && h("span", { className: "sg-chip-join", "aria-hidden": "true" }, join),
          h(Badge, { variant: "secondary", className: "tag-item sg-pill sg-chip" },
            kind === "marker" && h(Icon, { icon: Solid.faPlay }), item.name,
            h("button", { type: "button", className: "sg-chip-remove", onClick: remove, "aria-label": `Remove ${item.name}` },
              h(Icon, { icon: Solid.faXmark }))));
      }),
      h(SaveSearch, { naming, onNaming, onSave }));
  }

  function WhatsNew({ whatsNew, update, onTour }) {
    const { notes, pending, markSeen } = whatsNew;
    const [open, setOpen] = useState(false);
    const target = useRef(null);
    if (!pending) return null;
    const done = () => {
      setOpen(false);
      markSeen();
    };
    return h(React.Fragment, null,
      h(Button, {
        ref: target, variant: "secondary", className: "minimal sg-icon-button sg-whats-new-button", active: open,
        onClick: () => (open ? done() : setOpen(true)), title: `What's new in StashGifs ${notes.version}`, "aria-label": "What's new", "aria-expanded": String(open),
      }, h(Icon, { icon: Solid.faGift })),
      h(Overlay, { target: target.current, show: open, placement: "bottom", rootClose: true, onHide: done },
        (props) => h(Popover, { ...props, id: "sg-whats-new", className: "sg-whats-new sg-glass" },
          h(Popover.Content, null,
            h("div", { className: "sg-whats-new-title" }, "What's new in ", h("strong", null, notes.version)),
            h("ul", null, notes.items.map((item) => h("li", { key: item }, withStashNetLinks(item)))),
            update && h("p", { className: "sg-whats-new-update" }, "StashGifs ", h("strong", null, update), " is out too: ",
              h(Link, { to: STASH_PLUGINS_PATH, onClick: done }, "update it in Settings → Plugins"), "."),
            h("div", { className: "sg-whats-new-foot" },
              h("a", { href: releaseUrl(notes.version), target: "_blank", rel: "noopener noreferrer" }, "All release notes"),
              h("span", { className: "sg-whats-new-actions" },
                h(Button, { variant: "link", size: "sm", onClick: () => { done(); onTour(); } }, "Take the tour"),
                h(Button, { variant: "primary", size: "sm", onClick: done }, "Got it")))))));
  }

  function DesktopPage({ root, full, toggleFull, barReady, barHidden, tabs, feedSettings, savedFilters, feedKey, openFeed, pickFeed, specialFeed,
    searchInput, visual, savedOptions, pictureOnly, selected, markerTitles, pickSearch, drift, steer, setSteer,
    sound, autoScroll, toggleAuto, update, whatsNew, showSettings, openSettings, startTour, chips, naming, setNaming, saveSearch, feedView, overlays }) {
    return h("div", { className: full ? "sg-reel sg-reel--full" : "sg-reel", ref: root },
      h("div", { className: barHidden ? "sg-reel-bar sg-bar-hidden" : "sg-reel-bar" },
        barReady && h("div", { className: "sg-panel sg-panel-in" },
        h("div", { className: "sg-panel-row" },
        h(FeedTabs, { tabs, settings: feedSettings, savedFilters, feedKey, onOpen: openFeed, onPick: pickFeed }),
        h(SearchBox, { inputRef: searchInput, feed: specialFeed, visual, saved: savedOptions, pictureOnly, selected, markerTitles, onPick: pickSearch,
          quiet: Boolean(drift), after: h(DriftChip, { drift, steer, onSteer: setSteer }) }),
        h(PanelActions, {
          sound, full, onFull: toggleFull, autoScroll, onAuto: toggleAuto, update, whatsNew, showSettings,
          onSettings: openSettings, onTour: startTour,
        })),
        chips.length > 0 && h(FilterChips, { chips, naming, onNaming: setNaming, onSave: saveSearch }))),
      feedView,
      overlays);
  }

  function useKeyboardInset(on) {
    const [inset, setInset] = useState(0);
    useEffect(() => {
      const view = window.visualViewport;
      if (!on || !view) return undefined;
      const fit = () => setInset(Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop)));
      fit();
      view.addEventListener("resize", fit);
      view.addEventListener("scroll", fit);
      return () => {
        view.removeEventListener("resize", fit);
        view.removeEventListener("scroll", fit);
        setInset(0);
      };
    }, [on]);
    return inset;
  }

  function SearchOption({ option, onPick }) {
    const performer = option.kind === "performer";
    return h("button", { type: "button", className: `sg-m-option${option.on ? " sg-on" : ""}${performer ? " sg-m-option-face" : ""}`, onClick: () => onPick(option), "aria-pressed": String(Boolean(option.on)) },
      option.image
        ? h("img", { className: performer ? "sg-m-option-image sg-performer-photo" : "sg-m-option-image", src: option.image, alt: "" })
        : h("span", { className: "sg-m-option-icon" }, h(Icon, { icon: option.icon })),
      h("span", { className: option.kind === "find" ? "sg-m-option-name sg-ml-text" : "sg-m-option-name" }, option.label),
      option.on && h(Icon, { icon: Solid.faCheck, className: "sg-m-option-check" }));
  }

  function MobileChips({ chips, naming, setNaming, saveSearch }) {
    if (chips.length === 0) return null;
    return h("div", { className: "sg-m-chips" },
      chips.map(({ item, kind, remove }) => h("span", { key: `${kind}:${item.id}`, className: "sg-m-chip" },
        kind === "marker" && h(Icon, { icon: Solid.faPlay }), item.name,
        h("button", { type: "button", className: "sg-m-chip-remove", onClick: remove, "aria-label": `Remove ${item.name}` }, h(Icon, { icon: Solid.faXmark })))),
      naming
        ? h("input", {
          type: "text", className: "sg-m-save-name", placeholder: "Name this search", autoFocus: true, "aria-label": "Name this search", enterKeyHint: "done",
          onKeyDown: (event) => { if (event.key === "Enter") saveSearch(event.currentTarget.value); },
          onBlur: (event) => (event.currentTarget.value.trim() ? saveSearch(event.currentTarget.value) : setNaming(false)),
        })
        : h("button", { type: "button", className: "sg-m-chip sg-m-chip-save", onClick: () => setNaming(true) }, h(Icon, { icon: Solid.faBookmark }), "Save"));
  }

  function MobileSearch({ open, onClose, inputRef, visual, saved, pictureOnly, selected, markerTitles, onPick, chips, naming, setNaming, saveSearch }) {
    const leave = (option) => {
      onPick(option);
      if (!STAYS_OPEN.has(option.kind)) onClose();
    };
    const { text, setText, sections, pick, nothing } = useSearch({ inputRef, visual, saved, pictureOnly, selected, markerTitles, onPick: leave });
    const inset = useKeyboardInset(open);
    useEffect(() => {
      if (!open) {
        setText("");
        return undefined;
      }
      const timer = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }, [open]);
    return h(MobileSheet, { open, onClose, label: "Search", className: "sg-m-search-sheet", style: { bottom: inset } },
      h("div", { className: "sg-m-results" }, h("div", { className: "sg-m-results-list" },
        sections.map(([title, list]) => h("div", { key: title, className: "sg-m-section" },
          h("div", { className: "sg-m-heading" }, title),
          h("div", { className: "sg-m-options" }, list.map((option) => h(SearchOption, { key: `${option.kind}:${option.item?.id ?? option.key ?? option.text}`, option, onPick: pick }))))),
        nothing && h("p", { className: "sg-m-muted" }, "Didn't find what you were looking for? ",
          h("a", { href: NEW_ISSUE_URL, target: "_blank", rel: "noopener noreferrer" }, "Request it")))),
      h(MobileChips, { chips, naming, setNaming, saveSearch }),
      h("form", { className: "sg-m-search-row", role: "search", onSubmit: (event) => { event.preventDefault(); pick(sections[0]?.[1][0]); } },
        h("label", { className: "sg-m-search-field" },
          h(Icon, { icon: Solid.faMagnifyingGlass }),
          h("input", {
            ref: inputRef, type: "search", value: text, enterKeyHint: "search", autoComplete: "off", placeholder: visual ? "Search anything" : "Search tags, people, studios",
            "aria-label": "Search", onChange: (event) => setText(event.target.value),
          })),
        h(Button, { variant: "link", className: "sg-m-done", onClick: onClose }, "Done")));
  }

  const PHONE_SETTINGS = [
    ["Playing", ["videoQuality", "startSound", "liteMode"]],
    ["In the feed", ["includeMarkersInFeed", "includeShortForm", "includeImagesInFeed", "unratedOnly"]],
    ["Looks", ["uiScale", "autoHideSearchBar", "layout"]],
  ];

  function phoneSettings(sections) {
    const all = new Map(sections.flatMap(([, groups]) => groups.flatMap(([, items]) => items)).map((item) => [item.key, item]));
    return PHONE_SETTINGS.map(([title, keys]) => [title, keys.map((key) => all.get(key)).filter(Boolean)]);
  }

  function MobileSettings(props) {
    const { open, onClose, onAll, settings, onSave, update } = props;
    const version = usePlugins().data?.plugins?.find((plugin) => plugin.id === "stashgifs")?.version;
    const rating = useRatingSystem();
    const prefs = useStashPrefs();
    if (!open) return null;
    const groups = phoneSettings(settingsSections({ ...props, rating, prefs }));
    return h(MobileSheet, { open, onClose, label: "Settings", className: "sg-m-settings-sheet" },
      h("div", { className: "sg-settings-content sg-m-settings" },
        groups.map(([title, items]) => h("div", { key: title, className: "sg-m-section" },
          h("div", { className: "sg-m-heading" }, title),
          h("div", null, items.map((item) => h(SettingsRow, { key: item.key, item, settings, onSave })))))),
      update && h(Link, { className: "sg-m-row", to: STASH_PLUGINS_PATH, onClick: onClose },
        h(Icon, { icon: Solid.faCircleArrowUp, className: "sg-m-row-icon" }),
        h("span", { className: "sg-m-row-text" }, `Update to ${update}`, h("small", null, "In Settings → Plugins")),
        h(Icon, { icon: Solid.faChevronRight, className: "sg-m-row-go" })),
      h("button", { type: "button", className: "sg-m-row", onClick: onAll },
        h(Icon, { icon: Solid.faSliders, className: "sg-m-row-icon" }),
        h("span", { className: "sg-m-row-text" }, "All settings", h("small", null, "Content, filters, StashNet and more")),
        h(Icon, { icon: Solid.faChevronRight, className: "sg-m-row-go" })),
      version && h("div", { className: "sg-m-muted sg-m-version" }, `StashGifs ${version}`));
  }

  const SHEET_CLOSE_PX = 80;

  function MobileSheet({ open, onClose, label, className = "", style, children }) {
    const drag = useRef(null);
    const [pull, setPull] = useState(0);
    useEffect(() => {
      if (!open) return undefined;
      setPull(0);
      const escape = (event) => { if (event.key === "Escape") onClose(); };
      document.addEventListener("keydown", escape);
      return () => document.removeEventListener("keydown", escape);
    }, [open, onClose]);
    if (!open) return null;
    const grip = {
      onPointerDown: (event) => {
        drag.current = event.clientY;
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: (event) => { if (drag.current !== null) setPull(Math.max(0, event.clientY - drag.current)); },
      onPointerUp: () => {
        drag.current = null;
        if (pull > SHEET_CLOSE_PX) onClose();
        else setPull(0);
      },
    };
    const sheet = h("div", { className: "sg-m-layer", style },
      h("button", { type: "button", className: "sg-m-scrim", "aria-label": "Close", onClick: onClose }),
      h("div", { className: `sg-m-sheet sg-glass ${className}`, role: "dialog", "aria-modal": "true", "aria-label": label, style: pull ? { transform: `translateY(${pull}px)` } : undefined },
        h("div", { className: "sg-m-grip", "aria-hidden": "true", ...grip }),
        h("div", { className: "sg-m-sheet-body" }, children)));
    return api.ReactDOM?.createPortal ? api.ReactDOM.createPortal(sheet, document.body) : sheet;
  }

  function FeedItem({ name, on, onClick, onRemove }) {
    const item = h("button", { type: "button", role: "menuitemradio", "aria-checked": String(Boolean(on)), className: `sg-m-feed-item${on ? " sg-on" : ""}`, onClick },
      h("span", { className: "sg-m-feed-item-name" }, name), on && h(Icon, { icon: Solid.faCheck, className: "sg-m-feed-check" }));
    if (!onRemove) return item;
    return h("div", { className: "sg-m-feed-row" }, item,
      h("button", { type: "button", className: "sg-m-icon", "aria-label": `Close ${name}`, onClick: onRemove }, h(Icon, { icon: Solid.faXmark })));
  }

  function FeedSlots({ tabs, feedSettings, savedFilters, pickFeed }) {
    const groups = feedGroups(feedSettings, savedFilters);
    return h("div", { className: "sg-m-slots" }, Array.from({ length: EXTRA_FEEDS }, (_, index) => {
      const tab = tabs.find((candidate) => candidate.slot === index);
      return h(Form.Control, {
        key: index, as: "select", className: "sg-m-slot", value: tab?.key ?? "", "aria-label": `Feed ${index + 1}`,
        onChange: (event) => pickFeed(index, event.target.value),
      },
      h("option", { value: "" }, "None"),
      groups.map(([title, list]) => h("optgroup", { key: title, label: title }, list.map(([key, name]) => h("option", { key, value: key }, name)))));
    }));
  }

  function MobileFeedPicker({ open, onOpen, onClose, tabs, feedKey, specialFeed, feedSettings, savedFilters, openFeed, pickFeed, savedOptions, pickSearch }) {
    const [changing, setChanging] = useState(false);
    useEffect(() => { if (!open) setChanging(false); }, [open]);
    const shown = specialFeed?.open ? specialFeed.label : tabs.find((tab) => tab.key === feedKey)?.name ?? "Feed";
    const go = (key) => {
      onClose();
      openFeed(key);
    };
    const mine = tabs.filter((tab) => tab.slot !== undefined);
    const fixed = tabs.filter((tab) => tab.slot === undefined);
    const saved = savedOptions.filter((option) => !tabs.some((tab) => tab.key === option.key));
    return h(React.Fragment, null,
      h("button", { type: "button", className: `sg-m-feed-button${specialFeed?.ml && specialFeed.open ? " sg-ml-text" : ""}`, "aria-haspopup": "menu", "aria-expanded": String(open), onClick: open ? onClose : onOpen },
        h("span", { className: "sg-m-feed-name" }, shown), h(Icon, { icon: open ? Solid.faChevronUp : Solid.faChevronDown })),
      open && h("button", { type: "button", className: "sg-m-scrim sg-m-scrim-feeds", "aria-label": "Close", onClick: onClose }),
      open && h("div", { className: "sg-m-feeds sg-glass", role: "menu", "aria-label": "Feeds" },
        specialFeed && h(FeedItem, { name: specialFeed.label, on: specialFeed.open, onClick: () => { onClose(); specialFeed.onShow(); }, onRemove: specialFeed.onClose }),
        mine.length > 0 && h("div", { className: "sg-m-heading" }, "Your feeds"),
        mine.map((tab) => h(FeedItem, { key: tab.key, name: tab.name, on: tab.key === feedKey, onClick: () => go(tab.key) })),
        h("div", { className: "sg-m-divider", role: "separator" }),
        fixed.map((tab) => h(FeedItem, { key: tab.key, name: tab.name, on: tab.key === feedKey, onClick: () => go(tab.key) })),
        saved.length > 0 && h(React.Fragment, null,
          h("div", { className: "sg-m-divider", role: "separator" }),
          h("div", { className: "sg-m-heading" }, "Saved"),
          saved.map((option) => h(FeedItem, { key: option.key, name: option.name, onClick: () => { onClose(); pickSearch({ kind: "saved", key: option.key }); } }))),
        h("div", { className: "sg-m-divider", role: "separator" }),
        changing ? h(FeedSlots, { tabs, feedSettings, savedFilters, pickFeed })
          : h("button", { type: "button", className: "sg-m-feed-item sg-m-muted", onClick: () => setChanging(true) }, h(Icon, { icon: Solid.faPen }), " Change your feeds")));
  }

  function MobileBar({ chips, visual, drift, steer, setSteer, sound, attention, onSearch, onControls }) {
    const label = chips.length ? chips.map((chip) => chip.item.name).join(", ") : null;
    return h("div", { className: "sg-m-bar" },
      h("button", { type: "button", className: `sg-m-search${label ? " sg-on" : ""}`, onClick: onSearch, "aria-label": label ? `Search, filtered by ${label}` : "Search" },
        h(Icon, { icon: Solid.faMagnifyingGlass }),
        h("span", { className: "sg-m-search-text" }, label ?? (visual ? "Search anything" : "Search"))),
      h(DriftChip, { drift, steer, onSteer: setSteer }),
      h("span", { className: "sg-volume sg-m-sound" }, h("button", {
        type: "button", className: "sg-m-icon", onClick: sound.toggleMute, "aria-label": "Sound", "aria-pressed": String(!sound.muted),
      }, h(Icon, { icon: sound.muted ? Solid.faVolumeXmark : Solid.faVolumeHigh }))),
      h("button", { type: "button", className: `sg-m-icon sg-m-controls-button${attention ? " sg-has-update" : ""}`, onClick: onControls, "aria-label": "Controls and settings" },
        h(Icon, { icon: Solid.faSliders })));
  }

  function MobileSwitch({ id, label, hint, checked, onChange }) {
    return h("div", { className: "sg-m-row sg-m-switch" },
      h("label", { className: "sg-m-row-text", htmlFor: id }, label, hint && h("small", null, hint)),
      h(Form.Check, { type: "switch", id, checked, onChange, label: "", "aria-label": label }));
  }

  function MobileWhatsNew({ whatsNew, update, onClose }) {
    const { notes, pending, markSeen } = whatsNew;
    if (!pending && !update) return null;
    return h("div", { className: "sg-m-section sg-m-news" },
      pending && h("div", { className: "sg-m-heading" }, "What's new in ", notes.version),
      pending && h("ul", null, notes.items.map((item) => h("li", { key: item }, withStashNetLinks(item)))),
      update && h("p", null, "StashGifs ", h("strong", null, update), " is out: ", h(Link, { to: STASH_PLUGINS_PATH, onClick: onClose }, "update it in Settings → Plugins"), "."),
      pending && h(Button, { variant: "primary", size: "sm", onClick: markSeen }, "Got it"));
  }

  function MobileControls({ open, onClose, autoScroll, toggleAuto, every, hd, toggleHd, full, toggleFull, settingsProps, update, whatsNew, openSettings, startTour }) {
    const { settings, onSave } = settingsProps;
    const autoHint = every.mode === "loop" ? "Next post after each one plays" : `Next post every ${every.seconds} s`;
    return h(MobileSheet, { open, onClose, label: "Controls", className: "sg-m-controls" },
      h(MobileSwitch, { id: "sg-m-auto", label: "Auto-scroll", hint: autoHint, checked: autoScroll, onChange: toggleAuto }),
      h(MobileSwitch, { id: "sg-m-hd", label: "HD", hint: "Full quality, uses more data", checked: hd, onChange: toggleHd }),
      h(MobileSwitch, { id: "sg-m-full", label: "Full screen", hint: "Hide Stash's menu", checked: full, onChange: toggleFull }),
      h(MobileSwitch, { id: "sg-m-hide-bar", label: "Hide search bar", hint: "Slides away as you scroll down", checked: settings.autoHideSearchBar === true, onChange: () => onSave({ autoHideSearchBar: settings.autoHideSearchBar !== true }) }),
      h(MobileSwitch, { id: "sg-m-fill", label: "Fill screen", hint: "Crop videos and images to fit upright", checked: settings.fillScreen === true, onChange: () => onSave({ fillScreen: settings.fillScreen !== true }) }),
      h(MobileWhatsNew, { whatsNew, update, onClose }),
      h("button", { type: "button", className: "sg-m-row", onClick: openSettings },
        h(Icon, { icon: Solid.faGear, className: "sg-m-row-icon" }), h("span", { className: "sg-m-row-text" }, "Settings"), h(Icon, { icon: Solid.faChevronRight, className: "sg-m-row-go" })),
      h("button", { type: "button", className: "sg-m-row", onClick: startTour },
        h(Icon, { icon: Solid.faCircleQuestion, className: "sg-m-row-icon" }), h("span", { className: "sg-m-row-text" }, "Take the tour"), h(Icon, { icon: Solid.faChevronRight, className: "sg-m-row-go" })));
  }

  function useEdgeToEdge() {
    useEffect(() => {
      const meta = document.querySelector('meta[name="viewport"]');
      if (!meta) return undefined;
      const before = meta.getAttribute("content") ?? "";
      const covered = before.includes("viewport-fit") ? before : [before, "viewport-fit=cover"].filter(Boolean).join(", ");
      meta.setAttribute("content", covered);
      const timers = [];
      let busyUntil = 0;
      const refresh = () => {
        busyUntil = Date.now() + 1000;
        window.scrollTo(0, 0);
        meta.setAttribute("content", before);
        timers.push(setTimeout(() => meta.setAttribute("content", covered), 50));
      };
      const rotated = () => {
        if (Date.now() < busyUntil) return;
        timers.forEach(clearTimeout);
        timers.length = 0;
        timers.push(setTimeout(refresh, 150), setTimeout(refresh, 700));
      };
      window.addEventListener("orientationchange", rotated);
      window.addEventListener("resize", rotated);
      return () => {
        timers.forEach(clearTimeout);
        window.removeEventListener("orientationchange", rotated);
        window.removeEventListener("resize", rotated);
        meta.setAttribute("content", before);
      };
    }, []);
  }

  function MobilePage(page) {
    const { root, full, toggleFull, barReady, barHidden, feedSettings, specialFeed, searchInput, savedOptions, pickSearch, chips,
      autoScroll, toggleAuto, hd, toggleHd, update, whatsNew, showSettings, openSettings, startTour, feedView, overlays,
      settingsProps, phoneSettingsOpen, closeSettings, openAllSettings } = page;
    const [sheet, setSheet] = useState(null);
    const close = useCallback(() => setSheet(null), []);
    useEdgeToEdge();
    useEffect(() => { if (showSettings) setSheet(null); }, [showSettings]);
    const autoHide = settingsProps.settings.autoHideSearchBar === true;
    const classes = ["sg-reel", "sg-m", full && "sg-reel--full", settingsProps.settings.fillScreen === true && "sg-m-fill", autoHide && "sg-m-autohide", autoHide && barHidden && "sg-m-bar-away"];
    return h("div", { className: classes.filter(Boolean).join(" "), ref: root },
      feedView,
      barReady && h(MobileFeedPicker, { ...page, open: sheet === "feeds", onOpen: () => setSheet("feeds"), onClose: close }),
      barReady && h(MobileBar, {
        ...page, attention: Boolean(update) || whatsNew.pending, onSearch: () => setSheet("search"), onControls: () => setSheet("controls"),
      }),
      h(MobileSearch, { ...page, open: sheet === "search", onClose: close, inputRef: searchInput, saved: savedOptions, onPick: pickSearch, chips, specialFeed }),
      h(MobileControls, {
        open: sheet === "controls", onClose: close, autoScroll, toggleAuto, every: autoScrollOf(feedSettings), hd, toggleHd, full, toggleFull, settingsProps, update, whatsNew,
        openSettings: () => { close(); openSettings(); }, startTour: () => { close(); startTour(); },
      }),
      h(MobileSettings, { ...settingsProps, open: phoneSettingsOpen, onClose: closeSettings, onAll: openAllSettings }),
      overlays);
  }

  const NEEDED = ["Scenes", "SceneMarkerList", "Tags", "Performers", "Studios", "TagLink", "PerformerSelect", "StudioSelect"];

  const fullScreenMode = (settings) => settings.fullScreenStart ?? (settings.openFullScreen === true ? "full" : "normal");
  const phoneFullScreen = (settings, phone) => (settings.fullScreenPhone ?? "full") === "full" && phone;

  function useFullScreen(start, onChange) {
    const [full, setFull] = useState(false);
    const toggle = useCallback(() => {
      setFull(!full);
      onChange(!full);
    }, [full, onChange]);
    useEffect(() => { if (start !== null) setFull(start); }, [start]);
    useEffect(() => {
      document.body.classList.toggle("sg-reel-full", full);
      return () => document.body.classList.remove("sg-reel-full");
    }, [full]);
    return [full, toggle];
  }

  function useNavHeight(ref) {
    useEffect(() => {
      const el = ref.current;
      if (!el) return undefined;
      const nav = document.querySelector(".top-nav");
      const measure = () => {
        const fixedNav = nav && getComputedStyle(nav).position === "fixed";
        el.style.setProperty("--sg-nav-height", `${fixedNav ? nav.offsetHeight : 0}px`);
      };
      measure();
      const watch = new ResizeObserver(measure);
      watch.observe(document.body);
      if (nav) watch.observe(nav);
      return () => {
        watch.disconnect();
        el.style.removeProperty("--sg-nav-height");
      };
    }, [ref]);
  }

  function useFitBelowNav(ref, active) {
    useEffect(() => {
      const el = ref.current;
      if (!el || !active) return undefined;
      const nav = document.querySelector(".top-nav");
      const fit = () => {
        const navTop = nav && getComputedStyle(nav).position === "fixed" ? nav.getBoundingClientRect().top : window.innerHeight;
        const below = navTop > window.innerHeight / 2 ? window.innerHeight - navTop : 0;
        el.style.height = `${Math.max(240, window.innerHeight - el.getBoundingClientRect().top - window.scrollY - below)}px`;
      };
      fit();
      const watch = new ResizeObserver(fit);
      watch.observe(document.body);
      if (nav) watch.observe(nav);
      return () => {
        watch.disconnect();
        el.style.height = "";
      };
    }, [ref, active]);
  }

  function useBarHidden(ref) {
    const [hidden, setHidden] = useState(false);
    useEffect(() => {
      const element = ref.current;
      if (!element) return undefined;
      let last = 0;
      let settleUntil = 0;
      const onScroll = (event) => {
        if (!event.target.classList?.contains("sg-reel-scroller")) return;
        const top = event.target.scrollTop;
        if (Date.now() < settleUntil) {
          last = top;
          return;
        }
        if (Math.abs(top - last) < 8) return;
        const away = top > last && top > 40;
        last = top;
        const focused = document.activeElement;
        if (away && focused?.closest(".sg-reel-bar")) {
          if (editingText(focused)) return;
          focused.blur();
        }
        setHidden(away);
      };
      const onFocus = (event) => {
        if (event.target.closest(".sg-reel-bar")) setHidden(false);
      };
      const onResize = () => {
        settleUntil = Date.now() + 800;
        setHidden(false);
      };
      const onMove = (event) => {
        if (event.clientY - element.getBoundingClientRect().top < 96) setHidden(false);
      };
      const resized = new ResizeObserver(onResize);
      resized.observe(element);
      element.addEventListener("scroll", onScroll, { capture: true, passive: true });
      element.addEventListener("mousemove", onMove, { passive: true });
      element.addEventListener("focusin", onFocus);
      return () => {
        resized.disconnect();
        element.removeEventListener("scroll", onScroll, { capture: true });
        element.removeEventListener("mousemove", onMove);
        element.removeEventListener("focusin", onFocus);
      };
    }, [ref]);
    return hidden;
  }

  function autoScrollOf(settings) {
    const seconds = Math.min(600, Math.max(1, Number(settings.reelAutoScrollInterval) || 10));
    return { mode: settings.reelAutoScrollMode === "interval" ? "interval" : "loop", seconds };
  }

  const pairsToItems = (pairs) => (pairs || []).map(([id, name]) => ({ id: String(id), name }));

  const SEEN_VERSION_KEY = "stashgifs-last-seen-version";
  const versionAbove = (a, b) => {
    const [pa, pb] = [a, b].map((version) => String(version).split(".").map((part) => Number.parseInt(part, 10) || 0));
    const at = [0, 1, 2].find((index) => (pa[index] ?? 0) !== (pb[index] ?? 0));
    return at !== undefined && (pa[at] ?? 0) > (pb[at] ?? 0);
  };
  const readSeenVersion = () => {
    try { return localStorage.getItem(SEEN_VERSION_KEY); } catch { return null; }
  };
  const writeSeenVersion = (version) => {
    try { localStorage.setItem(SEEN_VERSION_KEY, version); } catch { }
  };

  function useWhatsNew() {
    const notes = WHATS_NEW;
    const [seen, setSeen] = useState(readSeenVersion);
    useEffect(() => {
      if (notes && !seen) {
        writeSeenVersion(notes.version);
        setSeen(notes.version);
      }
    }, [notes, seen]);
    const pending = Boolean(notes?.items.length && seen && versionAbove(notes.version, seen));
    const markSeen = () => {
      writeSeenVersion(notes.version);
      setSeen(notes.version);
    };
    return { notes, pending, markSeen };
  }

  const SOURCE_VERSION = gql(`query StashGifsSourceVersion {
    installedPackages(type: Plugin) { package_id source_package { version } }
  }`);

  function useUpdate(client, running) {
    const [latest, setLatest] = useState(null);
    useEffect(() => {
      let live = true;
      client.query({ query: SOURCE_VERSION, fetchPolicy: "network-only" })
        .then(({ data }) => live && setLatest((data?.installedPackages || []).find((p) => p.package_id === "stashgifs")?.source_package?.version || null))
        .catch(() => {});
      return () => { live = false; };
    }, [client]);
    return running && latest && versionAbove(latest, running) ? latest : null;
  }

  function startModeOf(settings, phone) {
    if (phoneFullScreen(settings, phone)) return "full";
    return settings.openReset === 1 ? fullScreenMode(settings) : "normal";
  }
  const startsFull = (mode, settings) => (mode === "remember" ? settings.fullScreenLast !== false : mode === "full");

  const specialLabel = (special) => (special.kind === "filter" ? special.name : special.text);
  const markerChips = (name, remove) => (name ? [{ item: { id: name, name }, kind: "marker", remove }] : []);

  function useGifsPage({ layoutChoice, onLayout, phone }) {
    const toast = api.hooks.useToast();
    const loadable = api.loadableComponents;
    const loadingComponents = api.hooks.useLoadComponents(NEEDED.map((name) => loadable[name]).filter(Boolean));
    const client = useApolloClient();
    const stashNet = useStashNet(client);
    const [settings, saveSettings, settingsLoaded] = useSettings(client);
    const feedSettings = useFeedSettings(settings);
    const sound = useSound(feedSettings);
    const display = useMemo(() => displayOf(settings), [settings]);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [settingsFull, setSettingsFull] = useState(false);
    const closeSettings = useCallback(() => {
      setSettingsOpen(false);
      setSettingsFull(false);
    }, []);
    const [tourStep, setTourStep] = useState(() => (newToStashGifs() ? 0 : null));
    const interacting = useInteracting();
    const excluded = useExcludedTags(client, feedSettings);
    const location = useLocation();
    const [back] = useState(() => {
      if (keptFresh(kept.page) && kept.page.entry === location.key) return kept.page;
      kept.page = null;
      kept.feed = null;
      return null;
    });
    const [chosen, setChosen] = useState(() => back?.chosen ?? localStorage.getItem(LAST_FEED_KEY));
    useEffect(() => { if (chosen) localStorage.setItem(LAST_FEED_KEY, chosen); }, [chosen]);
    const [special, setSpecialTab] = useState(back?.special ?? null);
    const [specialOpen, setSpecialOpen] = useState(back?.specialOpen ?? Boolean(back?.special));
    const setSpecial = useCallback((next) => {
      setSpecialTab(next);
      setSpecialOpen(Boolean(next));
    }, []);
    const shownSpecial = specialOpen ? special : null;
    const searchInput = useRef(null);
    const [tags, setTags] = useState(back?.tags ?? []);
    const [performers, setPerformers] = useState(back?.performers ?? []);
    const [studios, setStudios] = useState(back?.studios ?? []);
    const [markerName, setMarkerName] = useState(back?.markerName ?? null);
    const [naming, setNaming] = useState(false);
    const [seed, setSeed] = useState(() => back?.seed ?? newSeed());
    const [hd, setHd] = useState(() => localStorage.getItem(HD_KEY) !== "false");
    const [lite, setLite] = useState(liteChoice);
    const changeLite = useCallback((next) => {
      if (next === "auto") localStorage.removeItem(LITE_KEY);
      else localStorage.setItem(LITE_KEY, next);
      setLite(next);
    }, []);
    const [uiScale, setUiScale] = useState(savedUiScale);
    const changeUiScale = useCallback((next) => {
      if (next === 100) localStorage.removeItem(UI_SCALE_KEY);
      else localStorage.setItem(UI_SCALE_KEY, String(next));
      setUiScale(next);
    }, []);
    const [autoScroll, setAutoScroll] = useState(() => back?.autoScroll ?? settings.reelAutoScroll === true);
    useEffect(() => { if (settingsLoaded && !back) setAutoScroll(settings.reelAutoScroll === true); }, [settingsLoaded]);
    useEffect(() => {
      kept.page = { chosen, special, specialOpen, tags, performers, studios, markerName, seed, autoScroll, at: Date.now() };
    }, [chosen, special, specialOpen, tags, performers, studios, markerName, seed, autoScroll]);
    useEffect(() => () => {
      const left = Date.now();
      if (kept.page) Object.assign(kept.page, { at: left, entry: location.key });
      if (kept.feed) kept.feed.at = left;
    }, []);
    const autoScrollSetting = useMemo(() => (autoScroll ? autoScrollOf(feedSettings) : null), [autoScroll, feedSettings]);
    const startMode = startModeOf(settings, phone);
    useEffect(() => { if (settingsLoaded && settings.openReset !== 1) saveSettings({ fullScreenStart: "normal", openReset: 1 }); }, [settingsLoaded]);
    const rememberFull = useCallback((next) => { if (startMode === "remember") saveSettings({ fullScreenLast: next }); }, [startMode, saveSettings]);
    const [full, toggleFull] = useFullScreen(settingsLoaded ? startsFull(startMode, settings) : null, rememberFull);
    const root = useRef(null);
    useNavHeight(root);
    useFitBelowNav(root, !full && !phone);

    useEffect(() => {
      document.body.classList.add("sg-reel-open");
      return () => document.body.classList.remove("sg-reel-open");
    }, []);

    const changeHd = useCallback((next) => {
      localStorage.setItem(HD_KEY, String(next));
      setHd(next);
    }, []);
    const toggleHd = useCallback(() => setHd((was) => {
      localStorage.setItem(HD_KEY, String(!was));
      return !was;
    }), []);
    const toggleAuto = useCallback(() => {
      setAutoScroll(!autoScroll);
      saveSettings({ reelAutoScroll: !autoScroll });
    }, [autoScroll, saveSettings]);

    const savedFilters = useSavedFilters();
    const caps = stashNet;
    const faces = useMemo(() => facesOf(settings, caps), [settings, caps]);
    const { sfw } = useStashPrefs();
    const tour = useMemo(() => tourSteps({ search: Boolean(caps?.search), faces: Boolean(faces), sfw, display, phone }), [caps, faces, sfw, display, phone]);
    const tourAt = stepWithin(tourStep, tour.length);
    const tourSection = tour[tourAt ?? -1]?.section ?? null;
    const showSettings = settingsOpen || Boolean(tourSection);
    const moveTour = useCallback((next) => {
      const end = tour.length - 1;
      const leaving = next === null && tourAt !== end;
      if (next === null && !leaving) finishTour();
      setSettingsOpen(false);
      setTourStep(leaving ? end : next);
    }, [tour, tourAt]);
    useEffect(() => {
      const onKey = (event) => {
        if (showSettings || typing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "/") searchInput.current?.focus();
        else if (event.key === "," || (event.key === "Escape" && full)) toggleFull();
        else if (event.key === "h") toggleHd();
        else if (event.key === "a") toggleAuto();
        else return;
        event.preventDefault();
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }, [full, toggleFull, toggleHd, toggleAuto, showSettings]);
    const wantsFavorites = chosenFeeds(feedSettings).includes("favorites");
    const [favoriteFeed, setFavoriteFeed] = useState(null);
    useEffect(() => {
      if (!wantsFavorites || favoriteFeed) return;
      client.query({ query: FIND_TAG, variables: { name: FAVORITE_TAG } })
        .then((result) => setFavoriteFeed(result.data.findTags.tags[0] ?? null))
        .catch(() => {});
    }, [wantsFavorites, favoriteFeed, client]);
    const tabs = useMemo(() => (caps === undefined || savedFilters === undefined ? [] : feedTabs(feedSettings, caps.forYou, savedFilters, favoriteFeed)), [caps, feedSettings, savedFilters, favoriteFeed]);
    const tabKey = chosen ?? "all";
    const explore = Math.min(50, Math.max(0, settings.forYouExplore ?? 20)) / 100;
    const feed = useMemo(() => {
      if (caps === undefined) return null;
      if (shownSpecial?.kind === "find") return { key: `find:${shownSpecial.text}`, ml: true, text: shownSpecial.text };
      if (shownSpecial?.kind === "filter") return { key: shownSpecial.key, ml: false, savedFilter: shownSpecial.savedFilter };
      const tab = tabs.find((candidate) => candidate.key === tabKey) ?? tabs.find((candidate) => candidate.key === "all");
      if (!tab) return null;
      if (tab.key === "foryou") return { key: "foryou", ml: true, explore };
      return { key: tab.key, ml: false, search: tab.search, savedFilter: tab.savedFilter };
    }, [caps, shownSpecial, tabKey, explore, tabs]);

    const openFeed = (key) => {
      if (key === tabKey && !shownSpecial) {
        setSeed(newSeed());
        return;
      }
      setSpecialOpen(false);
      if (key === "foryou") {
        setTags([]);
        setPerformers([]);
        setStudios([]);
        setMarkerName(null);
      }
      setChosen(key);
    };
    const beforeFilter = useRef(null);
    const toEverything = () => {
      if (beforeFilter.current === null) beforeFilter.current = shownSpecial ? "" : tabKey;
      setSpecialOpen(false);
      setChosen("all");
    };
    const filtering = tags.length > 0 || performers.length > 0 || studios.length > 0 || Boolean(markerName);
    const wasFiltering = useRef(filtering);
    useEffect(() => {
      const ended = wasFiltering.current && !filtering;
      wasFiltering.current = filtering;
      if (!ended) return;
      const back = beforeFilter.current;
      beforeFilter.current = null;
      if (tabKey === "all" && !shownSpecial) setChosen(back || "all");
    }, [filtering]);
    const barHidden = useBarHidden(root);
    const [drift, setDrift] = useState(null);
    const [steer, setSteer] = useState([]);
    const onDrift = useCallback((value) => {
      setDrift(value);
      if (!value) setSteer((was) => (was.length ? [] : was));
    }, []);
    const filterBy = useRef(null);
    filterBy.current = (kind, item) => {
      if (kind === "marker") {
        setMarkerName((was) => (was?.toLowerCase() === item.name.toLowerCase() ? null : item.name));
        toEverything();
        return;
      }
      const setter = { tags: setTags, performers: setPerformers }[kind] ?? setStudios;
      const entry = { id: item.id, name: item.name };
      setter((list) => (list.some((value) => value.id === entry.id) ? list.filter((value) => value.id !== entry.id) : [...list, entry]));
      toEverything();
    };
    const onFilter = useCallback((kind, item) => filterBy.current(kind, item), []);
    const openSaved = (key) => {
      if (!key) return;
      setTags([]);
      setPerformers([]);
      setStudios([]);
      setMarkerName(null);
      if (tabs.some((tab) => tab.key === key)) {
        openFeed(key);
        return;
      }
      if (key.startsWith("search:")) {
        const search = (settings.savedSearches || []).find((saved) => `search:${saved.id}` === key);
        if (!search) return;
        setTags(pairsToItems(search.tags));
        setPerformers(pairsToItems(search.performers));
        setStudios(pairsToItems(search.studios));
        setMarkerName(search.markerName || null);
        toEverything();
        return;
      }
      const saved = (savedFilters || []).find((filter) => `filter:${filter.id}` === key);
      if (saved) setSpecial({ kind: "filter", key, name: saved.name, savedFilter: { id: saved.id, mode: saved.mode } });
    };
    const savedOptions = useMemo(() => [
      ...(settings.savedSearches || []).map((search) => ({ key: `search:${search.id}`, name: search.name, icon: Solid.faBookmark })),
      ...(savedFilters || []).map((saved) => ({ key: `filter:${saved.id}`, name: saved.name, icon: Solid.faFilter })),
    ], [settings.savedSearches, savedFilters]);
    const favoriteTag = useRef(null);
    const toggleFavorites = async () => {
      favoriteTag.current ??= (await client.query({ query: FIND_TAG, variables: { name: FAVORITE_TAG } }).catch(() => null))?.data?.findTags.tags[0] ?? null;
      if (favoriteTag.current) filterBy.current("tags", favoriteTag.current);
    };
    const pickSearch = (option) => {
      if (option.kind === "find") {
        setTags([]);
        setPerformers([]);
        setStudios([]);
        setMarkerName(null);
        setSpecial({ kind: "find", text: option.text });
      } else if (option.kind === "saved") openSaved(option.key);
      else if (option.kind === "favorites") toggleFavorites().catch(() => {});
      else if (option.kind === "marker") filterBy.current("marker", { name: option.key });
      else filterBy.current(`${option.kind}s`, option.item);
    };
    const selected = {
      tag: new Set(tags.map((item) => String(item.id))),
      performer: new Set(performers.map((item) => String(item.id))),
      studio: new Set(studios.map((item) => String(item.id))),
    };
    selected.favorites = tags.some((item) => item.name === FAVORITE_TAG);
    selected.marker = markerName?.toLowerCase() ?? null;
    const saveSearch = (name) => {
      setNaming(false);
      const clean = name.trim();
      if (!clean) return;
      const pairs = (list) => list.map((item) => [Number(item.id), item.name]);
      const existing = settings.savedSearches || [];
      const same = existing.find((search) => search.name.trim().toLowerCase() === clean.toLowerCase());
      const entry = {
        id: same?.id ?? crypto.randomUUID(), name: clean,
        tags: pairs(tags), performers: pairs(performers), studios: pairs(studios), ...(markerName ? { markerName } : {}),
      };
      saveSettings({ savedSearches: same ? existing.map((search) => (search === same ? entry : search)) : [...existing, entry] });
      toast.success(same ? `Updated the saved search “${clean}”` : `Saved “${clean}”`);
    };
    const chips = [
      ...tags.map((item) => ({ item, kind: "tag", remove: () => setTags((list) => list.filter((entry) => entry.id !== item.id)) })),
      ...performers.map((item) => ({ item, kind: "performer", remove: () => setPerformers((list) => list.filter((entry) => entry.id !== item.id)) })),
      ...studios.map((item) => ({ item, kind: "studio", remove: () => setStudios((list) => list.filter((entry) => entry.id !== item.id)) })),
      ...markerChips(markerName, () => setMarkerName(null)),
    ];

    const LoadingIndicator = component("LoadingIndicator");
    const ready = !loadingComponents && feed !== null;
    const running = usePlugins().data?.plugins?.find((plugin) => plugin.id === "stashgifs")?.version;
    const update = useUpdate(client, running);
    const whatsNew = useWhatsNew();
    const barReady = ready && settingsLoaded;
    const pickFeed = (index, key) => {
      saveSettings({ feeds: withFeed(feedSettings, index, key) });
      if (!key) return;
      setSpecialOpen(false);
      setChosen(key);
    };
    const specialFeed = special && {
      label: specialLabel(special),
      ml: special.kind !== "filter", open: specialOpen,
      onShow: () => (specialOpen ? setSeed(newSeed()) : setSpecialOpen(true)),
      onClose: () => setSpecial(null),
    };

    useEffect(() => {
      const root = document.documentElement.style;
      const names = new Set();
      let frame = 0;
      const apply = () => {
        frame = 0;
        names.forEach((name) => root.removeProperty(name));
        names.clear();
        Object.entries(themeLook()).forEach(([name, value]) => {
          root.setProperty(name, value);
          names.add(name);
        });
      };
      const later = () => { if (!frame) frame = requestAnimationFrame(apply); };
      const loaded = (event) => { if (event.target instanceof HTMLLinkElement || event.target instanceof HTMLStyleElement) later(); };
      const watcher = new MutationObserver(later);
      apply();
      watcher.observe(document.head, { childList: true, subtree: true, characterData: true });
      document.addEventListener("load", loaded, true);
      return () => {
        watcher.disconnect();
        document.removeEventListener("load", loaded, true);
        cancelAnimationFrame(frame);
        names.forEach((name) => root.removeProperty(name));
      };
    }, []);
    const faceSize = faceSizeOf(settings);
    useEffect(() => {
      applyFaceSize(faceSize);
      return () => {
        document.documentElement.style.removeProperty("--sg-face-size");
        document.documentElement.classList.remove("sg-faces-off");
      };
    }, [faceSize]);
    useEffect(() => {
      applyUiScale(uiScale);
      return () => {
        document.documentElement.style.removeProperty("--sg-ui-scale");
        document.documentElement.classList.remove("sg-ui-off");
      };
    }, [uiScale]);
    useEffect(() => {
      if (!isLiteDevice()) return undefined;
      document.documentElement.classList.add("sg-lite");
      return () => document.documentElement.classList.remove("sg-lite");
    }, [lite]);
    const feedView = ready ? h(MemoFeed, {
      feed, tags, performers, studios, markerName, seed, hd, sound, settings: feedSettings, display, excluded,
      autoScroll: autoScrollSetting,
      canSimilar: Boolean(caps?.similar), canRead: Boolean(caps?.studio || caps?.text), onFilter, held: showSettings || interacting, faces,
      steer, onDrift,
    })
      : h("div", { className: "sg-reel-note" }, LoadingIndicator && h(LoadingIndicator));
    const settingsProps = {
      settings, onSave: saveSettings, hd, onHd: changeHd, lite, onLite: changeLite, uiScale, onUiScale: changeUiScale, layout: layoutChoice, onLayout, stashNet, update,
    };
    const overlays = h(React.Fragment, null,
      barReady && tourStep !== null && h(Tour, { steps: tour, index: tourAt, onIndex: moveTour }),
      showSettings && (!phone || settingsFull || tourSection) && h(SettingsDialog, {
        ...settingsProps, section: tourSection,
        onSection: (name) => setTourStep(tour.findIndex((step) => step.section === name)),
        onClose: () => (tourSection ? moveTour(null) : closeSettings()),
        onTour: () => { closeSettings(); setTourStep(0); },
      }));
    return {
      stashNet, root, full, toggleFull, barReady, barHidden: barHidden && !showSettings && tourStep === null,
      tabs, feedSettings, savedFilters, feedKey: shownSpecial ? null : feed?.key, openFeed, pickFeed, specialFeed,
      searchInput, visual: Boolean(caps?.search), savedOptions, pictureOnly: settings.searchPictureOnly === true, selected,
      markerTitles: settings.searchMarkersByName === true, pickSearch, drift, steer, setSteer,
      sound, autoScroll, toggleAuto, hd, toggleHd, update, whatsNew, showSettings,
      openSettings: () => setSettingsOpen(true), startTour: () => setTourStep(0),
      settingsProps, phoneSettingsOpen: settingsOpen && !settingsFull && !tourSection, closeSettings, openAllSettings: () => setSettingsFull(true),
      chips, naming, setNaming, saveSearch, feedView, overlays,
    };
  }

  function StashGifsPage() {
    const { layout, layoutChoice, onLayout } = useLayout();
    const page = useGifsPage({ layoutChoice, onLayout, phone: layout === "phone" });
    return h(LayoutMode.Provider, { value: layout }, h(StashNetMissing.Provider, { value: stashNetMissing(page.stashNet) },
      h(layout === "phone" ? MobilePage : DesktopPage, page)));
  }


  const useFindSavedFilters = api.utils?.StashService?.useFindSavedFilters ?? (() => ({ data: { findSavedFilters: [] } }));
  function useSavedFilters() {
    const { data, loading } = useFindSavedFilters();
    return useMemo(() => (loading && !data ? undefined
      : (data?.findSavedFilters || []).filter((filter) => ["SCENE_MARKERS", "SCENES", "IMAGES"].includes(filter.mode))), [data, loading]);
  }

  function StashGifsRoute() {
    return h(StashGifsPage);
  }

  const useStashConfiguration = api.utils?.StashService?.useConfiguration ?? (() => ({}));

  const NAV_BUTTON = "minimal p-4 p-xl-2 d-flex d-xl-inline-block flex-column justify-content-between align-items-center btn btn-primary";

  function GifsNavItem() {
    const label = [h(Icon, { key: "icon", icon: Solid.faHeart, className: "nav-menu-icon d-block d-xl-inline mb-2 mb-xl-0" }), h("span", { key: "label" }, "GIFs")];
    return h(Nav.Link, { as: "div", eventKey: PATH, className: "col-4 col-sm-3 col-md-2 col-lg-auto" },
      h(Link, { to: PATH, className: NAV_BUTTON }, label));
  }

  api.register.route(PATH, StashGifsRoute);

  api.patch.before("MainNavBar.MenuItems", function (props) {
    return [{ ...props, children: h(React.Fragment, null, props.children, h(GifsNavItem, { key: "stashgifs-page" })) }];
  });
})();
