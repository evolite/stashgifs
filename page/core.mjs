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
