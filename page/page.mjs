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
