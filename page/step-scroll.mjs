  const GESTURE_GAP_MS = 150;
  const RATE_WINDOW_MS = 50;
  const SETTLE_MS = 700;
  const GLIDE_MS = 110;

  function scrollSpeedOf(settings) {
    if (settings.scrollSpeed) return settings.scrollSpeed;
    return settings.fastScroll === true ? "fast" : "default";
  }

  function wheelGestures() {
    let gesture = null;
    let samples = [];
    return (event) => {
      const size = Math.abs(event.deltaY);
      samples = samples.filter(([at]) => event.timeStamp - at < RATE_WINDOW_MS).concat([[event.timeStamp, size]]);
      const rate = samples.reduce((sum, [, one]) => sum + one, 0) / RATE_WINDOW_MS;
      const direction = Math.sign(event.deltaY);
      const fresh = !gesture || event.timeStamp - gesture.at > GESTURE_GAP_MS || direction !== gesture.direction
        || (gesture.low <= gesture.peak / 4 && rate >= Math.max(0.5, gesture.low * 2));
      if (fresh) gesture = { direction, peak: rate, low: rate };
      else if (rate >= gesture.peak) Object.assign(gesture, { peak: rate, low: rate });
      else gesture.low = Math.min(gesture.low, rate);
      gesture.at = event.timeStamp;
      return fresh ? direction : 0;
    };
  }

  function scrollsInside(target, scroller) {
    for (let element = target; element && element !== scroller; element = element.parentElement) {
      if (element.scrollHeight > element.clientHeight && /auto|scroll/.test(getComputedStyle(element).overflowY)) return true;
    }
    return false;
  }

  function glide(element, top, frame, done) {
    const from = element.scrollTop;
    let began = null;
    const draw = (now) => {
      began ??= now;
      const share = Math.min(1, (now - began) / GLIDE_MS);
      element.scrollTop = from + (top - from) * (1 - (1 - share) ** 3);
      if (share < 1) frame.current = requestAnimationFrame(draw);
      else done();
    };
    frame.current = requestAnimationFrame(draw);
  }

  function useStepScroll(scroller, speed) {
    const pending = useRef(null);
    const timer = useRef(null);
    const frame = useRef(0);
    const settle = useCallback(() => {
      cancelAnimationFrame(frame.current);
      clearTimeout(timer.current);
      pending.current = null;
      if (scroller.current) scroller.current.style.scrollSnapType = "";
    }, []);
    const step = useCallback((direction) => {
      const element = scroller.current;
      const page = element?.clientHeight;
      if (!page) return;
      const from = pending.current ?? Math.round(element.scrollTop / page);
      const last = Math.round((element.scrollHeight - page) / page);
      const next = Math.min(last, Math.max(0, from + direction));
      if (Math.abs(next * page - element.scrollTop) < 1) {
        settle();
        return;
      }
      pending.current = next;
      element.style.scrollSnapType = "none";
      cancelAnimationFrame(frame.current);
      const still = speed === "instant" || isLiteDevice() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (speed === "fast" && !still) glide(element, next * page, frame, settle);
      else element.scrollTo({ top: next * page, behavior: still ? "instant" : "smooth" });
      clearTimeout(timer.current);
      timer.current = setTimeout(settle, SETTLE_MS);
    }, [speed, settle]);
    useEffect(() => {
      const element = scroller.current;
      if (!element) return undefined;
      const gestured = wheelGestures();
      const onWheel = (event) => {
        if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || scrollsInside(event.target, element)) return;
        event.preventDefault();
        const direction = gestured(event);
        if (direction) step(direction);
      };
      const onScrollEnd = () => {
        if (pending.current !== null && Math.abs(pending.current * element.clientHeight - element.scrollTop) < 1) settle();
      };
      element.addEventListener("wheel", onWheel, { passive: false });
      element.addEventListener("scrollend", onScrollEnd);
      element.addEventListener("touchstart", settle, { passive: true });
      return () => {
        element.removeEventListener("wheel", onWheel);
        element.removeEventListener("scrollend", onScrollEnd);
        element.removeEventListener("touchstart", settle);
        settle();
      };
    }, [step, settle]);
    return step;
  }
