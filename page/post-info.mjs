  const LOGO_MIN_RATIO = 1.6;
  const realImage = (path) => (path && !path.includes("default=true") ? path : null);
  const studioLogo = (studio) => realImage(studio.image_path);

  const FACES_KEPT = 200;
  const keptFaces = new Map();
  const keepFace = (src) => {
    const image = keptFaces.get(src) ?? Object.assign(new Image(), { src });
    keptFaces.delete(src);
    keptFaces.set(src, image);
    if (keptFaces.size > FACES_KEPT) keptFaces.delete(keptFaces.keys().next().value);
  };

  const sameImage = (a, b) => Boolean(realImage(a) && realImage(b)) && a.split("?")[0] === b.split("?")[0];
  const keepImage = (saved, shown) => (saved && shown && String(saved.id) === String(shown.id) && sameImage(saved.image_path, shown.image_path)
    ? { ...saved, image_path: shown.image_path } : saved);

  function StudioLogo({ studio, pop = false }) {
    const src = studioLogo(studio);
    const [shape, setShape] = useState(null);
    const known = shape?.src === src ? shape.kind : null;
    const { studioAsText } = useStashPrefs();
    if (!src || known === "broken" || studioAsText) return h("span", { className: `sg-studio-mark sg-studio-text${pop ? " sg-studio-pop" : ""}`, title: studio.name }, h("span", { className: "sg-studio-name sg-drop-media sg-ready" }, studio.name));
    return h("span", { className: `sg-studio-mark${known === "square" ? " sg-studio-square" : ""}${pop ? " sg-studio-pop" : ""}` }, h("img", {
      className: `sg-studio-logo sg-drop-media${known ? " sg-ready" : ""}`, src, alt: studio.name, title: studio.name,
      onLoad: (event) => setShape({ src, kind: event.currentTarget.naturalWidth >= LOGO_MIN_RATIO * event.currentTarget.naturalHeight ? "wide" : "square" }),
      onError: () => setShape({ src, kind: "broken" }),
    }));
  }

  function ageOf(birthdate, date) {
    const born = birthdate ? new Date(birthdate) : null;
    if (!born || Number.isNaN(born.getTime())) return null;
    const at = date ? new Date(date) : new Date();
    if (Number.isNaN(at.getTime())) return null;
    const beforeBirthday = at < new Date(at.getFullYear(), born.getMonth(), born.getDate());
    const age = at.getFullYear() - born.getFullYear() - Number(beforeBirthday);
    if (age < 0) return null;
    return date ? `${age}*` : String(age);
  }

  function MoreToggle({ count, noun, onClick }) {
    const label = `Show ${count} more ${noun}`;
    return h(Button, { variant: "link", className: "sg-more", onClick, title: label, "aria-label": label }, `${count} more`);
  }

  const plainClick = (event) => event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
  const filterOnClick = (onFilter, kind, item) => onFilter && ((event) => {
    if (!plainClick(event)) return;
    event.preventDefault();
    event.stopPropagation();
    onFilter(kind, item);
  });

  const HOVER_CARDS = {
    performer: { query: "useFindPerformerQuery", field: "findPerformer", card: "PerformerCard", prop: "performer" },
    studio: { query: "useFindStudioQuery", field: "findStudio", card: "StudioCard", prop: "studio" },
    tag: { query: "useFindTagQuery", field: "findTag", card: TagHoverCard, prop: "tag", loading: "sg-tag-card sg-hover-card-loading" },
  };

  const TAG_COUNTS = [["scene_count", Solid.faPlayCircle, "scenes"], ["image_count", Solid.faImage, "images"], ["scene_marker_count", Solid.faMapMarkerAlt, "markers"]];

  function TagHoverCard({ tag }) {
    const intl = useIntl();
    const prefs = useStashPrefs();
    const numberFormat = numberFormatOf(prefs);
    const image = realImage(tag.image_path);
    const counts = TAG_COUNTS.filter(([field]) => tag[field] > 0);
    return h(Link, { to: stashPath.tag(tag.id), className: "sg-tag-card" },
      h("span", { className: image ? "sg-tag-card-picture" : "sg-tag-card-picture sg-tag-card-blank" },
        image ? h("img", { src: image, alt: "" }) : h(Icon, { icon: Solid.faTag })),
      h("span", { className: "sg-tag-card-name", title: tag.name }, tag.name),
      counts.length > 0 && h("span", { className: "sg-tag-card-counts" }, counts.map(([field, icon, noun]) => {
        const value = intl ? intl.formatNumber(tag[field], numberFormat) : Number(tag[field]).toLocaleString(undefined, numberFormat);
        return h("span", { key: field, title: `${value} ${noun}` }, h(Icon, { icon }), value);
      })));
  }

  function HoverCardContent({ kind, id }) {
    const spec = HOVER_CARDS[kind];
    const { data } = api.GQL[spec.query]({ variables: { id } });
    const Card = typeof spec.card === "string" ? component(spec.card) : spec.card;
    const item = data?.[spec.field];
    if (!item || !Card) return h("div", { className: spec.loading ?? "tag-popover-card-placeholder sg-hover-card-loading" });
    if (typeof spec.card !== "string") return h(Card, { [spec.prop]: item });
    return h("div", { className: "tag-popover-card sg-hover-card" }, h(Card, { [spec.prop]: item, zoomIndex: 0 }));
  }

  function HoverCard({ kind, id, className = "sg-hover", children }) {
    const HoverPopover = component("HoverPopover");
    const spec = HOVER_CARDS[kind];
    if (!HoverPopover || !id || typeof api.GQL?.[spec.query] !== "function") return children;
    return h(HoverPopover, {
      className, placement: "top", enterDelay: 500, leaveDelay: 100,
      content: h(HoverCardContent, { kind, id }),
    }, children);
  }

  const TAG_LINKS = { scene: "makeTagScenesUrl", image: "makeTagImagesUrl", scene_marker: "makeTagSceneMarkersUrl" };

  function TagChip({ tag, linkType }) {
    const makeUrl = api.utils?.NavUtils?.[TAG_LINKS[linkType] ?? "makeTagScenesUrl"];
    const to = makeUrl ? makeUrl(tag) : stashPath.tag(tag.id);
    return h(Badge, { className: "tag-item tag-link", variant: "secondary", "data-sort-name": tag.name },
      h(Link, { to }, h(HoverCard, { kind: "tag", id: tag.id, className: null }, tag.name)));
  }

  function PerformerFace({ performer, tiers, check, dropped }) {
    const photo = realImage(performer.image_path);
    const [done, setDone] = useState(null);
    let status = done?.src === photo ? done.kind : null;
    if (keptFaces.has(photo)) status = "ready";
    const showPhoto = photo && status !== "broken";
    const rated = tiers && performer.rating100 > 0;
    const verified = check !== false && (performer.stash_ids || []).length > 0;
    return h("span", { className: "sg-face" },
      h("span", { className: `sg-face-initial sg-drop-media${showPhoto ? "" : " sg-ready"}`, "aria-hidden": "true" }, performer.name.charAt(0).toUpperCase()),
      showPhoto && h("img", {
        className: `sg-performer-image sg-performer-photo sg-drop-media${status ? " sg-ready" : ""}`, src: photo, alt: "", fetchpriority: dropped ? "auto" : "low",
        onLoad: () => {
          keepFace(photo);
          setDone({ src: photo, kind: "ready" });
        },
        onError: () => setDone({ src: photo, kind: "broken" }),
      }),
      rated && h(RatingRing, { rating100: performer.rating100 }),
      verified && h("span", { className: "sg-verified", title: "Verified", "aria-label": "Verified" }, h(Icon, { icon: Solid.faCheck })));
  }

  const STACK = 3;
  const JUST_CREATED_MS = 120_000;

  function PerformerGroup({ performers, date, showAge, tiers, check, onFilter, droppedId, all, onMore, onAsk, ml }) {
    const link = (performer, child) => h(HoverCard, { key: performer.id, kind: "performer", id: performer.id },
      h(Link, { to: stashPath.performer(performer.id), onClickCapture: filterOnClick(onFilter, "performers", performer), "aria-label": performer.name }, child));
    const dropped = performers.find((performer) => performer.id === droppedId);
    const stacked = performers.slice(0, STACK);
    if (dropped && !stacked.includes(dropped)) stacked[STACK - 1] = dropped;
    const named = all || performers.length <= STACK ? performers : performers.slice(0, STACK - 1);
    const hidden = performers.length - named.length;
    const name = (performer) => {
      const age = showAge ? ageOf(performer.birthdate, date) : null;
      return h(React.Fragment, { key: performer.id },
        link(performer, performer.id === droppedId ? h("span", { className: "sg-dropped-name" }, performer.name) : performer.name),
        age && h("span", { className: "sg-performer-age" }, `(${age})`));
    };
    const joiner = (index) => {
      if (index === 0) return null;
      return index === named.length - 1 && !hidden ? " and " : ", ";
    };
    const joined = named.flatMap((performer, index) => [joiner(index), name(performer)]);
    return h("span", { className: "sg-people" },
      h("span", { className: "sg-face-stack" }, stacked.map((performer, index) => h("span", {
        key: performer.id, className: performer.id === droppedId ? "sg-dropped sg-drop" : undefined, style: { zIndex: STACK - index },
      }, link(performer, h(PerformerFace, { performer, tiers, check, dropped: performer.id === droppedId })))),
        h("span", { key: "ask" }, h("button", {
          type: "button", className: `sg-ask-face${ml ? " sg-ml-ring" : ""}`, onClick: onAsk, title: ml ? "Who's this?" : "Add performer (E)", "aria-label": ml ? "Who's this?" : "Add performer",
        }, h("span", { className: ml ? "sg-ml-text" : undefined }, "?")))),
      h("span", { className: "sg-people-names" },
        joined,
        hidden > 0 && h(React.Fragment, null, " and ", h(MoreToggle, { count: hidden, noun: "performers", onClick: onMore }))));
  }
