  const LIKES_KEY = "stashgifs-foryou-likes";
  const LIKES_MAX = 200;
  const ECHO_SHARE = 0.3;

  function engagement(seconds, duration) {
    if (seconds < 1) return 0;
    if (!duration || duration <= 0) {
      if (seconds >= 8) return 1;
      return seconds < 2 ? -0.5 : 0;
    }
    const watched = seconds / duration;
    if (watched >= 1.5) return 1.5;
    if (watched >= 0.8 || seconds >= 30) return 1;
    return seconds < 3 && watched < 0.3 ? -1 : 0;
  }

  const WATCH_KEY = "stashgifs-watch-lengths";
  const WATCH_KEPT = 100;
  const WATCH_MIN = 20;
  const WATCH_TOP = 0.2;
  const LENGTHS = [10, 30, 120, 600];

  function lengthGroup(duration) {
    if (!duration || duration <= 0) return "image";
    const at = LENGTHS.findIndex((limit) => duration < limit);
    return String(at < 0 ? LENGTHS.length : at);
  }

  function watchedWell(seconds, duration, score) {
    const groups = readJSON(WATCH_KEY, {}) || {};
    const group = lengthGroup(duration);
    const past = groups[group] || [];
    groups[group] = [...past, seconds].slice(-WATCH_KEPT);
    try {
      localStorage.setItem(WATCH_KEY, JSON.stringify(groups));
    } catch {
      return score >= 1;
    }
    if (past.length < WATCH_MIN) return score >= 1;
    const sorted = [...past].sort((a, b) => a - b);
    return score > 0 && seconds > sorted[Math.floor(sorted.length * (1 - WATCH_TOP))];
  }

  function noteLike(post) {
    if (!post.similar) return;
    const key = `${post.similar.type}:${post.similar.id}`;
    const list = (readJSON(LIKES_KEY, []) || []).filter((like) => `${like.type}:${like.id}` !== key);
    list.push({ type: post.similar.type, id: String(post.similar.id), signal: "like" });
    try {
      localStorage.setItem(LIKES_KEY, JSON.stringify(list.slice(-LIKES_MAX)));
    } catch {
      return;
    }
  }
  function sentLikes(sent) {
    const done = new Set(sent.map((like) => `${like.type}:${like.id}`));
    try {
      localStorage.setItem(LIKES_KEY, JSON.stringify((readJSON(LIKES_KEY, []) || []).filter((like) => !done.has(`${like.type}:${like.id}`))));
    } catch {
      return;
    }
  }

  function mlTypes(content) {
    const types = [];
    if (content.markers) types.push("marker");
    if (content.images) types.push("image");
    if (content.shortform || content.snippets || content.previews) types.push("scene");
    return types.length > 0 ? types : ["marker", "image", "scene"];
  }

  function mlShares(types) {
    return Object.fromEntries(types.map((type) => [type, 1 / types.length]));
  }

  function pickByShare(hits, used, take, shares) {
    const want = Object.fromEntries(Object.entries(shares).map(([type, share]) => [type, Math.round(take * share)]));
    const out = [];
    for (let i = 0; i < hits.length && out.length < take; i++) {
      if (used.has(i) || !want[hits[i].type] || want[hits[i].type] <= 0) continue;
      want[hits[i].type] -= 1;
      used.add(i);
      out.push(hits[i]);
    }
    for (let i = 0; i < hits.length && out.length < take; i++) {
      if (used.has(i)) continue;
      used.add(i);
      out.push(hits[i]);
    }
    return out;
  }
