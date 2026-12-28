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
      const video = sharesPlayers
        ? h(PooledVideo, { videoRef, ...media })
        : h("video", { ref: videoRef, key: playback.src, playsInline: true, muted: true, ...media });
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
