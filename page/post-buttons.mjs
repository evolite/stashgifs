  const STAR_STEPS = { full: 1, half: 0.5, quarter: 0.25, tenth: 0.1 };
  const ratingShown = (value100, options) => {
    if (value100 == null || value100 <= 0) return "";
    if (options?.type === "decimal") return String(Number((value100 / 10).toFixed(1)));
    const step = STAR_STEPS[String(options?.starPrecision || "full").toLowerCase()] ?? 1;
    return String(Number((Math.round(value100 / 20 / step) * step).toFixed(2)));
  };

  const Regular = api.libraries.FontAwesomeRegular;
  const SWEAT_DROPS = "M22.855.758L7.875 7.024l12.537 9.733c2.633 2.224 6.377 2.937 9.77 1.518c4.826-2.018 7.096-7.576 5.072-12.413C33.232 1.024 27.68-1.261 22.855.758zm-9.962 17.924L2.05 10.284L.137 23.529a7.993 7.993 0 0 0 2.958 7.803a8.001 8.001 0 0 0 9.798-12.65zm15.339 7.015l-8.156-4.69l-.033 9.223c-.088 2 .904 3.98 2.75 5.041a5.462 5.462 0 0 0 7.479-2.051c1.499-2.644.589-6.013-2.04-7.523z";

  const AppIcon = ({ icon }) => h("span", { className: "sg-app-icon", "aria-hidden": "true" }, h(Icon, { icon }));

  function OCountIcon({ sfw }) {
    const SweatDrops = component("SweatDrops");
    if (sfw) return h(AppIcon, { icon: Solid.faThumbsUp });
    return h("span", { className: "sg-app-icon", "aria-hidden": "true" }, SweatDrops ? h(SweatDrops)
      : h("svg", { viewBox: "0 0 36 36", focusable: "false" }, h("path", { fill: "currentColor", d: SWEAT_DROPS })));
  }

  const recentMarkerTags = () => {
    const list = readJSON(RECENT_MARKER_TAGS_KEY, []);
    return Array.isArray(list) ? list.filter((tag) => tag?.id && tag.name) : [];
  };
  const rememberMarkerTag = (tag) => {
    const next = [{ id: tag.id, name: tag.name }, ...recentMarkerTags().filter((was) => String(was.id) !== String(tag.id))].slice(0, 20);
    localStorage.setItem(RECENT_MARKER_TAGS_KEY, JSON.stringify(next));
  };

  async function tagNamed(client, name) {
    const found = (await client.query({ query: FIND_TAG, variables: { name } })).data.findTags.tags[0];
    return found ? found.id : (await client.mutate({ mutation: CREATE_TAG, variables: { name } })).data.tagCreate.id;
  }

  function useMediaBar(box) {
    useEffect(() => {
      const el = box.current;
      if (!el) return undefined;
      const fit = () => {
        const media = el.querySelector("video, img.sg-poster:not(.sg-under)");
        const wide = media?.videoWidth || media?.naturalWidth;
        const high = media?.videoHeight || media?.naturalHeight;
        const shown = wide && high ? Math.min(el.clientWidth, (el.clientHeight * wide) / high) : el.clientWidth;
        el.style.setProperty("--sg-bar", `${Math.max(0, (el.clientWidth - shown) / 2)}px`);
      };
      fit();
      const watcher = new ResizeObserver(fit);
      watcher.observe(el);
      el.addEventListener("loadedmetadata", fit, true);
      el.addEventListener("load", fit, true);
      return () => {
        watcher.disconnect();
        el.removeEventListener("loadedmetadata", fit, true);
        el.removeEventListener("load", fit, true);
      };
    }, []);
  }

  function MarkerButton({ post }) {
    const client = useApolloClient();
    const toast = api.hooks.useToast();
    const [open, setOpen] = useState(false);
    const [made, setMade] = useState(null);
    const [busy, setBusy] = useState(false);
    const target = useRef(null);
    const TagSelect = component("TagSelect");
    const make = async (tag) => {
      if (!tag || busy) return;
      setBusy(true);
      try {
        const own = await tagNamed(client, MARKER_TAG).catch(() => null);
        const input = {
          title: "", scene_id: post.scene.id, primary_tag_id: tag.id, tag_ids: own ? [own] : [],
          seconds: Math.round(post.start * 10) / 10, end_seconds: post.end == null ? null : Math.round(post.end * 10) / 10,
        };
        await client.mutate({ mutation: CREATE_MARKER, variables: { input } });
        rememberMarkerTag(tag);
        setMade(tag.name);
        setOpen(false);
        toast.success(`Marker made: ${tag.name}`);
      } catch (e) {
        toast.error(e);
      } finally {
        setBusy(false);
      }
    };
    const hide = (event) => {
      if (event?.target?.closest?.(".react-select__menu")) return;
      setOpen(false);
    };
    const recent = recentMarkerTags().slice(0, RECENT_MARKER_TAGS);
    return h(React.Fragment, null,
      h(Button, {
        ref: target, variant: "secondary", className: `minimal sg-round sg-mark${made ? " sg-on" : ""}`,
        onClick: () => setOpen((was) => !was), title: made ? `Marker made: ${made}. Click to make another` : "Make a marker of this clip", "aria-expanded": String(open),
      }, h(AppIcon, { icon: Solid.faLocationDot || Solid.faMapMarkerAlt })),
      h(Overlay, { target: target.current, show: open, placement: "left", rootClose: true, onHide: hide },
        (props) => h(Popover, { ...props, id: "sg-mark-popover", className: "sg-rating-popover sg-mark-popover sg-glass" },
          h(Popover.Content, null,
            h("div", { className: "sg-mark-title" }, "Make a marker"),
            recent.length > 0 && h("div", { className: "sg-mark-recent" },
              recent.map((tag) => h(Button, { key: tag.id, variant: "secondary", size: "sm", disabled: busy, onClick: () => make(tag) }, tag.name))),
            TagSelect && h("div", { className: "sg-select" }, h(TagSelect, {
              isMulti: false, values: [], isDisabled: busy, noSelectionString: "Pick its tag",
              onSelect: (items) => make(items[0]),
            }))))));
  }

  const pressed = (on, add, remove, key) => ({ title: `${on ? remove : add} (${key})`, "aria-label": on ? remove : add, "aria-pressed": String(on) });
  const counted = (count, number) => h(Badge, { pill: true, variant: "primary", className: "sg-count" }, count > 0 ? number(count) : "");

  function HeartButtons({ favorite, onFavorite }) {
    return h(Button, {
      variant: "secondary", className: favorite ? "minimal sg-round sg-favorite sg-on" : "minimal sg-round sg-favorite", onClick: onFavorite,
      ...pressed(favorite, "Add to favorites", "Remove from favorites", "F"),
      }, h(AppIcon, { icon: favorite ? Solid.faHeart : Regular.faHeart }));
  }

  function EditPen({ onEdit }) {
    return h(Button, {
      variant: "secondary", size: "sm", className: "minimal sg-edit-pen", onClick: onEdit,
      title: "Edit tags, performers and studio (E)", "aria-label": "Edit tags, performers and studio",
    }, h(Icon, { icon: Solid.faPen }));
  }

  function OrganizedButton({ organized, onOrganized }) {
    return h(Button, {
      variant: "secondary", className: organized ? "minimal sg-round sg-organized sg-on" : "minimal sg-round sg-organized", onClick: onOrganized,
      ...pressed(organized, "Mark as organized", "Unmark as organized", "V"),
    }, h(AppIcon, { icon: Solid.faBox }));
  }

  function ViewsButton({ views, number }) {
    const times = views === 1 ? "time" : "times";
    return h(Button, { variant: "secondary", className: "minimal sg-round sg-views", tabIndex: -1, title: `Played ${number(views)} ${times}` },
      h(AppIcon, { icon: Regular.faEye }), counted(views, number));
  }

  function OpenButton({ post, isImage }) {
    const label = isImage ? "Open the image in Stash" : "Open the scene in Stash";
    return h(Link, { className: "btn btn-secondary minimal sg-round sg-open", to: post.link, title: label, "aria-label": label }, h(AppIcon, { icon: Solid.faUpRightFromSquare }));
  }

  const oLabelOf = (sfw) => (sfw ? "Like" : "Add O");

  function ActionButtons(props) {
    const { post, display, number } = props;
    const buttons = {
      heart: () => h(HeartButtons, props),
      bookmark: () => props.bookmarkable && h(Button, {
        variant: "secondary", className: props.bookmarked ? "minimal sg-round sg-bookmark sg-on" : "minimal sg-round sg-bookmark", onClick: props.onBookmark,
        ...pressed(props.bookmarked, "Add to bookmarks", "Remove from bookmarks", "B"),
      }, h(AppIcon, { icon: props.bookmarked ? Solid.faBookmark : Regular.faBookmark })),
      marker: () => display.markerButton && post.kind === "snippet" && h(MarkerButton, { post }),
      views: () => display.views && props.views != null && h(ViewsButton, { views: props.views, number }),
      oCount: () => display.oCount && h(Button, { variant: "secondary", className: "minimal sg-round sg-o", onClick: props.onO, title: `${oLabelOf(props.sfw)} (O)`, "aria-label": oLabelOf(props.sfw) },
        h(OCountIcon, { sfw: props.sfw }), counted(props.oCount, number)),
      rating: () => display.rating && h(RatingButton, { value100: props.rating, onChange: props.onRate }),
      organized: () => display.organizedButton && h(OrganizedButton, props),
      open: () => display.openButton && h(OpenButton, { post, isImage: props.isImage }),
    };
    return h("div", { className: "sg-reel-actions" }, display.order.map((name) => h(React.Fragment, { key: name }, buttons[name]())));
  }

  function RatingButton({ value100, onChange }) {
    const [open, setOpen] = useState(false);
    const side = useRef(null);
    useEffect(() => {
      if (!open) return undefined;
      const away = (event) => { if (!side.current?.contains(event.target)) setOpen(false); };
      const escape = (event) => { if (event.key === "Escape") setOpen(false); };
      document.addEventListener("pointerdown", away, true);
      document.addEventListener("keydown", escape, true);
      return () => {
        document.removeEventListener("pointerdown", away, true);
        document.removeEventListener("keydown", escape, true);
      };
    }, [open]);
    const { options, wholeStars } = useRatingSystem();
    const RatingSystem = component("RatingSystem");
    const shown = ratingShown(value100, options);
    const choose = (next) => {
      onChange(next);
      if (wholeStars) setOpen(false);
    };
    return h("div", { ref: side, className: "sg-side sg-rate-side" },
      h(Button, {
        variant: "secondary", className: `minimal sg-round sg-rate${shown ? " sg-on" : ""}`,
        onClick: () => setOpen((was) => !was), title: options?.type === "decimal" ? "Rate (1–9, 0)" : "Rate (1–5)", "aria-label": "Rate", "aria-expanded": String(open),
      }, h(AppIcon, { icon: shown ? Solid.faStar : Regular.faStar }), h(Badge, { pill: true, variant: "primary", className: "sg-count" }, shown)),
      h("div", { className: `sg-side-pop sg-rate-pop sg-glass${open ? " sg-open" : ""}`, role: "dialog", "aria-label": "Rating" },
        RatingSystem && h(RatingSystem, { value: value100 ?? null, onSetRating: choose })));
  }

  const RING_RADIUS = 22.5;
  const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
  const RING_CURVE = 3;

  function RatingRing({ rating100 }) {
    const label = `Rated ${rating100}`;
    if (rating100 >= 100) return h("span", { className: "sg-rating-ring sg-rating-full", role: "img", "aria-label": label });
    const step = Math.max(1, Math.round(rating100 / 5)) / 20;
    const filled = RING_LENGTH * Math.max(0.03, Math.expm1(RING_CURVE * step) / Math.expm1(RING_CURVE));
    return h("svg", { className: "sg-rating-ring", width: 52, height: 52, viewBox: "0 0 52 52", role: "img", "aria-label": label },
      h("g", { transform: "translate(26 26) rotate(90)" },
        h("circle", { r: RING_RADIUS, className: "sg-rating-track" }),
        h("circle", { r: RING_RADIUS, className: "sg-rating-fill", strokeDasharray: `${filled.toFixed(2)} ${RING_LENGTH.toFixed(2)}` })));
  }
