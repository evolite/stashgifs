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
