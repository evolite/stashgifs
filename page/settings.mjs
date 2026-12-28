  const formatFileTypes = (types) => {
    const list = Array.isArray(types) ? types : DEFAULT_FILE_TYPES;
    return list.includes("*") ? "all" : list.map((ext) => ext.replace(/^\./, "")).join(", ");
  };
  const parseFileTypes = (text) => {
    const tokens = text.split(",").map((ext) => ext.trim().replace(/^\*(?=\.)/, "")).filter(Boolean);
    if (tokens.length === 0 || tokens.some((ext) => ext === "*" || ext.toLowerCase() === "all")) return ["*"];
    return tokens.map((ext) => (ext.startsWith(".") ? ext : `.${ext}`));
  };

  const SHORTCUTS = "Shortcuts";
  const STASHNET = "StashNet";
  const SHORTCUT_KEYS = [
    ["Move", [["↓ / J", "Next post"], ["↑", "Previous post"], ["P N / P P", "Next / previous post"]]],
    ["Play", [["Space / Enter", "Play / pause"], ["M", "Mute / unmute"], ["← / →", "Seek 10 seconds"], ["Shift + ← / →", "Seek 5 seconds"], ["Ctrl + ← / →", "Seek 1 minute"]]],
    ["Post", [["F", "Favorite"], ["B", "Bookmark"], ["V", "Organized"], "o", "rating", ["R `", "Clear the rating"], ["E", "Edit tags and performers"]]],
    ["Page", [["A", "Auto-scroll"], ["H", "HD"], [",", "Full screen"], ["Esc", "Leave full screen"], ["/", "Search"]]],
  ];

  const ratingKeys = ({ decimal, wholeStars }) => {
    if (decimal) return [["1-9, 0", "Rate 1 to 10 (0 = 10)"], ["R + two digits", "Rate the Stash way (R 7 5 = 7.5)"]];
    return [["1-5", wholeStars ? "Rate 1 to 5 stars" : "Rate 1 to 5 whole stars"], ["R + 1-5", "Rate the Stash way (R 0 clears)"]];
  };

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

  function RangeSetting({ value, min, max, step, suggested: [low, high], label, onCommit, onDraft, unit = "%", zero = null }) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);
    const commit = () => { if (draft !== value) onCommit(draft); };
    const at = (number) => (number - min) / (max - min);
    return h("div", { className: "sg-range" },
      h("div", { className: "sg-range-track" },
        h(Form.Control, {
          type: "range", min, max, step, value: draft, "aria-label": label,
          onChange: (event) => { setDraft(Number(event.target.value)); onDraft?.(Number(event.target.value)); }, onPointerUp: commit, onKeyUp: commit, onBlur: commit,
        }),
        h("span", { className: "sg-range-suggested", style: { "--from": at(low), "--to": at(high) }, title: `Suggested: ${low}–${high}${unit}` }, h("span", null, "Suggested"))),
      h("output", { className: "sg-range-value" }, draft === 0 && zero ? zero : `${draft}${unit}`));
  }

  const MIX_PRESETS = [["familiar", "Familiar", 10, 10], ["balanced", "Balanced", 20, 20], ["explore", "Explore", 30, 30]];
  const mixShare = (settings, key) => Math.min(50, Math.max(0, Number(settings[key] ?? 20) || 0));

  function ForYouMix({ settings, onSave }) {
    const fresh = mixShare(settings, "forYouNew");
    const surprise = mixShare(settings, "forYouExplore");
    const parts = [["taste", "Your taste", 100 - fresh - surprise], ["new", "Not seen lately", fresh], ["surprise", "Surprise", surprise]];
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
        [["forYouNew", "Not seen lately (%)", fresh], ["forYouExplore", "Surprise (%)", surprise]].map(([key, label, value]) => h("label", { key },
          h("span", null, label), h(NumberInput, { value, min: 0, max: 50, label, onCommit: (next) => onSave({ [key]: next }) })))));
  }

  function netStatus(net) {
    if (!net?.fresh) return "Checking StashNet…";
    if (net.problems?.all) return readyProblem(net.problems.all);
    return ["search", "faces"].some((need) => net.problems?.[need]) ? "StashNet is installed. Settings it can't run yet say what's missing." : "StashNet is ready.";
  }

  function MlNote({ net }) {
    const status = netStatus(net);
    const ready = status === "StashNet is ready.";
    return h("div", { className: "sg-callout" }, h(Icon, { icon: Solid.faBrain, className: "sg-callout-icon" }),
      h("div", null, "Machine learning, on your own machine. ", withStashNetLinks(status), " ",
        h(StashNetLink, { className: "sg-callout-action" }, stashNetMissing(net) ? "Get StashNet →" : "Open StashNet →"),
        net?.fresh && net.recheck && !ready && h(Button, { variant: "link", size: "sm", className: "sg-callout-check", onClick: net.recheck },
          h(Icon, { icon: Solid.faRotateRight }), " Check again")));
  }

  function settingsSections({ settings, onSave, hd, onHd, lite, onLite, layout, onLayout, uiScale, onUiScale, stashNet, rating, prefs }) {
    const on = (key, fallback) => (settings[key] ?? fallback) === true;
    const save = (key) => (value) => onSave({ [key]: value });
    const sw = (key, label, hint, fallback = false, extra = {}) => ({ key, label, hint, kind: "switch", fallback, ...extra });
    const suggestMode = () => {
      if (!on("aiPerformerSuggestions")) return "off";
      return on("aiAutoSuggestions") ? "auto" : "ask";
    };
    const row = (key, label, hint, render, extra = {}) => ({ key, label, hint, kind: "row", render, ...extra });
    const chips = (key, label, hint, items, extra = {}) => ({ key, label, hint, kind: "chips", items, ...extra });
    const keptApart = () => h(React.Fragment, null, "Your tags need to be kept apart for this: tags about the whole scene on scenes, the action in a moment on markers and images, and tags about the person on performers. ",
      h("a", { href: "https://github.com/evolite/StashTagCleaner", target: "_blank", rel: "noopener noreferrer" }, "Stash Tag Cleaner"), " can do this for you.");
    const checking = !stashNet?.fresh;
    const gone = checking ? null : stashNet.problems?.all ?? null;
    const mlOff = checking || Boolean(gone);
    const problemFor = (need) => {
      if (checking) return null;
      if (gone) return gone;
      if (!need) return null;
      const problems = stashNet.problems || {};
      if (need !== "any") return problems[need] ?? null;
      return problems.search && problems.faces ? problems.search : null;
    };
    const ml = (need, extra = {}) => {
      const problem = problemFor(need);
      const why = problem ? readyProblem(problem) : null;
      return { ...extra, ml: true, off: Boolean(extra.off) || mlOff || Boolean(problem), why: checking ? "Checking StashNet…" : why };
    };
    const number = (key, label, hint, fallback, min, max, extra = {}) => row(key, label, hint,
      () => h(NumberInput, { value: Number(settings[key] ?? fallback), min, max, label, onCommit: save(key) }), extra);
    const select = (value, options, onChange, label) => h(Form.Control, {
      as: "select", className: "input-control sg-settings-field", value, "aria-label": label, onChange: (event) => onChange(event.target.value),
    }, options.map((option) => (Array.isArray(option[1])
      ? option[1].length > 0 && h("optgroup", { key: option[0], label: option[0] }, option[1].map(([value, name]) => h("option", { key: value, value }, name)))
      : h("option", { key: option[0], value: option[0] }, option[1]))));

    const TAG_USES = [["off", "Off", false, false], ["exclude", "Exclude by", true, false], ["show", "Show", false, true], ["both", "Exclude by and show", true, true]];
    const tagUse = (excludeKey, showKey, label, excludeFallback) => row(excludeKey, label, "",
      () => select(TAG_USES.find(([, , exclude, show]) => exclude === on(excludeKey, excludeFallback) && show === on(showKey))[0], TAG_USES.map(([value, name]) => [value, name]),
        (value) => { const [, , exclude, show] = TAG_USES.find(([key]) => key === value); onSave({ [excludeKey]: exclude, [showKey]: show }); }, label),
      { sub: true });

    const TagSelect = component("TagSelect");
    const GalleryIDSelect = component("GalleryIDSelect");

    return [
      ["General", [
        ["Page", [
          row("fullScreenStart", "Start in", "Switch any time with the , key.",
            () => select(fullScreenMode(settings), [["full", "Full screen"], ["normal", "Inside Stash"], ["remember", "Last used"]], save("fullScreenStart"), "Start in")),
          row("fullScreenPhone", "Start (Mobile)", "Phones have little room for Stash's menu.",
            () => select(settings.fullScreenPhone ?? "full", [["full", "Full screen"], ["same", "Same as desktop"]], save("fullScreenPhone"), "Start (Mobile)")),
          row("layout", "Layout", "Phone: made for touch, with search and controls at the bottom. Saved in this browser.",
            () => select(layout ?? "auto", [["auto", "Auto"], ["phone", "Phone"], ["desktop", "Desktop"]], onLayout, "Layout")),
          row("liteMode", "Lite mode", "Fewer effects for slow devices. Saved in this browser.",
            () => select(lite, [["auto", "Auto"], ["on", "On"], ["off", "Off"]], onLite, "Lite mode")),
        ]],
        ["Playback", [
          row("videoQuality", "Video quality", "", () => select(hd ? String(Number(settings.maxResolution) || 0) : "preview",
            [["preview", "Preview (fastest)"], ["0", "Original"], ["2160", "Up to 4K"], ["1080", "Up to 1080p"], ["720", "Up to 720p"], ["480", "Up to 480p"]],
            (value) => { onHd(value !== "preview"); if (value !== "preview") onSave({ maxResolution: Number(value) }); }, "Video quality")),
          row("startSound", "Sound", "When the page opens. Browsers may keep it muted until you click the page.",
            () => select(soundMode(settings), [["muted", "Muted"], ["sound", "On"], ["remember", "Last used"]], save("startSound"), "Sound")),
          sw("trackWatchHistory", "Watch history", "Saves what you watch to the scene in Stash. Where you stopped isn't saved.", true, { infoTitle: "What gets saved", info: [
            "Times watched: +1 after 3 seconds, or after Stash's minimum play % if you set one",
            "Time watched: only while the video actually plays, not paused or loading",
            "Markers add time watched to their scene, but not a +1",
            "Images: nothing, Stash doesn't keep this for images",
            "Nothing at all when Stash's Track activity setting is off",
          ] }),
        ]],
      ]],
      ["Content", [
        ["Feeds", [
          sw("includeMarkersInFeed", "Markers", "", true),
          sw("playMarkersToEnd", "Play to end of scene", "", false, { sub: true, when: on("includeMarkersInFeed", true) }),
          sw("includeShortForm", "Shorts", "", true),
          row("shortFormFolder", "Folder", "Shorts must be in this folder or have one of these tags.",
            () => h(TextSetting, { value: settings.shortFormFolder || "", placeholder: "/media/shorts", onCommit: (text) => onSave({ shortFormFolder: text.trim() }) }),
            { sub: true, when: on("includeShortForm", true) }),
          row("shortFormTags", "Tags", "", () => TagSelect && h(TagSelect, {
            isMulti: true, values: settings.shortFormTags || [], noSelectionString: "None", className: "sg-settings-picker",
            onSelect: (items) => onSave({ shortFormTags: items.map(({ id, name }) => ({ id, name })) }),
          }), { sub: true, when: on("includeShortForm", true) }),
          number("shortFormMaxDuration", "Max length (seconds)", "Longer videos go to Random clips and Scene previews.", DEFAULT_SHORT_MAX, 1, 600, { sub: true, when: on("includeShortForm", true) }),
          sw("includeImagesInFeed", "Images", "", true),
          row("enabledFileTypes", "File types", "Comma-separated. Blank shows every type and is fastest.",
            () => h(TextSetting, { value: formatFileTypes(settings.enabledFileTypes), placeholder: "jpg, png, gif, mp4", onCommit: (text) => onSave({ enabledFileTypes: parseFileTypes(text) }) }),
            { sub: true, when: on("includeImagesInFeed", true) }),
          row("imagesInGalleryOnly", "Source", "",
            () => select(on("imagesInGalleryOnly") ? "galleries" : "anywhere", [["anywhere", "Anywhere"], ["galleries", "Galleries only"]], (value) => onSave({ imagesInGalleryOnly: value === "galleries" }), "Source"),
            { sub: true, when: on("includeImagesInFeed", true) }),
          row("galleryIds", "Galleries", "Blank allows any gallery.", () => GalleryIDSelect && h(GalleryIDSelect, {
            isMulti: true, ids: (settings.galleryIds || []).map(String), noSelectionString: "Any gallery", className: "sg-settings-picker",
            onSelect: (items) => onSave({ galleryIds: items.map((item) => String(item.id)) }),
          }), { sub: true, when: on("includeImagesInFeed", true) && on("imagesInGalleryOnly") }),
          sw("includeRandomInFeed", "Random clips", "Tag filters and search don't apply."),
          sw("randomIncludeScenesWithMarkers", "Clips from scenes with markers", "Off: those scenes only show through their markers.", false, { sub: true, when: on("includeRandomInFeed") }),
          number("randomSnippetDuration", "Clip length (seconds)", "", SNIPPET, 1, 600, { sub: true, when: on("includeRandomInFeed") }),
          sw("includeScenePreviews", "Scene previews", ""),
        ]],
      ]],
      ["Interface", [
        ["Scrolling", [
          row("scrollSpeed", "Scroll speed", "How posts move for the mouse wheel, trackpad and arrow keys. Touch screens don't change.",
            () => select(scrollSpeedOf(settings), [["default", "Default"], ["fast", "Fast"], ["instant", "Instant"]], save("scrollSpeed"), "Scroll speed")),
        ]],
        ["Size", [
          sw("fillScreen", "Fill screen (phones)", "Crops videos and images to fill a phone held upright.", false),
          sw("autoHideSearchBar", "Hide the search bar while scrolling (phones)", "The bar slides away as you scroll down and comes back when you scroll up, so posts use the whole screen.", false),
          row("uiScale", "UI size", "Sizes the post's buttons, its title, studio and performers, and the search bar. 0% hides them. Saved in this browser.",
            () => h(RangeSetting, { value: uiScale, min: 0, max: 200, step: 10, suggested: [80, 120], label: "UI size", onDraft: applyUiScale, onCommit: onUiScale })),
        ]],
        ["Posts", [
          chips("showOnPosts", "Buttons", "Heart is always shown: it's how you like posts. Drag the buttons to change their order.",
            [["heart", "Heart", true, false, true], ["showBookmarkButton", "Bookmark", false], ["showOCountButton", "O-count", true], ["showMarkerButton", "Make a marker", false], ["showViewCountBadge", "View count", false], ["showRatingButton", "Rating", true], ["showOrganizedButton", "Organized", false], ["showOpenButton", "Open in Stash", true]]),
          chips("showPostInfo", "Info", "",
            [["showSceneTitle", "Title", false], ["showStudioChips", "Studio", false],
              { key: "performers", label: "Performers", hint: "Performers without a gender always show. Age is at the time of the scene (marked *).", kind: "row", render: () => null },
              { key: "performerFaceSize", label: "Photo size", hint: "Off: names only, with a small ? for Who's this?. Phones show photos a quarter smaller.", kind: "row", sub: 2,
                render: () => h(RangeSetting, { value: faceSizeOf(settings), min: 0, max: FACE_SIZE_MAX, step: 8, suggested: [48, 80], label: "Photo size", unit: "px", zero: "Off", onDraft: applyFaceSize, onCommit: save("performerFaceSize") }) },
              ["showMalePerformers", "Male", true, false, false, 2], ["showFemalePerformers", "Female", true, false, false, 2], ["showOtherGenderPerformers", "Other", true, false, false, 2],
              ["showProductionAge", "Age at scene date", true, false, false, 2], ["showVerifiedCheck", "Verified check", true, false, false, 2], ["showPerformerEmbellishment", "Rating rings", false, false, false, 2]]),
        ]],
      ], h(ThemeNote)],
      ["Filters & search", [
        ["Hide", [
          sw("unratedOnly", "Unrated only", "Markers use their scene’s rating."),
          row("excludedTagNames", "Excluded tags", "", () => h(TextSetting, {
            value: (Array.isArray(settings.excludedTagNames) ? settings.excludedTagNames : ["VR"]).join(", "), placeholder: "VR, POV",
            onCommit: (text) => onSave({ excludedTagNames: text.split(",").map((name) => name.trim()).filter(Boolean) }),
          })),
          row("sceneAndPerformerTags", "Scene and performer tags", "Lets a marker use its scene's tags, and every post its performers' tags, as well as its own. Nothing changes in your Stash.",
            () => null, { warn: keptApart() }),
          tagUse("excludeSceneTags", "showSceneTags", "The marker's scene tags", true),
          tagUse("excludePerformerTags", "showPerformerTags", "Performer tags", false),
        ]],
        ["Search", [
          sw("searchMarkersByName", "Search marker titles", ""),
          sw("shuffleSavedFilters", "Shuffle Stash filters", "Plays a Stash filter in random order, whatever sort it was saved with. Off: keeps the filter's own sort.", true),
        ]],
      ]],
      ["StashNet", [
        ["Feeds", [
          row("forYouMix", "For you mix", "What For you's pages are made of. It learns from what you watch, heart and rate.",
            () => h(ForYouMix, { settings, onSave }), ml("search")),
          sw("autoScrollDrift", "Auto-scroll drifts", "Auto-scroll goes on to a post like the last one, until you scroll yourself.", false, ml("search")),
        ]],
        ["Search", [
          sw("searchPictureOnly", "Search by picture only", "What you type, like \"red dress\", finds posts that look like it, not tags or studios. Performers are still found by name.", false, ml("search")),
        ]],
        ["Performers", [
          row("performerSuggestions", "Suggest performers", "Recognises faces. When I ask: click the ? after the performers. Auto: also looks by itself a few seconds in.",
            () => select(suggestMode(), [["off", "Off"], ["ask", "When I ask"], ["auto", "Auto"]],
              (value) => onSave({ aiPerformerSuggestions: value !== "off", aiAutoSuggestions: value === "auto" }), "Suggest performers"), ml("faces")),
          row("aiAutoThreshold", "Match confidence", "Lower finds more but is wrong more often.",
            () => h(RangeSetting, { value: Math.min(95, Math.max(25, Number(settings.aiAutoThreshold) || 40)), min: 25, max: 95, step: 5, suggested: [40, 60], label: "Match confidence", onCommit: save("aiAutoThreshold") }),
            ml("faces", { sub: true, when: on("aiPerformerSuggestions") })),
          sw("aiAutoAddPerformers", "Add performers automatically", "Auto only: adds a face match you're sure of to a post that has no performers yet, and shows Undo. Only performers already in Stash.", false,
            ml("faces", { sub: true, when: on("aiAutoSuggestions") })),
          row("aiAutoAddScore", "Add from confidence", "How sure a match must be to be added without asking.",
            () => h(RangeSetting, { value: autoAddScore(settings), min: 70, max: 99, step: 1, suggested: [90, 95], label: "Add from confidence", onCommit: save("aiAutoAddScore") }),
            ml("faces", { sub: true, when: on("aiAutoAddPerformers") })),
        ]],
        ["Tags and studios", [
          sw("aiTagSuggestions", "Suggest tags", "Tags that fit what's on screen, after the post's tags. Click one to add it.", false, ml("search")),
          sw("aiAutoAddTags", "Add tags automatically", "Adds the tags that fit best to a post you haven't organized, and shows Undo.", false, ml("search", { sub: true, when: on("aiTagSuggestions") })),
          row("aiAutoAddShare", "Add from fit", "How well a tag must fit, by what similar posts have, to be added without asking.",
            () => h(RangeSetting, { value: autoAddShare(settings), min: 50, max: 100, step: 5, suggested: [80, 90], label: "Add from fit", onCommit: save("aiAutoAddShare") }),
            ml("search", { sub: true, when: on("aiAutoAddTags") })),
          sw("aiStudioSuggestions", "Suggest studios", "From watermarks, next to the studio. Click it to set it.", false, ml("text")),
          sw("aiAutoStudio", "Auto-set studio", "Fills in a missing studio, or replaces a host like RedGifs. A real studio is never changed.", false, ml("text", { sub: true, when: on("aiStudioSuggestions") })),
        ]],
      ], h(MlNote, { net: stashNet })],
      [SHORTCUTS, SHORTCUT_KEYS.map(([group, keys]) => [group, keys.flatMap((key) => ({ rating: ratingKeys(rating), o: [["O", prefs.sfw ? "Like" : "Add to o-count"]] }[key] ?? [key])).map(([display, label]) => row(`key-${label}`, label, "", () => h("kbd", { className: "sg-kbd" }, display)))])],
    ];
  }

  const controlSlot = (control, chevron = null) => h("div", { className: "sg-settings-slot" },
    control, h("span", { className: "sg-settings-chevron-col" }, chevron));

  const OpenGroup = React.createContext(null);

  function GroupList({ children }) {
    const [openId, setOpenId] = useState(null);
    const value = useMemo(() => ({ openId, setOpenId }), [openId]);
    return h(OpenGroup.Provider, { value }, children);
  }

  function SettingsGroup({ id, className, heading, label, hint, top, open: searching, children }) {
    const Setting = component("Setting");
    const Icon = component("Icon");
    const list = React.useContext(OpenGroup);
    const box = useRef(null);
    const [own, setOwn] = useState(searching);
    const open = searching ? own : list.openId === id;
    const toggle = () => {
      if (searching) setOwn((value) => !value);
      else list.setOpenId(open ? null : id);
    };
    const keepInView = () => { if (!searching) box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
    return h("div", { className: "sg-settings-group", ref: box },
      h(Setting, { id, className: `${className} sg-settings-group-head`, heading, subHeading: hint || undefined, onClick: (event) => { if (!event.target.closest("a, button")) toggle(); } },
        controlSlot(top, h(Button, { variant: "link", className: "sg-settings-chevron", "aria-expanded": open, "aria-label": open ? `Hide ${label}` : `Show ${label}`, onClick: toggle },
          Icon && h(Icon, { icon: open ? Solid.faChevronUp : Solid.faChevronDown })))),
      h(Collapse, { in: open, onEntered: keepInView }, h("div", null, children)));
  }

  function rowHint(item) {
    const warn = item.warn && h("span", { className: "sg-settings-warn" }, h(Icon, { icon: Solid.faTriangleExclamation }), " ", item.warn);
    const why = item.why && h("span", { className: "sg-settings-why" }, withStashNetLinks(item.why));
    const info = item.info && h("details", { className: "sg-settings-info" },
      h("summary", null, h(Icon, { icon: Solid.faCircleInfo }), " ", item.infoTitle ?? "Details"),
      h("ul", null, item.info.map((line) => h("li", { key: line }, line))));
    return why || warn || info ? h(React.Fragment, null, item.hint, item.hint && " ", why, warn, info) : item.hint;
  }

  function rowHeading(item) {
    const label = item.heading ?? item.label;
    const title = item.handle ? h(React.Fragment, null, item.handle, label) : label;
    return item.ml ? h(React.Fragment, null, title, " ", h(MlBadge)) : title;
  }

  const rowClass = (item) => [item.sub && "sg-settings-sub", item.sub === 2 && "sg-settings-sub2", item.off && "sg-settings-off", item.dragging && "sg-dragging"].filter(Boolean).join(" ");
  const rowChildren = (item) => (item.kind === "chips"
    ? item.items.map((entry) => {
      if (!Array.isArray(entry)) return { sub: item.sub ? 2 : true, off: item.off, ...entry };
      const [key, label, fallback, inverted = false, locked = false, sub = item.sub ? 2 : true] = entry;
      return { key, label, kind: "switch", fallback, inverted, locked, sub, off: item.off };
    })
    : item.children);

  function SettingsGroupRow({ item, children, top, settings, onSave, searching }) {
    const Setting = component("Setting");
    const rows = item.key === "showOnPosts"
      ? h(OrderedRows, { children, settings, onSave, searching })
      : h(GroupList, null, children.map((child) => h(SettingsRow, { key: child.key, item: child, settings, onSave, searching })));
    if (!Setting || !Collapse) return h(React.Fragment, null, h(SettingsRow, { item: { ...item, kind: "row", children: null, render: () => top }, settings, onSave }), rows);
    return h(SettingsGroup, {
      key: searching ? "open" : "shut", id: `sg-row-${item.key}`, className: rowClass(item), heading: rowHeading(item), label: item.label, hint: rowHint(item), top, open: searching,
    }, rows);
  }

  function SettingsRow({ item, settings, onSave, searching }) {
    const Setting = component("Setting");
    const hint = rowHint(item);
    const heading = rowHeading(item);
    const className = rowClass(item);
    const checked = item.locked || ((settings[item.key] ?? item.fallback) === true) !== Boolean(item.inverted);
    const flip = (value) => onSave({ [item.key]: value !== Boolean(item.inverted) });
    const control = () => h("fieldset", { className: "sg-settings-control", disabled: item.off || item.locked, onClick: (event) => event.stopPropagation() }, item.kind === "switch"
      ? h(Form.Check, { id: `sg-setting-${item.key}`, type: "switch", checked, onChange: (event) => flip(event.target.checked) })
      : item.render());
    const children = rowChildren(item);
    if (children?.length) return h(SettingsGroupRow, { item, children, top: item.kind === "chips" ? null : control(), settings, onSave, searching });
    if (Setting) return h(Setting, { id: `sg-row-${item.key}`, className, heading, subHeading: hint || undefined }, controlSlot(control()));
    return h("div", { className: `setting ${className}` }, h("div", null, h("h3", null, heading), hint && h("div", { className: "sub-heading" }, hint)), h("div", null, controlSlot(control())));
  }

  // The post buttons' rows, dragged by their grip (or moved with the arrow keys) into the order the post shows them.
  function OrderedRows({ children, settings, onSave, searching }) {
    const keys = POST_BUTTONS.map(([key]) => key);
    const saved = orderOf(settings.postButtonOrder, keys);
    const [drag, setDragState] = useState(null);
    const dragging = useRef(null);
    const setDrag = (next) => { dragging.current = next; setDragState(next); };
    const order = drag?.order ?? saved;
    const move = (list, key, to) => {
      const rest = list.filter((other) => other !== key);
      rest.splice(Math.max(0, Math.min(rest.length, to)), 0, key);
      return rest;
    };
    const handle = (key, label) => h("button", {
      type: "button", className: "sg-drag-handle", title: "Drag to change the order", "aria-label": `Move ${label} (arrow keys)`,
      onClick: (event) => event.stopPropagation(),
      onPointerDown: (event) => {
        event.preventDefault();
        setDrag({ key, order: saved });
        // Followed on the window: a row moved down is taken out and put back, which would drop a pointer capture.
        const follow = (moved) => {
          const now = dragging.current;
          const over = document.elementFromPoint(moved.clientX, moved.clientY)?.closest("[id^='sg-row-']")?.id.slice("sg-row-".length);
          if (now && over && over !== key && now.order.includes(over)) setDrag({ key, order: move(now.order, key, now.order.indexOf(over)) });
        };
        const stop = (ended) => {
          window.removeEventListener("pointermove", follow);
          window.removeEventListener("pointerup", stop);
          window.removeEventListener("pointercancel", stop);
          const now = dragging.current;
          if (ended.type === "pointerup" && now && now.order.join() !== saved.join()) onSave({ postButtonOrder: now.order });
          setDrag(null);
        };
        window.addEventListener("pointermove", follow);
        window.addEventListener("pointerup", stop);
        window.addEventListener("pointercancel", stop);
      },
      onKeyDown: (event) => {
        const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const to = saved.indexOf(key) + step;
        if (to < 0 || to >= saved.length) return;
        onSave({ postButtonOrder: move(saved, key, to) });
        requestAnimationFrame(() => document.querySelector(`#sg-row-${key} .sg-drag-handle`)?.focus());
      },
    }, h(Icon, { icon: Solid.faGripVertical }));
    const fixed = children.filter((child) => !keys.includes(child.key));
    const buttons = order.map((key) => children.find((child) => child.key === key)).filter(Boolean)
      .map((child) => ({ ...child, handle: handle(child.key, child.label), dragging: drag?.key === child.key }));
    return h(GroupList, null, [...fixed, ...buttons].map((child) => h(SettingsRow, { key: child.key, item: child, settings, onSave, searching })));
  }

  const entryText = (entry) => [entry[1] ?? entry.label, entry.hint || ""].join(" ");
  const matches = (item, query) => [item.label, item.hint || "", ...(item.items || []).map(entryText)].join(" ").toLowerCase().includes(query);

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
      autoAdd: settings.aiAutoSuggestions === true && settings.aiAutoAddPerformers === true ? autoAddScore(settings) / 100 : null,
      text: Boolean(caps.text),
      genders: shownGenders(settings),
    };
  }

  const usePlugins = api.GQL?.usePluginsQuery ?? (() => ({}));

  const ICON_LINK = "btn btn-secondary minimal sg-icon-button";
  const mlFirst = (list, isMl) => [...list.filter(isMl), ...list.filter((entry) => !isMl(entry))];

  function SettingsDialog(props) {
    const { settings, onSave, onClose, section, onSection, onTour, update } = props;
    const version = usePlugins().data?.plugins?.find((plugin) => plugin.id === "stashgifs")?.version;
    const rating = useRatingSystem();
    const sections = settingsSections({ ...props, rating, prefs: useStashPrefs() });
    const [current, setCurrent] = useState(() => (sections.some(([name]) => name === lastSection) ? lastSection : sections[0][0]));
    const [search, setSearch] = useState("");
    const query = search.trim().toLowerCase();
    const show = (name) => {
      if (name !== SHORTCUTS) lastSection = name;
      setCurrent(name);
      setSearch("");
    };
    const open = (name) => { show(name); if (section) onSection(name); };
    useEffect(() => { if (section) show(section); }, [section]);
    const hit = (item) => !query || matches(item, query);
    const shownChildren = (item) => (item.children || []).filter((child) => child.when !== false && (hit(item) || hit(child)));
    const visible = (item) => item.when !== false && (hit(item) || shownChildren(item).length > 0);
    const nest = (items) => items.reduce((out, item) => {
      const parent = out[out.length - 1];
      if (item.sub && parent) parent.children = [...(parent.children || []), item];
      else out.push({ ...item });
      return out;
    }, []);
    const shown = (query ? sections.filter(([name]) => name !== SHORTCUTS || window.matchMedia("(hover: hover) and (pointer: fine)").matches) : sections.filter(([name]) => name === current))
      .map(([name, groups, note]) => [name, mlFirst(groups, ([, items]) => items.some((item) => item.ml))
        .map(([title, items]) => [title, mlFirst(nest(items), (item) => item.ml).filter(visible).map((item) => ({ ...item, children: shownChildren(item) }))])
        .filter(([, items]) => items.length > 0), note])
      .filter(([, groups]) => groups.length > 0);
    return h(Modal, { show: true, onHide: onClose, size: "xl", scrollable: true, enforceFocus: !section, restoreFocusOptions: { preventScroll: true }, className: section ? "sg-settings sg-settings-touring" : "sg-settings" },
      h(Modal.Header, { closeButton: true },
        h(Form.Control, {
          type: "search", className: "sg-settings-search", placeholder: "Search settings", value: search, "aria-label": "Search settings",
          onChange: (event) => setSearch(event.target.value),
        }),
        h("nav", { className: "sg-settings-links" },
          version && h("a", { className: "sg-settings-version", href: releaseUrl(version), target: "_blank", rel: "noopener noreferrer", title: "What's new in this version" }, `v${version}`),
          update && h(Link, { className: `${ICON_LINK} sg-settings-update`, to: STASH_PLUGINS_PATH, onClick: onClose, title: `Update to ${update}`, "aria-label": `Update to ${update}` }, h(Icon, { icon: Solid.faCircleArrowUp })),
          h("a", { className: ICON_LINK, href: NEW_ISSUE_URL, target: "_blank", rel: "noopener noreferrer", title: "Report an issue", "aria-label": "Report an issue" }, h(Icon, { icon: Solid.faBug })),
          h("a", { className: ICON_LINK, href: DISCOURSE_URL, target: "_blank", rel: "noopener noreferrer", title: "Discourse forum", "aria-label": "Discourse forum" }, h(Icon, { icon: Solid.faComments })),
          h(StashNetLink, { className: ICON_LINK, onClick: onClose, title: "StashNet", "aria-label": "StashNet" }, h(Icon, { icon: Solid.faWandMagicSparkles }))),
        h(Button, { variant: "outline-secondary", size: "sm", className: "sg-settings-tour", onClick: onTour }, h(Icon, { icon: Solid.faRoute }), " Take the tour")),
      h(Modal.Body, null,
        h("div", { className: "sg-settings-layout" },
          h(Nav, { variant: "pills", className: "flex-column sg-settings-nav" }, sections.filter(([name]) => name !== SHORTCUTS).map(([name]) => h(Nav.Item, { key: name },
            h(Nav.Link, { "data-section": name, active: !query && name === current, onClick: () => open(name) }, name === STASHNET ? h("span", { className: "sg-ml-text" }, name) : name))),
            h(Nav.Item, { className: "sg-settings-keys" },
              h(Nav.Link, { "data-section": SHORTCUTS, active: !query && current === SHORTCUTS, onClick: () => open(SHORTCUTS) }, h(Icon, { icon: Solid.faKeyboard }), " Shortcuts"))),
          h("div", { className: !query && current === SHORTCUTS ? "sg-settings-content sg-settings-shortcuts" : "sg-settings-content" }, h(GroupList, { key: current },
            shown.length === 0 && h("p", { className: "sg-settings-empty" }, `No settings match “${search.trim()}”.`, h("span", { className: "sg-settings-request" }, "Didn't find what you were looking for? ",
              h("a", { href: NEW_ISSUE_URL, target: "_blank", rel: "noopener noreferrer" }, "Request it"))),
            shown.map(([name, groups, note]) => h(React.Fragment, { key: name },
              query && h("h4", { className: "sg-settings-section" }, name),
              !query && note && h("div", { className: "sg-settings-note" }, note),
              groups.map(([title, items]) => h("div", { key: title, className: name === STASHNET ? "setting-section sg-settings-stashnet" : "setting-section" },
                h("h1", null, title),
                name === SHORTCUTS
                  ? h("dl", { className: "sg-shortcuts" }, items.map((item) => h(React.Fragment, { key: item.key }, h("dt", null, item.render()), h("dd", null, item.label))))
                  : h(Card, null, items.map((item) => h(SettingsRow, { key: item.key, item, settings, onSave, searching: Boolean(query) }))))))))))));
  }
