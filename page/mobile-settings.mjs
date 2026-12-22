  const PHONE_SETTINGS = [
    ["Playing", ["videoQuality", "startSound", "liteMode"]],
    ["In the feed", ["includeMarkersInFeed", "includeShortForm", "includeImagesInFeed", "unratedOnly"]],
    ["Looks", ["uiScale", "autoHideSearchBar", "layout"]],
  ];

  function phoneSettings(sections) {
    const all = new Map(sections.flatMap(([, groups]) => groups.flatMap(([, items]) => items)).map((item) => [item.key, item]));
    return PHONE_SETTINGS.map(([title, keys]) => [title, keys.map((key) => all.get(key)).filter(Boolean)]);
  }

  function MobileSettings(props) {
    const { open, onClose, onAll, settings, onSave, update } = props;
    const version = usePlugins().data?.plugins?.find((plugin) => plugin.id === "stashgifs")?.version;
    const rating = useRatingSystem();
    const prefs = useStashPrefs();
    if (!open) return null;
    const groups = phoneSettings(settingsSections({ ...props, rating, prefs }));
    return h(MobileSheet, { open, onClose, label: "Settings", className: "sg-m-settings-sheet" },
      h("div", { className: "sg-settings-content sg-m-settings" },
        groups.map(([title, items]) => h("div", { key: title, className: "sg-m-section" },
          h("div", { className: "sg-m-heading" }, title),
          h("div", null, items.map((item) => h(SettingsRow, { key: item.key, item, settings, onSave })))))),
      update && h(Link, { className: "sg-m-row", to: STASH_PLUGINS_PATH, onClick: onClose },
        h(Icon, { icon: Solid.faCircleArrowUp, className: "sg-m-row-icon" }),
        h("span", { className: "sg-m-row-text" }, `Update to ${update}`, h("small", null, "In Settings → Plugins")),
        h(Icon, { icon: Solid.faChevronRight, className: "sg-m-row-go" })),
      h("button", { type: "button", className: "sg-m-row", onClick: onAll },
        h(Icon, { icon: Solid.faSliders, className: "sg-m-row-icon" }),
        h("span", { className: "sg-m-row-text" }, "All settings", h("small", null, "Content, filters, StashNet and more")),
        h(Icon, { icon: Solid.faChevronRight, className: "sg-m-row-go" })),
      version && h("div", { className: "sg-m-muted sg-m-version" }, `StashGifs ${version}`));
  }
