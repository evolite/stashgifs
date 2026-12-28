  const FACE_PROBLEMS = {
    plugin_missing: "Performer suggestions need the StashNet plugin.",
    plugin_disabled: "StashNet is turned off in Stash.",
    plugin_outdated: "This StashNet is too old for StashGifs.",
    plugin_unavailable: "Stash can't run the StashNet plugin. Reload plugins in Stash (Settings → Plugins).",
  };
  const faceProblem = (problem) => FACE_PROBLEMS[problem] ?? stashNetProblem(problem).text;
  const feedProblem = faceProblem;
  const COLD_START = new Set(["nothing_liked", "index_empty"]);
  const TAG_LIMIT = 8;

  const StashNetMissing = React.createContext(false);
  const stashNetMissing = (net) => Boolean(net?.fresh && net.problems?.all === "missing");

  function StashNetLink({ className, onClick, children, ...rest }) {
    return React.useContext(StashNetMissing)
      ? h("a", { href: STASHNET_TOPIC, target: "_blank", rel: "noopener noreferrer", className, onClick, ...rest }, children)
      : h(Link, { to: STASHNET_PATH, className, onClick, ...rest }, children);
  }

  const MlBadge = () => h(StashNetLink, { className: "sg-ml-badge", onClick: (event) => event.stopPropagation() }, h("span", { className: "sg-ml-text" }, "StashNet"));

  function withStashNetLinks(text) {
    return text.split(/(StashNet)/).map((part, index) => (part === "StashNet"
      ? h(StashNetLink, { key: index, className: "sg-stashnet-link" }, part)
      : part));
  }

  const NOTHING_READY = { forYou: false, similar: false, search: false, identify: false, text: false, studio: false };
  const STASHNET_GONE = {
    missing: "StashNet isn't installed, is turned off in Stash, or didn't answer.",
    outdated: "This StashNet is too old for StashGifs. Update it in Stash (Settings → Plugins).",
  };
  const readyProblem = (problem) => (problem ? STASHNET_GONE[problem] ?? stashNetProblem(problem).text : null);

  function readiness(health) {
    if (!health) return { ...NOTHING_READY, problems: { all: "missing" } };
    if ((health.api ?? 0) < MIN_STASHNET_API) return { ...NOTHING_READY, problems: { all: "outdated" } };
    const list = health.capabilities || [];
    const faces = health.faces?.problem ?? null;
    const search = health.search?.problem ?? null;
    const ocr = health.search?.ocr;
    const text = ocr?.on !== true ? "ocr_off" : ocr.problem ?? null;
    const all = ["needs_numpy", "ml_unreachable"].includes(faces) ? faces : null;
    return {
      forYou: list.includes("for_you") && !search, similar: list.includes("similar") && !search, search: list.includes("search") && !search,
      identify: list.includes("identify") && !faces, text: list.includes("text") && !text, studio: list.includes("studio") && !all,
      problems: { all, search, faces, text },
    };
  }

  const ANSWER_MS = 10 * 60 * 1000;
  const ANSWERS_KEEP = 200;
  const answers = new Map();
  function askCached(client, args, keepMs = ANSWER_MS) {
    const key = JSON.stringify(args);
    const kept = answers.get(key);
    if (kept && Date.now() - kept.at < keepMs) return kept.asked;
    const asked = askStashNet(client, args).then((answer) => {
      if (!answer || answer.problem) answers.delete(key);
      return answer;
    }, (error) => {
      answers.delete(key);
      throw error;
    });
    answers.delete(key);
    answers.set(key, { at: Date.now(), asked });
    if (answers.size > ANSWERS_KEEP) answers.delete(answers.keys().next().value);
    return asked;
  }

  const SIMILAR_TYPES = ["scene", "marker", "image"];
  const SIMILAR_LIMIT = 80;
  const similarTo = (client, item) => askCached(client, { mode: "similar", item, types: SIMILAR_TYPES, limit: SIMILAR_LIMIT, offset: 0 })
    .then((answer) => answer?.results || [], () => []);

  const PLUGINS_ON = gql(`query StashGifsPlugins { plugins { id enabled } }`);
  const stashNetInstalled = (client) => client.query({ query: PLUGINS_ON, fetchPolicy: "network-only" })
    .then(({ data }) => data.plugins.some((plugin) => plugin.id === "stashnet" && plugin.enabled), () => true);

  const HEALTH_MS = 30 * 60 * 1000;
  const HEALTH_RETRY_MS = 15 * 1000;
  function useStashNet(client) {
    const [caps, setCaps] = useState(() => {
      const kept = readJSON(CAPS_KEY, null);
      if (!kept) return undefined;
      const missing = kept.problems?.all === "missing";  // kept by an older StashGifs: ask again
      return !missing && Date.now() - (kept.checkedAt || 0) < HEALTH_MS ? { ...kept, fresh: true } : kept;
    });
    const [round, setRound] = useState(0);
    useEffect(() => {
      if (caps?.fresh) return undefined;
      let live = true;
      let timer;
      // no answer (StashNet updating or reloading, Stash busy) is shown but never kept, and asked again soon
      const ask = () => stashNetInstalled(client).then((installed) => {
        if (!installed) return readiness(null);
        return askCached(client, { mode: "health" }, HEALTH_MS).then((health) => {
          if (!health) throw new Error("no answer");
          return readiness(health);
        });
      });
      const check = (wait) => ask().then((found) => {
        try { localStorage.setItem(CAPS_KEY, JSON.stringify({ ...found, checkedAt: Date.now() })); } catch { }
        if (live) setCaps({ ...found, fresh: true });
      }).catch(() => {
        if (!live) return;
        setCaps({ ...readiness(null), fresh: true });
        timer = setTimeout(() => check(Math.min(wait * 2, HEALTH_MS)), wait);
      });
      check(HEALTH_RETRY_MS);
      return () => { live = false; clearTimeout(timer); };
    }, [client, round]);
    // ask StashNet again now, past the kept answer (Settings → Check again)
    const recheck = useCallback(() => {
      answers.delete(JSON.stringify({ mode: "health" }));
      setCaps((was) => (was ? { ...was, fresh: false } : was));
      setRound((n) => n + 1);
    }, []);
    return useMemo(() => caps && { ...caps, recheck }, [caps, recheck]);
  }

  const TAG_LOOKALIKES = 25;
  const TAG_SPREAD = 0.02;
  const TAG_MIN_SHARE = 0.15;
  const TAG_SHOWN = 5;

  async function suggestTags(client, item) {
    const self = (hit) => hit.type === item.type && String(hit.id) === String(item.id);
    const hits = (await similarTo(client, item)).filter((hit) => (hit.type === "marker" || hit.type === "image") && !self(hit)).slice(0, TAG_LOOKALIKES);
    if (hits.length === 0) return [];
    const markers = hits.filter((hit) => hit.type === "marker").map((hit) => hit.id);
    const images = hits.filter((hit) => hit.type === "image").map((hit) => hit.id);
    const { data } = await client.query({
      query: ITEM_TAGS, variables: { markers, images, withMarkers: markers.length > 0, withImages: images.length > 0 },
    });
    const tagsOf = new Map([
      ...(data.findSceneMarkers?.scene_markers || []).map((marker) => [`marker:${marker.id}`, [marker.primary_tag, ...marker.tags].filter(Boolean)]),
      ...(data.findImages?.images || []).map((image) => [`image:${image.id}`, image.tags]),
    ]);
    const best = hits[0].score;
    const totals = new Map();
    let weight = 0;
    for (const hit of hits) {
      const score = Math.exp((hit.score - best) / TAG_SPREAD);
      weight += score;
      for (const tag of new Map((tagsOf.get(`${hit.type}:${hit.id}`) || []).map((tag) => [tag.id, tag])).values()) {
        const entry = totals.get(tag.id) ?? { id: tag.id, name: tag.name, share: 0 };
        entry.share += score;
        totals.set(tag.id, entry);
      }
    }
    return [...totals.values()].map((tag) => ({ ...tag, share: tag.share / weight })).sort((a, b) => b.share - a.share);
  }

  const GUESS_QUERIES = {
    tag: gql(`query StashGifsGuessTags { findTags(filter: { per_page: 30, sort: "scenes_count", direction: DESC }) { tags { name } } }`),
    performer: gql(`query StashGifsGuessPerformers { findPerformers(filter: { per_page: 30, sort: "scenes_count", direction: DESC }) { performers { name } } }`),
  };
  const guessWords = {};
  const loadGuessWords = (client, kind) => (guessWords[kind] ??= client.query({ query: GUESS_QUERIES[kind] })
    .then(({ data }) => (kind === "tag" ? data.findTags.tags : data.findPerformers.performers).map((entry) => entry.name).filter((name) => name.length <= 18))
    .catch(() => []));

  const guessPause = (calm, partly) => {
    if (!calm) return 700;
    return partly ? 500 + Math.random() * 400 : 1300 + Math.random() * 700;
  };

  function typist(setText, start = "", held = null) {
    const state = { text: start, timer: null, live: true, guessing: false };
    const sleep = (ms) => new Promise((resolve) => { state.timer = setTimeout(resolve, ms); });
    const whileHeld = async () => {
      if (!state.live || !state.guessing || !held?.current) return;
      await sleep(150);
      return whileHeld();
    };
    const wait = async (ms) => {
      await sleep(ms);
      await whileHeld();
    };
    const show = (next) => {
      state.text = next;
      setText(next);
    };
    const type = async (word, pace = 60, length = 1) => {
      if (length > word.length || !state.live) return;
      show(word.slice(0, length));
      await wait(pace + Math.random() * pace);
      return type(word, pace, length + 1);
    };
    const erase = async () => {
      if (state.text.length === 0 || !state.live) return;
      show(state.text.slice(0, -1));
      await wait(30);
      return erase();
    };
    const guessRound = async (pool, last, calm) => {
      const word = pickOther(pool, last);
      const partly = calm && word.length > 5 && Math.random() < 0.5;
      await type(partly ? word.slice(0, Math.max(3, Math.round(word.length * (0.35 + Math.random() * 0.45)))) : word, calm ? 110 : 60);
      await wait(guessPause(calm, partly));
      await erase();
      await wait(calm ? 500 + Math.random() * 600 : 250);
      return word;
    };
    const guessLoop = (words, fallback, calm = false) => new Promise((resolve) => {
      const pool = words.length > 0 ? words : [fallback];
      state.guessing = true;
      const next = (last) => {
        if (!state.live) return resolve();
        guessRound(pool, last, calm).then(next, resolve);
      };
      next(null);
    });
    const stop = () => {
      state.live = false;
      clearTimeout(state.timer);
    };
    return { live: () => state.live, wait, show, type, erase, guessLoop, stop };
  }

  function GuessText({ kind, active, paused = false, still: stillText, target }) {
    const client = useApolloClient();
    const [typed, setTyped] = useState("");
    const typedRef = useRef("");
    const held = useRef(paused);
    held.current = paused;
    const still = stillMotion();
    const [settling, setSettling] = useState(false);
    useEffect(() => {
      if (active || still || target || !typedRef.current) return undefined;
      const rest = stillText.replace(/\?$/, "");
      if (typedRef.current === rest) return undefined;
      setSettling(true);
      const writer = typist((text) => {
        typedRef.current = text;
        setTyped(text);
      }, typedRef.current);
      void (async () => {
        await writer.erase();
        await writer.wait(120);
        await writer.type(rest, 45);
        if (writer.live()) setSettling(false);
      })();
      return () => {
        writer.stop();
        setSettling(false);
      };
    }, [active, still, target]);
    useEffect(() => {
      if (!active || still) return undefined;
      const writer = typist((text) => {
        typedRef.current = text;
        setTyped(text);
      }, typedRef.current, held);
      void (async () => {
        await writer.erase();
        if (target) {
          await writer.wait(150);
          await writer.type(target);
          return;
        }
        const words = await loadGuessWords(client, kind);
        if (kind === "performer" && writer.live()) {
          await writer.wait(150);
          await writer.type(stillText.replace(/\?$/, ""), 70);
          await writer.wait(1400);
          await writer.erase();
          await writer.wait(400);
        }
        if (writer.live()) await writer.guessLoop(words, stillText, kind === "performer");
      })();
      return writer.stop;
    }, [client, kind, active, still, target]);
    if ((!active && !settling) || still) return h("span", null, kind === "performer" && target && !target.endsWith("?") ? `${target}?` : target || stillText);
    return h("span", { "aria-label": target || stillText },
      h("span", { "aria-hidden": "true" }, typed),
      !settling && h("span", { className: `sg-tag-caret${paused && !target ? " sg-held" : ""}`, "aria-hidden": "true" }),
      kind === "performer" && typed && !typed.endsWith("?") && h("span", { "aria-hidden": "true" }, "?"));
  }


  function SuggestedTags({ looking, paused = false, tags, onAdd, renderAdded, divided }) {
    const held = useRef(paused);
    held.current = paused;
    const client = useApolloClient();
    const [typed, setTyped] = useState("");
    const [cursor, setCursor] = useState(looking ? "hash" : null);
    const [revealed, setRevealed] = useState(() => new Set());
    const revealedRef = useRef(revealed);
    const typedRef = useRef("");
    const tagsRef = useRef(tags);
    tagsRef.current = tags;
    const still = stillMotion();
    const tagsKey = tags.map((tag) => tag.id).join(",");
    useEffect(() => {
      if (still) return undefined;
      const writer = typist((text) => {
        typedRef.current = text;
        setTyped(text);
      }, typedRef.current, held);
      const { live, wait, show, type, erase } = writer;
      void (async () => {
        await erase();
        if (looking) {
          setCursor("hash");
          await writer.guessLoop(await loadGuessWords(client, "tag"), "looking");
          return;
        }
        const reveal = async (index) => {
          const tag = tagsRef.current[index];
          if (!tag || !live()) return;
          if (!revealedRef.current.has(tag.id)) {
            setCursor("hash");
            await type(tag.name);
            if (!live()) return;
            revealedRef.current = new Set([...revealedRef.current, tag.id]);
            setRevealed(revealedRef.current);
            show("");
            await wait(250);
          }
          return reveal(index + 1);
        };
        await reveal(0);
        if (!live()) return;
        await wait(200);
        if (!live()) return;
        setCursor((was) => (was ? "caret" : null));
        await wait(450);
        if (live()) setCursor(null);
      })();
      return writer.stop;
    }, [client, looking, tagsKey, still]);
    const wrap = (key, child) => h("span", { key, className: "sg-tag" }, h(Badge, { className: "tag-item", variant: "secondary" }, child));
    const shown = still && !looking ? tags : tags.filter((tag) => revealed.has(tag.id));
    const typing = still ? looking : Boolean(cursor);
    if (shown.length === 0 && !typing) return null;
    return h(React.Fragment, null,
      divided && h("span", { className: "sg-tag-divider", "aria-hidden": "true" }, "|"),
      shown.map((tag) => (tag.added ? renderAdded(tag) : wrap(`suggested:${tag.id}`, h("button", {
        type: "button", className: "sg-tag-suggested", onClick: () => onAdd(tag),
        title: `Suggested from similar posts (${Math.round(tag.share * 100)}% of them have it). Click to add.`, "aria-label": `Add suggested tag ${tag.name}`,
      }, h("span", { className: "sg-ml-text" }, "#"), tag.name)))),
      typing && wrap("typing", h("span", {
        className: "sg-tag-suggested sg-tag-guess", title: looking ? "Looking for tags in what is on screen" : undefined,
        "aria-label": looking ? "Looking for tags" : undefined,
      }, cursor !== "caret" && h("span", { className: "sg-ml-text" }, "#"), h("span", { "aria-hidden": "true" }, still ? "…" : typed), h("span", { className: `sg-tag-caret${paused && looking ? " sg-held" : ""}`, "aria-hidden": "true" }))));
  }

  const firstItem = (answer) => (answer && !answer.problem ? answer.items?.[0] ?? null : null);
  const readText = (client, item) => askCached(client, { mode: "text", item: { type: item.type, id: item.id }, names: ["performer"] }).then(firstItem, () => null);
  const readStudio = (client, item) => askCached(client, { mode: "studio", item: { type: item.type, id: item.id } }).then(firstItem, () => null);
  const hasStudio = (read) => Boolean(read) && "guess" in read;

  const readItemOf = (post) => {
    if (post.kind === "image") return { type: "image", id: post.image.id };
    return post.scene ? { type: "scene", id: post.scene.id } : null;
  };

  async function checkedGuess(client, read, studio) {
    const guess = read?.guess?.sure && read.guess.id !== studio?.id ? read.guess : null;
    if (!guess) return null;
    const family = await client.query({ query: STUDIO_FAMILY, variables: { id: guess.id } }).catch(() => null);
    const found = family?.data?.findStudio;
    if (studio && !read.studio?.host) {
      const related = found && (found.parent_studio?.id === studio.id || found.child_studios.some((child) => child.id === studio.id));
      if (related || guess.how !== "watermark") return null;
    }
    return found?.image_path ? { ...guess, image_path: found.image_path } : guess;
  }

  async function readPost(client, item, studio) {
    let read = await readText(client, item);
    if (!hasStudio(read)) read = (await readStudio(client, item)) ?? read;
    const guess = await checkedGuess(client, read, studio);
    const known = read?.new_studio;
    const newStudio = !guess && known && !sameName(known.name, studio?.name) ? { ...known, id: null } : null;
    return { studio: guess ?? newStudio, replaces: guess && read.studio && !read.studio.host ? read.studio : null, replacesHost: Boolean(guess && read.studio?.host) };
  }

  async function resolveStudio(client, wanted) {
    if (wanted.id) return { studio: { id: wanted.id, name: wanted.name, image_path: wanted.image_path }, created: false };
    const find = async (filter) => (await client.query({ query: FIND_STUDIO, variables: { filter }, fetchPolicy: "network-only" }))
      .data.findStudios.studios[0];
    const byName = (name) => find({ name: { value: name, modifier: "EQUALS" } });
    const existing = (wanted.stash_id && await find({ stash_ids_endpoint: { endpoint: wanted.endpoint, stash_ids: [wanted.stash_id], modifier: "EQUALS" } }))
      || await byName(wanted.name);
    if (existing) return { studio: existing, created: false };
    const parent = wanted.parent ? await byName(wanted.parent) : null;
    const input = {
      name: wanted.name, urls: (wanted.sites || []).map((site) => `https://${site}`),
      stash_ids: wanted.stash_id ? [{ endpoint: wanted.endpoint, stash_id: wanted.stash_id }] : [], ...(parent && { parent_id: parent.id }),
    };
    return { studio: (await client.mutate({ mutation: CREATE_STUDIO, variables: { input } })).data.studioCreate, created: true };
  }
