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
    ["Post", [["F", "Favorite"], ["B", "Bookmark"], ["O", "Add to o-count"], ["1-5", "Rate in stars (decimal ratings: 1-9, 0 = 10)"], ["R + rating", "Rate the Stash way (R 7 5 = 7.5)"], ["R `", "Clear the rating"], ["E", "Edit tags and performers"], ["S", "More like this"]]],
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

  function settingsSections({ settings, onSave, hd, onHd, lite, onLite, forYou, savedFilters }) {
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
    const FILTER_KINDS = { SCENE_MARKERS: "markers", SCENES: "scenes", IMAGES: "images" };
    const feedChoices = (index) => [
      ["", "None"],
      ["favorites", "Favorites"],
      ["My searches (all types)", (settings.savedSearches || []).map((search) => [`search:${search.id}`, search.name])],
      ["Stash filters (one type each)", (savedFilters || []).map((saved) => [`filter:${saved.id}`, `${saved.name} (${FILTER_KINDS[saved.mode]})`])],
    ];
    const pickFeed = (index, value) => {
      const feeds = [...new Set(feedSlots.map((slot, slotIndex) => (slotIndex === index ? value : slot)).filter(Boolean))];
      onSave({ feeds: feeds.length > 0 ? feeds : ["all"] });
    };

    return [
      ["Content", [
        ["Types", [
          sw("includeMarkersInFeed", "Markers", "Scene marker clips.", true),
          sw("playMarkersToEnd", "Play to scene end", "Keep playing after the marker until the scene ends.", false, { sub: true, when: on("includeMarkersInFeed", true) }),
          sw("includeShortForm", "Shorts", "Short videos, played in full.", true),
          row("shortFormFolder", "Shorts folder", "If you set a folder or pick tags, shorts must match the folder or at least one selected tag.",
            () => h(TextSetting, { value: settings.shortFormFolder || "", placeholder: "/media/shorts", onCommit: (text) => onSave({ shortFormFolder: text.trim() }) }),
            { sub: true, when: on("includeShortForm", true) }),
          row("shortFormTags", "Shorts tags", "Shorts must have at least one of these tags (or be in the Shorts folder).", () => TagSelect && h(TagSelect, {
            isMulti: true, values: settings.shortFormTags || [], noSelectionString: "None", className: "sg-settings-picker",
            onSelect: (items) => onSave({ shortFormTags: items.map(({ id, name }) => ({ id, name })) }),
          }), { sub: true, when: on("includeShortForm", true) }),
          number("shortFormMaxDuration", "Short video cutoff (seconds)", "Shorter videos count as Shorts; longer ones go to Random and Scene previews.", DEFAULT_SHORT_MAX, 1, 600),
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
          sw("includeRandomInFeed", "Random clips", "Long scenes from a random spot. Tag filters and search do not apply."),
          sw("randomIncludeScenesWithMarkers", "Marked scenes too", "Also pick scenes that have markers.", false, { sub: true, when: on("includeRandomInFeed") }),
          number("randomSnippetDuration", "Clip length (seconds)", "How long each random clip plays.", SNIPPET, 1, 600, { sub: true, when: on("includeRandomInFeed") }),
          sw("includeScenePreviews", "Scene previews", "Hover-preview clips from long scenes."),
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
          row("feeds", "Feeds", "Up to two feeds of your own, shown as tabs between For you (while ML is on) and Everything, which are always there. Pick None for both to have just those. My searches mix every type you have on; a Stash filter uses any Stash criteria and its own order, for its own type: markers, scenes (as clips) or images.",
            () => h("div", { className: "sg-settings-stack" }, feedSlots.map((value, index) => h(React.Fragment, { key: index },
              select(value, feedChoices(index), (next) => pickFeed(index, next), `Feed ${index + 1}`))),
              (settings.savedSearches || []).length + (savedFilters || []).length === 0 && h("p", { className: "sg-settings-empty" },
                "Nothing to pick yet: add tags or performers in the search box and click Save, or save a marker, scene or image filter in Stash."))),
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
          chips("alsoMatch", "Also match", "Scene tags also show on marker posts; performer tags also show on posts. Excluded tags checks them too.",
            [["showSceneTags", "Scene / image tags", false], ["showPerformerTags", "Performer tags", false]]),
        ]],
      ]],
      ["Display", [
        ["Page", [
          row("fullScreenStart", "Open", "Full screen hides Stash's menu around the feed. Switch any time with the button or the , key.",
            () => select(fullScreenMode(settings), [["full", "Full screen"], ["normal", "With Stash's menu"], ["remember", "As I left it"]], save("fullScreenStart"), "Open")),
          row("liteMode", "Lite mode", "Turns off blur and animations so the page runs smoothly on slow devices. Automatic turns it on for slow devices and when your system asks for less motion. Saved in this browser.",
            () => select(lite, [["auto", "Automatic"], ["on", "On"], ["off", "Off"]], onLite, "Lite mode")),
        ]],
        ["Posts", [
          chips("showOnPosts", "Show on posts", "Title is the scene or image title above the performers. Edit is a pen that opens the editor for tags and performers, like E. Bookmark adds the scene to your “Stashgifs bookmark” tag in Stash.",
            [["showSceneTitle", "Title", false], ["showEditButton", "Edit button", true], ["showStudioChips", "Studio", true], ["showBookmarkButton", "Bookmark", false], ["showOCountButton", "O-count", true], ["showViewCountBadge", "View count", true], ["showRatingButton", "Rating", true]]),
          chips("performerExtras", "Performer extras", "Age is the age at production (marked *) when the date is known. Rating rings fill around the photo by the performer's rating. \"Add performer\" shows next to the empty circle after the performers; with ML performer suggestions on, \"Who's this?\" always shows there.",
            [["showProductionAge", "Age", false], ["showPerformerEmbellishment", "Rating rings", false], ["showPerformerPlaceholderText", "\"Add performer\" text", true]]),
          chips("showPerformers", "Show performers", "Other covers trans, intersex and non-binary. Performers without a gender set are always shown. ML performer suggestions don't suggest performers who aren't shown.",
            [["showMalePerformers", "Male", true], ["showFemalePerformers", "Female", true], ["showOtherGenderPerformers", "Other", true]]),
        ]],
      ], h(ThemeNote)],
      ["ML", [
        ["Features", [
          sw("mlEnabled", "ML features", "For you, visual search, More like this and suggestions. Turn off to switch them all off.", true, {
            heading: h(React.Fragment, null, "ML features ", h("span", { className: "sg-requires" }, "(requires ",
              h(Link, { to: STASHNET_PATH, onClick: (event) => event.stopPropagation() }, "StashNet"), ")")),
          }),
          row("forYouMix", "For you mix", "What each page of For you is made of. Your taste: posts like the ones you watch and like. Not seen lately: also your taste, but never watched or not in a while. Surprise: anything from your library, so it learns what else you like.",
            () => h(ForYouMix, { settings, onSave }), { sub: true, off: mlOff }),
        ]],
        ["Performers", [
          row("performerSuggestions", "Suggest performers", "When I ask: when you click the circle after the performers. Automatically: also looks by itself while a post plays, types guesses next to the circle while it looks, and pauses and asks when someone new is recognised.",
            () => select(!on("aiPerformerSuggestions") ? "off" : on("aiAutoSuggestions") ? "auto" : "ask", [["off", "Off"], ["ask", "When I ask"], ["auto", "Automatically"]],
              (value) => onSave({ aiPerformerSuggestions: value !== "off", aiAutoSuggestions: value === "auto" }), "Suggest performers"), { off: mlOff }),
          row("aiCheckPace", "How often it checks", "Once: one look when a post starts. Relaxed: looks again after 2, 4 and 8 seconds, then stops. Aggressive: every 2 seconds for a minute. It types guesses only just before a look.",
            () => select(["once", "relaxed", "aggressive"].includes(settings.aiCheckPace) ? settings.aiCheckPace : "relaxed", [["once", "Once"], ["relaxed", "Relaxed"], ["aggressive", "Aggressive"]],
              (value) => onSave({ aiCheckPace: value }), "How often it checks"), { sub: true, off: mlOff || !on("aiPerformerSuggestions") || !on("aiAutoSuggestions") }),
          number("aiAutoThreshold", "Match confidence (%)", "How sure a face match must be to be suggested, in the pop-up and when you ask: 25–95, default 40. Try 40–60; lower finds more but is wrong more often.", 40, 25, 95,
            { sub: true, off: mlOff || !on("aiPerformerSuggestions") }),
        ]],
        ["Tags and studios", [
          sw("aiTagSuggestions", "Suggest tags and studios while playing", "Once per post, shows tags from similar posts under the real tags, and the studio a watermark names next to the studio; click one to add it.", false, { off: mlOff }),
          sw("aiAutoStudio", "Set the studio automatically", "When a post has no studio, or only its host's (like RedGifs), and its watermark names a studio in Stash, set it without asking.", false, { sub: true, off: mlOff || !on("aiTagSuggestions") }),
        ]],
        ["Adding", [
          row("suggestionsOnly", "Add only from suggestions", "Hides the + after the tags, so you add from the ML suggestions. The editor (E) still has search.",
            () => h(Form.Check, { id: "sg-setting-suggestionsOnly", type: "switch", checked: on("aiHideTagSearch") && on("aiHidePerformerSearch"),
              onChange: (event) => onSave({ aiHideTagSearch: event.target.checked, aiHidePerformerSearch: event.target.checked }) }),
            { off: mlOff || !(on("aiTagSuggestions") || on("aiPerformerSuggestions")) }),
        ]],
        ["Search box", [
          chips("searchShows", "Search shows", "Turn one off to search by what is in the picture instead.",
            [["aiHideSearchBarTags", "Tags", false, true], ["aiHideSearchBarPerformers", "Performers", false, true], ["aiHideSearchBarStudios", "Studios", false, true], ["aiHideSearchBarSaved", "Saved filters", false, true]],
            { off: mlOff }),
        ]],
      ], withStashNetLinks(`StashNet ${forYou ? "is installed" : "isn't installed"}.`)],
      ["Shortcuts", SHORTCUTS.map(([group, keys]) => [group, keys.map(([display, label]) => row(`key-${label}`, label, "", () => h("kbd", { className: "sg-kbd" }, display)))])],
    ];
  }

  function SettingsGroup({ id, className, heading, label, hint, top, open: startOpen, children }) {
    const Setting = component("Setting");
    const Icon = component("Icon");
    const [open, setOpen] = useState(startOpen);
    const toggle = () => setOpen((value) => !value);
    return h("div", { className: "sg-settings-group" },
      h(Setting, { id, className: `${className} sg-settings-group-head${top ? "" : " sg-settings-group-bare"}`, heading, subHeading: hint || undefined, onClick: (event) => { if (!event.target.closest("a, button")) toggle(); } },
        top,
        h(Button, { variant: "link", className: "sg-settings-chevron", "aria-expanded": open, "aria-label": open ? `Hide ${label}` : `Show ${label}`, onClick: toggle },
          Icon && h(Icon, { icon: open ? Solid.faChevronUp : Solid.faChevronDown }))),
      h(Collapse, { in: open }, h("div", null, children)));
  }

  function SettingsRow({ item, settings, onSave, searching }) {
    const Setting = component("Setting");
    const BooleanSetting = component("BooleanSetting");
    const className = [item.sub && "sg-settings-sub", item.sub === 2 && "sg-settings-sub2", item.off && "sg-settings-off"].filter(Boolean).join(" ");
    const checked = ((settings[item.key] ?? item.fallback) === true) !== Boolean(item.inverted);
    const flip = (value) => onSave({ [item.key]: value !== Boolean(item.inverted) });
    const control = () => h("fieldset", { className: "sg-settings-control", disabled: item.off, onClick: (event) => event.stopPropagation() }, item.kind === "switch"
      ? h(Form.Check, { id: `sg-setting-${item.key}`, type: "switch", checked, onChange: (event) => flip(event.target.checked) })
      : item.render());
    const children = item.kind === "chips"
      ? item.items.map(([key, label, fallback, inverted = false]) => ({ key, label, kind: "switch", fallback, inverted, sub: item.sub ? 2 : true, off: item.off }))
      : item.children;
    if (children?.length) {
      const rows = children.map((child) => h(SettingsRow, { key: child.key, item: child, settings, onSave, searching }));
      const top = item.kind === "chips" ? null : control();
      return Setting && Collapse
        ? h(SettingsGroup, { key: searching ? "open" : "shut", id: `sg-row-${item.key}`, className, heading: item.heading ?? item.label, label: item.label, hint: item.hint, top, open: searching }, rows)
        : h(React.Fragment, null, h(SettingsRow, { item: { ...item, kind: "row", children: null, render: () => top }, settings, onSave }), rows);
    }
    if (item.kind === "switch" && BooleanSetting && !item.off) {
      return h(BooleanSetting, {
        id: `sg-setting-${item.key}`, className, heading: item.heading ?? item.label, subHeading: item.hint || undefined, checked, onChange: flip,
      });
    }
    return Setting
      ? h(Setting, { id: `sg-row-${item.key}`, className, heading: item.heading ?? item.label, subHeading: item.hint || undefined }, control())
      : h("div", { className: `setting ${className}` }, h("div", null, h("h3", null, item.heading ?? item.label), item.hint && h("div", { className: "sub-heading" }, item.hint)), h("div", null, control()));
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
    const sections = settingsSections(props);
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
        })),
      h(Modal.Body, null,
        h("div", { className: "sg-settings-layout" },
          h(Nav, { variant: "pills", className: "flex-column sg-settings-nav" }, sections.map(([name]) => h(Nav.Item, { key: name },
            h(Nav.Link, { "data-section": name, active: !query && name === current, onClick: () => open(name) }, name)))),
          h("div", { className: !query && current === "Shortcuts" ? "sg-settings-content sg-settings-shortcuts" : "sg-settings-content" },
            shown.length === 0 && h("p", { className: "sg-settings-empty" }, `No settings match “${search.trim()}”`),
            shown.map(([name, groups, note]) => h(React.Fragment, { key: name },
              query && h("h4", { className: "sg-settings-section" }, name),
              !query && note && h("div", { className: "sg-settings-note" }, note),
              groups.map(([title, items]) => h("div", { key: title, className: "setting-section" },
                h("h1", null, title),
                name === "Shortcuts"
                  ? h("dl", { className: "sg-shortcuts" }, items.map((item) => h(React.Fragment, { key: item.key }, h("dt", null, item.render()), h("dd", null, item.label))))
                  : h(Card, null, items.map((item) => h(SettingsRow, { key: item.key, item, settings, onSave, searching: Boolean(query) })))))))))),
      h(Modal.Footer, null,
        h("span", { className: "sg-settings-hint" }, version && h("span", { className: "sg-version" }, `StashGifs ${version} (`,
            h("a", { href: `${RELEASES_URL}/tag/v${version}`, target: "_blank", rel: "noopener noreferrer" }, "what's new"), ") · "),
          update && h(React.Fragment, null, h(Link, { className: "sg-update", to: "/settings?tab=plugins", onClick: onClose }, `StashGifs ${update} is available`), " · "),
          "Saved in Stash."),
        h(Button, { variant: "link", onClick: onTour }, "Take the tour"),
        h("a", { className: "btn btn-link", href: DISCOURSE_URL, target: "_blank", rel: "noreferrer" }, "Discourse"),
        h("a", { className: "btn btn-link", href: "https://github.com/evolite/stashgifs/issues/new", target: "_blank", rel: "noreferrer" }, "Report an issue"),
        h(Button, { variant: "primary", onClick: onClose }, "Done")));
  }
