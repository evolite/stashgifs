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
