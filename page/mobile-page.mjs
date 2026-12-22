  const SHEET_CLOSE_PX = 80;

  function MobileSheet({ open, onClose, label, className = "", style, children }) {
    const drag = useRef(null);
    const [pull, setPull] = useState(0);
    useEffect(() => {
      if (!open) return undefined;
      setPull(0);
      const escape = (event) => { if (event.key === "Escape") onClose(); };
      document.addEventListener("keydown", escape);
      return () => document.removeEventListener("keydown", escape);
    }, [open, onClose]);
    if (!open) return null;
    const grip = {
      onPointerDown: (event) => {
        drag.current = event.clientY;
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: (event) => { if (drag.current !== null) setPull(Math.max(0, event.clientY - drag.current)); },
      onPointerUp: () => {
        drag.current = null;
        if (pull > SHEET_CLOSE_PX) onClose();
        else setPull(0);
      },
    };
    const sheet = h("div", { className: "sg-m-layer", style },
      h("button", { type: "button", className: "sg-m-scrim", "aria-label": "Close", onClick: onClose }),
      h("div", { className: `sg-m-sheet sg-glass ${className}`, role: "dialog", "aria-modal": "true", "aria-label": label, style: pull ? { transform: `translateY(${pull}px)` } : undefined },
        h("div", { className: "sg-m-grip", "aria-hidden": "true", ...grip }),
        h("div", { className: "sg-m-sheet-body" }, children)));
    return api.ReactDOM?.createPortal ? api.ReactDOM.createPortal(sheet, document.body) : sheet;
  }

  function FeedItem({ name, on, onClick, onRemove }) {
    const item = h("button", { type: "button", role: "menuitemradio", "aria-checked": String(Boolean(on)), className: `sg-m-feed-item${on ? " sg-on" : ""}`, onClick },
      h("span", { className: "sg-m-feed-item-name" }, name), on && h(Icon, { icon: Solid.faCheck, className: "sg-m-feed-check" }));
    if (!onRemove) return item;
    return h("div", { className: "sg-m-feed-row" }, item,
      h("button", { type: "button", className: "sg-m-icon", "aria-label": `Close ${name}`, onClick: onRemove }, h(Icon, { icon: Solid.faXmark })));
  }

  function FeedSlots({ tabs, feedSettings, savedFilters, pickFeed }) {
    const groups = feedGroups(feedSettings, savedFilters);
    return h("div", { className: "sg-m-slots" }, Array.from({ length: EXTRA_FEEDS }, (_, index) => {
      const tab = tabs.find((candidate) => candidate.slot === index);
      return h(Form.Control, {
        key: index, as: "select", className: "sg-m-slot", value: tab?.key ?? "", "aria-label": `Feed ${index + 1}`,
        onChange: (event) => pickFeed(index, event.target.value),
      },
      h("option", { value: "" }, "None"),
      groups.map(([title, list]) => h("optgroup", { key: title, label: title }, list.map(([key, name]) => h("option", { key, value: key }, name)))));
    }));
  }

  function MobileFeedPicker({ open, onOpen, onClose, tabs, feedKey, specialFeed, feedSettings, savedFilters, openFeed, pickFeed, savedOptions, pickSearch }) {
    const [changing, setChanging] = useState(false);
    useEffect(() => { if (!open) setChanging(false); }, [open]);
    const shown = specialFeed?.open ? specialFeed.label : tabs.find((tab) => tab.key === feedKey)?.name ?? "Feed";
    const go = (key) => {
      onClose();
      openFeed(key);
    };
    const mine = tabs.filter((tab) => tab.slot !== undefined);
    const fixed = tabs.filter((tab) => tab.slot === undefined);
    const saved = savedOptions.filter((option) => !tabs.some((tab) => tab.key === option.key));
    return h(React.Fragment, null,
      h("button", { type: "button", className: `sg-m-feed-button${specialFeed?.ml && specialFeed.open ? " sg-ml-text" : ""}`, "aria-haspopup": "menu", "aria-expanded": String(open), onClick: open ? onClose : onOpen },
        h("span", { className: "sg-m-feed-name" }, shown), h(Icon, { icon: open ? Solid.faChevronUp : Solid.faChevronDown })),
      open && h("button", { type: "button", className: "sg-m-scrim sg-m-scrim-feeds", "aria-label": "Close", onClick: onClose }),
      open && h("div", { className: "sg-m-feeds sg-glass", role: "menu", "aria-label": "Feeds" },
        specialFeed && h(FeedItem, { name: specialFeed.label, on: specialFeed.open, onClick: () => { onClose(); specialFeed.onShow(); }, onRemove: specialFeed.onClose }),
        mine.length > 0 && h("div", { className: "sg-m-heading" }, "Your feeds"),
        mine.map((tab) => h(FeedItem, { key: tab.key, name: tab.name, on: tab.key === feedKey, onClick: () => go(tab.key) })),
        h("div", { className: "sg-m-divider", role: "separator" }),
        fixed.map((tab) => h(FeedItem, { key: tab.key, name: tab.name, on: tab.key === feedKey, onClick: () => go(tab.key) })),
        saved.length > 0 && h(React.Fragment, null,
          h("div", { className: "sg-m-divider", role: "separator" }),
          h("div", { className: "sg-m-heading" }, "Saved"),
          saved.map((option) => h(FeedItem, { key: option.key, name: option.name, onClick: () => { onClose(); pickSearch({ kind: "saved", key: option.key }); } }))),
        h("div", { className: "sg-m-divider", role: "separator" }),
        changing ? h(FeedSlots, { tabs, feedSettings, savedFilters, pickFeed })
          : h("button", { type: "button", className: "sg-m-feed-item sg-m-muted", onClick: () => setChanging(true) }, h(Icon, { icon: Solid.faPen }), " Change your feeds")));
  }

  function MobileBar({ chips, visual, drift, steer, setSteer, sound, attention, onSearch, onControls }) {
    const label = chips.length ? chips.map((chip) => chip.item.name).join(", ") : null;
    return h("div", { className: "sg-m-bar" },
      h("button", { type: "button", className: `sg-m-search${label ? " sg-on" : ""}`, onClick: onSearch, "aria-label": label ? `Search, filtered by ${label}` : "Search" },
        h(Icon, { icon: Solid.faMagnifyingGlass }),
        h("span", { className: "sg-m-search-text" }, label ?? (visual ? "Search anything" : "Search"))),
      h(DriftChip, { drift, steer, onSteer: setSteer }),
      h("span", { className: "sg-volume sg-m-sound" }, h("button", {
        type: "button", className: "sg-m-icon", onClick: sound.toggleMute, "aria-label": "Sound", "aria-pressed": String(!sound.muted),
      }, h(Icon, { icon: sound.muted ? Solid.faVolumeXmark : Solid.faVolumeHigh }))),
      h("button", { type: "button", className: `sg-m-icon sg-m-controls-button${attention ? " sg-has-update" : ""}`, onClick: onControls, "aria-label": "Controls and settings" },
        h(Icon, { icon: Solid.faSliders })));
  }

  function MobileSwitch({ id, label, hint, checked, onChange }) {
    return h("div", { className: "sg-m-row sg-m-switch" },
      h("label", { className: "sg-m-row-text", htmlFor: id }, label, hint && h("small", null, hint)),
      h(Form.Check, { type: "switch", id, checked, onChange, label: "", "aria-label": label }));
  }

  function MobileWhatsNew({ whatsNew, update, onClose }) {
    const { notes, pending, markSeen } = whatsNew;
    if (!pending && !update) return null;
    return h("div", { className: "sg-m-section sg-m-news" },
      pending && h("div", { className: "sg-m-heading" }, "What's new in ", notes.version),
      pending && h("ul", null, notes.items.map((item) => h("li", { key: item }, withStashNetLinks(item)))),
      update && h("p", null, "StashGifs ", h("strong", null, update), " is out: ", h(Link, { to: STASH_PLUGINS_PATH, onClick: onClose }, "update it in Settings → Plugins"), "."),
      pending && h(Button, { variant: "primary", size: "sm", onClick: markSeen }, "Got it"));
  }

  function MobileControls({ open, onClose, autoScroll, toggleAuto, every, hd, toggleHd, full, toggleFull, settingsProps, update, whatsNew, openSettings, startTour }) {
    const { settings, onSave } = settingsProps;
    const autoHint = every.mode === "loop" ? "Next post after each one plays" : `Next post every ${every.seconds} s`;
    return h(MobileSheet, { open, onClose, label: "Controls", className: "sg-m-controls" },
      h(MobileSwitch, { id: "sg-m-auto", label: "Auto-scroll", hint: autoHint, checked: autoScroll, onChange: toggleAuto }),
      h(MobileSwitch, { id: "sg-m-hd", label: "HD", hint: "Full quality, uses more data", checked: hd, onChange: toggleHd }),
      h(MobileSwitch, { id: "sg-m-full", label: "Full screen", hint: "Hide Stash's menu", checked: full, onChange: toggleFull }),
      h(MobileSwitch, { id: "sg-m-hide-bar", label: "Hide search bar", hint: "Slides away as you scroll down", checked: settings.autoHideSearchBar === true, onChange: () => onSave({ autoHideSearchBar: settings.autoHideSearchBar !== true }) }),
      h(MobileSwitch, { id: "sg-m-fill", label: "Fill screen", hint: "Crop videos and images to fit upright", checked: settings.fillScreen === true, onChange: () => onSave({ fillScreen: settings.fillScreen !== true }) }),
      h(MobileWhatsNew, { whatsNew, update, onClose }),
      h("button", { type: "button", className: "sg-m-row", onClick: openSettings },
        h(Icon, { icon: Solid.faGear, className: "sg-m-row-icon" }), h("span", { className: "sg-m-row-text" }, "Settings"), h(Icon, { icon: Solid.faChevronRight, className: "sg-m-row-go" })),
      h("button", { type: "button", className: "sg-m-row", onClick: startTour },
        h(Icon, { icon: Solid.faCircleQuestion, className: "sg-m-row-icon" }), h("span", { className: "sg-m-row-text" }, "Take the tour"), h(Icon, { icon: Solid.faChevronRight, className: "sg-m-row-go" })));
  }

  function useEdgeToEdge() {
    useEffect(() => {
      const meta = document.querySelector('meta[name="viewport"]');
      if (!meta) return undefined;
      const before = meta.getAttribute("content") ?? "";
      const covered = before.includes("viewport-fit") ? before : [before, "viewport-fit=cover"].filter(Boolean).join(", ");
      meta.setAttribute("content", covered);
      const timers = [];
      let busyUntil = 0;
      const refresh = () => {
        busyUntil = Date.now() + 1000;
        window.scrollTo(0, 0);
        meta.setAttribute("content", before);
        timers.push(setTimeout(() => meta.setAttribute("content", covered), 50));
      };
      const rotated = () => {
        if (Date.now() < busyUntil) return;
        timers.forEach(clearTimeout);
        timers.length = 0;
        timers.push(setTimeout(refresh, 150), setTimeout(refresh, 700));
      };
      window.addEventListener("orientationchange", rotated);
      window.addEventListener("resize", rotated);
      return () => {
        timers.forEach(clearTimeout);
        window.removeEventListener("orientationchange", rotated);
        window.removeEventListener("resize", rotated);
        meta.setAttribute("content", before);
      };
    }, []);
  }

  function MobilePage(page) {
    const { root, full, toggleFull, barReady, barHidden, feedSettings, specialFeed, searchInput, savedOptions, pickSearch, chips,
      autoScroll, toggleAuto, hd, toggleHd, update, whatsNew, showSettings, openSettings, startTour, feedView, overlays,
      settingsProps, phoneSettingsOpen, closeSettings, openAllSettings } = page;
    const [sheet, setSheet] = useState(null);
    const close = useCallback(() => setSheet(null), []);
    useEdgeToEdge();
    useEffect(() => { if (showSettings) setSheet(null); }, [showSettings]);
    const autoHide = settingsProps.settings.autoHideSearchBar === true;
    const classes = ["sg-reel", "sg-m", full && "sg-reel--full", settingsProps.settings.fillScreen === true && "sg-m-fill", autoHide && "sg-m-autohide", autoHide && barHidden && "sg-m-bar-away"];
    return h("div", { className: classes.filter(Boolean).join(" "), ref: root },
      feedView,
      barReady && h(MobileFeedPicker, { ...page, open: sheet === "feeds", onOpen: () => setSheet("feeds"), onClose: close }),
      barReady && h(MobileBar, {
        ...page, attention: Boolean(update) || whatsNew.pending, onSearch: () => setSheet("search"), onControls: () => setSheet("controls"),
      }),
      h(MobileSearch, { ...page, open: sheet === "search", onClose: close, inputRef: searchInput, saved: savedOptions, onPick: pickSearch, chips, specialFeed }),
      h(MobileControls, {
        open: sheet === "controls", onClose: close, autoScroll, toggleAuto, every: autoScrollOf(feedSettings), hd, toggleHd, full, toggleFull, settingsProps, update, whatsNew,
        openSettings: () => { close(); openSettings(); }, startTour: () => { close(); startTour(); },
      }),
      h(MobileSettings, { ...settingsProps, open: phoneSettingsOpen, onClose: closeSettings, onAll: openAllSettings }),
      overlays);
  }
