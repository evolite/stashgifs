  const UNLOCK_EVENTS = ["pointerup", "keydown"];

  const preloadOf = (frozenPaused, soon) => {
    if (frozenPaused) return "none";
    return soon ? "auto" : "metadata";
  };

  function PostMedia({ post, poster, near, active, upNext, failed, still, playback, videoRef, frozenPaused, onClick, onTimeUpdate, onEnded, onPlaying, onError }) {
    if (playback && near && (active || !playback.transcoded)) {
      const preload = preloadOf(frozenPaused, active || upNext);
      return h(React.Fragment, null, h("img", { className: "sg-poster sg-under", src: poster, alt: "" }), h("video", {
        ref: videoRef, key: playback.src, src: playback.src, poster, loop: playback.native, playsInline: true, muted: true, preload,
        onClick, onTimeUpdate, onEnded, onPlaying, onError,
      }));
    }
    if (failed) {
      return h(React.Fragment, null,
        h("img", { className: "sg-poster", src: post.poster, alt: "" }),
        h("div", { className: "sg-failed" }, "This video can't be played here."));
    }
    if (still && near) return h("img", { className: "sg-poster sg-image", src: post.media, alt: post.title });
    return h("img", { className: "sg-poster", src: post.poster, alt: "", loading: "lazy" });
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
        performers, date: post.date, showAge: display.age, tiers: display.tiers, onFilter, droppedId, all: allPeople, onMore, onAsk, ml: Boolean(faces),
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
      h(Button, {
        variant: "secondary", size: "sm", className: "minimal sg-edit-pen", onClick: onEdit,
        title: "Edit tags, performers and studio (E)", "aria-label": "Edit tags, performers and studio",
      }, h(Icon, { icon: Solid.faPen })),
      shownTags.slice(0, shownTags.length - hidden).map((tag) => tagChip(tag, addedTagIds.has(String(tag.id)))),
      hidden > 0 && h("button", { type: "button", className: "sg-show-all", onClick: onAllTags, title: `Show ${hidden} more tags` }, `${hidden} more`),
      suggestions);
  }

  function Post({ post, active, upNext, near, far, paused, muted, volume, hd, maxRes, toEnd, autoScroll, display, favoriteId, ensureFavorite, canSimilar, canRead,
    bookmarkId, ensureBookmark, onFilter, held, faces, onTogglePause, onSetPaused, onDone, onUnplayable, register, actions }) {
    const client = useApolloClient();
    const toast = api.hooks.useToast();
    const intl = useIntl();
    const prefs = useStashPrefs();
    const numberFormat = numberFormatOf(prefs);
    const number = (value) => (intl ? intl.formatNumber(value ?? 0, numberFormat) : Number(value ?? 0).toLocaleString(undefined, numberFormat));
    const [rating, setRating] = useState(post.rating100);
    const [oCount, setOCount] = useState(post.oCount);
    const [tags, setTags] = useState(post.ownTags);
    const [sceneTags, setSceneTags] = useState(post.scene?.tags || []);
    const [allTags, setAllTags] = useState(false);
    const [adopted, setAdopted] = useState(() => new Set());
    const [allPeople, setAllPeople] = useState(false);
    const [people, setPeople] = useState(post.performers);
    useEffect(() => {
      Object.assign(post, { rating100: rating, oCount, ownTags: tags, performers: people });
      if (post.scene) post.scene.tags = post.target.type === "scene" ? tags : sceneTags;
    }, [post, rating, oCount, tags, sceneTags, people]);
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
    const fallbackTitle = { marker: post.scene?.title || post.shownTags[0]?.name, image: "" }[post.target.type] ?? "Untitled";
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

    useEffect(() => register(box.current), [register]);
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
      let unlock = null;
      element.play().catch((error) => {
        if (!live || error?.name !== "NotAllowedError" || element.muted) return;
        // Browsers refuse sound until you click, tap or press a key: after a reload too, and swiping or auto-scroll
        // isn't one. This post plays silently and the next click, tap or key turns its sound on; the sound setting
        // stays as it is, so later posts don't all end up muted.
        element.muted = true;
        element.play().catch(() => {});
        unlock = () => {
          UNLOCK_EVENTS.forEach((type) => document.removeEventListener(type, unlock, { capture: true }));
          element.muted = false;
          element.play().catch(() => {});
        };
        UNLOCK_EVENTS.forEach((type) => document.addEventListener(type, unlock, { capture: true }));
      });
      return () => {
        live = false;
        if (unlock) UNLOCK_EVENTS.forEach((type) => document.removeEventListener(type, unlock, { capture: true }));
      };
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
    const { asking, askFaces, closeFaces, noFace, checkLater, suggested, setSuggested, searchingAgain, checking, rejected } = useWhosThis({
      client, post, faces, active, held, box, video, playback, playbackRef, hasPlayback, people, editingRef, closedAt, onSetPaused,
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
        if (event.target.closest?.(".sg-edit, .react-select__menu, .modal, .popover")) return;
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
    const addMatch = async (match) => {
      setSuggested(match);
      addingFrom.current = peopleRef.current.length;
      closeFaces(true);
      try {
        const { performer, created } = await resolveMatch(client, match);
        const current = peopleRef.current;
        if (current.some((person) => person.id === performer.id)) {
          toast.success(`"${performer.name}" is already on this post`);
          return;
        }
        setDroppedId(performer.id);
        const saved = await savePerformers([...current, performer]);
        if (saved && created) toast.success(`Created "${performer.name}" in Stash`);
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
    actions.current.set(post.key, { addO, toggleFavorite, rate, toggleEdit, seekBy, toggleBookmark: bookmarkable ? toggleBookmark : null });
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
    const media = h(PostMedia, {
      post, poster, near, active, upNext, failed, still, playback, videoRef, frozenPaused: frozen && paused,
      onClick: tapPause, onTimeUpdate, onEnded, onPlaying, onError: onMediaError,
    });

    if (far) return h("section", { className: `sg-reel-post sg-kind-${post.kind}`, ref: box, "data-post": post.key });

    return h("section", { className: `sg-reel-post sg-kind-${post.kind}`, ref: box, "data-post": post.key },
      media,
      h(PausedButton, { show: paused && playback && !held, onClick: tapPause }),
      h("div", { className: "sg-reel-info" },
        h(LaterFace, { asking, suggested, onClick: askFaces }),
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
        views, oCount, sfw: prefs.sfw, onO: addO, rating, onRate: rate,
      }),
      h(Progress, { show: Boolean(playback), onClick: seek, onPointerDown: grab, onPointerMove: drag, fill }),
      asking && !asking.later && h(FaceDialog, {
        load: asking.load, preview: asking.preview, genders: faces?.genders, onAdd: addMatch, onClose: () => closeFaces(), onLater: checkLater, onNo: noFace, onEdit: () => { closeFaces(); setEditing(true); }, declinedBefore: asking.declined, tagged: people.length, onShown: setSuggested, startAt: suggested && { id: suggested.id, url: suggested.lookUrl },
        onReject: (id) => rejected.current.add(id),
        onUnreject: (id) => rejected.current.delete(id),
      }));
  }
