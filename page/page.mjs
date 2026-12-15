  const NEEDED = ["Scenes", "SceneMarkerList", "Tags", "Performers", "Studios", "TagLink", "PerformerSelect", "StudioSelect"];

  const fullScreenMode = (settings) => settings.fullScreenStart ?? (settings.openFullScreen === false ? "normal" : "full");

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

  const usePluginPackages = api.utils?.StashService?.useInstalledPluginPackages ?? (() => ({}));

  const SEEN_VERSION_KEY = "stashgifs-last-seen-version";
  const RELEASES_URL = "https://github.com/evolite/stashgifs/releases";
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

  function WhatsNew() {
    const notes = WHATS_NEW;
    const [seen, setSeen] = useState(readSeenVersion);
    const [open, setOpen] = useState(false);
    const target = useRef(null);
    useEffect(() => {
      if (notes && !seen) {
        writeSeenVersion(notes.version);
        setSeen(notes.version);
      }
    }, [notes, seen]);
    if (!notes?.items.length || !seen || !versionAbove(notes.version, seen)) return null;
    const done = () => {
      setOpen(false);
      writeSeenVersion(notes.version);
      setSeen(notes.version);
    };
    return h(React.Fragment, null,
      h(Button, {
        ref: target, variant: "secondary", className: "sg-icon-button sg-whats-new-button", active: open,
        onClick: () => (open ? done() : setOpen(true)), title: `What's new in StashGifs ${notes.version}`, "aria-expanded": String(open),
      }, h(Icon, { icon: Solid.faGift })),
      h(Overlay, { target: target.current, show: open, placement: "bottom", rootClose: true, onHide: done },
        (props) => h(Popover, { ...props, id: "sg-whats-new", className: "sg-whats-new sg-glass" },
          h(Popover.Content, null,
            h("div", { className: "sg-whats-new-title" }, "What's new in ", h("strong", null, notes.version)),
            h("ul", null, notes.items.map((item) => h("li", { key: item }, withStashNetLinks(item)))),
            h("div", { className: "sg-whats-new-foot" },
              h("a", { href: `${RELEASES_URL}/tag/v${notes.version}`, target: "_blank", rel: "noopener noreferrer" }, "All release notes"),
              h(Button, { variant: "primary", size: "sm", onClick: done }, "Got it"))))));
  }

  const TOUR_KEY = "stashgifs-tour-done";
  const finishTour = () => {
    try { localStorage.setItem(TOUR_KEY, "1"); } catch { }
  };
  const newToStashGifs = () => {
    try { return !localStorage.getItem(TOUR_KEY); } catch { return false; }
  };
  const onScreen = (selector) => [...document.querySelectorAll(selector)].find((element) => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.top >= 0 && box.bottom <= window.innerHeight;
  }) ?? null;

  const ISSUES_URL = "https://github.com/evolite/stashgifs/issues";
  const themeNoteText = () => h(React.Fragment, null, "StashGifs follows your Stash theme. If something looks off, report it on ",
    h("a", { href: ISSUES_URL, target: "_blank", rel: "noopener noreferrer" }, "GitHub"), " or to your theme's maker.");
  const ThemeNote = () => h("div", { className: "sg-callout" }, h(Icon, { icon: Solid.faPalette, className: "sg-callout-icon" }), h("span", null, themeNoteText()));

  const SETTINGS_TOUR = [
    ["ML", "Turn ML on or off, tune For you, and choose when performers, tags and studios are suggested."],
    ["Content", "What the feed plays: markers, shorts, images, random scenes and scene previews."],
    ["Playback", "Video quality, starting with sound, and whether watching updates Stash's play count."],
    ["Filters & search", "Your feed tabs, tags you never want to see, and what search matches."],
    ["Display", "How the page opens and what shows on each post.", true],
    ["Shortcuts", "Every keyboard shortcut. Buttons show theirs when you hover them."],
  ];

  function tourSteps({ stashNet, ml, similar, faces }) {
    const mlText = !stashNet
      ? withStashNetLinks("For you, More like this, search by what's in the picture and performer suggestions come with StashNet. Install it whenever you like; there's nothing else to set up.")
      : "ML is on: For you learns what you like, the wand finds more like the post you're watching, and search understands what's in the picture. Nothing to set up.";
    return [
      { icon: Solid.faCompass, title: "Take a quick tour?", text: "See the feeds, search, ML and settings in about a minute.", skip: "No", next: "Yes" },
      { icon: Solid.faLayerGroup, target: ".sg-tabs", placement: "bottom", title: "Feeds", text: "Switch feeds here. Everything is always on the right; pick up to two more in Settings. Click the open tab again for a fresh shuffle." },
      { icon: Solid.faMagnifyingGlass, target: ".sg-search", placement: "bottom", title: "Search", text: "Find tags, performers, studios and saved filters. Press / to jump here." },
      ...(stashNet && !ml ? [] : [{ icon: Solid.faWandMagicSparkles, title: "ML", text: mlText, next: "OK" }]),
      { icon: Solid.faHandPointer, target: ".sg-reel-actions", placement: "left", title: "Your buttons", text: "Use these to interact with the post: like it, bookmark it, add an O, rate it, or open it in Stash. Hover a button to see its key." },
      ...(similar ? [{ icon: Solid.faWandMagicSparkles, target: ".sg-similar", placement: "left", title: "More like this", text: "The wand fills the feed with posts that look like this one. S does the same." }] : []),
      { icon: Solid.faTags, target: ".sg-reel-info", placement: "top", title: "Performers and tags", text: faces
        ? "Click a performer, tag or studio to filter the feed. Click the ? circle and ML suggests who's in the post; + adds a tag."
        : "Click a performer, tag or studio to filter the feed. The circle adds a performer; + adds a tag." },
      { icon: Solid.faGear, target: ".sg-settings-button", placement: "bottom", title: "Settings", text: "Everything else lives in Settings. Click the gear.", click: true },
      ...SETTINGS_TOUR.map(([section, text, theme]) => ({ icon: Solid.faSliders, section, title: section, text: theme ? h(React.Fragment, null, text, h(ThemeNote)) : text })),
    ];
  }

  function TourCard({ steps, index, onIndex }) {
    const step = steps[index];
    const last = index === steps.length - 1;
    const count = steps.length - 1;
    return h(React.Fragment, null,
      h("div", { className: "sg-tour-progress", "aria-hidden": "true" }, h("span", { style: { width: `${(index / count) * 100}%` } })),
      h("div", { key: index, className: "sg-tour-body" },
        h("div", { className: "sg-tour-head" },
          h("span", { className: "sg-tour-icon", "aria-hidden": "true" }, h(Icon, { icon: step.icon || Solid.faCircleInfo })),
          h("strong", null, step.title),
          index > 0 && h("span", { className: "sg-tour-count" }, `${index} / ${count}`)),
        h("div", { className: "sg-tour-text" }, step.text),
        h("div", { className: "sg-tour-foot" },
          h(Button, { variant: "link", size: "sm", onClick: () => onIndex(null) }, step.skip ?? "Skip tour"),
          h(Button, { variant: "primary", size: "sm", onClick: () => onIndex(last ? null : index + 1) }, step.next ?? (last ? "Done" : "Next")))));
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
    if (target === undefined || step.section) return null;
    const body = h(TourCard, { steps, index, onIndex });
    if (!target) {
      return h(Modal, { show: true, centered: true, size: "sm", onHide: () => onIndex(null), className: "sg-tour-modal", contentClassName: "sg-glass sg-tour-card" },
        h(Modal.Body, null, body));
    }
    return h(Overlay, { target, show: true, placement: step.placement, popperConfig: { modifiers: [{ name: "offset", options: { offset: [0, 14] } }, { name: "preventOverflow", options: { padding: 12 } }, { name: "flip", options: { padding: 12 } }] } },
      (props) => h(Popover, { ...props, id: "sg-tour", className: "sg-tour sg-tour-card sg-glass" }, h(Popover.Content, null, body)));
  }

  function UpdateHint({ data }) {
    const mine = data?.installedPackages?.find((p) => p.package_id === "stashgifs");
    const source = mine?.source_package;
    if (!(source?.date && mine.date && Date.parse(source.date) > Date.parse(mine.date))) return null;
    return h(Link, {
      className: "btn btn-secondary sg-icon-button sg-update", to: "/settings?tab=plugins",
      title: `StashGifs ${source.version} is available: update it in Settings → Plugins`,
    }, h(Icon, { icon: Solid.faCircleArrowUp }));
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

  function SearchBox({ inputRef, visual, saved, hides, selected, markerTitles, onPick }) {
    const client = useApolloClient();
    const [text, setText] = useState("");
    const [open, setOpen] = useState(false);
    const [highlight, setHighlight] = useState(0);
    const found = useSuggestions(client, text);
    const titles = useMarkerTitles(client, text, markerTitles);
    const q = text.trim();
    const needle = q.toLowerCase();
    const hidden = (kind) => visual && hides[kind] === true;
    const entities = (kind, list, icon) => list.map((item) => ({
      kind, item, label: item.name, icon, image: item.image_path, on: selected[kind].has(String(item.id)),
    }));

    const sections = [];
    const savedOptions = hidden("saved") ? [] : saved
      .filter((entry) => !q || entry.name.toLowerCase().includes(needle))
      .map((entry) => ({ kind: "saved", key: entry.key, label: entry.name, icon: entry.icon }));
    if (!q) {
      if (!hidden("saved")) sections.push(["Saved", [{ kind: "favorites", label: "Favorites", icon: Solid.faHeart, on: selected.favorites }, ...savedOptions]]);
    } else {
      if (savedOptions.length > 0) sections.push(["Saved", savedOptions.slice(0, 6)]);
      if (visual) sections.push(["Visual search", [{ kind: "find", text: q, label: `Find “${q}”`, icon: Solid.faWandMagicSparkles }]]);
    }
    if (found.text === q) {
      const tags = hidden("tags") ? [] : entities("tag", found.tags, Solid.faTag);
      const performers = hidden("performers") ? [] : entities("performer", found.performers);
      const studios = hidden("studios") ? [] : entities("studio", found.studios, Solid.faVideo);
      if (!q && tags.length + performers.length > 0) sections.push(["Suggested", [...tags, ...performers]]);
      if (q && tags.length > 0) sections.push(["Tags", tags]);
      if (q && performers.length > 0) sections.push(["Performers", performers]);
      if (q && studios.length > 0) sections.push(["Studios", studios]);
    }
    if (titles.length > 0) {
      sections.push(["Marker titles", titles.map((title) => ({
        kind: "marker", key: title, label: title, icon: Solid.faPlay, on: selected.marker === title.toLowerCase(),
      }))]);
    }
    const options = sections.flatMap(([, list]) => list);
    useEffect(() => setHighlight(0), [q, options.length]);

    const pick = (option) => {
      if (!option) return;
      onPick(option);
      if (["tag", "performer", "studio", "marker", "favorites"].includes(option.kind)) return;
      setText("");
      setOpen(false);
      inputRef.current?.blur();
    };
    const onKeyDown = (event) => {
      if (event.key === "ArrowDown") setHighlight((index) => Math.min(options.length - 1, index + 1));
      else if (event.key === "ArrowUp") setHighlight((index) => Math.max(0, index - 1));
      else if (event.key === "Enter") pick(options[highlight]);
      else if (event.key === "Escape") {
        setText("");
        setOpen(false);
        inputRef.current?.blur();
      } else return;
      event.preventDefault();
    };

    let index = -1;
    return h("div", { className: "sg-search" },
      h(Icon, { icon: Solid.faMagnifyingGlass, className: "sg-search-icon" }),
      visual && !text && h("span", { className: "sg-search-hint", "aria-hidden": "true" }, "Search ", h("span", { className: "sg-ml-text" }, "anything")),
      h("input", {
        ref: inputRef, type: "search", className: "form-control sg-pill sg-search-input", value: text,
        placeholder: visual ? "" : "Search tags, performers, studios",
        "aria-label": visual ? "Search anything" : "Search", autoComplete: "off",
        onChange: (event) => { setText(event.target.value); setOpen(true); },
        onFocus: () => setOpen(true),
        onBlur: () => setOpen(false),
        onKeyDown,
      }),
      open && options.length > 0 && h("div", { className: "dropdown-menu show sg-search-menu sg-glass", onMouseDown: (event) => event.preventDefault() },
        sections.map(([title, list]) => h(React.Fragment, { key: title },
          h("h6", { className: "dropdown-header" }, title),
          list.map((option) => {
            index += 1;
            const mine = index;
            return h("button", {
              key: `${option.kind}:${option.item?.id ?? option.key ?? option.text}`,
              type: "button", className: `dropdown-item sg-search-item${mine === highlight ? " active" : ""}${option.on ? " sg-picked" : ""}`,
              "aria-pressed": option.on === undefined ? undefined : String(option.on),
              onMouseEnter: () => setHighlight(mine), onClick: () => pick(option),
            },
            option.image
              ? h("img", { className: "sg-search-thumb", src: option.image, alt: "" })
              : h(Icon, { icon: option.icon, className: "sg-search-item-icon" }),
            h("span", { className: option.kind === "find" ? "sg-ml-text" : undefined }, option.label),
            option.on && h(Icon, { icon: Solid.faCheck, className: "sg-search-check" }));
          })))));
  }


  const formatFileTypes = (types) => (!Array.isArray(types) ? DEFAULT_FILE_TYPES : types).includes("*") ? "all"
    : (Array.isArray(types) ? types : DEFAULT_FILE_TYPES).map((ext) => ext.replace(/^\./, "")).join(", ");
  const parseFileTypes = (text) => {
    const tokens = text.split(",").map((ext) => ext.trim()).filter(Boolean);
    if (tokens.length === 0 || tokens.some((ext) => ext === "*" || ext.toLowerCase() === "all")) return ["*"];
    return tokens.map((ext) => (ext.startsWith(".") ? ext : `.${ext}`));
  };

  const SHORTCUTS = [
    ["Move", [["↓ / J", "Next post"], ["↑", "Previous post"], ["P N / P P", "Next / previous post"]]],
    ["Play", [["Space / Enter", "Play / pause"], ["M", "Mute / unmute"], ["← / →", "Seek 10 seconds"], ["Shift + ← / →", "Seek 5 seconds"], ["Ctrl + ← / →", "Seek 1 minute"]]],
    ["Post", [["F", "Favorite"], ["B", "Bookmark"], ["O", "Add to o-count"], ["1-9, 0", "Rate (0 = 10)"], ["R + rating", "Rate the Stash way (R 7 5 = 7.5)"], ["R `", "Clear the rating"], ["E", "Edit tags and performers"], ["S", "More like this"]]],
    ["Page", [["A", "Auto-scroll"], ["H", "HD"], [",", "Full screen"], ["Esc", "Leave full screen"], ["/", "Search"]]],
  ];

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

  const MIX_PRESETS = [["familiar", "Familiar", 10, 10], ["balanced", "Balanced", 20, 20], ["explore", "Explore", 30, 30]];
  const mixShare = (settings, key) => Math.min(50, Math.max(0, Number(settings[key] ?? 20) || 0));

  function ForYouMix({ settings, onSave }) {
    const fresh = mixShare(settings, "forYouNew");
    const surprise = mixShare(settings, "forYouExplore");
    const parts = [["taste", "Your taste", 100 - fresh - surprise], ["new", "New to you", fresh], ["surprise", "Surprise", surprise]];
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
        [["forYouNew", "New to you (%)", fresh], ["forYouExplore", "Surprise (%)", surprise]].map(([key, label, value]) => h("label", { key },
          h("span", null, label), h(NumberInput, { value, min: 0, max: 50, label, onCommit: (next) => onSave({ [key]: next }) })))));
  }

  function settingsSections({ settings, onSave, hd, onHd, forYou, savedFilters }) {
    const on = (key, fallback) => (settings[key] ?? fallback) === true;
    const save = (key) => (value) => onSave({ [key]: value });
    const sw = (key, label, hint, fallback = false, extra = {}) => ({ key, label, hint, kind: "switch", fallback, ...extra });
    const row = (key, label, hint, render, extra = {}) => ({ key, label, hint, kind: "row", render, ...extra });
    const chips = (key, label, hint, items, extra = {}) => ({ key, label, hint, kind: "chips", items, ...extra });
    const mlOff = !on("mlEnabled", true) || !forYou;
    const number = (key, label, hint, fallback, min, max, extra = {}) => row(key, label, hint,
      () => h(NumberInput, { value: Number(settings[key] ?? fallback), min, max, label, onCommit: save(key) }), extra);
    const select = (value, options, onChange, label) => h(Form.Control, {
      as: "select", className: "input-control sg-settings-field", value, "aria-label": label, onChange: (event) => onChange(event.target.value),
    }, options.map((option) => (Array.isArray(option[1])
      ? option[1].length > 0 && h("optgroup", { key: option[0], label: option[0] }, option[1].map(([value, name]) => h("option", { key: value, value }, name)))
      : h("option", { key: option[0], value: option[0] }, option[1]))));

    const TagSelect = component("TagSelect");
    const GalleryIDSelect = component("GalleryIDSelect");
    const feedSlots = Array.from({ length: EXTRA_FEEDS }, (_, index) => chosenFeeds(settings)[index] ?? "");
    const feedChoices = (index) => [
      ["", "None"],
      ...(forYou || feedSlots[index] === "foryou" ? [["foryou", "For you"]] : []),
      ["My searches (all types)", (settings.savedSearches || []).map((search) => [`search:${search.id}`, search.name])],
      ["Stash filters (markers or images)", (savedFilters || []).map((saved) => [`filter:${saved.id}`, saved.name])],
    ];
    const pickFeed = (index, value) => onSave({ feeds: [...new Set(feedSlots.map((slot, slotIndex) => (slotIndex === index ? value : slot)).filter(Boolean))] });

    return [
      ["ML", [
        ["ML", [
          sw("mlEnabled", "ML features", "For you, visual search, More like this and suggestions. Turn off to switch them all off.", true, {
            heading: h(React.Fragment, null, "ML features ", h("span", { className: "sg-requires" }, "(requires ",
              h(Link, { to: STASHNET_PATH, onClick: (event) => event.stopPropagation() }, "StashNet"), ")")),
          }),
          row("forYouMix", "For you mix", "What each page of For you is made of. Your taste: posts like the ones you watch and like. New to you: also your taste, but never watched. Surprise: anything from your library, so it learns what else you like.",
            () => h(ForYouMix, { settings, onSave }), { sub: true, off: mlOff }),
          sw("aiTagSuggestions", "Suggest tags and studio while playing", "Once per post, shows tags from similar posts under the real tags, and the studio a watermark names next to the studio; click one to add it.", false, { sub: true, off: mlOff }),
          sw("aiAutoStudio", "Set the studio automatically", "When a post has no studio and its watermark names one, set it without asking.", false, { sub: true, off: mlOff || !on("aiTagSuggestions") }),
          row("suggestionsOnly", "Add only from suggestions", "Hides the search when you add tags or performers; pick from the ML suggestions instead.",
            () => h(Form.Check, { id: "sg-setting-suggestionsOnly", type: "switch", checked: on("aiHideTagSearch") && on("aiHidePerformerSearch"),
              onChange: (event) => onSave({ aiHideTagSearch: event.target.checked, aiHidePerformerSearch: event.target.checked }) }),
            { sub: true, off: mlOff || !(on("aiTagSuggestions") || on("aiPerformerSuggestions")) }),
          chips("searchShows", "Search shows", "Turn one off to search by what is in the picture instead.",
            [["aiHideSearchBarTags", "Tags", false, true], ["aiHideSearchBarPerformers", "Performers", false, true], ["aiHideSearchBarStudios", "Studios", false, true], ["aiHideSearchBarSaved", "Saved filters", false, true]],
            { sub: true, off: mlOff }),
        ]],
        ["Performers", [
          sw("showPerformerPlaceholderText", "Placeholder text", "Shows \"Who's this?\" or \"Add performer\" next to the empty circle after the performers.", true),
          row("performerSuggestions", "Suggest performers", "When I ask: when you add a performer. Automatically: also pauses and asks when someone new is recognised.",
            () => select(!on("aiPerformerSuggestions") ? "off" : on("aiAutoSuggestions") ? "auto" : "ask", [["off", "Off"], ["ask", "When I ask"], ["auto", "Automatically"]],
              (value) => onSave({ aiPerformerSuggestions: value !== "off", aiAutoSuggestions: value === "auto" }), "Suggest performers"), { off: mlOff }),
          number("aiAutoThreshold", "Match confidence (%)", "How sure a face match must be to be suggested, in the pop-up and when you ask: 25–95, default 40. Try 40–60; lower finds more but is wrong more often.", 40, 25, 95,
            { sub: true, off: mlOff || !on("aiPerformerSuggestions") }),
        ]],
      ], withStashNetLinks(`StashNet ${forYou ? "is installed" : "isn't installed"}.`)],
      ["Content", [
        ["Content", [
          sw("includeMarkersInFeed", "Markers", "Scene marker clips.", true),
          sw("playMarkersToEnd", "Play to scene end", "Keep playing after the marker until the scene ends.", false, { sub: true, when: on("includeMarkersInFeed", true) }),
          sw("includeShortForm", "Shorts", "Short videos, played in full.", true),
          row("shortFormFolder", "Short video folder", "If you set a folder or pick tags, shorts must match the folder or at least one selected tag.",
            () => h(TextSetting, { value: settings.shortFormFolder || "", placeholder: "/media/shorts", onCommit: (text) => onSave({ shortFormFolder: text.trim() }) }),
            { sub: true, when: on("includeShortForm", true) }),
          row("shortFormTags", "Short video tags", "", () => TagSelect && h(TagSelect, {
            isMulti: true, values: settings.shortFormTags || [], noSelectionString: "None", className: "sg-settings-picker",
            onSelect: (items) => onSave({ shortFormTags: items.map(({ id, name }) => ({ id, name })) }),
          }), { sub: true, when: on("includeShortForm", true) }),
          sw("includeImagesInFeed", "Images", "Images, GIFs and image videos.", true),
          row("enabledFileTypes", "File types", "Comma-separated, e.g. jpg, png, gif, mp4, m4v, webm. Blank or “all” shows every image and is fastest on big libraries.",
            () => h(TextSetting, { value: formatFileTypes(settings.enabledFileTypes), placeholder: "jpg, png, gif, mp4", onCommit: (text) => onSave({ enabledFileTypes: parseFileTypes(text) }) }),
            { sub: true, when: on("includeImagesInFeed", true) }),
          row("galleryIds", "Images from", "Galleries only leaves out images that aren't in a Stash gallery; pick galleries to narrow it down.", () => h("div", { className: "sg-settings-stack" },
            select(on("imagesInGalleryOnly") ? "galleries" : "anywhere", [["anywhere", "Anywhere"], ["galleries", "Galleries only"]], (value) => onSave({ imagesInGalleryOnly: value === "galleries" }), "Images from"),
            on("imagesInGalleryOnly") && GalleryIDSelect && h(GalleryIDSelect, {
              isMulti: true, ids: (settings.galleryIds || []).map(String), noSelectionString: "Any gallery", className: "sg-settings-picker",
              onSelect: (items) => onSave({ galleryIds: items.map((item) => String(item.id)) }),
            })), { sub: true, when: on("includeImagesInFeed", true) }),
          sw("includeRandomInFeed", "Random", "Long scenes from a random spot. Tag filters and search do not apply."),
          sw("randomIncludeScenesWithMarkers", "Marked scenes too", "Also pick scenes that have markers.", false, { sub: true, when: on("includeRandomInFeed") }),
          number("randomSnippetDuration", "Clip length (seconds)", "How long each random clip plays.", SNIPPET, 1, 600, { sub: true, when: on("includeRandomInFeed") }),
          sw("includeScenePreviews", "Scene previews", "Hover-preview clips from long scenes."),
          number("shortFormMaxDuration", "Short video cutoff (seconds)", "Shorter videos count as Shorts; longer ones go to Random and Scene previews.", DEFAULT_SHORT_MAX, 1, 600),
        ]],
      ]],
      ["Playback", [
        ["Video", [
          row("videoQuality", "Video quality", "HD plays full scenes from Stash; preview clips load fastest.", () => select(hd ? String(Number(settings.maxResolution) || 0) : "preview",
            [["preview", "Preview clips"], ["0", "HD"], ["2160", "HD up to 4K"], ["1080", "HD up to 1080p"], ["720", "HD up to 720p"], ["480", "HD up to 480p"]],
            (value) => { onHd(value !== "preview"); if (value !== "preview") onSave({ maxResolution: Number(value) }); }, "Video quality")),
          sw("startWithSound", "Start with sound", "Posts play with sound when the page opens. If the browser blocks sound before you've clicked the page, they start muted.", false),
          sw("trackWatchHistory", "Watch history", "Update play count and resume time in Stash.", true),
        ]],
      ]],
      ["Filters & search", [
        ["Start", [
          row("feeds", "Feeds", "Up to two feeds, shown as tabs before Everything, which is always there. For you shows while ML is on. My searches mix every type you have on; a Stash filter uses any Stash criteria and its own order, for markers or images only.",
            () => h("div", { className: "sg-settings-stack" }, feedSlots.map((value, index) => h(React.Fragment, { key: index },
              select(value, feedChoices(index), (next) => pickFeed(index, next), `Feed ${index + 1}`))))),
        ]],
        ["Show", [
          sw("unratedOnly", "Unrated only", "Only content without a rating. Markers use their scene’s rating."),
          row("excludedTagNames", "Excluded tags", "Hide posts with any of these tags.", () => h(TextSetting, {
            value: (Array.isArray(settings.excludedTagNames) ? settings.excludedTagNames : ["VR"]).join(", "), placeholder: "VR, POV",
            onCommit: (text) => onSave({ excludedTagNames: text.split(",").map((name) => name.trim()).filter(Boolean) }),
          })),
        ]],
        ["Search", [
          sw("searchMarkersByName", "Marker title search", "Find markers by title; marker posts show their title."),
          chips("alsoMatch", "Also match", "Scene tags also show on marker posts; performer tags also show on posts.",
            [["showSceneTags", "Scene / image tags", false], ["showPerformerTags", "Performer tags", false]]),
        ]],
      ]],
      ["Display", [
        ["Page", [
          row("fullScreenStart", "Open", "Full screen hides Stash's menu around the feed. Switch any time with the button or the , key.",
            () => select(fullScreenMode(settings), [["full", "Full screen"], ["normal", "With Stash's menu"], ["remember", "As I left it"]], save("fullScreenStart"), "Open")),
        ]],
        ["Posts", [
          chips("showOnPosts", "Show on posts", "Title is the scene or image title above the performers. Bookmark adds the scene to your “Stashgifs bookmark” tag in Stash.",
            [["showSceneTitle", "Title", false], ["showBookmarkButton", "Bookmark", false], ["showOCountButton", "O-count", true], ["showViewCountBadge", "View count", true], ["showRatingButton", "Rating", true]]),
          chips("performerExtras", "Performer extras", "Age is the age at production (marked *) when the date is known. Rating rings fill around the photo by the performer's rating.",
            [["showProductionAge", "Age", false], ["showStudioChips", "Studio", true], ["showPerformerEmbellishment", "Rating rings", false]]),
          chips("showPerformers", "Show performers", "Other covers trans, intersex and non-binary. Performers without a gender set are always shown.",
            [["showMalePerformers", "Male", true], ["showFemalePerformers", "Female", true], ["showOtherGenderPerformers", "Other", true]]),
        ]],
      ], h(ThemeNote)],
      ["Shortcuts", SHORTCUTS.map(([group, keys]) => [group, keys.map(([display, label]) => row(`key-${label}`, label, "", () => h("kbd", { className: "sg-kbd" }, display)))])],
    ];
  }

  function SettingsRow({ item, settings, onSave }) {
    const Setting = component("Setting");
    const BooleanSetting = component("BooleanSetting");
    const className = [item.sub && "sg-settings-sub", item.sub === 2 && "sg-settings-sub2", item.off && "sg-settings-off"].filter(Boolean).join(" ");
    const checked = ((settings[item.key] ?? item.fallback) === true) !== Boolean(item.inverted);
    const flip = (value) => onSave({ [item.key]: value !== Boolean(item.inverted) });
    if (item.kind === "switch" && BooleanSetting && !item.off) {
      return h(BooleanSetting, {
        id: `sg-setting-${item.key}`, className, heading: item.heading ?? item.label, subHeading: item.hint || undefined, checked, onChange: flip,
      });
    }
    if (item.kind === "chips") {
      return h(React.Fragment, null,
        h(SettingsRow, { item: { ...item, kind: "row", render: () => null }, settings, onSave }),
        item.items.map(([key, label, fallback, inverted = false]) => h(SettingsRow, {
          key, settings, onSave, item: { key, label, kind: "switch", fallback, inverted, sub: item.sub ? 2 : true, off: item.off },
        })));
    }
    const input = item.kind === "switch"
        ? h(Form.Check, { id: `sg-setting-${item.key}`, type: "switch", checked, onChange: (event) => flip(event.target.checked) })
        : item.render();
    const control = h("fieldset", { className: "sg-settings-control", disabled: item.off }, input);
    return Setting
      ? h(Setting, { id: `sg-row-${item.key}`, className, heading: item.heading ?? item.label, subHeading: item.hint || undefined }, control)
      : h("div", { className: `setting ${className}` }, h("div", null, h("h3", null, item.heading ?? item.label), item.hint && h("div", { className: "sub-heading" }, item.hint)), h("div", null, control));
  }

  const matches = (item, query) => `${item.label} ${item.hint || ""} ${(item.items || []).map(([, label]) => label).join(" ")}`.toLowerCase().includes(query);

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
      hideSearch: settings.aiHidePerformerSearch === true,
      text: Boolean(caps.text),
      genders: shownGenders(settings),
    };
  }

  const usePlugins = api.GQL?.usePluginsQuery ?? (() => ({}));

  function SettingsDialog(props) {
    const { settings, onSave, onClose, section, onTour, tour } = props;
    const version = usePlugins().data?.plugins?.find((plugin) => plugin.id === "stashgifs")?.version;
    const sections = settingsSections(props);
    const [current, setCurrent] = useState(() => (sections.some(([name]) => name === lastSection) ? lastSection : sections[0][0]));
    const [search, setSearch] = useState("");
    const query = search.trim().toLowerCase();
    const open = (name) => { lastSection = name; setCurrent(name); setSearch(""); };
    useEffect(() => { if (section) open(section); }, [section]);
    const visible = (item) => item.when !== false && (!query || matches(item, query));
    const shown = (query ? sections : sections.filter(([name]) => name === current))
      .map(([name, groups, note]) => [name, groups.map(([title, items]) => [title, items.filter(visible)]).filter(([, items]) => items.length > 0), note])
      .filter(([, groups]) => groups.length > 0);
    return h(Modal, { show: true, onHide: onClose, size: "xl", scrollable: true, enforceFocus: !section, restoreFocusOptions: { preventScroll: true }, className: "sg-settings" },
      h(Modal.Header, { closeButton: true },
        h(Modal.Title, null, "StashGifs settings"),
        h(Form.Control, {
          type: "search", className: "sg-settings-search", placeholder: "Search settings", value: search, "aria-label": "Search settings",
          onChange: (event) => setSearch(event.target.value),
        })),
      h(Modal.Body, null,
        h("div", { className: "sg-settings-layout" },
          h(Nav, { variant: "pills", className: "flex-column sg-settings-nav" }, sections.map(([name]) => h(Nav.Item, { key: name },
            h(Nav.Link, { "data-section": name, active: !query && name === current, onClick: () => open(name) }, name)))),
          h("div", { className: "sg-settings-content" },
            shown.length === 0 && h("p", { className: "sg-settings-empty" }, `No settings match “${search.trim()}”`),
            shown.map(([name, groups, note]) => h(React.Fragment, { key: name },
              query && h("h4", { className: "sg-settings-section" }, name),
              !query && note && h("div", { className: "sg-settings-note" }, note),
              groups.map(([title, items]) => h("div", { key: title, className: "setting-section" },
                h("h1", null, title),
                name === "Shortcuts"
                  ? h("dl", { className: "sg-shortcuts" }, items.map((item) => h(React.Fragment, { key: item.key }, h("dt", null, item.render()), h("dd", null, item.label))))
                  : h(Card, null, items.map((item) => h(SettingsRow, { key: item.key, item, settings, onSave })))))))))),
      h(Modal.Footer, null,
        tour && h("div", { className: "sg-tour sg-tour-card sg-tour-dock sg-glass" }, tour),
        h("span", { className: "sg-settings-hint" }, version && h("span", { className: "sg-version" }, `StashGifs ${version} · `), "Shared with the full app and saved in Stash."),
        h(Button, { variant: "link", onClick: onTour }, "Take the tour"),
        h("a", { className: "btn btn-link", href: "https://discourse.stashapp.cc/t/stashgifs-social-media-style-browsing-experience", target: "_blank", rel: "noreferrer" }, "Discourse"),
        h("a", { className: "btn btn-link", href: "https://github.com/evolite/stashgifs", target: "_blank", rel: "noreferrer" }, "GitHub"),
        h(Button, { variant: "primary", onClick: onClose }, "Done")));
  }

  function StashGifsPage() {
    const loadable = api.loadableComponents;
    const loadingComponents = api.hooks.useLoadComponents(NEEDED.map((name) => loadable[name]).filter(Boolean));
    const client = useApolloClient();
    const stashNet = useStashNet(client);
    const [settings, saveSettings, settingsLoaded] = useAppSettings(client);
    const feedSettings = useFeedSettings(settings);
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
    const [special, setSpecial] = useState(back?.special ?? null);
    const searchInput = useRef(null);
    const [tags, setTags] = useState(back?.tags ?? []);
    const [performers, setPerformers] = useState(back?.performers ?? []);
    const [studios, setStudios] = useState(back?.studios ?? []);
    const [markerName, setMarkerName] = useState(back?.markerName ?? null);
    const [naming, setNaming] = useState(false);
    const [seed, setSeed] = useState(() => back?.seed ?? newSeed());
    const [hd, setHd] = useState(() => localStorage.getItem(HD_KEY) !== "false");
    const [autoScroll, setAutoScroll] = useState(() => back?.autoScroll ?? settings.reelAutoScroll === true);
    useEffect(() => { if (settingsLoaded && !back) setAutoScroll(settings.reelAutoScroll === true); }, [settingsLoaded]);
    useEffect(() => {
      kept.page = { chosen, special, tags, performers, studios, markerName, seed, autoScroll, at: Date.now() };
    }, [chosen, special, tags, performers, studios, markerName, seed, autoScroll]);
    useEffect(() => () => {
      const left = Date.now();
      if (kept.page) Object.assign(kept.page, { at: left, entry: location.key });
      if (kept.feed) kept.feed.at = left;
    }, []);
    const autoScrollSetting = useMemo(() => (autoScroll ? autoScrollOf(feedSettings) : null), [autoScroll, feedSettings]);
    const startMode = fullScreenMode(settings);
    const rememberFull = useCallback((next) => { if (startMode === "remember") saveSettings({ fullScreenLast: next }); }, [startMode, saveSettings]);
    const [full, toggleFull] = useFullScreen(settingsLoaded ? (startMode === "remember" ? settings.fullScreenLast !== false : startMode === "full") : null, rememberFull);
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
    const mlOn = settings.mlEnabled !== false;
    const caps = useMemo(() => (stashNet && !mlOn ? { ...stashNet, forYou: false, similar: false, search: false, identify: false, text: false, studio: false } : stashNet), [stashNet, mlOn]);
    const faces = useMemo(() => facesOf(settings, caps), [settings, caps]);
    const tour = useMemo(() => tourSteps({ stashNet: Boolean(stashNet?.forYou), ml: Boolean(caps?.forYou), similar: Boolean(caps?.similar), faces: Boolean(faces) }), [stashNet, caps, faces]);
    const tourSection = tourStep === null ? null : tour[tourStep]?.section ?? null;
    const showSettings = settingsOpen || Boolean(tourSection);
    const moveTour = useCallback((next) => {
      if (next === null) {
        finishTour();
        setSettingsOpen(false);
      }
      setTourStep(next);
    }, []);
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
    const tabs = useMemo(() => (caps === undefined || savedFilters === undefined ? [] : feedTabs(feedSettings, caps.forYou, savedFilters)), [caps, feedSettings, savedFilters]);
    const tabKey = chosen ?? tabs[0]?.key ?? null;
    useEffect(() => {
      if (!mlOn && (special?.kind === "similar" || special?.kind === "find")) setSpecial(null);
    }, [mlOn, special]);
    const explore = Math.min(50, Math.max(0, settings.forYouExplore ?? 20)) / 100;
    const feed = useMemo(() => {
      if (caps === undefined) return null;
      if (special?.kind === "similar") return { key: `similar:${special.post.key}`, ml: true, item: special.post.similar };
      if (special?.kind === "find") return { key: `find:${special.text}`, ml: true, text: special.text };
      if (special?.kind === "filter") return { key: special.key, ml: false, savedFilter: special.savedFilter };
      const tab = tabs.find((candidate) => candidate.key === tabKey) ?? tabs[0];
      if (!tab) return null;
      if (tab.key === "foryou") return { key: "foryou", ml: true, explore };
      return { key: tab.key, ml: false, search: tab.search, savedFilter: tab.savedFilter };
    }, [caps, special, tabKey, explore, tabs]);

    const openFeed = (key) => {
      if (key === tabKey && !special) {
        setSeed(newSeed());
        return;
      }
      setSpecial(null);
      if (key === "foryou") {
        setTags([]);
        setPerformers([]);
        setStudios([]);
        setMarkerName(null);
      }
      setChosen(key);
    };
    const mlBefore = useRef(null);
    useEffect(() => {
      if (!settingsLoaded) return;
      const turnedOn = mlBefore.current === false && mlOn;
      mlBefore.current = mlOn;
      if (!turnedOn) return;
      const feeds = chosenFeeds(settings);
      if (!feeds.includes("foryou") && feeds.length < EXTRA_FEEDS) saveSettings({ feeds: [...feeds, "foryou"] });
      setSpecial(null);
      setTags([]);
      setPerformers([]);
      setStudios([]);
      setMarkerName(null);
      setChosen("foryou");
    }, [mlOn, settingsLoaded]);
    useEffect(() => {
      if (!settingsLoaded || savedFilters === undefined || stashNet === undefined) return;
      if ((Array.isArray(settings.feeds) && settings.feeds.length > 0) || settings.defaultFilter) return;
      const picks = [...(stashNet.forYou && mlOn ? ["foryou"] : []), ...pickRandom(savedFilters, EXTRA_FEEDS).map((saved) => `filter:${saved.id}`)].slice(0, EXTRA_FEEDS);
      if (picks.length > 0) saveSettings({ feeds: picks });
    }, [settingsLoaded, savedFilters, stashNet]);
    const showSimilar = useCallback((post) => setSpecial({ kind: "similar", post }), []);
    const beforeFilter = useRef(null);
    const toEverything = () => {
      if (beforeFilter.current === null) beforeFilter.current = special ? "" : tabKey;
      setSpecial(null);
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
      if (tabKey === "all" && !special) setChosen(back || tabs[0]?.key || "all");
    }, [filtering]);
    const [barHidden, setBarHidden] = useState(false);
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
      const setter = kind === "tags" ? setTags : kind === "performers" ? setPerformers : setStudios;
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
      else if (option.kind === "favorites") toggleFavorites();
      else if (option.kind === "marker") filterBy.current("marker", { name: option.key });
      else filterBy.current(`${option.kind}s`, option.item);
    };
    const searchHides = {
      tags: settings.aiHideSearchBarTags, performers: settings.aiHideSearchBarPerformers,
      studios: settings.aiHideSearchBarStudios, saved: settings.aiHideSearchBarSaved,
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
    };
    const chips = [
      ...tags.map((item) => ({ item, kind: "tag", remove: () => setTags((list) => list.filter((entry) => entry.id !== item.id)) })),
      ...performers.map((item) => ({ item, kind: "performer", remove: () => setPerformers((list) => list.filter((entry) => entry.id !== item.id)) })),
      ...studios.map((item) => ({ item, kind: "studio", remove: () => setStudios((list) => list.filter((entry) => entry.id !== item.id)) })),
      ...(markerName ? [{ item: { id: markerName, name: markerName }, kind: "marker", remove: () => setMarkerName(null) }] : []),
    ];

    const LoadingIndicator = component("LoadingIndicator");
    const ready = !loadingComponents && feed !== null;
    const packages = usePluginPackages(true);
    const barReady = ready && settingsLoaded && !(packages.loading && !packages.data);
    const tabButton = ({ key, name }) => h("button", {
      key, type: "button", role: "tab", className: "sg-tab", "aria-selected": String(!special && feed?.key === key), onClick: () => openFeed(key),
    }, name);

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
    useEffect(() => {
      if (!isLiteDevice()) return undefined;
      document.documentElement.classList.add("sg-lite");
      return () => document.documentElement.classList.remove("sg-lite");
    }, []);
    return h("div", { className: `sg-reel${full ? " sg-reel--full" : ""}`, ref: root },
      h("div", { className: `sg-reel-bar${barHidden && !showSettings && tourStep === null ? " sg-bar-hidden" : ""}` },
        barReady && h("div", { className: "sg-panel sg-panel-in" },
        h("div", { className: "sg-panel-row" },
        h("div", { className: "sg-tabs", role: "tablist" },
          tabs.map(tabButton),
          special && h("button", { type: "button", role: "tab", className: "sg-tab sg-tab-similar", "aria-selected": "true" },
            special.kind === "filter" ? special.name : h("span", { className: "sg-ml-text" }, special.kind === "find" ? special.text : "More like this"))),
        h(SearchBox, { inputRef: searchInput, visual: Boolean(caps?.search), saved: savedOptions, hides: searchHides, selected, markerTitles: settings.searchMarkersByName === true, onPick: pickSearch }),
        h("div", { className: "sg-panel-actions" },
            h(Button, {
              variant: "secondary", className: "sg-icon-button", active: full, onClick: toggleFull,
              title: full ? "Show Stash around the feed (,)" : "Full screen (,)", "aria-pressed": String(full),
            }, h(Icon, { icon: full ? Solid.faCompress : Solid.faExpand })),
            h(Button, {
              variant: "secondary", className: "sg-icon-button", active: autoScroll, onClick: toggleAuto,
              title: autoScroll ? "Auto-scroll on (A)" : "Auto-scroll off (A)", "aria-pressed": String(autoScroll),
            }, h(Icon, { icon: Solid.faAnglesDown })),
            h(Button, {
              variant: "secondary", className: "sg-icon-button sg-settings-button", active: showSettings, title: "Settings",
              onClick: () => setSettingsOpen(true),
            }, h(Icon, { icon: Solid.faGear || Solid.faCog })),
            h(WhatsNew),
            h(UpdateHint, { data: packages.data }))),
        chips.length > 0 && h("div", { className: "sg-chips" },
          chips.map(({ item, kind, remove }) => h(Badge, { key: `${kind}:${item.id}`, variant: "secondary", className: "tag-item sg-pill sg-chip" },
            kind === "marker" && h(Icon, { icon: Solid.faPlay }), item.name,
            h("button", { type: "button", className: "sg-chip-remove", onClick: remove, "aria-label": `Remove ${item.name}` },
              h(Icon, { icon: Solid.faXmark })))),
          naming
            ? h("input", {
              type: "text", className: "form-control sg-pill sg-save-name", placeholder: "Name this search", autoFocus: true, "aria-label": "Name this search",
              onKeyDown: (event) => {
                if (event.key === "Enter") saveSearch(event.currentTarget.value);
                else if (event.key === "Escape") setNaming(false);
                else return;
                event.preventDefault();
              },
              onBlur: () => setNaming(false),
            })
            : h("button", { type: "button", className: "badge badge-secondary sg-pill sg-chip sg-save-search", onClick: () => setNaming(true), title: "Save this search" },
              h(Icon, { icon: Solid.faBookmark }), "Save")))),
      ready ? h(MemoFeed, {
        feed, tags, performers, studios, markerName, seed, hd, settings: feedSettings, display, excluded,
        autoScroll: autoScrollSetting,
        canSimilar: Boolean(caps?.similar), canRead: Boolean(caps?.studio || caps?.text), onSimilar: showSimilar, onFilter, held: showSettings || interacting, faces,
      })
        : h("div", { className: "sg-reel-note" }, LoadingIndicator ? h(LoadingIndicator) : null),
      barReady && tourStep !== null && h(Tour, { steps: tour, index: tourStep, onIndex: moveTour }),
      showSettings && h(SettingsDialog, {
        settings, onSave: saveSettings, hd, section: tourSection,
        tour: tourSection && h(TourCard, { steps: tour, index: tourStep, onIndex: moveTour }),
        onClose: () => (tourSection ? moveTour(null) : setSettingsOpen(false)),
        onTour: () => { setSettingsOpen(false); setTourStep(1); }, onHd: changeHd, forYou: Boolean(stashNet?.forYou), savedFilters: savedFilters || [],
      }));
  }

  const useFindSavedFilters = api.utils?.StashService?.useFindSavedFilters ?? (() => ({ data: { findSavedFilters: [] } }));
  function useSavedFilters() {
    const { data, loading } = useFindSavedFilters();
    return useMemo(() => (loading && !data ? undefined
      : (data?.findSavedFilters || []).filter((filter) => filter.mode === "SCENE_MARKERS" || filter.mode === "IMAGES")), [data, loading]);
  }

  const useStashConfiguration = api.utils?.StashService?.useConfiguration ?? (() => ({}));
  const useStandaloneApp = () => useStashConfiguration().data?.configuration?.plugins?.stashgifs?.standaloneApp === true;

  function StashGifsRoute() {
    return h(StashGifsPage);
  }

  const NAV_BUTTON = "minimal p-4 p-xl-2 d-flex d-xl-inline-block flex-column justify-content-between align-items-center btn btn-primary";

  function GifsNavItem() {
    const standalone = useStandaloneApp();
    const label = [h(Icon, { key: "icon", icon: Solid.faHeart, className: "nav-menu-icon d-block d-xl-inline mb-2 mb-xl-0" }), h("span", { key: "label" }, "GIFs")];
    return h(Nav.Link, { as: "div", eventKey: PATH, className: "col-4 col-sm-3 col-md-2 col-lg-auto" },
      standalone
        ? h("a", { href: appUrl(), target: "_blank", rel: "noopener", className: NAV_BUTTON }, label)
        : h(Link, { to: PATH, className: NAV_BUTTON }, label));
  }

  api.register.route(PATH, StashGifsRoute);

  api.patch.before("MainNavBar.MenuItems", function (props) {
    return [{ ...props, children: h(React.Fragment, null, props.children, h(GifsNavItem, { key: "stashgifs-page" })) }];
  });
