  const TOUR_KEY = "stashgifs-tour-done";
  const TOUR_VERSION = "2";
  const finishTour = () => {
    try { localStorage.setItem(TOUR_KEY, TOUR_VERSION); } catch { }
  };
  const newToStashGifs = () => {
    try { return localStorage.getItem(TOUR_KEY) !== TOUR_VERSION; } catch { return false; }
  };
  const onScreen = (selector) => {
    const shown = (element) => {
      const box = element.getBoundingClientRect();
      return Math.max(0, Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0)) * Math.max(0, Math.min(box.right, window.innerWidth) - Math.max(box.left, 0));
    };
    const area = (element) => (element ? shown(element) : 0);
    return [...document.querySelectorAll(selector)].reduce((top, element) => (shown(element) > area(top) ? element : top), null);
  };

  const outLink = (href, text) => h("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
  const themeNoteText = () => h(React.Fragment, null, "StashGifs follows your Stash theme. If something looks off, report it on ",
    outLink(ISSUES_URL, "GitHub"), " or to your theme's maker.");
  const ThemeNote = () => h("div", { className: "sg-callout" }, h(Icon, { icon: Solid.faPalette, className: "sg-callout-icon" }), h("span", null, themeNoteText()));

  const bold = (text) => h("strong", null, text);
  const hasKeys = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const SETTINGS_TOUR = [
    ["General", "How the page opens and plays, and whether what you watch counts in Stash."],
    ["Content", "What goes into the feeds."],
    ["Interface", "What sits on top of the video, and how big.", true],
    ["Filters & search", "What never shows up, and how search finds things."],
    ["StashNet", "Everything that uses machine learning, grouped by what it does."],
    ["Shortcuts", "Every keyboard shortcut in one list."],
  ];

  const wordList = (words) => {
    const text = words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0];
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  const buttonWords = (display, sfw) => ["favorite",
    ...(display.rating ? ["rate"] : []),
    ...(display.oCount ? [sfw ? "like" : "add an O"] : []),
    ...(display.organizedButton ? ["mark as organized"] : []),
    ...(display.openButton ? ["open in Stash"] : [])];

  const TOUR_TARGETS = {
    desktop: { feeds: ".sg-tabs", search: ".sg-search", buttons: ".sg-reel-actions", info: ".sg-reel-meta", settings: ".sg-settings-button" },
    phone: { feeds: ".sg-m-feed-button", search: ".sg-m-search", buttons: ".sg-m-rail", info: ".sg-m-info", settings: ".sg-m-controls-button" },
  };

  const PHONE_TOUR = (at) => [
    { icon: Solid.faHandPointer, title: "Taps and swipes", lead: "Made for your thumb.", points: [
      [Solid.faHeart, ["Double-tap a post to heart it"]],
      [Solid.faArrowLeft, ["Swipe left for its details: performers, tags, Who's this? and editing"]],
      [Solid.faPause, ["Tap to pause, swipe up for the next post"]],
    ] },
    { icon: Solid.faSliders, target: at.settings, placement: "top", title: "Controls", lead: "Auto-scroll, HD, full screen and the settings you'd change on a phone. All settings is at the bottom of Settings.", note: h(ThemeNote) },
  ];

  function tourSteps({ search, faces, sfw, display = {}, phone = false }) {
    const at = TOUR_TARGETS[phone ? "phone" : "desktop"];
    return [
      { intro: true, icon: Solid.faHandSparkles, title: "Welcome to the new StashGifs", lead: h(React.Fragment, null,
        "It now lives under ", bold("GIFs"), " in Stash's menu, and is still in development: report anything odd on ", outLink(DISCOURSE_URL, "Discourse"), " or ", outLink(ISSUES_URL, "GitHub"), "."),
      note: h("p", { className: "sg-tour-ask" }, "Take a quick tour? It takes about a minute."), skip: "No thanks", next: "Show me" },
      { icon: Solid.faLayerGroup, target: at.feeds, placement: "bottom", title: "Feeds", lead: h(React.Fragment, null, "Endless feeds from your Stash: everything, your favorites and saved searches, and ", bold("For you"), ", which learns what you like.") },
      { icon: Solid.faMagnifyingGlass, target: at.search, placement: phone ? "top" : "bottom", title: "Search", lead: search ? "Turns the feed into any tag, performer, studio or saved filter, or anything you describe." : "Turns the feed into any tag, performer, studio or saved filter." },
      { icon: Solid.faHandPointer, target: at.buttons, placement: "left", title: "Your buttons", lead: `${wordList(buttonWords(display, sfw))}, right on the post.` },
      { icon: Solid.faTags, target: at.info, placement: "top", title: "Performers and tags", lead: h(React.Fragment, null, faces ? "Who and what is in the post, each a feed of its own, and Who's this? to fill in who's missing." : "Who and what is in the post, each a feed of its own.",
        phone && " The pen edits them.") },
      ...(phone ? PHONE_TOUR(at) : [
        { icon: Solid.faGear, target: at.settings, placement: "bottom", title: "Settings", lead: "Everything else lives here: open the gear to go on.", click: true },
        ...SETTINGS_TOUR.filter(([section]) => section !== "Shortcuts" || hasKeys()).map(([section, lead, theme]) => ({ icon: Solid.faSliders, section, target: ".sg-settings-content", anchor: ".sg-settings .modal-content", placement: "left", title: section, lead, note: theme ? h(ThemeNote) : null })),
      ]),
      { icon: Solid.faCheck, finale: true, title: "Thanks for using StashGifs!", skip: null, next: "Enjoy!",
        lead: h(React.Fragment, null, "Suggestions, praise or complaints? Tell us on ", outLink(DISCOURSE_URL, "Discourse"), " or ", outLink(ISSUES_URL, "GitHub"), ".") },
    ];
  }

  const stepWithin = (index, count) => (index >= count ? count - 2 : index);

  const tourStart = (steps) => steps.findIndex((step) => !step.intro);

  function TourCard({ steps, index, onIndex }) {
    const step = steps[index];
    const last = index === steps.length - 1;
    const first = tourStart(steps);
    const count = steps.length - first - 1;
    const back = index > first && !step.finale;
    return h(React.Fragment, null,
      h("div", { className: "sg-tour-progress", "aria-hidden": "true" }, h("span", { style: { width: `${Math.min(1, Math.max(0, index - first + 1) / count) * 100}%` } })),
      h("div", { key: index, className: `sg-tour-body${step.finale ? " sg-tour-finale" : ""}` },
        step.finale && h("div", { className: "sg-burst", "aria-hidden": "true" },
          Array.from({ length: 12 }, (_, dot) => h("span", { key: dot, style: { "--sg-burst-turn": `${dot * 30}deg` } }))),
        h("div", { className: "sg-tour-head" },
          h("span", { className: "sg-tour-icon", "aria-hidden": "true" }, h(Icon, { icon: step.icon || Solid.faCircleInfo })),
          h("strong", null, step.title),
          !step.intro && !step.finale && h("span", { className: "sg-tour-count" }, `${index - first + 1} / ${count}`)),
        h("div", { className: "sg-tour-text" },
          h("p", { className: "sg-tour-lead" }, step.lead),
          step.points?.length > 0 && h("ul", { className: "sg-tour-points" }, step.points.map(([icon, text], at) => h("li", { key: at },
            h("span", { className: "sg-tour-point-icon", "aria-hidden": "true" }, React.isValidElement(icon) ? icon : h(Icon, { icon })),
            h("span", null, ...text)))),
          step.note),
        h("div", { className: "sg-tour-foot" },
          step.skip === null ? h("span") : h(Button, { variant: "link", size: "sm", onClick: () => onIndex(null) }, step.skip ?? "Skip tour"),
          h("span", { className: "d-flex" },
            back && h(Button, { variant: "secondary", size: "sm", className: "mr-2", onClick: () => onIndex(index - 1) }, "Back"),
            h(Button, { variant: "primary", size: "sm", onClick: () => onIndex(last ? null : index + 1) }, step.next ?? (last ? "Done" : "Next"))))));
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
    if (target === undefined) return null;
    const body = h(TourCard, { steps, index, onIndex });
    if (!target) {
      return h(Modal, { show: true, centered: true, size: "sm", onHide: () => onIndex(null), className: "sg-tour-modal", contentClassName: "sg-glass sg-tour-card" },
        h(Modal.Body, null, body));
    }
    return h(Overlay, { target: (step.anchor && document.querySelector(step.anchor)) || target, show: true, placement: step.placement, popperConfig: { modifiers: [{ name: "offset", options: { offset: [0, 14] } }, { name: "preventOverflow", options: { padding: 12, altAxis: true } }, { name: "flip", options: { padding: 12 } }] } },
      (props) => h(Popover, { ...props, id: "sg-tour", className: "sg-tour sg-tour-card sg-glass" }, h(Popover.Content, null, body)));
  }
