  const { Dropdown } = api.libraries.Bootstrap;
  const FILTER_KINDS = { SCENE_MARKERS: "markers", SCENES: "scenes", IMAGES: "images" };

  function feedGroups(settings, savedFilters) {
    return [
      ["Favorites", [["favorites", "Favorites"]]],
      ["My searches", (settings.savedSearches || []).map((search) => [`search:${search.id}`, search.name])],
      ["Stash filters", (savedFilters || []).map((saved) => [`filter:${saved.id}`, `${saved.name} (${FILTER_KINDS[saved.mode]})`])],
    ].filter(([, list]) => list.length > 0);
  }

  function withFeed(settings, index, key) {
    const slots = Array.from({ length: EXTRA_FEEDS }, (_, slot) => chosenFeeds(settings)[slot] ?? "");
    slots[index] = key;
    const feeds = [...new Set(slots.filter(Boolean))];
    return feeds.length > 0 ? feeds : ["all"];
  }

  function FeedSlot({ tab, selected, groups, taken, onOpen, onPick }) {
    const current = tab?.key ?? null;
    return h(Dropdown, { className: "sg-feed-slot", onSelect: (key) => onPick(key) },
      tab && h("button", {
        type: "button", role: "tab", className: "sg-tab", title: tab.name, "aria-selected": String(selected), onClick: () => onOpen(tab.key),
      }, h("span", { className: "sg-tab-label" }, tab.name)),
      tab
        ? h(Dropdown.Toggle, { variant: "link", className: "sg-feed-toggle", title: "Change this feed", "aria-label": `Change ${tab.name}` },
          h(Icon, { icon: Solid.faChevronDown }))
        : h(Dropdown.Toggle, { variant: "link", className: "sg-tab sg-feed-add", title: "Add a feed" },
          h(Icon, { icon: Solid.faPlus }), h("span", { className: "sg-tab-label" }, "Add feed")),
      h(Dropdown.Menu, { className: "sg-feed-menu sg-glass" },
        groups.length === 1 && h(Dropdown.ItemText, { className: "sg-feed-hint" },
          "Save a search here, or a marker, scene or image filter in Stash, to pick it as a feed."),
        groups.map(([title, list], at) => h(React.Fragment, { key: title },
          at > 0 && h(Dropdown.Divider),
          h(Dropdown.Header, null, title),
          list.map(([key, name]) => h(Dropdown.Item, {
            key, eventKey: key, as: "button", className: "sg-search-item", active: key === current, disabled: key !== current && taken.includes(key),
          }, h("span", { className: "sg-tab-label" }, name), key === current && h(Icon, { icon: Solid.faCheck, className: "sg-search-check" }))))),
        tab && h(React.Fragment, null,
          h(Dropdown.Divider),
          h(Dropdown.Item, { eventKey: "", as: "button", className: "sg-search-item sg-feed-remove" }, "Remove this tab"))));
  }

  function FeedTabs({ tabs, settings, savedFilters, feedKey, onOpen, onPick }) {
    const groups = feedGroups(settings, savedFilters);
    const taken = chosenFeeds(settings);
    const fixed = tabs.filter((tab) => tab.slot === undefined);
    const slots = Array.from({ length: EXTRA_FEEDS }, (_, index) => tabs.find((candidate) => candidate.slot === index) ?? null);
    const addAt = slots.indexOf(null);
    return h("div", { className: "sg-tabs", role: "tablist" },
      slots.map((tab, index) => (tab || index === addAt) && h(FeedSlot, {
        key: index, tab, groups, taken, selected: Boolean(tab) && feedKey === tab.key, onOpen, onPick: (key) => onPick(index, key),
      })),
      h("span", { className: "sg-tabs-divider", "aria-hidden": "true" }),
      fixed.map((tab) => h("button", {
        key: tab.key, type: "button", role: "tab", className: "sg-tab", title: tab.name, "aria-selected": String(feedKey === tab.key), onClick: () => onOpen(tab.key),
      }, h("span", { className: "sg-tab-label" }, tab.name))));
  }

  function chosenFeeds(settings) {
    const extra = (keys) => [...new Set(keys)].filter((key) => key && key !== "all" && key !== "foryou").slice(0, EXTRA_FEEDS);
    if (Array.isArray(settings.feeds) && settings.feeds.length > 0) return extra(settings.feeds);
    return extra([settings.defaultFilter]);
  }

  function feedTab(settings, savedFilters, favorite, key) {
    if (key === "favorites") return favorite ? { key, name: "Favorites", search: { tags: [[favorite.id, favorite.name]] } } : null;
    if (key.startsWith("search:")) {
      const search = (settings.savedSearches || []).find((saved) => `search:${saved.id}` === key);
      return search ? { key, name: search.name, search } : null;
    }
    if (key.startsWith("filter:")) {
      const saved = (savedFilters || []).find((filter) => `filter:${filter.id}` === key);
      return saved ? { key, name: saved.name, savedFilter: { id: saved.id, mode: saved.mode } } : null;
    }
    return null;
  }

  function feedTabs(settings, forYou, savedFilters, favorite) {
    const mine = chosenFeeds(settings).map((key, slot) => ({ ...feedTab(settings, savedFilters, favorite, key), slot })).filter((tab) => tab.key);
    return [...mine, ...(forYou ? [{ key: "foryou", name: "For you" }] : []), { key: "all", name: "Feed" }];
  }
