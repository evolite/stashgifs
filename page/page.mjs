  const NEEDED = ["Scenes", "SceneMarkerList", "Tags", "Performers", "Studios", "TagLink", "PerformerSelect", "StudioSelect"];

  const fullScreenMode = (settings) => settings.fullScreenStart ?? (settings.openFullScreen === true ? "full" : "normal");
  const onPhone = () => Boolean(window.matchMedia?.("(pointer: coarse) and (max-width: 760px), (pointer: coarse) and (max-height: 500px)").matches);
  const phoneFullScreen = (settings) => (settings.fullScreenPhone ?? "full") === "full" && onPhone();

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

  function useFitBelowNav(ref, full) {
    useEffect(() => {
      const el = ref.current;
      if (!el) return undefined;
      const fit = () => {
        el.style.height = full ? "" : `${Math.max(240, window.innerHeight - el.getBoundingClientRect().top)}px`;
      };
      fit();
      window.addEventListener("resize", fit);
      return () => window.removeEventListener("resize", fit);
    }, [ref, full]);
  }

  function autoScrollOf(settings) {
    const seconds = Math.min(600, Math.max(1, Number(settings.reelAutoScrollInterval) || 10));
    return { mode: settings.reelAutoScrollMode === "interval" ? "interval" : "loop", seconds };
  }

  const pairsToItems = (pairs) => (pairs || []).map(([id, name]) => ({ id: String(id), name }));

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

    const pick = (option) => {
      if (!option) return;
      onPick(option);
      if (["tag", "performer", "studio", "marker", "favorites"].includes(option.kind)) return;
      setText("");
      setOpen(false);
      inputRef.current?.blur();
    };
    const keys = {
      ArrowDown: () => setHighlight((index) => Math.min(options.length - 1, index + 1)),
      ArrowUp: () => setHighlight((index) => Math.max(0, index - 1)),
      Enter: () => pick(options[highlight]),
      Escape: () => {
        setText("");
        setOpen(false);
        inputRef.current?.blur();
      },
    };
    const onKeyDown = (event) => {
      if (!Object.hasOwn(keys, event.key)) return;
      keys[event.key]();
      event.preventDefault();
    };

    let index = -1;
    const listId = "sg-search-list";
    const nothing = q && found.text === q && options.every((option) => option.kind === "find");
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


  function startModeOf(settings) {
    if (phoneFullScreen(settings)) return "full";
    return settings.openReset === 1 ? fullScreenMode(settings) : "normal";
  }
  const startsFull = (mode, settings) => (mode === "remember" ? settings.fullScreenLast !== false : mode === "full");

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

  const specialLabel = (special) => (special.kind === "filter" ? special.name : special.text);
  const markerChips = (name, remove) => (name ? [{ item: { id: name, name }, kind: "marker", remove }] : []);

  function StashGifsPage() {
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
    const startMode = startModeOf(settings);
    useEffect(() => { if (settingsLoaded && settings.openReset !== 1) saveSettings({ fullScreenStart: "normal", openReset: 1 }); }, [settingsLoaded]);
    const rememberFull = useCallback((next) => { if (startMode === "remember") saveSettings({ fullScreenLast: next }); }, [startMode, saveSettings]);
    const [full, toggleFull] = useFullScreen(settingsLoaded ? startsFull(startMode, settings) : null, rememberFull);
    const root = useRef(null);
    useFitBelowNav(root, full);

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
    const tour = useMemo(() => tourSteps({ search: Boolean(caps?.search), faces: Boolean(faces), sfw, display }), [caps, faces, sfw, display]);
    const tourSection = tour[tourStep ?? -1]?.section ?? null;
    const showSettings = settingsOpen || Boolean(tourSection);
    const moveTour = useCallback((next) => {
      const end = tour.length - 1;
      const leaving = next === null && tourStep !== end;
      if (next === null && !leaving) finishTour();
      setSettingsOpen(false);
      setTourStep(leaving ? end : next);
    }, [tour, tourStep]);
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
    const [barHidden, setBarHidden] = useState(false);
    const [drift, setDrift] = useState(null);
    const [steer, setSteer] = useState([]);
    const onDrift = useCallback((value) => {
      setDrift(value);
      if (!value) setSteer((was) => (was.length ? [] : was));
    }, []);
    useEffect(() => {
      const element = root.current;
      setBarHidden(false);
      if (!element) return undefined;
      let last = 0;
      const onScroll = (event) => {
        if (!event.target.classList?.contains("sg-reel-scroller")) return;
        const top = event.target.scrollTop;
        if (Math.abs(top - last) < 8) return;
        setBarHidden(top > last && top > 40);
        last = top;
      };
      element.addEventListener("scroll", onScroll, { capture: true, passive: true });
      const onMove = (event) => {
        if (event.clientY - element.getBoundingClientRect().top < 96) setBarHidden(false);
      };
      element.addEventListener("mousemove", onMove, { passive: true });
      return () => {
        element.removeEventListener("scroll", onScroll, { capture: true });
        element.removeEventListener("mousemove", onMove);
      };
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
    const barClass = barHidden && !showSettings && tourStep === null ? "sg-reel-bar sg-bar-hidden" : "sg-reel-bar";
    return h(StashNetMissing.Provider, { value: stashNetMissing(stashNet) }, h("div", { className: full ? "sg-reel sg-reel--full" : "sg-reel", ref: root },
      h("div", { className: barClass },
        barReady && h("div", { className: "sg-panel sg-panel-in" },
        h("div", { className: "sg-panel-row" },
        h(FeedTabs, {
          tabs, settings: feedSettings, savedFilters, feedKey: shownSpecial ? null : feed?.key, onOpen: openFeed, onPick: pickFeed,
        }),
        h(SearchBox, { inputRef: searchInput, feed: specialFeed, visual: Boolean(caps?.search), saved: savedOptions, pictureOnly: settings.searchPictureOnly === true, selected, markerTitles: settings.searchMarkersByName === true, onPick: pickSearch,
          quiet: Boolean(drift), after: h(DriftChip, { drift, steer, onSteer: setSteer }) }),
        h(PanelActions, {
          sound, full, onFull: toggleFull, autoScroll, onAuto: toggleAuto, update, whatsNew, showSettings,
          onSettings: () => setSettingsOpen(true), onTour: () => setTourStep(0),
        })),
        chips.length > 0 && h(FilterChips, { chips, naming, onNaming: setNaming, onSave: saveSearch }))),
      ready ? h(MemoFeed, {
        feed, tags, performers, studios, markerName, seed, hd, sound, settings: feedSettings, display, excluded,
        autoScroll: autoScrollSetting,
        canSimilar: Boolean(caps?.similar), canRead: Boolean(caps?.studio || caps?.text), onFilter, held: showSettings || interacting, faces,
        steer, onDrift,
      })
        : h("div", { className: "sg-reel-note" }, LoadingIndicator && h(LoadingIndicator)),
      barReady && tourStep !== null && h(Tour, { steps: tour, index: tourStep, onIndex: moveTour }),
      showSettings && h(SettingsDialog, {
        settings, onSave: saveSettings, hd, lite, onLite: changeLite, uiScale, onUiScale: changeUiScale, section: tourSection,
        onSection: (name) => setTourStep(tour.findIndex((step) => step.section === name)),
        onClose: () => (tourSection ? moveTour(null) : setSettingsOpen(false)),
        onTour: () => { setSettingsOpen(false); setTourStep(0); }, onHd: changeHd, stashNet, update,
      })));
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
