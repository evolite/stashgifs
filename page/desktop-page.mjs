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
    const { text, setText, open, setOpen, highlight, setHighlight, sections, options, idea, pick, close, nothing } = useSearch({ inputRef, visual, saved, pictureOnly, selected, markerTitles, onPick });
    const keys = {
      ArrowDown: () => setHighlight((index) => Math.min(options.length - 1, index + 1)),
      ArrowUp: () => setHighlight((index) => Math.max(0, index - 1)),
      Enter: () => pick(options[highlight]),
      Escape: close,
    };
    const onKeyDown = (event) => {
      if (!Object.hasOwn(keys, event.key)) return;
      keys[event.key]();
      event.preventDefault();
    };

    let index = -1;
    const listId = "sg-search-list";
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

  function DesktopPage({ root, full, toggleFull, barReady, barHidden, tabs, feedSettings, savedFilters, feedKey, openFeed, pickFeed, specialFeed,
    searchInput, visual, savedOptions, pictureOnly, selected, markerTitles, pickSearch, drift, steer, setSteer,
    sound, autoScroll, toggleAuto, update, whatsNew, showSettings, openSettings, startTour, chips, naming, setNaming, saveSearch, feedView, overlays }) {
    return h("div", { className: full ? "sg-reel sg-reel--full" : "sg-reel", ref: root },
      h("div", { className: barHidden ? "sg-reel-bar sg-bar-hidden" : "sg-reel-bar" },
        barReady && h("div", { className: "sg-panel sg-panel-in" },
        h("div", { className: "sg-panel-row" },
        h(FeedTabs, { tabs, settings: feedSettings, savedFilters, feedKey, onOpen: openFeed, onPick: pickFeed }),
        h(SearchBox, { inputRef: searchInput, feed: specialFeed, visual, saved: savedOptions, pictureOnly, selected, markerTitles, onPick: pickSearch,
          quiet: Boolean(drift), after: h(DriftChip, { drift, steer, onSteer: setSteer }) }),
        h(PanelActions, {
          sound, full, onFull: toggleFull, autoScroll, onAuto: toggleAuto, update, whatsNew, showSettings,
          onSettings: openSettings, onTour: startTour,
        })),
        chips.length > 0 && h(FilterChips, { chips, naming, onNaming: setNaming, onSave: saveSearch }))),
      feedView,
      overlays);
  }
