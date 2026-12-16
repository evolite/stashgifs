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
    return [...document.querySelectorAll(selector)].reduce((top, element) => (shown(element) > (top ? shown(top) : 0) ? element : top), null);
  };

  const outLink = (href, text) => h("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
  const themeNoteText = () => h(React.Fragment, null, "StashGifs follows your Stash theme. If something looks off, report it on ",
    outLink(ISSUES_URL, "GitHub"), " or to your theme's maker.");
  const ThemeNote = () => h("div", { className: "sg-callout" }, h(Icon, { icon: Solid.faPalette, className: "sg-callout-icon" }), h("span", null, themeNoteText()));

  const bold = (text) => h("strong", null, text);
  const kbd = (text) => h("kbd", { className: "sg-kbd" }, text);
  const hasKeys = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const keyPoint = (...text) => (hasKeys() ? [[Solid.faKeyboard, text]] : []);

  const SETTINGS_TOUR = [
    ["General", "How the page fits into Stash:", [
      [Solid.faDoorOpen, ["Open it ", bold("full screen"), " or inside Stash, and go ", bold("lighter"), " on slow devices"]],
      [Solid.faClockRotateLeft, ["Choose whether what you watch ", bold("counts in Stash")]],
      [Solid.faBrain, ["Settings that use StashNet are marked ", h(MlBadge), "; each turns on once StashNet has what it needs"]],
    ]],
    ["Content", "What goes into the feeds:", [
      [Solid.faShuffle, ["Mix ", bold("short moments"), ", ", bold("whole short videos"), ", ", bold("pictures"), " and ", bold("bits of long scenes"), " the way you like"]],
      [Solid.faStar, ["Tune how much ", bold("For you"), " leans on what you like ", h(MlBadge)]],
    ]],
    ["Playback", "How each post plays:", [
      [Solid.faSliders, ["Trade ", bold("quality"), " for speed, and decide whether posts start ", bold("with sound")]],
    ]],
    ["Filters & search", "What never shows up, and how search finds things:", [
      [Solid.faBan, [bold("Hide"), " tags you never want to see, or keep to posts you haven't ", bold("rated"), " yet"]],
      [Solid.faMagnifyingGlass, ["Search by ", bold("names and titles"), ", or by ", bold("what's in the picture"), " ", h(MlBadge)]],
    ]],
    ["Display", "What sits on top of the video:", [
      [Solid.faTableList, ["Keep posts ", bold("clean"), " or show more: title, studio, counts, rating and ", bold("who's in it")]],
      [Solid.faLightbulb, ["Get ", bold("suggestions"), " for who's on screen and which tags fit, while you watch ", h(MlBadge)]],
    ], true],
    ["Advanced", "For tags kept apart by scene and performer:", [
      [Solid.faTags, ["Let ", bold("scene and performer tags"), " show on posts and count when hiding tags"]],
    ]],
    ["Shortcuts", "Every keyboard shortcut.", [
      [Solid.faArrowPointer, ["Buttons show theirs when you ", bold("hover"), " them"]],
    ]],
  ];

  function tourSteps({ similar, search, faces, sfw, display = {} }) {
    const O = component("SweatDrops");
    return [
      { intro: true, icon: Solid.faHandSparkles, title: "Welcome to the new StashGifs", lead: "StashGifs now runs inside Stash.", points: [
        [Solid.faPuzzlePiece, ["Open it any time from ", bold("GIFs"), " in Stash's menu"]],
        [Solid.faFlask, [bold("Still in development"), ": if anything looks weird, report it on ", outLink(DISCOURSE_URL, "Discourse"), " or ", outLink(ISSUES_URL, "GitHub")]],
      ], note: h("p", { className: "sg-tour-ask" }, "Take a quick tour of the feeds, search, posts and settings? It takes about a minute."), skip: "No thanks", next: "Show me" },
      { icon: Solid.faLayerGroup, target: ".sg-tabs", placement: "bottom", title: "Feeds", lead: "Switch feeds here. Click the open tab again for a fresh shuffle.", points: [
        [Solid.faPlus, [bold("Your two feeds"), " come first: ", bold("＋ Add feed"), " picks a favorite, saved search or Stash filter; ▾ swaps or removes it"]],
        [Solid.faWandMagicSparkles, [bold("For you"), " learns what you like, once StashNet is set up ", h(MlBadge)]],
        [Solid.faLayerGroup, [bold("Feed"), " mixes everything"]],
      ] },
      { icon: Solid.faMagnifyingGlass, target: ".sg-search", placement: "bottom", title: "Search", lead: "Find tags, performers, studios and saved filters.", points: [
        ...(search ? [[Solid.faWandMagicSparkles, ["Type what you're looking for, like ", bold("red dress"), ", and pick ", bold("Find"), " to search by what's in the picture ", h(MlBadge)]]] : []),
        [Solid.faFilter, ["A ", bold("visual search"), ", ", bold("More like this"), " or a ", bold("Stash filter"), " shows here: click it to go back, × to close it"]],
        ...keyPoint("Press ", kbd("/"), " to jump here"),
      ] },
      { icon: Solid.faHandPointer, target: ".sg-reel-actions", placement: "left", title: "Your buttons", lead: "Interact with the post:", points: [
        [Solid.faHeart, [bold("Favorite"), " it"]],
        ...(display.editButton ? [[Solid.faPen, [bold("Edit"), " its title, studio, performers and tags"]]] : []),
        ...(display.oCount ? [sfw ? [Solid.faThumbsUp, [bold("Like"), " it"]] : [O ? h(O) : Solid.faDroplet, ["Add an ", bold("O")]]] : []),
        [Solid.faStar, [bold("Rate"), " it"]],
        [Solid.faVolumeHigh, ["Turn the ", bold("sound"), " on or off"]],
        [Solid.faLocationDot, ["On a random clip, make a ", bold("marker"), " of it"]],
        ...(display.editButton && display.oCount && display.views ? [] : [[Solid.faSliders, ["Turn on ", bold("Edit"), ", ", bold(sfw ? "Likes" : "O-count"), " and ", bold("views"), " in Settings → Display"]]]),
        ...keyPoint("Hover a button to see its key"),
      ] },
      ...(similar ? [{ icon: Solid.faWandMagicSparkles, target: ".sg-similar", placement: "left", title: "More like this", lead: "The wand fills the feed with posts that look like this one.", points: keyPoint("Press ", kbd("S"), " to do the same") }] : []),
      { icon: Solid.faTags, target: ".sg-reel-meta", placement: "top", title: "Performers and tags", lead: "Click a performer, tag or studio to fill the feed with it.", points: [
        [Solid.faPlus, ["The ", bold("+"), " after them adds more", ...(hasKeys() ? [" (or press ", kbd("E"), ")"] : [])]],
        [Solid.faArrowUpRightFromSquare, [bold("Open in Stash"), " next to the studio opens the scene or image"]],
        ...(faces ? [[Solid.faCircleQuestion, ["Click the ", bold("?"), " circle and StashNet suggests who's in the post ", h(MlBadge)]]] : []),
      ] },
      { icon: Solid.faGear, target: ".sg-settings-button", placement: "bottom", title: "Settings", lead: "Everything else lives in Settings.", points: [[Solid.faHandPointer, ["Click the ", bold("gear"), " to go on"]]], click: true },
      ...SETTINGS_TOUR.map(([section, lead, points, theme]) => ({ icon: Solid.faSliders, section, target: ".sg-settings-content", anchor: ".sg-settings .modal-content", placement: "left", title: section, lead, points, note: theme ? h(ThemeNote) : null })),
      { icon: Solid.faCheck, finale: true, title: "Thanks for using StashGifs!", skip: null, next: "Enjoy!",
        lead: h(React.Fragment, null, "Suggestions, praise or complaints? Tell us on ", outLink(DISCOURSE_URL, "Discourse"), " or ", outLink(ISSUES_URL, "GitHub"), ".") },
    ];
  }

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
