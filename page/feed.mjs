  const LIKES_KEY = "stashgifs-foryou-likes";
  const LIKES_MAX = 200;
  const ECHO_SHARE = 0.3;

  function engagement(seconds, duration) {
    if (seconds < 1) return 0;
    if (!(duration > 0)) return seconds >= 8 ? 1 : seconds < 2 ? -0.5 : 0;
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
    if (!(duration > 0)) return "image";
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

  const SAVED_RESOLUTIONS = {
    "144p": "VERY_LOW", "240p": "LOW", "360p": "R360P", "480p": "STANDARD", "540p": "WEB_HD", "720p": "STANDARD_HD",
    "1080p": "FULL_HD", "1440p": "QUAD_HD", "4k": "FOUR_K", "5k": "FIVE_K", "6k": "SIX_K", "7k": "SEVEN_K", "8k": "EIGHT_K", "8k+": "HUGE",
  };
  const TEXT_CRITERIA = new Set(["title", "details", "path", "url", "code", "photographer", "checksum", "name"]);
  const ID_CRITERIA = new Set(["tags", "scene_tags", "performer_tags", "studios", "galleries", "parent_folder", "scene_performers", "performers"]);
  const NUMBER_ID_CRITERIA = new Set(["scene_performers", "performers"]);
  const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const isNestedFilter = (key) => key === "AND" || key === "OR" || key === "NOT" || key.endsWith("_filter");

  function idsIn(saved) {
    const list = Array.isArray(saved?.items) ? saved.items : Array.isArray(saved) ? saved : saved == null ? [] : [saved];
    return list.map((item) => Number.parseInt(String(item?.id ?? item?.value ?? item), 10)).filter((id) => !Number.isNaN(id));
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
  const DUPLICATION_FIELDS = ["duplicated", "distance", "phash", "url", "stash_id", "title"];
  const bareValue = (saved) => (isPlainObject(saved) && "value" in saved ? saved.value : saved);
  const asBoolean = (value) => (value === true || value === "true" ? true : value === false || value === "false" ? false : undefined);

  function plainCriterion(key, saved) {
    const value = bareValue(saved);
    if (BOOLEAN_CRITERIA.has(key)) return asBoolean(value);
    if (STRING_CRITERIA.has(key)) return value == null || value === "" ? undefined : String(asBoolean(value) ?? value);
    if (key === "orientation") {
      const list = (Array.isArray(value) ? value : [value]).filter(Boolean).map((item) => String(item).toUpperCase());
      return list.length > 0 ? { value: list } : undefined;
    }
    if (isPlainObject(value)) {
      const picked = Object.fromEntries(DUPLICATION_FIELDS.filter((field) => value[field] != null).map((field) => [field, value[field]]));
      return Object.keys(picked).length > 0 ? picked : undefined;
    }
    const legacy = asBoolean(value);
    return legacy === undefined ? undefined : { duplicated: legacy };
  }

  function valueCriterion(key, saved) {
    if (saved == null) return undefined;
    if (BOOLEAN_CRITERIA.has(key) || STRING_CRITERIA.has(key) || key === "orientation" || key === "duplicated") return plainCriterion(key, saved);
    if (saved === "true" || saved === "false") return saved === "true";
    if (!isPlainObject(saved) || !("modifier" in saved || "value" in saved)) return saved;
    const { modifier, value } = saved;
    const base = modifier ? { modifier } : {};
    if (isPlainObject(value)) {
      if (!("value" in value)) return undefined;
      const blank = value.value == null;
      if (blank && modifier !== "IS_NULL" && modifier !== "NOT_NULL") return undefined;
      return { ...base, value: blank ? (TEXT_CRITERIA.has(key) ? "" : 0) : value.value, ...(value.value2 != null && { value2: value.value2 }) };
    }
    if (key === "resolution" && typeof value === "string") return { ...base, value: SAVED_RESOLUTIONS[value.toLowerCase()] ?? value };
    return { ...base, value };
  }

  function savedObjectFilter(saved) {
    if (!isPlainObject(saved)) return {};
    const { folder, ...rest } = saved;
    const input = folder ? { ...rest, files_filter: { ...rest.files_filter, parent_folder: folder } } : rest;
    const out = {};
    for (const [key, value] of Object.entries(input)) {
      const next = ID_CRITERIA.has(key) ? idCriterion(key, value)
        : isNestedFilter(key) ? (isPlainObject(value) ? savedObjectFilter(value) : undefined)
          : valueCriterion(key, value);
      if (next !== undefined) out[key] = next;
    }
    return out;
  }

  function withFileTypes(filter, content) {
    if (content.fileTypes.includes("*")) return filter;
    const path = { path: { value: pathRegex(content.fileTypes), modifier: "MATCHES_REGEX" } };
    return { ...filter, AND: filter.AND ? { ...path, AND: filter.AND } : path };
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

  const idsOf = (pairs) => (pairs || []).map(([id]) => String(id));

  const performersOf = (post) => post.performers.map((performer) => performer.id);

  function spreadPerformers(state, incoming, last, pinned) {
    const pool = [...state.held, ...incoming];
    const show = [];
    const held = [];
    for (const marker of pool) {
      const people = performersOf(marker).filter((id) => !pinned.has(id));
      const recent = [...state.history, ...show.map(performersOf)].slice(-PERFORMER_GAP);
      if (people.some((id) => recent.some((seen) => seen.includes(id)))) held.push(marker);
      else show.push(marker);
    }
    const minimum = last || incoming.length === 0 ? pool.length : Math.ceil(incoming.length / 2);
    while (held.length > 0 && (show.length < minimum || held.length > MAX_HELD)) show.push(held.shift());
    state.held = held;
    state.history = [...state.history, ...show.map(performersOf)].slice(-HISTORY_KEEP);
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
      fileTypes: fileTypes.length > 0 ? fileTypes : DEFAULT_FILE_TYPES,
      galleryOnly: settings.imagesInGalleryOnly === true,
      galleryIds: (settings.galleryIds || []).map(String),
      shortTags: (settings.shortFormTags || []).map((tag) => String(tag.id)),
      shortFolder: settings.shortFormFolder || "",
      tagDepth: prefs.childTags ? -1 : 0,
      studioDepth: prefs.childStudios ? -1 : 0,
      sceneTags: settings.excludeSceneTags !== false,
      performerTags: settings.excludePerformerTags === true,
      excluded: excluded || [],
      unrated: settings.unratedOnly === true,
    };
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
      if (used.has(i) || !(want[hits[i].type] > 0)) continue;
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

  const spreadKinds = (posts) => mixContent(posts.filter((post) => post.kind !== "image"), [], posts.filter((post) => post.kind === "image"));

  function pathRegex(fileTypes) {
    const extensions = fileTypes.map((ext) => ext.trim().toLowerCase().replace(/^\./, "")).filter((ext) => /^[a-z0-9]+$/.test(ext));
    return String.raw`(?i)\.(${extensions.join("|")})$`;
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
      rating100: scene.rating100 ?? null, oCount: scene.o_counter ?? 0, playCount: scene.play_count ?? 0, lastPlayed: Date.parse(scene.last_played_at) || 0,
    };
  }

  function fromScene(scene, kind, start, length) {
    return {
      key: `${kind}:${scene.id}:${Math.floor(start)}`, kind, seenKey: null,
      title: scene.title || "Untitled", date: scene.date || null,
      scene, start, end: length ? start + length : null, clip: kind === "preview" ? scene.paths.preview : null, poster: scene.paths.screenshot,
      shownTags: scene.tags || [], ownTags: scene.tags || [], tagLinkType: "scene",
      target: { type: "scene", id: scene.id }, similar: { type: "scene", id: scene.id, at: Math.floor(start) },
      performers: scene.performers || [], studio: scene.studio, link: stashPath.scene(scene.id, start),
      rating100: scene.rating100 ?? null, oCount: scene.o_counter ?? 0, playCount: scene.play_count ?? 0, lastPlayed: Date.parse(scene.last_played_at) || 0,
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
      rating100: image.rating100 ?? null, oCount: image.o_counter ?? 0, playCount: null,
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
      Promise.all(names.map((name) => client.query({ query: FIND_TAG, variables: { name } })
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

  const KEEP_MS = 30 * 60 * 1000;
  const kept = { page: null, feed: null };
  const keptFresh = (entry) => entry && Date.now() - entry.at < KEEP_MS;

  function useFeed(client, feed, tags, performers, studios, markerName, seed, settings, excluded) {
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
      state.current = { signature, page: 0, hits: null, busy: false, held: [], history: [], shown: new Set(), sources: {} };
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
        const { list, got } = await fetchPage({ page: first ? 1 : status.page, per_page: size, sort: `random_${seed}`, direction: "ASC" });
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
      const ownSort = findFilter?.sort && !findFilter.sort.startsWith("random") ? findFilter.sort : null;
      const sorted = (page) => ({
        ...page, q: findFilter?.q || undefined,
        sort: ownSort || page.sort, direction: ownSort ? (findFilter.direction || "DESC") : page.direction,
      });
      const isImages = mode === "IMAGES";
      const list = mode === "SCENES"
        ? await source(current, "scenes", true, (page) => query(SCENES, { filter: sorted(page), sceneFilter: unrated(objectFilterInput, content.unrated) })
          .then((data) => ({
            list: data.findScenes.scenes.filter((scene) => sceneDuration(scene) > 0).map((scene) => fromScene(scene, "snippet", randomStart(scene), content.snippetLength)),
            got: data.findScenes.scenes.length,
          })))
        : await source(current, isImages ? "images" : "markers", true, (page) => isImages
        ? query(IMAGES, { filter: sorted(page), imageFilter: unrated(withFileTypes(objectFilterInput, content), content.unrated) })
          .then((data) => ({ list: data.findImages.images.map(fromImage), got: data.findImages.images.length }))
        : query(MARKERS, { filter: sorted(page), markerFilter: content.unrated ? { ...objectFilterInput, scene_filter: unrated(objectFilterInput.scene_filter || {}, true) } : objectFilterInput })
          .then((data) => ({ list: data.findSceneMarkers.scene_markers.map(fromMarker), got: data.findSceneMarkers.scene_markers.length })));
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
      const args = feed.key === "foryou"
        ? { mode: "for_you", ...page, seed, ...(likes.length > 0 && { react: likes }) }
        : feed.text
          ? { mode: "search", text: feed.text, ...page }
          : { mode: "similar", item: feed.item, ...page };
      const answer = await askStashNet(client, args);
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
          if (local === undefined) return !played ? [0, 0] : post.lastPlayed < Date.now() - RECENT_PLAY_MS ? [1, post.lastPlayed] : null;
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
          const page = feed.ml ? await loadMl(current) : feed.savedFilter ? await loadSaved(current) : await loadPlain(current);
          if (state.current !== current) return;
          finished = page.finished;
          if (feed.ml && !current.cold) current.page += 1;
          next = page.next.filter((post) => !current.shown.has(post.key));
        }
        const pinned = new Set([...performers.map((performer) => performer.id), ...idsOf(feed.search?.performers)]);
        const savedSort = current.saved?.find_filter?.sort;
        const ownOrder = feed.savedFilter && savedSort && !savedSort.startsWith("random");
        if (!ownOrder) next = spreadPerformers(current, next, finished, pinned);
        for (const post of next) current.shown.add(post.key);
        setItems((previous) => [...previous, ...next]);
        setDone(finished);
        perf(`${feed.key} page of ${next.length} loaded in ${Math.round(performance.now() - started)} ms`);
      } catch (e) {
        console.error("StashGifs: couldn't load posts", e);
        if (state.current === current) setError(e?.name === "ApolloError" || e instanceof TypeError || !(e instanceof Error) ? "Couldn't load more posts. Check that Stash is running, then try again." : e.message);
      } finally {
        current.busy = false;
        if (state.current === current) setLoading(false);
      }
    }, [feed, done, loadMl, loadPlain, loadSaved, performers, excluded]);

    const liked = useCallback(async (post) => {
      const current = state.current;
      if (feed?.key !== "foryou" || !current?.hits || !post.similar) return;
      const types = mlTypes(content);
      const answer = await askStashNet(client, { mode: "similar", item: post.similar, types, limit: 6, offset: 0 }).catch(() => null);
      if (state.current !== current) return;
      const hits = (answer?.results || []).filter((hit) => types.includes(hit.type) && !current.shown.has(`${hit.type}:${hit.id}`));
      (current.echo ||= []).push(...hits);
    }, [client, feed, content]);

    return { items, loading, done, error, retry: () => setError(null), loadMore, liked, signature, restored: Boolean(restored) };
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
  function useSound(settings) {
    const mode = soundMode(settings);
    const [muted, setMuted] = useState(() => startsMuted(mode));
    useEffect(() => setMuted(startsMuted(mode)), [mode]);
    const [volume, setVolume] = useState(storedVolume);
    const soundBlocked = useCallback(() => setMuted(true), []);
    const changeVolume = useCallback((value) => {
      setMuted(value === 0);
      rememberMuted(value === 0);
      if (value === 0) return;
      setVolume(value);
      localStorage.setItem(VOLUME_KEY, String(value));
    }, []);
    const toggleMute = useCallback(() => setMuted((value) => {
      rememberMuted(!value);
      return !value;
    }), []);
    return useMemo(() => ({ muted, volume, soundBlocked, changeVolume, toggleMute }), [muted, volume, soundBlocked, changeVolume, toggleMute]);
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

  const MemoFeed = React.memo(Feed);

  function Feed({ feed, tags, performers, studios, markerName, seed, hd, autoScroll, sound, settings, display, excluded, canSimilar, canRead, onSimilar, onFilter, held, faces }) {
    const client = useApolloClient();
    const { items, loading, done, error, retry, loadMore, liked, signature, restored } = useFeed(client, feed, tags, performers, studios, markerName, seed, settings, excluded);
    const { favoriteId, ensureFavorite } = useFavoriteTag(client);
    const { favoriteId: bookmarkId, ensureFavorite: ensureBookmark } = useNamedTag(client, BOOKMARK_TAG);
    const scroller = useRef(null);
    const { active, register } = useActivePost(scroller);
    const { muted, volume, soundBlocked, toggleMute } = sound;
    const [pausedId, setPausedId] = useState(null);
    const sentinel = useRef(null);
    const actions = useRef(new Map());
    const LoadingIndicator = component("LoadingIndicator");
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
      const sceneId = post.kind === "image" ? null : post.scene?.id;
      const history = { played: 0, sent: 0, counted: false, resume: null, at: null };
      const needed = Math.max((sceneDuration(post.scene || {}) * minimumPercent) / 100, Math.min(PLAY_AFTER, (watch.duration || PLAY_AFTER * 2) / 2));
      const save = () => {
        const played = history.played - history.sent;
        if (!sceneId || played <= 0) return;
        history.sent = history.played;
        client.mutate({ mutation: SAVE_ACTIVITY, variables: { id: sceneId, resume: history.resume, played } }).catch(() => {});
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
        const offset = video.dataset.sceneOffset;
        if (offset !== undefined) history.resume = Number(offset) + video.currentTime;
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

    const move = useCallback((direction) => {
      const page = scroller.current?.clientHeight ?? 0;
      scroller.current?.scrollBy({ top: direction * page, behavior: isLiteDevice() ? "instant" : "smooth" });
    }, []);
    const goNext = useCallback(() => move(1), [move]);
    const [unplayable, setUnplayable] = useState(() => new Set());
    const itemsRef = useRef(items);
    itemsRef.current = items;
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
    const activeRef = useRef(active);
    activeRef.current = active;
    const togglePause = useCallback(() => setPausedId((id) => (id === activeRef.current ? null : activeRef.current)), []);
    const setPaused = useCallback((key, on) => setPausedId((id) => (on ? key : (id === key ? null : id))), []);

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
      const onKey = (event) => {
        if (held || typing(event.target) || event.metaKey) return;
        const current = actions.current.get(active);
        if (seq.key === "r" && /^[0-9`]$/.test(event.key)) {
          event.preventDefault();
          if (rateKey(current, event.key)) finish();
          return;
        }
        if (seq.key === "p" && (event.key === "n" || event.key === "p")) {
          event.preventDefault();
          finish();
          move(event.key === "n" ? 1 : -1);
          return;
        }
        finish();
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          const step = event.shiftKey ? 5 : event.ctrlKey || event.altKey ? 60 : 10;
          current?.seekBy(event.key === "ArrowLeft" ? -step : step);
          event.preventDefault();
          return;
        }
        if (event.ctrlKey || event.altKey) return;
        if (event.key === "Enter" && event.target.closest?.("button, a")) return;
        if (event.key === "r" || event.key === "p") {
          seq.key = event.key;
          seq.timer = setTimeout(finish, 1500);
        } else if (event.key === " " || event.key === "Enter" || event.key === "k") togglePause();
        else if (event.key === "m") toggleMute();
        else if (event.key === "ArrowDown" || event.key === "j") move(1);
        else if (event.key === "ArrowUp") move(-1);
        else if (event.key === "o" && current) current.addO();
        else if (event.key === "f" && current) current.toggleFavorite();
        else if (event.key === "e" && current) current.toggleEdit();
        else if (event.key === "b" && current?.toggleBookmark) current.toggleBookmark();
        else if (event.key === "s" && current && canSimilar) current.similar();
        else if (/^[0-9]$/.test(event.key) && current && decimal) current.rate(event.key === "0" ? 100 : Number(event.key) * 10);
        else if (/^[1-5]$/.test(event.key) && current) current.rate(Number(event.key) * 20);
        else return;
        event.preventDefault();
      };
      window.addEventListener("keydown", onKey);
      return () => {
        window.removeEventListener("keydown", onKey);
        finish();
      };
    }, [active, togglePause, toggleMute, move, canSimilar, held, decimal]);

    const at = Math.max(0, items.findIndex((post) => post.key === active));
    const shown = unplayable.size ? items.filter((post) => !unplayable.has(post.key)) : items;
    const centre = Math.max(0, shown.findIndex((post) => items.indexOf(post) >= at));

    return h("div", { className: "sg-reel-scroller", ref: scroller },
      shown.map((post, index) => h(MemoPost, {
        key: post.key, post, active: active === post.key, upNext: index === centre + 1, near: Math.abs(index - centre) <= NEAR, far: Math.abs(index - centre) > FAR, paused: pausedId === post.key || held, muted, volume,
        hd, maxRes: limit, toEnd: settings.playMarkersToEnd === true, autoScroll: held ? false : autoScroll, display,
        favoriteId, ensureFavorite, canSimilar, canRead, bookmarkId, ensureBookmark, onFilter, held, faces,
        onTogglePause: togglePause, onSetPaused: setPaused, onSoundBlocked: soundBlocked, onSimilar, onDone: goNext, onUnplayable: skipUnplayable, register, actions,
      })),
      (error || done || loading) && h("div", { className: "sg-reel-note" },
        error ? h(React.Fragment, null, h("span", { className: "text-danger" }, withStashNetLinks(error)), " ", h(Button, { variant: "link", size: "sm", onClick: retry }, "Try again"))
          : loading ? (LoadingIndicator ? h(LoadingIndicator, { message: "" }) : null)
            : items.length === 0 ? (tags.length + performers.length + studios.length > 0 || markerName ? "Nothing matches these filters. Remove one above to see more." : "Nothing here yet.") : "You've seen everything here."),
      !done && !error && h("div", { ref: sentinel, className: "sg-sentinel" }));
  }
