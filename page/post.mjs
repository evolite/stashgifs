  function Post({ post, active, upNext, near, far, paused, muted, volume, hd, maxRes, toEnd, autoScroll, display, favoriteId, ensureFavorite, canSimilar, canRead,
    bookmarkId, ensureBookmark, onFilter, held, faces, onTogglePause, onSetPaused, onSoundBlocked, onSimilar, onDone, onUnplayable, register, actions }) {
    const client = useApolloClient();
    const toast = api.hooks.useToast();
    const intl = useIntl();
    const prefs = useStashPrefs();
    const numberFormat = prefs.abbreviate ? { notation: "compact", maximumFractionDigits: 1 } : {};
    const number = (value) => (intl ? intl.formatNumber(value ?? 0, numberFormat) : Number(value ?? 0).toLocaleString(undefined, numberFormat));
    const oLabel = prefs.sfw ? "Like" : "Add O";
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
    const studioGuess = display.studioSuggest && readOut?.studio && readOut.studio.id !== studio?.id && !sameName(readOut.studio.name, studio?.name) ? readOut.studio : null;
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
    const markerTitle = post.target.type === "marker" ? title : null;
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
    const newStudioSite = studioGuess && !studioGuess.id && studioGuess.stash_id ? siteOf(studioGuess.endpoint) : null;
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
      if (active && !paused) {
        element.play().catch((error) => {
          if (error?.name !== "NotAllowedError" || element.muted) return;
          element.muted = true;
          onSoundBlocked?.();
          element.play().catch(() => {});
        });
      } else element.pause();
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
      const added = next.filter((person) => !had.has(person.id)).at(-1);
      if (added) setDroppedId(added.id);
      const bare = next.filter((person) => !had.has(person.id) && !realImage(person.image_path));
      if (faces && bare.length > 0) picturesFromFrame(bare);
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
        const found = (await unknownFaces(client, box.current)).filter((face) => !usedFaces.current.some((used) => sameFace(face.box, used)));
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
        if (await savePerformers([...current, performer]) && created) toast.success(`Created "${performer.name}" in Stash`);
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
    const bookmarkable = display.bookmark && Boolean(post.scene);
    const bookmarkTags = post.target.type === "scene" ? tags : sceneTags;
    const bookmarked = Boolean(bookmarkId) && bookmarkTags.some((tag) => tag.id === bookmarkId);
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
    const similar = () => canSimilar && onSimilar(post);

    const seekBy = (seconds) => {
      const element = video.current;
      if (!element || !Number.isFinite(element.duration)) return;
      element.currentTime = Math.min(element.duration, Math.max(0, element.currentTime + seconds));
      lastTime.current = element.currentTime;
    };
    actions.current.set(post.key, { addO, toggleFavorite, similar, rate, toggleEdit, seekBy, toggleBookmark: bookmarkable ? toggleBookmark : null });
    useEffect(() => () => actions.current.delete(post.key), [actions, post.key]);

    const ownTagIds = new Set(tags.map((tag) => String(tag.id)));
    const kept = (tag) => adopted.has(String(tag.id)) && ownTagIds.has(String(tag.id));
    const shownTags = postTags(post, tags, display, favoriteId).filter((tag) => !kept(tag));
    const haveTags = new Set([...tags, ...shownTags].map((tag) => String(tag.id)));
    const tagsLooking = tagSuggest && (suggestedTags === "busy" || (suggestedTags === null && active));
    const newTags = Array.isArray(suggestedTags)
      ? suggestedTags.filter((tag) => kept(tag) || (!haveTags.has(String(tag.id)) && tag.share >= TAG_MIN_SHARE)).slice(0, TAG_SHOWN)
        .map((tag) => (kept(tag) ? { ...tag, added: true } : tag)) : [];
    const suggesting = tagsLooking || Array.isArray(suggestedTags);
    const tagChip = (tag, added = false) => h("span", { key: tag.id, className: added ? "sg-tag sg-added" : "sg-tag", onClickCapture: filterOnClick(onFilter, "tags", tag) },
      h(TagChip, { tag, linkType: post.tagLinkType }));
    const suggestions = h(SuggestedTags, {
      looking: tagsLooking, paused, tags: newTags, renderAdded: (tag) => tagChip(tag, true), divided: shownTags.length > 0,
      onAdd: (tag) => {
        setAdopted((was) => new Set([...was, String(tag.id)]));
        saveTags([...tags, { id: tag.id, name: tag.name }]);
      },
    });
    const performers = shownPerformers(people, display, droppedId);
    const TagSelect = component("TagSelect");
    const PerformerSelect = component("PerformerSelect");
    const StudioSelect = component("StudioSelect");
    const pick = (items) => items.map(({ id, name, gender, image_path: imagePath, birthdate, tags: performerTags }) => ({ id, name, gender, image_path: imagePath, birthdate, tags: performerTags }));
    const views = post.playCount;

    let media;
    const poster = frozen?.src ?? post.poster;
    if (playback && near && (active || !playback.transcoded)) {
      media = h(React.Fragment, null, h("img", { className: "sg-poster sg-under", src: poster, alt: "" }), h("video", {
        ref: videoRef,
        key: playback.src,
        src: playback.src,
        poster,
        loop: playback.native,
        playsInline: true,
        muted: true,
        preload: frozen && paused ? "none" : active || upNext ? "auto" : "metadata",
        onClick: tapPause,
        onTimeUpdate,
        onEnded,
        onPlaying,
        onError: () => {
          if (playback.clip) setBroken(true);
          else if (post.kind === "image" || post.kind === "preview") setDead(true);
          else setSourceIndex((index) => index + 1);
        },
      }));
    } else if (failed) {
      media = h(React.Fragment, null,
        h("img", { className: "sg-poster", src: post.poster, alt: "" }),
        h("div", { className: "sg-failed" }, "This video can't be played here."));
    } else if (still && near) {
      media = h("img", { className: "sg-poster sg-image", src: post.media, alt: post.title });
    } else {
      media = h("img", { className: "sg-poster", src: post.poster, alt: "", loading: "lazy" });
    }

    if (far) return h("section", { className: `sg-reel-post sg-kind-${post.kind}`, ref: box, "data-post": post.key });

    return h("section", { className: `sg-reel-post sg-kind-${post.kind}`, ref: box, "data-post": post.key },
      media,
      paused && playback && !held && h("button", { type: "button", className: "sg-paused", onClick: tapPause, "aria-label": "Play" },
        h(Icon, { icon: Solid.faPlay })),
      h("div", { className: "sg-reel-info" },
        asking?.later && suggested?.image_url && h("button", {
          type: "button", className: "sg-faces-mini sg-glass", onClick: askFaces, title: `Is this ${suggested.name}? Click to answer`, "aria-label": `Is this ${suggested.name}? Click to answer`,
        }, h("img", { src: suggested.image_url, alt: "" })),
        h("div", { className: "sg-reel-meta" },
        h("div", { className: `sg-post-title${editing ? " sg-editing" : ""}` },
          editing && StudioSelect && readItem && h(SelectBox, {
            Select: StudioSelect, values: studio ? [studio] : [], onChange: (items) => pickStudio(items[0] ?? null), placeholder: "Set studio", className: "sg-edit sg-edit-inline sg-edit-studio",
          }),
          editing && display.title && h(TitleBox, { value: title, placeholder: post.target.type === "marker" ? "Marker title" : "Title", onSave: saveTitle }),
          !editing && h("div", { className: "sg-post-studio" },
            display.studio && studio && h(HoverCard, { kind: "studio", id: studio.id }, h(Link, {
              className: `sg-studio${studioGuess ? " sg-studio-doubted" : ""}${studioAdded ? " sg-added sg-drop" : ""}`, to: stashPath.studio(studio.id), onClickCapture: filterOnClick(onFilter, "studios", studio),
            }, h(StudioLogo, { studio }))),
            studioGuess?.id && h("button", {
              type: "button", className: "sg-studio-suggested", onClick: takeStudio,
              title: `The watermark says ${studioGuess.name}. Click to ${studio ? `make it the studio instead of ${studio.name}` : "set it as the studio"}.`,
              "aria-label": `Set studio to ${studioGuess.name}`,
            }, h("span", { className: "sg-ml-text" }, studio ? "→" : "+"),
              h(StudioLogo, { studio: studioGuess, pop: true })),
            studioGuess && !studioGuess.id && h("span", { className: "sg-studio-pitch" },
              h("button", {
                type: "button", onClick: takeStudio, "aria-label": `Add ${studioGuess.name} to Stash and set it as the studio`,
                title: `The watermark says ${studioGuess.name}, not in your Stash yet. Click to add it and ${studio ? `make it the studio instead of ${studio.name}` : "set it as the studio"}.`,
              }, `+ ${studioGuess.name}`),
              h("span", { className: "sg-studio-pitch-new" }, "New"),
              newStudioSite && h("a", {
                className: "sg-studio-pitch-link", href: stashBoxUrl(newStudioSite.origin, "studios", studioGuess.stash_id), target: "_blank", rel: "noopener noreferrer",
                title: `Open ${studioGuess.name} on ${newStudioSite.label}`, "aria-label": `Open ${studioGuess.name} on ${newStudioSite.label}`,
              }, h(Icon, { icon: Solid.faArrowUpRightFromSquare || Solid.faExternalLinkAlt })))),
          !editing && h("div", { className: "sg-post-heading" },
            display.title && shownTitle && h(Link, { to: post.link }, shownTitle),
            display.markerTitles && markerTitle && h("button", {
              type: "button", className: "sg-marker-title", onClick: () => onFilter?.("marker", { name: markerTitle }),
              title: `Show markers named ${markerTitle}`,
            }, h(Icon, { icon: Solid.faPlay }), markerTitle))),
        h("div", { className: "sg-post-row" },
          !editing && h(PerformerGroup, {
            performers, date: post.date, showAge: display.age, tiers: display.tiers, onFilter, droppedId, all: allPeople, onMore: () => setAllPeople(true),
            onAsk: faces ? askFaces : toggleEdit, ml: Boolean(faces),
          }),
          !editing && (faces ? people.length === 0 || suggestedName || searchingAgain || checking : people.length === 0) && h("span", { key: `placeholder:${placeholderKey}`, className: `sg-performer sg-placeholder${placeholderKey > 0 ? " sg-appear" : ""}` },
            h("button", {
              type: "button", onClick: faces ? askFaces : toggleEdit,
              title: faces ? "Who's this?" : "Add performer (E)", "aria-label": faces ? "Who's this?" : "Add performer",
            }, faces ? h(GuessText, { kind: "performer", active: active && (checking || searchingAgain), paused, still: "Who's this?", target: suggestedName }) : "Add performer")),
          editing && PerformerSelect && h(SelectBox, {
            Select: PerformerSelect, multi: true, people: true, values: people, onChange: (items) => addPicked(pick(items)), placeholder: "Add performers", className: "sg-edit sg-edit-inline",
          })),
        h("div", { className: "sg-post-row" },
          !editing && h(Button, {
            variant: "secondary", size: "sm", className: "minimal sg-edit-pen", onClick: toggleEdit,
            title: "Edit tags, performers and studio (E)", "aria-label": "Edit tags, performers and studio",
          }, h(Icon, { icon: Solid.faPen })),
          !editing && (allTags ? shownTags : shownTags.slice(0, TAG_LIMIT)).map((tag) => tagChip(tag, addedTagIds.has(String(tag.id)))),
          !editing && !allTags && shownTags.length > TAG_LIMIT && h("button", {
            type: "button", className: "sg-show-all", onClick: () => setAllTags(true), title: `Show ${shownTags.length - TAG_LIMIT} more tags`,
          }, `${shownTags.length - TAG_LIMIT} more`),
          editing && TagSelect && h(SelectBox, {
            Select: TagSelect, multi: true, values: tags, onChange: (items) => addTags(pick(items)), placeholder: "Add tags", className: "sg-edit sg-edit-inline",
          }),
          suggesting && suggestions))),
      h("div", { className: "sg-reel-actions" }, display.order.map((name) => h(React.Fragment, { key: name }, {
        heart: [h(Button, {
          variant: "secondary", className: `minimal sg-round sg-favorite${favorite ? " sg-on" : ""}`, onClick: toggleFavorite,
          title: favorite ? "Remove from favorites (F)" : "Add to favorites (F)", "aria-label": favorite ? "Remove from favorites" : "Add to favorites", "aria-pressed": String(favorite),
        }, h(AppIcon, { icon: favorite ? Solid.faHeart : Regular.faHeart })),
        canSimilar && h(Button, { variant: "secondary", className: "minimal sg-round sg-similar sg-ml", onClick: similar, title: "More like this (S)", "aria-label": "More like this" },
          h(AppIcon, { icon: Solid.faWandMagicSparkles }))],
        bookmark: bookmarkable && h(Button, {
          variant: "secondary", className: `minimal sg-round sg-bookmark${bookmarked ? " sg-on" : ""}`, onClick: toggleBookmark,
          title: bookmarked ? "Remove from bookmarks (B)" : "Add to bookmarks (B)", "aria-label": bookmarked ? "Remove from bookmarks" : "Add to bookmarks", "aria-pressed": String(bookmarked),
        }, h(AppIcon, { icon: bookmarked ? Solid.faBookmark : Regular.faBookmark })),
        marker: display.markerButton && post.kind === "snippet" && h(MarkerButton, { post }),
        views: display.views && views != null && h(Button, { variant: "secondary", className: "minimal sg-round sg-views", tabIndex: -1, title: `Played ${number(views)} time${views === 1 ? "" : "s"}` },
          h(AppIcon, { icon: Regular.faEye }), h(Badge, { pill: true, variant: "primary", className: "sg-count" }, views > 0 ? number(views) : "")),
        oCount: display.oCount && h(Button, { variant: "secondary", className: "minimal sg-round sg-o", onClick: addO, title: `${oLabel} (O)`, "aria-label": oLabel },
          h(OCountIcon, { sfw: prefs.sfw }), h(Badge, { pill: true, variant: "primary", className: "sg-count" }, oCount > 0 ? number(oCount) : "")),
        rating: display.rating && h(RatingButton, { value100: rating, onChange: rate }),
        open: display.openButton && h(Link, { className: "btn btn-secondary minimal sg-round sg-open", to: post.link, title: isImage ? "Open the image in Stash" : "Open the scene in Stash", "aria-label": isImage ? "Open the image in Stash" : "Open the scene in Stash" },
          h(AppIcon, { icon: Solid.faUpRightFromSquare })),
      }[name]))),
      playback && h("div", { className: "sg-progress", onClick: seek, onPointerDown: grab, onPointerMove: drag, role: "slider", "aria-label": "Seek", "aria-valuemin": 0, "aria-valuemax": 100 },
        h("div", { className: "sg-progress-fill", ref: fill })),
      asking && !asking.later && h(FaceDialog, {
        load: asking.load, preview: asking.preview, genders: faces?.genders, onAdd: addMatch, onClose: () => closeFaces(), onLater: checkLater, onNo: noFace, declinedBefore: asking.declined, tagged: people.length, onShown: setSuggested, startAt: suggested && { id: suggested.id, url: suggested.lookUrl },
        onReject: (id) => rejected.current.add(id),
        onUnreject: (id) => rejected.current.delete(id),
      }));
  }
