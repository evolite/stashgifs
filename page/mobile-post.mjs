  const DOUBLE_TAP_MS = 280;
  const SWIPE_PX = 70;
  const MOBILE_TAGS = 3;
  const MOBILE_FACES = 3;

  function useTaps({ onTap, onDoubleTap, onSwipeLeft }) {
    const last = useRef(0);
    const single = useRef(null);
    const start = useRef(null);
    useEffect(() => () => clearTimeout(single.current), []);
    const own = (event) => !event.target.closest?.("button, a, input, label, .sg-m-rail, .sg-m-info, .sg-progress, .sg-faces-mini");
    return {
      onClick: (event) => {
        if (!own(event)) return;
        const now = Date.now();
        clearTimeout(single.current);
        if (now - last.current < DOUBLE_TAP_MS) {
          last.current = 0;
          onDoubleTap(event);
          return;
        }
        last.current = now;
        single.current = setTimeout(onTap, DOUBLE_TAP_MS);
      },
      onPointerDown: (event) => { start.current = own(event) ? { x: event.clientX, y: event.clientY } : null; },
      onPointerUp: (event) => {
        const from = start.current;
        start.current = null;
        if (!from) return;
        const dx = event.clientX - from.x;
        if (dx < -SWIPE_PX && Math.abs(event.clientY - from.y) < SWIPE_PX / 2) onSwipeLeft();
      },
    };
  }

  function HeartBurst({ at }) {
    if (!at) return null;
    return h("span", { key: at.key, className: "sg-m-burst", style: { left: at.x, top: at.y }, "aria-hidden": "true" }, h(Icon, { icon: Solid.faHeart }));
  }

  function RailButton({ icon, glyph, label, count, on, className = "", onClick }) {
    return h("button", { type: "button", className: `sg-m-rail-button${on ? " sg-on" : ""} ${className}`, onClick, "aria-label": label, "aria-pressed": on === undefined ? undefined : String(on) },
      h("span", { className: "sg-m-rail-icon" }, glyph ?? h(Icon, { icon })),
      h("span", { className: "sg-m-rail-count" }, count));
  }

  function MobileRail({ display, number, favorite, toggleFavorite, rating, rate, oCount, sfw, addO, bookmarkable, bookmarked, toggleBookmark, onMore }) {
    return h("div", { className: "sg-m-rail" },
      h(RailButton, { icon: favorite ? Solid.faHeart : Regular.faHeart, label: favorite ? "Remove from favorites" : "Add to favorites", on: favorite, className: "sg-favorite", onClick: toggleFavorite }),
      display.rating && h("div", { className: "sg-m-rail-rate" }, h(RatingButton, { value100: rating, onChange: rate })),
      display.oCount && h(RailButton, { glyph: h(OCountIcon, { sfw }), label: oLabelOf(sfw), count: oCount > 0 ? number(oCount) : "", onClick: addO }),
      bookmarkable && h(RailButton, { icon: bookmarked ? Solid.faBookmark : Regular.faBookmark, label: bookmarked ? "Remove from bookmarks" : "Add to bookmarks", on: bookmarked, onClick: toggleBookmark }),
      h(RailButton, { icon: Solid.faEllipsis, label: "More about this post", count: "More", onClick: onMore }));
  }

  function MobileFaces({ performers, faces, onAsk, onFilter, droppedId }) {
    return h("div", { className: "sg-m-faces" },
      performers.slice(0, MOBILE_FACES).map((performer) => h("button", {
        key: performer.id, type: "button", className: "sg-m-face", "aria-label": `Show more of ${performer.name}`, onClick: () => onFilter("performers", performer),
      }, h(PerformerFace, { performer, dropped: performer.id === droppedId }))),
      faces && h("button", { type: "button", className: "sg-m-face sg-m-ask", onClick: onAsk, "aria-label": "Who's this?" }, "?"));
  }

  function MobileInfo({ post, display, performers, faces, askFaces, onFilter, droppedId, studio, shownTitle, shownTags, onMore }) {
    const names = performers.map((performer) => performer.name).join(", ");
    const hidden = Math.max(0, shownTags.length - MOBILE_TAGS);
    const when = [display.studio && studio?.name, post.date].filter(Boolean).join(" · ");
    return h("div", { className: "sg-m-info" },
      (performers.length > 0 || faces) && h(MobileFaces, { performers, faces, onAsk: askFaces, onFilter, droppedId }),
      names && h("button", { type: "button", className: "sg-m-line sg-m-names", onClick: onMore }, names),
      when && h("button", { type: "button", className: "sg-m-line sg-m-when", onClick: () => (studio ? onFilter("studios", studio) : onMore()) }, when),
      display.title && shownTitle && h("button", { type: "button", className: "sg-m-line sg-m-title", onClick: onMore }, shownTitle),
      shownTags.length > 0 && h("div", { className: "sg-m-tags" },
        shownTags.slice(0, MOBILE_TAGS).map((tag) => h("button", { key: tag.id, type: "button", className: "sg-m-tag", onClick: () => onFilter("tags", tag) }, tag.name)),
        hidden > 0 && h("button", { type: "button", className: "sg-m-tag", onClick: onMore, "aria-label": `${hidden} more tags` }, `+${hidden}`)));
  }

  function MobilePost(model) {
    const { post, box, mediaProps, paused, held, playback, active, display, setEditing, toggleFavorite, favorite, tapPause, asking, askFaces, suggested,
      seek, grab, drag, fill, closeFaces, checkLater, noFace, addMatch, setSuggested, rejected, faces, people } = model;
    const [details, setDetails] = useState(false);
    const [burst, setBurst] = useState(null);
    useEffect(() => { if (!active) setDetails(false); }, [active]);
    const closeDetails = useCallback(() => {
      setDetails(false);
      setEditing(false);
    }, [setEditing]);
    const taps = useTaps({
      onTap: tapPause,
      onDoubleTap: (event) => {
        const rect = box.current.getBoundingClientRect();
        setBurst({ key: Date.now(), x: event.clientX - rect.left, y: event.clientY - rect.top });
        if (!favorite) toggleFavorite();
      },
      onSwipeLeft: () => setDetails(true),
    });
    return h("section", { className: `sg-reel-post sg-m-post sg-kind-${post.kind}`, ref: box, "data-post": post.key, ...taps },
      h(PostMedia, mediaProps),
      h(PausedButton, { show: paused && playback && !held, onClick: tapPause }),
      h(HeartBurst, { at: burst }),
      h(LaterFace, { asking, suggested, onClick: askFaces }),
      h("div", { className: "sg-m-fade", "aria-hidden": "true" }),
      h(MobileInfo, { ...model, onMore: () => setDetails(true) }),
      h(MobileRail, { ...model, onMore: () => setDetails(true) }),
      h(Progress, { show: Boolean(playback), onClick: seek, onPointerDown: grab, onPointerMove: drag, fill }),
      asking && !asking.later && h(FaceDialog, {
        load: asking.load, preview: asking.preview, genders: faces?.genders, onAdd: addMatch, onClose: () => closeFaces(), onLater: checkLater, onNo: noFace,
        onEdit: () => { closeFaces(); setDetails(true); setEditing(true); }, declinedBefore: asking.declined, tagged: people.length, onShown: setSuggested,
        startAt: suggested && { id: suggested.id, url: suggested.lookUrl },
        onReject: (id) => rejected.current.add(id),
        onUnreject: (id) => rejected.current.delete(id),
      }),
      h(MobileDetails, { ...model, open: details, onClose: closeDetails }));
  }
