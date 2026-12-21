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

  function MobileRail({ post, display, isImage, number, favorite, toggleFavorite, bookmarkable, bookmarked, toggleBookmark, views, oCount, organized, toggleOrganized, sfw, addO, rating, rate }) {
    return h("div", { className: "sg-m-rail" },
      h(ActionButtons, {
        post, display, isImage, number, favorite, onFavorite: toggleFavorite, bookmarkable, bookmarked, onBookmark: toggleBookmark,
        views, oCount, organized, onOrganized: toggleOrganized, sfw, onO: addO, rating, onRate: rate,
      }));
  }

  function MobileFaces({ performers, faces, check, onAsk, onFilter, droppedId }) {
    return h("div", { className: "sg-m-faces" },
      performers.slice(0, MOBILE_FACES).map((performer) => h("button", {
        key: performer.id, type: "button", className: "sg-m-face", "aria-label": `Show more of ${performer.name}`, onClick: () => onFilter("performers", performer),
      }, h(PerformerFace, { performer, check, dropped: performer.id === droppedId }))),
      faces && h("button", { type: "button", className: "sg-m-face sg-m-ask", onClick: onAsk, "aria-label": "Who's this?" }, "?"));
  }

  function MobileInfo({ post, display, performers, faces, askFaces, onFilter, droppedId, studio, shownTitle, shownTags, onMore, onEdit }) {
    const names = performers.map((performer) => performer.name).join(", ");
    const hidden = Math.max(0, shownTags.length - MOBILE_TAGS);
    const when = [display.studio && studio?.name, post.date].filter(Boolean).join(" · ");
    return h("div", { className: "sg-m-info" },
      (performers.length > 0 || faces) && h(MobileFaces, { performers, faces, check: display.check, onAsk: askFaces, onFilter, droppedId }),
      names && h("button", { type: "button", className: "sg-m-line sg-m-names", onClick: onMore }, names),
      when && h("button", { type: "button", className: "sg-m-line sg-m-when", onClick: () => (studio ? onFilter("studios", studio) : onMore()) }, when),
      display.title && shownTitle && h("button", { type: "button", className: "sg-m-line sg-m-title", onClick: onMore }, shownTitle),
      h("div", { className: "sg-m-tags" },
        h(EditPen, { onEdit }),
        shownTags.slice(0, MOBILE_TAGS).map((tag) => h("button", { key: tag.id, type: "button", className: "sg-m-tag", onClick: () => onFilter("tags", tag) }, tag.name)),
        hidden > 0 && h("button", { type: "button", className: "sg-m-tag", onClick: onMore, "aria-label": `${hidden} more tags` }, `+${hidden}`)));
  }

  function MobilePost(model) {
    const { post, box, mediaProps, paused, held, playback, active, setEditing, toggleFavorite, favorite, tapPause, asking, askFaces, suggested,
      seek, grab, drag, fill, closeFaces, checkLater, noFace, addMatch, setSuggested, rejected, faces, people, autoNote, undoAuto, dismissAuto } = model;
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
        h(AutoAdded, { note: autoNote, onUndo: undoAuto, onDismiss: dismissAuto }),
      h("div", { className: "sg-m-fade", "aria-hidden": "true" }),
      h(MobileInfo, { ...model, onMore: () => setDetails(true), onEdit: () => { setDetails(true); setEditing(true); } }),
      h(MobileRail, model),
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
