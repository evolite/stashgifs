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
    ["Post", [["F", "Favorite"], ["B", "Bookmark"], "o", "rating", ["R `", "Clear the rating"], ["E", "Edit tags and performers"], ["S", "More like this"]]],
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
    return h("div", { className: "sg-callout" }, h(Icon, { icon: Solid.faBrain, className: "sg-callout-icon" }),
      h("div", null,
        h("div", null, withStashNetLinks("StashGifs uses machine learning to see who and what is in your videos. It runs on your own machine: nothing leaves your network.")),
        h("div", null, "Settings that use it are marked ", h(MlBadge), " in each tab."),
        h("p", { className: "sg-callout-status" }, withStashNetLinks(netStatus(net)), " ",
          h(StashNetLink, { className: "sg-callout-action" }, stashNetMissing(net) ? "Get StashNet →" : "Open StashNet →"))));
  }

  function settingsSections({ settings, onSave, hd, onHd, lite, onLite, stashNet, rating, prefs, version, update, onTour, onClose }) {
    const on = (key, fallback) => (settings[key] ?? fallback) === true;
    const save = (key) => (value) => onSave({ [key]: value });
    const sw = (key, label, hint, fallback = false, extra = {}) => ({ key, label, hint, kind: "switch", fallback, ...extra });
    const row = (key, label, hint, render, extra = {}) => ({ key, label, hint, kind: "row", render, ...extra });
    const chips = (key, label, hint, items, extra = {}) => ({ key, label, hint, kind: "chips", items, ...extra });
    const linkButton = (href, text) => h("a", { className: "btn btn-secondary", href, target: "_blank", rel: "noopener noreferrer" }, text);
    const keptApart = () => h(React.Fragment, null, "Your tags need to be kept apart for this: tags about the whole scene on scenes, tags about the person on performers. ",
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

    const TagSelect = component("TagSelect");
    const GalleryIDSelect = component("GalleryIDSelect");

    return [
      ["General", [
        ["Page", [
          row("fullScreenStart", "Open", "Switch any time with the , key.",
            () => select(fullScreenMode(settings), [["full", "Full screen"], ["normal", "With Stash's menu"], ["remember", "As I left it"]], save("fullScreenStart"), "Open")),
          row("fullScreenPhone", "Open on phones", "Phones have little room for Stash's menu.",
            () => select(settings.fullScreenPhone ?? "full", [["full", "Full screen"], ["same", "Same as above"]], save("fullScreenPhone"), "Open on phones")),
          row("liteMode", "Lite mode", "Fewer effects for slow devices. Saved in this browser.",
            () => select(lite, [["auto", "Automatic"], ["on", "On"], ["off", "Off"]], onLite, "Lite mode")),
        ]],
        ["Stash", [
          sw("trackWatchHistory", "Watch history", "Saves plays, play time and resume points to Stash.", true, { infoTitle: "What counts", info: [
            "Play counts after 3 s, or Stash's minimum play %",
            "Markers: play time only, no play",
            "Paused or loading time: not counted",
            "Images: not counted, Stash has no plays for them",
            "Off when Stash's Track activity is off",
          ] }),
        ]],
      ], h(MlNote, { net: stashNet })],
      ["Content", [
        ["Types", [
          sw("includeMarkersInFeed", "Markers", "", true),
          sw("playMarkersToEnd", "Play to scene end", "", false, { sub: true, when: on("includeMarkersInFeed", true) }),
          sw("includeShortForm", "Shorts", "", true),
          row("shortFormFolder", "Shorts folder", "Shorts must be in this folder or have one of the Shorts tags.",
            () => h(TextSetting, { value: settings.shortFormFolder || "", placeholder: "/media/shorts", onCommit: (text) => onSave({ shortFormFolder: text.trim() }) }),
            { sub: true, when: on("includeShortForm", true) }),
          row("shortFormTags", "Shorts tags", "", () => TagSelect && h(TagSelect, {
            isMulti: true, values: settings.shortFormTags || [], noSelectionString: "None", className: "sg-settings-picker",
            onSelect: (items) => onSave({ shortFormTags: items.map(({ id, name }) => ({ id, name })) }),
          }), { sub: true, when: on("includeShortForm", true) }),
          number("shortFormMaxDuration", "Short video cutoff (seconds)", "Longer videos go to Random and Scene previews.", DEFAULT_SHORT_MAX, 1, 600),
          sw("includeImagesInFeed", "Images", "", true),
          row("enabledFileTypes", "File types", "Comma-separated. Blank shows every type and is fastest.",
            () => h(TextSetting, { value: formatFileTypes(settings.enabledFileTypes), placeholder: "jpg, png, gif, mp4", onCommit: (text) => onSave({ enabledFileTypes: parseFileTypes(text) }) }),
            { sub: true, when: on("includeImagesInFeed", true) }),
          row("galleryIds", "Images from", "", () => h("div", { className: "sg-settings-stack" },
            select(on("imagesInGalleryOnly") ? "galleries" : "anywhere", [["anywhere", "Anywhere"], ["galleries", "Galleries only"]], (value) => onSave({ imagesInGalleryOnly: value === "galleries" }), "Images from"),
            on("imagesInGalleryOnly") && GalleryIDSelect && h(GalleryIDSelect, {
              isMulti: true, ids: (settings.galleryIds || []).map(String), noSelectionString: "Any gallery", className: "sg-settings-picker",
              onSelect: (items) => onSave({ galleryIds: items.map((item) => String(item.id)) }),
            })), { sub: true, when: on("includeImagesInFeed", true) }),
          sw("includeRandomInFeed", "Random clips", "Tag filters and search don't apply."),
          sw("randomIncludeScenesWithMarkers", "Marked scenes too", "", false, { sub: true, when: on("includeRandomInFeed") }),
          number("randomSnippetDuration", "Clip length (seconds)", "", SNIPPET, 1, 600, { sub: true, when: on("includeRandomInFeed") }),
          sw("includeScenePreviews", "Scene previews", ""),
        ]],
        ["For you", [
          row("forYouMix", "For you mix", "For you learns what you like from what you watch, heart and rate. This sets what its pages are made of: posts like the ones you like, ones you haven't seen in a while, and surprises so it learns more.",
            () => h(ForYouMix, { settings, onSave }), ml("search")),
        ]],
      ]],
      ["Playback", [
        ["Video", [
          row("videoQuality", "Video quality", "", () => select(hd ? String(Number(settings.maxResolution) || 0) : "preview",
            [["preview", "Preview clips"], ["0", "Original"], ["2160", "HD up to 4K"], ["1080", "HD up to 1080p"], ["720", "HD up to 720p"], ["480", "HD up to 480p"]],
            (value) => { onHd(value !== "preview"); if (value !== "preview") onSave({ maxResolution: Number(value) }); }, "Video quality")),
          row("startSound", "Sound at start", "Browsers may start muted until you click the page.",
            () => select(soundMode(settings), [["muted", "Muted"], ["sound", "With sound"], ["remember", "As I left it"]], save("startSound"), "Sound at start")),
        ]],
      ]],
      ["Filters & search", [
        ["Show", [
          sw("unratedOnly", "Unrated only", "Markers use their scene’s rating."),
          row("excludedTagNames", "Excluded tags", "", () => h(TextSetting, {
            value: (Array.isArray(settings.excludedTagNames) ? settings.excludedTagNames : ["VR"]).join(", "), placeholder: "VR, POV",
            onCommit: (text) => onSave({ excludedTagNames: text.split(",").map((name) => name.trim()).filter(Boolean) }),
          })),
        ]],
        ["Search", [
          sw("searchMarkersByName", "Marker title search", ""),
          sw("searchPictureOnly", "Search only by what's in the picture", "Skips looking up tags, performers, studios and saved filters: what you type, like \"red dress\", finds posts that look like it.", false, ml("search")),
        ]],
      ]],
      ["Display", [
        ["Posts", [
          chips("showOnPosts", "Show on posts", "Heart is always shown: it's how you like posts.",
            [["heart", "Heart", true, false, true], ["showSceneTitle", "Title", false], ["showEditButton", "Edit button", false], ["showStudioChips", "Studio", false], ["showBookmarkButton", "Bookmark", false], ["showOCountButton", "O-count", false], ["showMarkerButton", "Make a marker", false], ["showViewCountBadge", "View count", false], ["showRatingButton", "Rating", true], ["showOpenButton", "Open in Stash", true]]),
          chips("performerExtras", "Performer extras", "Age is at the time of the scene (marked *).",
            [["showProductionAge", "Age", false], ["showPerformerEmbellishment", "Rating rings", false], ["showPerformerPlaceholderText", "\"Add performer\" text", true]]),
          chips("showPerformers", "Show performers", "Performers without a gender always show.",
            [["showMalePerformers", "Male", true], ["showFemalePerformers", "Female", true], ["showOtherGenderPerformers", "Other", true]]),
        ]],
        ["Suggestions", [
          row("performerSuggestions", "Suggest performers", "Recognises faces and asks “Who's this?”. When I ask: click the empty circle after the performers. Automatically: it also looks by itself while a post plays.",
            () => select(!on("aiPerformerSuggestions") ? "off" : on("aiAutoSuggestions") ? "auto" : "ask", [["off", "Off"], ["ask", "When I ask"], ["auto", "Automatically"]],
              (value) => onSave({ aiPerformerSuggestions: value !== "off", aiAutoSuggestions: value === "auto" }), "Suggest performers"), ml("faces")),
          row("aiCheckPace", "How often it checks", "Once looks when a post starts. Relaxed looks again less and less often for 30 seconds. Aggressive looks every 2 seconds for a minute.",
            () => select(["once", "relaxed", "aggressive"].includes(settings.aiCheckPace) ? settings.aiCheckPace : "relaxed", [["once", "Once"], ["relaxed", "Relaxed"], ["aggressive", "Aggressive"]],
              (value) => onSave({ aiCheckPace: value }), "How often it checks"), ml("faces", { sub: true, off: !on("aiPerformerSuggestions") || !on("aiAutoSuggestions") })),
          number("aiAutoThreshold", "Match confidence (%)", "Lower finds more but is wrong more often.", 40, 25, 95,
            ml("faces", { sub: true, off: !on("aiPerformerSuggestions") })),
          sw("aiTagSuggestions", "Suggest tags and studios while playing", "Tags that fit what's on screen type out after the post's tags, and a studio a watermark names shows next to the studio. Click one to add it.", false, ml("search")),
          sw("aiAutoStudio", "Set the studio automatically", "From a watermark only. Replaces host studios like RedGifs.", false, ml(null, { sub: true, off: !on("aiTagSuggestions") })),
          row("suggestionsOnly", "Add only from suggestions", "Hides the + after tags, so you add by clicking a suggestion. The editor (E) still has search.",
            () => h(Form.Check, { id: "sg-setting-suggestionsOnly", type: "switch", checked: on("aiHideTagSearch") && on("aiHidePerformerSearch"),
              onChange: (event) => onSave({ aiHideTagSearch: event.target.checked, aiHidePerformerSearch: event.target.checked }) }),
            ml("any", { off: !(on("aiTagSuggestions") || on("aiPerformerSuggestions")) })),
        ]],
      ], h(ThemeNote)],
      ["Advanced", [
        ["Tags", [
          chips("excludeAlso", "Excluded tags also checks", "Hides a marker when its scene has an excluded tag, and any post when one of its performers has one, not only posts tagged with it themselves.",
            [["excludeSceneTags", "The marker's scene tags", true], ["excludePerformerTags", "Performer tags", false]],
            { warn: keptApart() }),
          chips("showMoreTags", "Also show tags from", "A marker also shows its scene's tags, and every post also shows its performers' tags, after its own. Each tag shows once, and nothing changes in your Stash.",
            [["showSceneTags", "The marker's scene", false], ["showPerformerTags", "Performers", false]],
            { warn: keptApart() }),
        ]],
      ]],
      ["Shortcuts", SHORTCUTS.map(([group, keys]) => [group, keys.flatMap((key) => ({ rating: ratingKeys(rating), o: [["O", prefs.sfw ? "Like" : "Add to o-count"]] }[key] ?? [key])).map(([display, label]) => row(`key-${label}`, label, "", () => h("kbd", { className: "sg-kbd" }, display)))])],
      ["About", [
        ["StashGifs", [
          row("aboutVersion", version ? `StashGifs ${version}` : "StashGifs", update ? `StashGifs ${update} is out.` : "What changed in this version.",
            () => (update
              ? h(Link, { className: "btn btn-primary", to: STASH_PLUGINS_PATH, onClick: onClose }, "Update")
              : linkButton(version ? releaseUrl(version) : RELEASES_URL, "What's new"))),
          row("aboutTour", "Tour", "A quick walk through the page and its buttons.", () => h(Button, { variant: "secondary", onClick: onTour }, "Take the tour")),
          row("aboutStashNet", "StashNet", "Finds who and what is in your videos, for search and suggestions.",
            () => h(StashNetLink, { className: "btn btn-secondary", onClick: onClose }, "Open")),
        ]],
        ["Help", [
          row("aboutDiscourse", "Discourse", "Questions, ideas and news on Stash's forum.", () => linkButton(DISCOURSE_URL, "Open")),
          row("aboutIssue", "Report an issue", "Something broken or odd? Tell us on GitHub.", () => linkButton(NEW_ISSUE_URL, "Report")),
        ]],
      ]],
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
    const toggle = () => (searching ? setOwn((value) => !value) : list.setOpenId(open ? null : id));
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
    const title = item.heading ?? item.label;
    return item.ml ? h(React.Fragment, null, title, " ", h(MlBadge)) : title;
  }

  function SettingsRow({ item, settings, onSave, searching }) {
    const Setting = component("Setting");
    const hint = rowHint(item);
    const heading = rowHeading(item);
    const className = [item.sub && "sg-settings-sub", item.sub === 2 && "sg-settings-sub2", item.off && "sg-settings-off"].filter(Boolean).join(" ");
    const checked = item.locked || ((settings[item.key] ?? item.fallback) === true) !== Boolean(item.inverted);
    const flip = (value) => onSave({ [item.key]: value !== Boolean(item.inverted) });
    const control = () => h("fieldset", { className: "sg-settings-control", disabled: item.off || item.locked, onClick: (event) => event.stopPropagation() }, item.kind === "switch"
      ? h(Form.Check, { id: `sg-setting-${item.key}`, type: "switch", checked, onChange: (event) => flip(event.target.checked) })
      : item.render());
    const children = item.kind === "chips"
      ? item.items.map(([key, label, fallback, inverted = false, locked = false]) => ({ key, label, kind: "switch", fallback, inverted, locked, sub: item.sub ? 2 : true, off: item.off }))
      : item.children;
    if (children?.length) {
      const rows = h(GroupList, null, children.map((child) => h(SettingsRow, { key: child.key, item: child, settings, onSave, searching })));
      const top = item.kind === "chips" ? null : control();
      return Setting && Collapse
        ? h(SettingsGroup, { key: searching ? "open" : "shut", id: `sg-row-${item.key}`, className, heading, label: item.label, hint, top, open: searching }, rows)
        : h(React.Fragment, null, h(SettingsRow, { item: { ...item, kind: "row", children: null, render: () => top }, settings, onSave }), rows);
    }
    return Setting
      ? h(Setting, { id: `sg-row-${item.key}`, className, heading, subHeading: hint || undefined }, controlSlot(control()))
      : h("div", { className: `setting ${className}` }, h("div", null, h("h3", null, heading), hint && h("div", { className: "sub-heading" }, hint)), h("div", null, controlSlot(control())));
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
      pace: settings.aiCheckPace,
      threshold: Math.min(95, Math.max(25, Number.isFinite(threshold) && threshold > 0 ? threshold : 40)) / 100,
      text: Boolean(caps.text),
      genders: shownGenders(settings),
    };
  }

  const usePlugins = api.GQL?.usePluginsQuery ?? (() => ({}));

  function SettingsDialog(props) {
    const { settings, onSave, onClose, section, onSection, onTour, update } = props;
    const version = usePlugins().data?.plugins?.find((plugin) => plugin.id === "stashgifs")?.version;
    const rating = useRatingSystem();
    const sections = settingsSections({ ...props, rating, prefs: useStashPrefs(), version });
    const [current, setCurrent] = useState(() => (sections.some(([name]) => name === lastSection) ? lastSection : sections[0][0]));
    const [search, setSearch] = useState("");
    const query = search.trim().toLowerCase();
    const show = (name) => { lastSection = name; setCurrent(name); setSearch(""); };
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
    const shown = (query ? sections : sections.filter(([name]) => name === current))
      .map(([name, groups, note]) => [name, groups.map(([title, items]) => [title, nest(items).filter(visible).map((item) => ({ ...item, children: shownChildren(item) }))])
        .filter(([, items]) => items.length > 0), note])
      .filter(([, groups]) => groups.length > 0);
    return h(Modal, { show: true, onHide: onClose, size: "xl", scrollable: true, enforceFocus: !section, restoreFocusOptions: { preventScroll: true }, className: section ? "sg-settings sg-settings-touring" : "sg-settings" },
      h(Modal.Header, { closeButton: true },
        h(Form.Control, {
          type: "search", className: "sg-settings-search", placeholder: "Search settings", value: search, "aria-label": "Search settings",
          onChange: (event) => setSearch(event.target.value),
        }),
        h("a", { className: "sg-settings-report", href: NEW_ISSUE_URL, target: "_blank", rel: "noopener noreferrer" }, h(Icon, { icon: Solid.faBug }), " Report an issue")),
      h(Modal.Body, null,
        h("div", { className: "sg-settings-layout" },
          h(Nav, { variant: "pills", className: "flex-column sg-settings-nav" }, sections.map(([name]) => h(Nav.Item, { key: name },
            h(Nav.Link, { "data-section": name, active: !query && name === current, onClick: () => open(name) }, name)))),
          h("div", { className: !query && current === "Shortcuts" ? "sg-settings-content sg-settings-shortcuts" : "sg-settings-content" }, h(GroupList, { key: current },
            shown.length === 0 && h("p", { className: "sg-settings-empty" }, `No settings match “${search.trim()}”`),
            shown.map(([name, groups, note]) => h(React.Fragment, { key: name },
              query && h("h4", { className: "sg-settings-section" }, name),
              !query && note && h("div", { className: "sg-settings-note" }, note),
              groups.map(([title, items]) => h("div", { key: title, className: "setting-section" },
                h("h1", null, title),
                name === "Shortcuts"
                  ? h("dl", { className: "sg-shortcuts" }, items.map((item) => h(React.Fragment, { key: item.key }, h("dt", null, item.render()), h("dd", null, item.label))))
                  : h(Card, null, items.map((item) => h(SettingsRow, { key: item.key, item, settings, onSave, searching: Boolean(query) }))))))))))));
  }
