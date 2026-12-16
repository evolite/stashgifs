  const TOUR_KEY = "stashgifs-tour-done";
  const finishTour = () => {
    try { localStorage.setItem(TOUR_KEY, "1"); } catch { }
  };
  const newToStashGifs = () => {
    try { return !localStorage.getItem(TOUR_KEY); } catch { return false; }
  };
  const onScreen = (selector) => {
    const shown = (element) => {
      const box = element.getBoundingClientRect();
      return Math.max(0, Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0)) * Math.max(0, Math.min(box.right, window.innerWidth) - Math.max(box.left, 0));
    };
    return [...document.querySelectorAll(selector)].reduce((top, element) => (shown(element) > (top ? shown(top) : 0) ? element : top), null);
  };

  const ISSUES_URL = "https://github.com/evolite/stashgifs/issues";
  const DISCOURSE_URL = "https://discourse.stashapp.cc/t/stashgifs-social-media-style-browsing-experience";
  const outLink = (href, text) => h("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
  const themeNoteText = () => h(React.Fragment, null, "StashGifs follows your Stash theme. If something looks off, report it on ",
    outLink(ISSUES_URL, "GitHub"), " or to your theme's maker.");
  const ThemeNote = () => h("div", { className: "sg-callout" }, h(Icon, { icon: Solid.faPalette, className: "sg-callout-icon" }), h("span", null, themeNoteText()));

  const SETTINGS_TOUR = [
    ["Content", "What the feeds play: markers, shorts, images, random clips and scene previews."],
    ["Playback", "Video quality, starting with sound, and whether watching updates Stash's play count."],
    ["Filters & search", "Tags you never want to see, unrated only, and what search matches."],
    ["Display", "How the page opens, Lite mode for slow devices, and what shows on each post.", true],
    ["ML", "Turn ML on or off, tune For you, and choose when performers, tags and studios are suggested."],
    ["Shortcuts", "Every keyboard shortcut. Buttons show theirs when you hover them."],
  ];

  const hasKeys = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const keyHint = (text) => (hasKeys() ? ` ${text}` : "");

  function tourSteps({ similar, faces }) {
    return [
      { icon: Solid.faCompass, title: "Take a quick tour?", text: "See the feeds, search, posts and settings in about a minute.", skip: "No", next: "Yes" },
      { icon: Solid.faLayerGroup, target: ".sg-tabs", placement: "bottom", title: "Feeds", text: "Switch feeds here. The first two are yours: click ▾ to swap or remove one, or + to add one. For you (with ML) and Feed are always there. Click the open tab again for a fresh shuffle." },
      { icon: Solid.faMagnifyingGlass, target: ".sg-search", placement: "bottom", title: "Search", text: `Find tags, performers, studios and saved filters. A visual search, More like this or a Stash filter you open shows here too: click it to go back, × to close it.${keyHint("Press / to jump here.")}` },
      { icon: Solid.faHandPointer, target: ".sg-reel-actions", placement: "left", title: "Your buttons", text: `Use these to interact with the post: favorite it, edit its tags and performers, add an O, rate it, or open it in Stash.${keyHint("Hover a button to see its key.")}` },
      ...(similar ? [{ icon: Solid.faWandMagicSparkles, target: ".sg-similar", placement: "left", title: "More like this", text: "The wand fills the feed with posts that look like this one. S does the same." }] : []),
      { icon: Solid.faTags, target: ".sg-reel-info", placement: "top", title: "Performers and tags", text: faces
        ? "Click any to add or remove tags, performers or studios. Click the ? circle and ML suggests who's in the post."
        : "Click any to add or remove tags, performers or studios." },
      { icon: Solid.faGear, target: ".sg-settings-button", placement: "bottom", title: "Settings", text: "Everything else lives in Settings. Click the gear.", click: true },
      ...SETTINGS_TOUR.map(([section, text, theme]) => ({ icon: Solid.faSliders, section, target: ".sg-settings-content", anchor: ".sg-settings .modal-content", placement: "left", title: section, text: theme ? h(React.Fragment, null, text, h(ThemeNote)) : text })),
      { icon: Solid.faCheck, finale: true, title: "Thanks for using StashGifs!", skip: null, next: "Enjoy!",
        text: h(React.Fragment, null, "Suggestions, praise or complaints? Tell us on ", outLink(DISCOURSE_URL, "Discourse"), " or ", outLink(ISSUES_URL, "GitHub"), ".") },
    ];
  }

  function TourCard({ steps, index, onIndex }) {
    const step = steps[index];
    const last = index === steps.length - 1;
    const count = steps.length - 2;
    const back = index > 1 && !step.finale;
    return h(React.Fragment, null,
      h("div", { className: "sg-tour-progress", "aria-hidden": "true" }, h("span", { style: { width: `${Math.min(1, index / count) * 100}%` } })),
      h("div", { key: index, className: `sg-tour-body${step.finale ? " sg-tour-finale" : ""}` },
        step.finale && h("div", { className: "sg-burst", "aria-hidden": "true" },
          Array.from({ length: 12 }, (_, dot) => h("span", { key: dot, style: { "--sg-burst-turn": `${dot * 30}deg` } }))),
        h("div", { className: "sg-tour-head" },
          h("span", { className: "sg-tour-icon", "aria-hidden": "true" }, h(Icon, { icon: step.icon || Solid.faCircleInfo })),
          h("strong", null, step.title),
          index > 0 && !step.finale && h("span", { className: "sg-tour-count" }, `${index} / ${count}`)),
        h("div", { className: "sg-tour-text" }, step.text),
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
