  const PLAYER_POOL = 8;
  const PLAYER_EVENTS = { click: "onClick", timeupdate: "onTimeUpdate", ended: "onEnded", playing: "onPlaying", error: "onError", loadeddata: "onLoadedData", waiting: "onWaiting", canplay: "onCanPlay", pause: "onPause" };
  const needsUnlockedPlayers = /iPad|iPhone|iPod|Android/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const players = new Set();
  const idlePlayers = [];
  const unlocked = new WeakSet();

  function newPlayer() {
    const element = document.createElement("video");
    players.add(element);
    return element;
  }

  function unlockPlayers() {
    while (players.size < PLAYER_POOL) idlePlayers.push(newPlayer());
    for (const element of players) {
      if (unlocked.has(element)) continue;
      unlocked.add(element);
      if (element.getAttribute("src") && !element.paused) element.play().catch(() => {});
      else element.load();
    }
  }

  if (needsUnlockedPlayers) {
    document.addEventListener("click", unlockPlayers, true);
    document.addEventListener("keydown", unlockPlayers, true);
  }

  function PooledVideo({ videoRef, src, poster, loop, preload, ...handlers }) {
    const host = useRef(null);
    const player = useRef(null);
    const latest = useRef(handlers);
    latest.current = handlers;
    useLayoutEffect(() => {
      const element = idlePlayers.pop() ?? newPlayer();
      const listeners = Object.entries(PLAYER_EVENTS).map(([type, name]) => [type, (event) => latest.current[name]?.(event)]);
      player.current = element;
      Object.assign(element, { playsInline: true, muted: true, loop, preload, poster, src });
      element.setAttribute("playsinline", "");
      for (const [type, listener] of listeners) element.addEventListener(type, listener);
      host.current.appendChild(element);
      videoRef(element);
      return () => {
        for (const [type, listener] of listeners) element.removeEventListener(type, listener);
        element.pause();
        videoRef(null);
        element.remove();
        player.current = null;
        idlePlayers.push(element);
      };
    }, [src]);
    useLayoutEffect(() => { Object.assign(player.current, { loop, preload, poster }); }, [loop, preload, poster]);
    return h("span", { className: "sg-player", ref: host });
  }
