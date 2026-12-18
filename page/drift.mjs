  const DRIFT_LOOKUP_MS = 1000;
  const DRIFT_LOOKALIKES = 4;
  const DRIFT_STEERED = 24;
  const KIND_NAMES = { marker: "Markers", scene: "Scenes", image: "Images" };
  const NEXT_WAY = { to: "away", away: null };

  function facetsOf(post) {
    return [
      ...(post.performers || []).map((performer) => ({ key: `performer:${performer.id}`, group: "Performers", name: performer.name })),
      ...(post.shownTags || []).map((tag) => ({ key: `tag:${tag.id}`, group: "Tags", name: tag.name })),
      ...(post.studio ? [{ key: `studio:${post.studio.id}`, group: "Studio", name: post.studio.name }] : []),
    ];
  }

  const kindOf = (post) => post.similar?.type;

  function steerTypes(types, steer) {
    const kinds = steer.filter((pick) => pick.group === "Kind");
    const wanted = kinds.filter((pick) => pick.way === "to").map((pick) => pick.kind);
    const shunned = new Set(kinds.filter((pick) => pick.way === "away").map((pick) => pick.kind));
    const kept = types.filter((type) => !shunned.has(type) && (!wanted.length || wanted.includes(type)));
    return kept.length ? kept : types;
  }

  function pickSteered(found, steer) {
    if (!found.length) return null;
    const ways = new Map(steer.filter((pick) => pick.group !== "Kind").map((pick) => [pick.key, pick.way]));
    if (!ways.size) return found[0];
    const scored = found.map((post) => {
      const keys = facetsOf(post).map((facet) => ways.get(facet.key));
      return { post, away: keys.includes("away"), towards: keys.filter((way) => way === "to").length };
    });
    const kept = scored.filter((entry) => !entry.away);
    const pool = kept.length ? kept : scored;
    return pool.reduce((best, entry) => (entry.towards > best.towards ? entry : best)).post;
  }

  function steerChoices(post, steer, kinds) {
    const choices = new Map();
    for (const pick of steer) choices.set(pick.key, pick);
    for (const facet of post ? facetsOf(post) : []) if (!choices.has(facet.key)) choices.set(facet.key, facet);
    if (kinds.length > 1) {
      for (const kind of kinds) {
        const key = `kind:${kind}`;
        if (!choices.has(key)) choices.set(key, { key, group: "Kind", name: KIND_NAMES[kind], kind });
      }
    }
    const ways = new Map(steer.map((pick) => [pick.key, pick.way]));
    return ["Performers", "Tags", "Studio", "Kind"]
      .map((group) => [group, [...choices.values()].filter((choice) => choice.group === group).map((choice) => ({ ...choice, way: ways.get(choice.key) || null }))])
      .filter(([, list]) => list.length);
  }

  function turnSteer(steer, choice) {
    const way = choice.way ? NEXT_WAY[choice.way] : "to";
    const rest = steer.filter((pick) => pick.key !== choice.key);
    return way ? [...rest, { key: choice.key, group: choice.group, name: choice.name, kind: choice.kind, way }] : rest;
  }

  // On phones the panel is a bottom sheet. The search bar's blur would make it fixed to the bar instead of the screen
  // (it grew upwards, off the top), so the sheet is rendered into <body>.
  const sheetOnPhone = (panel) => (window.matchMedia?.("(max-width: 640px)").matches && api.ReactDOM?.createPortal
    ? api.ReactDOM.createPortal(panel, document.body) : panel);

  function DriftChip({ drift, steer, onSteer }) {
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    const panel = useRef(null);
    useEffect(() => {
      if (!open) return undefined;
      const close = (event) => { if (!box.current?.contains(event.target) && !panel.current?.contains(event.target)) setOpen(false); };
      const escape = (event) => { if (event.key === "Escape") setOpen(false); };
      document.addEventListener("pointerdown", close);
      document.addEventListener("keydown", escape);
      return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
    }, [open]);
    useEffect(() => { if (!drift) setOpen(false); }, [drift]);
    if (!drift) return null;
    const sections = steerChoices(drift.post, steer, drift.kinds);
    const title = steer.length ? `Drifting, steered by ${steer.length}` : "Drifting: auto-scroll goes on to posts like this one";
    return h("span", { ref: box, className: "sg-drift" },
      h("button", {
        type: "button", className: `sg-drift-chip${open ? " sg-open" : ""}`, title, "aria-label": "Steer the drift",
        "aria-expanded": String(open), onClick: () => setOpen((was) => !was),
      },
        h("span", { className: "sg-drift-face", style: drift.post.poster ? { backgroundImage: `url("${drift.post.poster}"), var(--sg-ml-colours)` } : undefined }),
        h("span", { className: "sg-drift-name sg-ml-text" }, "Drifting"),
        steer.length > 0 && h("span", { className: "sg-drift-count" }, steer.length)),
      open && sheetOnPhone(h("div", { ref: panel, className: "sg-drift-panel sg-glass", role: "dialog", "aria-label": "Steer the drift" },
        h("div", { className: "sg-drift-head" },
          h("b", null, "Steer the drift"),
          h("span", { className: "sg-drift-hint" }, "Tap: towards · again: away · again: off")),
        sections.map(([group, list]) => h("div", { key: group, className: "sg-drift-group" },
          h("div", { className: "sg-drift-group-name" }, group),
          h("div", { className: "sg-drift-choices" }, list.map((choice) => h("button", {
            key: choice.key, type: "button", className: choice.way ? `sg-drift-choice sg-${choice.way}` : "sg-drift-choice",
            "aria-pressed": String(Boolean(choice.way)),
            title: { to: `Towards ${choice.name}`, away: `Away from ${choice.name}` }[choice.way] ?? choice.name,
            onClick: () => onSteer(turnSteer(steer, choice)),
          }, choice.way === "to" ? `→ ${choice.name}` : choice.name))))))));
  }

  const readyFor = (post, next) => {
    if (next.poster) new Image().src = next.poster;
    return { key: post.key, next };
  };

  function useDrift({ active, activeRef, itemsRef, drifts, lookAlike, placeAfter, kinds, steer, onDrift, goNext }) {
    const drift = useRef({ on: false, auto: false, ready: null });
    const steerRef = useRef(steer);
    steerRef.current = steer;
    const onDriftRef = useRef(onDrift);
    onDriftRef.current = onDrift;
    useEffect(() => () => onDriftRef.current?.(null), []);
    useEffect(() => {
      const state = drift.current;
      if (!state.auto) state.on = false;
      state.auto = false;
      state.ready = null;
      const post = itemsRef.current.find((item) => item.key === active);
      state.on = state.on && drifts && Boolean(post);
      onDriftRef.current?.(state.on ? { post, kinds } : null);
      if (!drifts || !post?.similar) return undefined;
      let gone = false;
      const timer = setTimeout(async () => {
        const next = await lookAlike(post, steerRef.current);
        if (next && !gone) state.ready = readyFor(post, next);
      }, state.on ? 0 : DRIFT_LOOKUP_MS);
      return () => { gone = true; clearTimeout(timer); };
    }, [active, drifts, lookAlike, kinds]);
    useEffect(() => {
      const state = drift.current;
      const post = itemsRef.current.find((item) => item.key === activeRef.current);
      if (!state.on || !post?.similar || !steer?.length) return;
      lookAlike(post, steer).then((next) => { if (next && activeRef.current === post.key) state.ready = readyFor(post, next); });
    }, [steer]);
    return useCallback(() => {
      const state = drift.current;
      const ready = state.ready?.key === activeRef.current ? state.ready : null;
      state.on = Boolean(ready) && placeAfter(ready.key, ready.next);
      state.auto = true;
      if (state.on) requestAnimationFrame(goNext);
      else goNext();
    }, [goNext, placeAfter]);
  }
