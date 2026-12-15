  const FACE_PROBLEMS = {
    plugin_missing: "Performer suggestions need the StashNet plugin.",
    plugin_disabled: "StashNet is turned off in Stash.",
    plugin_outdated: "This StashNet is too old for StashGifs.",
    plugin_unavailable: "Stash can't run the StashNet plugin. Reload plugins in Stash (Settings → Plugins).",
  };
  const faceProblem = (problem) => FACE_PROBLEMS[problem] ?? stashNetProblem(problem).text;
  const feedProblem = faceProblem;
  const COLD_START = new Set(["nothing_liked", "index_empty"]);
  const MAX_EDGE = 1280;
  const FACE_LIMIT = 3;
  const HANDLE_SURE = 0.9;
  const LOOK_AGAIN_MS = 3000;
  const TAG_LIMIT = 8;
  const AUTO_EVERY = 2500;
  const AUTO_FIRST = 500;
  const QUIET_AFTER_CLOSE = 30_000;
  const QUIET_AFTER_NONE = 10_000;

  function withStashNetLinks(text) {
    return text.split(/(StashNet)/).map((part, index) => (part === "StashNet"
      ? h(Link, { key: index, to: STASHNET_PATH, className: "sg-stashnet-link" }, part)
      : part));
  }

  function captureFrame(root) {
    if (!root) return null;
    const video = [...root.querySelectorAll("video")].find((element) => element.readyState >= 2 && element.videoWidth > 0);
    const image = [...root.querySelectorAll("img")]
      .filter((element) => element.complete && element.naturalWidth > 0)
      .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight)[0];
    const source = video ?? image;
    if (!source) return null;
    const width = video ? video.videoWidth : image.naturalWidth;
    const height = video ? video.videoHeight : image.naturalHeight;
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  const jpegOf = (canvas, quality) => canvas.toDataURL("image/jpeg", quality).split(",")[1];

  function cropFace(frame, box) {
    if (box.length < 4) return null;
    const [x1, y1, x2, y2] = box;
    const side = Math.min(Math.max(x2 - x1, y2 - y1) * 1.3, frame.width, frame.height);
    if (!(side > 0)) return null;
    const left = Math.min(Math.max(0, (x1 + x2) / 2 - side / 2), frame.width - side);
    const top = Math.min(Math.max(0, (y1 + y2) / 2 - side / 2), frame.height - side);
    const out = document.createElement("canvas");
    out.width = 256;
    out.height = 256;
    out.getContext("2d")?.drawImage(frame, left, top, side, side, 0, 0, 256, 256);
    return { src: out.toDataURL("image/jpeg", 0.9), whole: false };
  }

  function smallFrame(frame) {
    const out = document.createElement("canvas");
    out.width = 320;
    out.height = Math.round(320 * frame.height / frame.width);
    out.getContext("2d")?.drawImage(frame, 0, 0, out.width, out.height);
    return { src: out.toDataURL("image/jpeg", 0.85), whole: true };
  }

  const sameName = (a, b) => Boolean(a && b) && a.trim().toLowerCase() === b.trim().toLowerCase();
  function onPost(match, people) {
    const ids = new Set((match.stash_ids || []).map((id) => id.stash_id));
    return people.some((person) => person.id === match.id || sameName(person.name, match.name)
      || (person.stash_ids || []).some((id) => ids.has(id.stash_id)));
  }

  function bestMatches(found, frame, exclude, people = []) {
    const skip = new Set(exclude);
    const whole = smallFrame(frame);
    const crops = found.map((face) => cropFace(frame, face.box || [])
      || (face.picture ? { src: `data:image/jpeg;base64,${face.picture}`, whole: false } : null));
    const others = crops.filter(Boolean);
    const best = new Map();
    found.forEach((face, index) => {
      const own = crops[index];
      const frames = own ? [own, ...others.filter((crop) => crop !== own), whole] : [whole, ...others];
      for (const found of face.matches || []) {
        const match = found.handle ? { ...found, score: Math.max(found.score, HANDLE_SURE) } : found;
        if (skip.has(match.id) || onPost(match, people) || (best.get(match.id)?.score ?? -1) >= match.score) continue;
        best.set(match.id, { ...match, frames });
      }
    });
    return [...best.values()].sort((a, b) => b.score - a.score).slice(0, FACE_LIMIT);
  }

  const NO_FRAME = "Wait for the media to load, then try again.";

  async function identifyFaces(client, root, exclude, item, people, reading) {
    const frame = captureFrame(root);
    if (!frame) throw new Error(NO_FRAME);
    return identifyFrame(client, frame, exclude, item, people, reading);
  }

  const textKey = (text) => String(text || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const NOTHING_WRITTEN = { people: [], text: "", seen: [], profiles: [], cam: false };
  const READ_MAX = 60;
  const seenOn = (read) => {
    const handles = [...new Set((read.handles || []).map((handle) => `@${handle.handle}`))];
    const words = handles.length > 0 ? handles.join(" ") : distinctLines(read.text || []).join(" · ");
    return words ? [words.length > READ_MAX ? `${words.slice(0, READ_MAX - 1)}…` : words] : [];
  };
  const editDistance = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      row = next;
    }
    return row[b.length];
  };
  const alike = (a, b) => a.includes(b) || b.includes(a) || editDistance(a, b) <= Math.max(1, Math.floor(Math.min(a.length, b.length) / 5));
  const distinctLines = (lines) => lines.map((line) => line.replace(/\s+/g, " ").trim()).reduce((kept, line) => {
    const key = textKey(line);
    return !key || kept.some((other) => alike(textKey(other), key)) ? kept : [...kept, line];
  }, []);
  const withSeen = (matches, seen, cam) => Object.assign(matches, { seen: seen || [], cam: cam === true });


  async function writtenPerformers(client, item) {
    if (item?.type !== "scene" && item?.type !== "image") return NOTHING_WRITTEN;
    const answer = await askStashNet(client, { mode: "text", item: { type: item.type, id: item.id }, names: ["performer"] }).catch(() => null);
    const read = answer?.problem ? null : answer?.items?.[0];
    if (!read) return NOTHING_WRITTEN;
    const people = new Map();
    const found = (read.found || []).filter((entry) => entry.kind === "performer");
    const fullName = (entry) => entry.key === textKey(entry.name);
    const insideLonger = (entry) => found.some((other) => other !== entry && other.key.length > entry.key.length && other.key.includes(entry.key));
    for (const entry of found) {
      if (fullName(entry) || (entry.key.length >= 8 && !insideLonger(entry))) people.set(String(entry.id), entry.name);
    }
    for (const handle of read.handles || []) if (handle.performer) people.set(String(handle.performer.id), handle.performer.name);
    const profiles = (read.handles || []).filter((handle) => handle.url).map((handle) => ({
      handle: handle.handle, host: handle.host, url: handle.url, id: handle.performer ? String(handle.performer.id) : null,
      stashIds: (handle.new_performer?.stash_ids || []).map((id) => id.stash_id),
    }));
    return { people: [...people].map(([id, name]) => ({ id, name })), text: textKey((read.text || []).join(" ")), seen: seenOn(read), profiles, cam: read.cam === true };
  }

  const profilesOf = (match, profiles) => {
    const ids = new Set((match.stash_ids || []).map((id) => id.stash_id));
    const found = profiles.filter((profile) => (match.local && profile.id === String(match.id)) || profile.stashIds.some((id) => ids.has(id)));
    return found.length > 0 ? { ...match, profiles: found } : match;
  };

  function withWritten(matches, written, frame, exclude, people, sureScore) {
    const named = new Set(written.people.map((person) => person.id));
    const nameShown = (match) => Boolean(match.handle) || (match.local && named.has(String(match.id)))
      || (textKey(match.name).length >= 6 && written.text.includes(textKey(match.name)));
    const flagged = matches.map((match) => (nameShown(match) ? { ...match, written: true } : match))
      .filter((match) => match.written || match.score >= sureScore);
    const sure = flagged.some((match) => match.score >= sureScore);
    const skip = new Set([...exclude.map(String), ...flagged.filter((match) => match.local).map((match) => String(match.id))]);
    const extra = sure ? [] : written.people.filter((person) => !skip.has(person.id) && !onPost({ ...person, stash_ids: [] }, people))
      .map((person) => ({ ...person, local: true, score: null, written: true, frames: [smallFrame(frame)] }));
    const ordered = [...flagged.filter((match) => match.written), ...extra, ...flagged.filter((match) => !match.written)].slice(0, FACE_LIMIT);
    return withSeen(ordered.map((match) => profilesOf(match, written.profiles)), written.seen, written.cam);
  }

  async function identifyFrame(client, frame, exclude, item, people, reading) {
    let result;
    const written = reading?.text ? writtenPerformers(client, item) : Promise.resolve(NOTHING_WRITTEN);
    try {
      result = await askStashNet(client, { mode: "identify", image: jpegOf(frame, 0.9), exclude_ids: exclude, limit: FACE_LIMIT, ...(item && { item }), ...(reading?.genders && { genders: reading.genders }) });
    } catch (error) {
      console.warn("ML performer suggestions failed", error);
      const health = await askStashNet(client, { mode: "health" }).catch(() => null);
      throw new Error(faceProblem(health?.problem ?? health?.faces?.problem ?? "plugin_unavailable"));
    }
    if (result?.problem) throw new Error(faceProblem(result.problem));
    const threshold = reading?.threshold ?? 0;
    const matches = bestMatches(result?.faces || [], frame, exclude, people);
    return withWritten(matches, await written, frame, exclude, people, threshold);
  }

  async function autoFaces(client, root, exclude, item, people = [], reading = null) {
    const frame = captureFrame(root);
    if (!frame) return null;
    const skip = new Set(exclude);
    const quick = await askStashNet(client, { mode: "identify", image: jpegOf(frame, 0.85), exclude_ids: exclude, limit: FACE_LIMIT, ...(reading?.genders && { genders: reading.genders }) });
    if (!(quick?.faces || []).some((face) => (face.matches || []).some((match) => !skip.has(match.id) && !onPost(match, people)))) return null;
    return identifyFaces(client, root, exclude, item, people, reading);
  }

  const SITE_LABELS = { "stashdb.org": "StashDB", "fansdb.cc": "FansDB" };
  function siteOf(endpoint) {
    try {
      const url = new URL(endpoint);
      return { origin: url.origin, label: SITE_LABELS[url.hostname] ?? url.hostname };
    } catch {
      return null;
    }
  }
  const matchName = (match) => (match.disambiguation ? `${match.name} (${match.disambiguation})` : match.name);
  function matchSource(match) {
    if (match.local) return "In your Stash";
    const sites = (match.stash_ids || []).map((id) => siteOf(id.endpoint)?.label).filter(Boolean).join(" + ");
    return `New${sites ? ` from ${sites}` : ""}`;
  }
  function matchLinks(match) {
    const sites = (match.stash_ids || []).flatMap((id) => {
      const site = siteOf(id.endpoint);
      return site ? [{ label: site.label, href: `${site.origin}/performers/${encodeURIComponent(id.stash_id)}`, icon: `${site.origin}/favicon.ico` }] : [];
    });
    return match.local ? [{ label: "Stash", to: `/performers/${match.id}` }, ...sites] : sites;
  }
  const scoreHue = (score) => Math.round(Math.min(1, Math.max(0, (score - 0.25) / 0.4)) * 120);
  const scoreColor = (score) => `hsl(${scoreHue(score)}, 65%, 42%)`;
  const scoreText = (score) => `hsl(${scoreHue(score)}, 80%, 65%)`;

  async function resolveMatch(client, match) {
    const find = async (filter) => (await client.query({ query: FIND_PERFORMER, variables: { filter }, fetchPolicy: "network-only" }))
      .data.findPerformers.performers[0];
    if (match.local) {
      const known = await client.query({ query: PERFORMER_BY_ID, variables: { id: match.id } }).then(({ data }) => data.findPerformer, () => null);
      return { performer: known ?? { id: match.id, name: match.name, image_path: `/performer/${match.id}/image` }, created: false };
    }
    const stashIds = match.stash_ids || [];
    for (const stashId of stashIds) {
      const existing = await find({ stash_id_endpoint: { endpoint: stashId.endpoint, stash_id: stashId.stash_id, modifier: "EQUALS" } });
      if (existing) return { performer: existing, created: false };
    }
    if (stashIds.length === 0) {
      const existing = await find({ name: { value: match.name, modifier: "EQUALS" } });
      if (existing) return { performer: existing, created: false };
    }
    const input = { name: match.name, disambiguation: match.disambiguation || undefined, image: match.image_url, stash_ids: stashIds.map(({ endpoint, stash_id }) => ({ endpoint, stash_id })) };
    return { performer: (await client.mutate({ mutation: CREATE_PERFORMER, variables: { input } })).data.performerCreate, created: true };
  }

  const yearsSince = (date) => {
    const born = new Date(date);
    if (Number.isNaN(born.getTime())) return null;
    const now = new Date();
    return now.getFullYear() - born.getFullYear() - (now < new Date(now.getFullYear(), born.getMonth(), born.getDate()) ? 1 : 0);
  };
  const DETAIL_ROWS = [
    ["Tattoos", (p) => p.tattoos],
    ["Piercings", (p) => p.piercings],
    ["Hair", (p) => p.hair_color],
    ["Eyes", (p) => p.eye_color],
    ["Ethnicity", (p) => p.ethnicity],
    ["Breasts", (p) => p.fake_tits],
    ["Height", (p) => (p.height_cm ? `${p.height_cm} cm` : p.height && (/^\d+$/.test(p.height) ? `${p.height} cm` : p.height))],
    ["Measurements", (p) => p.measurements],
    ["Born", (p) => p.birthdate && `${p.birthdate.slice(0, 4)}${yearsSince(p.birthdate) != null ? ` (${yearsSince(p.birthdate)})` : ""}`],
    ["Country", (p) => p.country],
    ["Active", (p) => (p.career_start || p.career_end) && `${p.career_start || "?"}–${p.career_end || ""}`],
    ["Aliases", (p) => (Array.isArray(p.alias_list) ? p.alias_list.join(", ") : p.aliases)],
  ];
  function performerDetails(sources) {
    return DETAIL_ROWS.flatMap(([label, read]) => {
      const value = sources.map((source) => read(source)).find((found) => found != null && String(found).trim() !== "");
      return value == null ? [] : [{ label, value: String(value).trim() }];
    });
  }

  const lookCache = new Map();
  function matchLooks(client, match) {
    const key = match.local ? `local:${match.id}` : match.id;
    if (!lookCache.has(key)) lookCache.set(key, loadMatchLooks(client, match));
    return lookCache.get(key);
  }
  async function loadMatchLooks(client, match) {
    const own = match.local
      ? client.query({ query: PERFORMER_LOOKS, variables: { id: match.id, performer: [match.id] } }).then(({ data }) => ({
        person: data.findPerformer,
        pictures: [data.findPerformer?.image_path, ...data.findImages.images.map((image) => image.paths.thumbnail), ...data.findScenes.scenes.map((scene) => scene.paths.screenshot)],
      }))
      : Promise.resolve({ person: null, pictures: [match.image_url] });
    const sites = (match.stash_ids || []).map((id) => client.query({ query: SCRAPE_PERFORMER, variables: { endpoint: id.endpoint, id: id.stash_id }, fetchPolicy: "no-cache" })
      .then(({ data }) => {
        const found = data.scrapeSinglePerformer.find((candidate) => candidate.remote_site_id === id.stash_id);
        return { person: found, pictures: found?.images ?? [] };
      }));
    const settled = (await Promise.allSettled([own, ...sites])).flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
    return {
      pictures: [...new Set(settled.flatMap((result) => result.pictures).filter(Boolean))].slice(0, 12),
      details: performerDetails(settled.map((result) => result.person).filter(Boolean)),
    };
  }

  function useStashNet(client) {
    const [caps, setCaps] = useState(() => readJSON(CAPS_KEY, null) ?? undefined);
    useEffect(() => {
      let live = true;
      askStashNet(client, { mode: "health" })
        .then((health) => {
          const list = health && (health.api ?? 0) >= MIN_STASHNET_API ? (health.capabilities || []) : [];
          return {
            forYou: list.includes("for_you"), similar: list.includes("similar"), search: list.includes("search"), identify: list.includes("identify"),
            text: list.includes("text") && health?.search?.ocr?.on === true, studio: list.includes("studio"),
          };
        })
        .catch(() => ({ forYou: false, similar: false, search: false, identify: false, text: false, studio: false }))
        .then((found) => {
          localStorage.setItem(CAPS_KEY, JSON.stringify(found));
          if (live) setCaps((old) => (JSON.stringify(old) === JSON.stringify(found) ? old : found));
        });
      return () => { live = false; };
    }, [client]);
    return caps;
  }

  function Gallery({ pictures, index, onStep, contain, score, sources, name }) {
    const swipe = useRef(null);
    const many = pictures.length > 1;
    const picture = pictures[index];
    const onWheel = (event) => {
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(delta) >= 4) onStep(delta > 0 ? 1 : -1);
    };
    const onPointerUp = (event) => {
      if (swipe.current === null) return;
      const moved = event.clientX - swipe.current;
      swipe.current = null;
      if (Math.abs(moved) > 40) onStep(moved < 0 ? 1 : -1);
    };
    return h("div", { className: "sg-gallery", onWheel, onPointerDown: (event) => { swipe.current = event.clientX; }, onPointerUp },
      h("div", { className: "sg-gallery-frame" },
        picture
          ? h("img", { key: picture, src: picture, alt: name || "", className: contain ? "sg-contain" : "", draggable: false })
          : h("span", { className: "sg-gallery-letter" }, (name || "?").charAt(0).toUpperCase())),
      (many || sources) && h("div", { className: "sg-gallery-shade" }),
      many && h("span", { className: "sg-gallery-count" }, `${index + 1} / ${pictures.length}`),
      sources && h("div", { className: "sg-gallery-sources" }, sources),
      many && h("button", { type: "button", className: "sg-gallery-step sg-prev", onClick: () => onStep(-1), "aria-label": "Previous picture" }, "‹"),
      many && h("button", { type: "button", className: "sg-gallery-step sg-next", onClick: () => onStep(1), "aria-label": "Next picture" }, "›"),
      score != null && h("span", { className: "sg-score", style: { background: scoreColor(score) }, title: "How closely the face matches" }, `${Math.round(score * 100)}%`));
  }

  function MatchSources({ match }) {
    return [
      !match.local && h("span", { key: "new", className: "sg-source", title: "Not in your Stash yet" }, "New"),
      ...matchLinks(match).map((link) => {
        const title = `${link.label === "Stash" ? "In your Stash" : `From ${link.label}`}: open ${match.name}`;
        const content = link.icon ? h(SiteIcon, { src: link.icon, label: link.label }) : link.label;
        return link.to
          ? h(Link, { key: link.label, to: link.to, className: "sg-source", title }, content)
          : h("a", { key: link.label, href: link.href, target: "_blank", rel: "noopener noreferrer", className: "sg-source", title }, content);
      }),
    ];
  }

  function SiteIcon({ src, label }) {
    const [failed, setFailed] = useState(false);
    return failed ? label : h("img", { src, alt: label, onError: () => setFailed(true) });
  }

  function FaceDialog({ load, preview, hideSearch, onAdd, onReject, onUnreject, onNo, onClose, onLater, tagged = 0, onShown, declinedBefore = [] }) {
    const client = useApolloClient();
    const [state, setState] = useState({ matches: null, error: null });
    const [frameAt, setFrameAt] = useState(0);
    const [lookAt, setLookAt] = useState(0);
    const [looks, setLooks] = useState([]);
    const [details, setDetails] = useState([]);
    const [info, setInfo] = useState(false);
    const [declined, setDeclined] = useState(declinedBefore);
    const [searching, setSearching] = useState(false);
    const [seen, setSeen] = useState([]);
    const [camRead, setCamRead] = useState(false);
    const readLine = seen.length > 0 && h("span", { className: "sg-faces-source sg-faces-read" }, "Read on screen: ", h("q", null, seen[0]));
    const PerformerSelect = component("PerformerSelect");

    useEffect(() => {
      let live = true;
      load().then((matches) => {
        if (!live) return;
        setSeen(matches?.seen || []);
        setCamRead(matches?.cam === true);
        setState({ matches, error: null });
      }, (error) => live && setState({ matches: null, error: error.message }));
      return () => { live = false; };
    }, [load]);

    const matches = state.matches || [];
    const shown = matches[0];
    useEffect(() => {
      for (const match of matches.slice(1)) {
        matchLooks(client, match).then((found) => {
          if (found.pictures[0]) new Image().src = found.pictures[0];
        }, () => {});
      }
    }, [client, state.matches]);

    useEffect(() => {
      setLookAt(0);
      if (!shown) return undefined;
      setLooks(shown.image_url ? [shown.image_url] : []);
      setDetails([]);
      let live = true;
      matchLooks(client, shown).then((found) => {
        if (!live) return;
        if (found.pictures.length > 0) setLooks(found.pictures);
        setDetails(found.details);
      }, () => {});
      return () => { live = false; };
    }, [client, shown]);
    useEffect(() => setFrameAt(0), [shown?.frames]);
    useEffect(() => { onShown?.(shown ? { ...shown, image_url: shown.image_url || looks[0] } : null); }, [shown, looks]);

    const yes = () => shown && onAdd(shown);
    const pick = (performer) => {
      if (!performer) return;
      setSearching(false);
      setState({ error: null, matches: [{
        id: performer.id, name: performer.name, image_url: performer.image_path, local: true, picked: true, score: null,
        frames: preview ? [{ src: preview, whole: true }] : [],
      }] });
    };
    const no = () => {
      if (!shown) return declined.length > 0 && onClose();
      if (shown.picked) return onClose();
      onReject(shown.id);
      return onNo(withSeen(matches.slice(1), seen, camRead), [...declined, shown]);
    };
    const undo = () => {
      const last = declined.at(-1);
      if (!last) return;
      onUnreject(last.id);
      setDeclined(declined.slice(0, -1));
      setState({ matches: [last, ...matches], error: null });
    };
    const away = () => (shown && onLater ? onLater() : onClose());
    const actions = useRef({});
    actions.current = { yes, no, undo, maybe: onLater || onClose, close: () => (info ? setInfo(false) : away()), info: () => details.length > 0 && setInfo((was) => !was), look: (step) => setLookAt(wrapStep(looks.length, step)), frame: (step) => setFrameAt(wrapStep(shown?.frames.length ?? 0, step)) };

    useEffect(() => {
      const onKey = (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (typing(event.target) && (event.target.value || event.key !== "Escape")) return;
        const run = actions.current;
        const handlers = { y: run.yes, n: run.no, u: run.undo, m: run.maybe, i: run.info, Escape: run.close, ArrowLeft: () => run.look(-1), ArrowRight: () => run.look(1), ",": () => run.frame(-1), ".": () => run.frame(1) };
        const handler = handlers[event.key.length === 1 ? event.key.toLowerCase() : event.key];
        event.stopPropagation();
        if (!handler) return;
        event.preventDefault();
        handler();
      };
      window.addEventListener("keydown", onKey, true);
      return () => window.removeEventListener("keydown", onKey, true);
    }, []);

    const still = (children, scanning = false) => h("div", { className: "sg-faces-card" },
      h("div", { className: "sg-faces-still" },
        preview && h("img", { src: preview, alt: "", draggable: false }),
        scanning && h("div", { className: "sg-faces-sweep", "aria-hidden": "true" })),
      children);
    const loading = !state.error && !state.matches;
    let body;
    if (loading) {
      body = still([
        h("div", { key: "caption", className: "sg-faces-caption" },
          h("div", { className: "sg-faces-ring", "aria-hidden": "true" }),
          h("div", { className: "sg-faces-who", role: "status" },
            h("span", { className: "sg-faces-lead" }, "Is this"),
            h("h2", { className: "sg-faces-name" }, "Looking…"))),
      ], true);
    } else if (!shown) {
      const canSearch = !state.error && PerformerSelect;
      body = still(h("div", { className: "sg-faces-caption" },
        canSearch
          ? h("button", { type: "button", className: `sg-faces-ring sg-faces-unknown sg-faces-ask${searching ? " sg-on" : ""}`, onClick: () => setSearching((was) => !was), title: "Search for them", "aria-label": "Search for them" }, "?")
          : h("div", { className: "sg-faces-ring sg-faces-unknown", "aria-hidden": "true" }, "?"),
        searching && canSearch ? h("div", { className: "sg-faces-who sg-faces-find" },
          h(PerformerSelect, { isMulti: false, creatable: true, values: [], onSelect: (items) => pick(items[0]), noSelectionString: "Who's this?", menuPlacement: "top", autoFocus: true }))
        : h("div", { className: "sg-faces-who", role: "status" },
          h("h2", { className: "sg-faces-name" }, state.error ? "Can't check faces" : declined.length > 0 ? "That was everyone" : tagged > 0 ? (tagged === 1 ? "The performer is already added" : "All performers are already added") : "No one recognised"),
          h("span", { className: "sg-faces-source sg-faces-why" }, state.error ? withStashNetLinks(state.error)
            : declined.length > 0 ? "Said No by mistake? Undo brings them back."
              : tagged > 0 ? "Do you disagree?" : "Think you can do better?",
          !state.error && readLine))));
    } else {
      const frame = shown.frames[frameAt] ?? shown.frames[0];
      const scored = shown.score != null;
      const score = scored ? Math.round(shown.score * 100) : 100;
      const ring = scored ? scoreColor(shown.score) : "var(--sg-accent, var(--primary, #137cbd))";
      const why = [scored && `${score}% match`, shown.written && (shown.handle ? `@${shown.handle} on screen` : "name on screen")].filter(Boolean).join(" · ");
      body = h("div", { className: "sg-faces-card" },
        h(Gallery, { pictures: looks, index: lookAt, onStep: actions.current.look, name: shown.name, sources: h(MatchSources, { match: shown }) }),
        details.length > 0 && h("button", {
          type: "button", className: `sg-faces-info${info ? " sg-on" : ""}`, onClick: () => setInfo((was) => !was),
          "aria-expanded": String(info), "aria-label": info ? "Hide details (I)" : "Details (I)", title: info ? "Hide details (I)" : "Details (I)",
        }, "i"),
        h("div", { className: "sg-faces-caption" },
          frame && h("div", {
            className: "sg-faces-face", title: why,
            style: { background: `conic-gradient(${ring} ${score * 3.6}deg, rgba(255, 255, 255, 0.25) 0)` },
          },
            h("button", {
              type: "button", className: "sg-faces-inset", onClick: () => actions.current.frame(1),
              title: shown.frames.length > 1 ? "The face in this frame (, and . for more)" : "The face in this frame",
              "aria-label": "The face in this frame",
            }, h("img", { src: frame.src, alt: "", className: frame.whole ? "sg-contain" : "", draggable: false }))),
          h("div", { className: "sg-faces-who" },
            !shown.picked && h("span", { className: "sg-faces-lead" }, ["Is this ", h("strong", { key: "why", style: { color: scored ? scoreText(shown.score) : undefined } }, `· ${why}`)]),
            h("h2", { className: "sg-faces-name", title: `${matchName(shown)} · ${matchSource(shown)}` }, `${matchName(shown)}${shown.picked ? "" : "?"}`),
            (camRead || shown.profiles) && h("div", { className: "sg-faces-profiles" },
              camRead && h("span", { className: "sg-faces-profile sg-faces-cam", title: "A cam recording: a cam site's overlay is on screen" }, h(Icon, { icon: Solid.faVideo }), " Cam"),
              (shown.profiles || []).map((profile) => h("a", {
              key: profile.url, className: "sg-faces-profile", href: profile.url, target: "_blank", rel: "noopener noreferrer", title: `Open @${profile.handle} on ${profile.host}`,
            }, h(Icon, { icon: Solid.faArrowUpRightFromSquare || Solid.faExternalLinkAlt }), ` @${profile.handle}`, h("span", { className: "sg-faces-profile-host" }, profile.host)))),
            !shown.picked && readLine)),
        info && details.length > 0 && h("div", { className: "sg-faces-details" },
          h("h3", null, matchName(shown)),
          h("p", null, matchSource(shown)),
          h("dl", null, details.map((row) => h(React.Fragment, { key: row.label }, h("dt", null, row.label), h("dd", null, row.value))))));
    }

    const answering = loading || shown;
    const undoButton = declined.length > 0 && h(Button, {
      variant: "link", className: "sg-faces-undo", onClick: undo,
      title: `Undo No on ${matchName(declined.at(-1))} (U)`, "aria-label": `Undo No on ${matchName(declined.at(-1))} (U)`,
    }, h(Icon, { icon: Solid.faRotateLeft }), " Undo");
    return h(Modal, { show: true, onHide: away, centered: true, keyboard: false, restoreFocus: false, className: "sg-faces", "aria-label": "Who's this?" },
      h(Modal.Body, { "aria-busy": String(loading) },
        !hideSearch && PerformerSelect && h("div", { className: "sg-faces-search" },
          h(PerformerSelect, { isMulti: false, values: [], onSelect: (items) => pick(items[0]), noSelectionString: "Search performers…" })),
        body),
      answering
        ? h("div", { className: `sg-faces-answer${loading ? " sg-faces-waiting" : ""}` },
          h("div", { className: "sg-faces-later" },
            undoButton,
            h(Button, { variant: "link", className: "sg-faces-maybe", onClick: onLater || onClose, disabled: loading, title: "Let me check (M)" }, "Let me check")),
          h("div", { className: "sg-faces-split" },
            h(Button, { variant: "secondary", className: "sg-faces-no", onClick: no, disabled: loading, title: "No (N)" }, h(Icon, { icon: Solid.faXmark }), " No"),
            h(Button, { variant: "primary", className: "sg-faces-yes", onClick: yes, disabled: loading, title: "Yes (Y)" }, h(Icon, { icon: Solid.faCheck }), " Yes")))
        : h("div", { className: "sg-faces-actions" }, undoButton, h(Button, { variant: "secondary", className: "sg-faces-close", onClick: onClose }, "OK")));
  }

  const TAG_LOOKALIKES = 25;
  const TAG_SPREAD = 0.02;
  const TAG_MIN_SHARE = 0.15;
  const TAG_SHOWN = 5;

  async function suggestTags(client, item, root) {
    const frame = captureFrame(root);
    const answer = await askStashNet(client, {
      mode: "similar", item, types: ["marker", "image"], limit: TAG_LOOKALIKES, offset: 0, ...(frame ? { image: jpegOf(frame, 0.8) } : {}),
    });
    const hits = (answer?.results || []).filter((hit) => hit.type === "marker" || hit.type === "image");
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

  function typist(setText, start = "", held = null) {
    let text = start;
    let timer = null;
    let live = true;
    let guessing = false;
    const sleep = (ms) => new Promise((resolve) => { timer = setTimeout(resolve, ms); });
    const wait = async (ms) => {
      await sleep(ms);
      while (live && guessing && held?.current) await sleep(150);
    };
    const show = (next) => {
      text = next;
      setText(next);
    };
    const type = async (word, pace = 60) => {
      for (let i = 1; i <= word.length && live; i++) {
        show(word.slice(0, i));
        await wait(pace + Math.random() * pace);
      }
    };
    const erase = async () => {
      for (let i = text.length - 1; i >= 0 && live; i--) {
        show(text.slice(0, i));
        await wait(30);
      }
    };
    const guessLoop = async (words, fallback, calm = false) => {
      const pool = words.length > 0 ? words : [fallback];
      guessing = true;
      for (let last = null; live;) {
        last = pickOther(pool, last);
        const partly = calm && last.length > 5 && Math.random() < 0.5;
        await type(partly ? last.slice(0, Math.max(3, Math.round(last.length * (0.35 + Math.random() * 0.45)))) : last, calm ? 110 : 60);
        await wait(calm ? (partly ? 500 + Math.random() * 400 : 1300 + Math.random() * 700) : 700);
        await erase();
        await wait(calm ? 500 + Math.random() * 600 : 250);
      }
    };
    const stop = () => {
      live = false;
      clearTimeout(timer);
    };
    return { live: () => live, wait, show, type, erase, guessLoop, stop };
  }

  function GuessText({ kind, active, paused = false, still: stillText, target }) {
    const client = useApolloClient();
    const [typed, setTyped] = useState("");
    const typedRef = useRef("");
    const held = useRef(paused);
    held.current = paused;
    const still = stillMotion();
    useEffect(() => {
      if (!active || still) return undefined;
      const writer = typist((text) => {
        typedRef.current = text;
        setTyped(text);
      }, typedRef.current, held);
      (async () => {
        await writer.erase();
        if (target) {
          await writer.wait(150);
          await writer.type(target);
          return;
        }
        const words = await loadGuessWords(client, kind);
        if (writer.live()) await writer.guessLoop(words, stillText, kind === "performer");
      })();
      return writer.stop;
    }, [client, kind, active, still, target]);
    if (!active || still) return h("span", null, kind === "performer" && target && !target.endsWith("?") ? `${target}?` : target || stillText);
    return h("span", { "aria-label": target || stillText },
      h("span", { "aria-hidden": "true" }, typed),
      h("span", { className: `sg-tag-caret${paused && !target ? " sg-held" : ""}`, "aria-hidden": "true" }),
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
      (async () => {
        await erase();
        if (looking) {
          setCursor("hash");
          await writer.guessLoop(await loadGuessWords(client, "tag"), "looking");
          return;
        }
        for (const tag of tagsRef.current) {
          if (!live()) return;
          if (revealedRef.current.has(tag.id)) continue;
          setCursor("hash");
          await type(tag.name);
          if (!live()) return;
          revealedRef.current = new Set([...revealedRef.current, tag.id]);
          setRevealed(revealedRef.current);
          show("");
          await wait(250);
        }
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

  const readItemOf = (post) => (post.kind === "image" ? { type: "image", id: post.image.id } : post.scene ? { type: "scene", id: post.scene.id } : null);

  async function readPost(client, item, studio) {
    let answer = await askStashNet(client, { mode: "studio", item }).catch(() => null);
    let read = answer && !answer.problem ? answer.items?.[0] : null;
    if (!read) {
      answer = await askStashNet(client, { mode: "text", item }).catch(() => null);
      read = answer && !answer.problem ? answer.items?.[0] : null;
    }
    let guess = read?.guess?.sure && read.guess.id !== studio?.id ? read.guess : null;
    if (guess && studio && !read.studio?.host) {
      const family = await client.query({ query: STUDIO_FAMILY, variables: { id: guess.id } }).catch(() => null);
      const found = family?.data?.findStudio;
      const related = found && (found.parent_studio?.id === studio.id || found.child_studios.some((child) => child.id === studio.id));
      if (related || guess.how !== "watermark") guess = null;
    }
    const known = read?.new_studio;
    const newStudio = !guess && known && !sameName(known.name, studio?.name) ? { ...known, id: null } : null;
    return { studio: guess ?? newStudio, replaces: guess && read.studio && !read.studio.host ? read.studio : null };
  }

  async function resolveStudio(client, wanted) {
    if (wanted.id) return { studio: { id: wanted.id, name: wanted.name, image_path: wanted.image_path }, created: false };
    const find = async (filter) => (await client.query({ query: FIND_STUDIO, variables: { filter }, fetchPolicy: "network-only" }))
      .data.findStudios.studios[0];
    const byName = (name) => find({ name: { value: name, modifier: "EQUALS" } });
    const existing = (wanted.stash_id && await find({ stash_id_endpoint: { endpoint: wanted.endpoint, stash_id: wanted.stash_id, modifier: "EQUALS" } }))
      || await byName(wanted.name);
    if (existing) return { studio: existing, created: false };
    const parent = wanted.parent ? await byName(wanted.parent) : null;
    const input = {
      name: wanted.name, urls: (wanted.sites || []).map((site) => `https://${site}`),
      stash_ids: wanted.stash_id ? [{ endpoint: wanted.endpoint, stash_id: wanted.stash_id }] : [], ...(parent && { parent_id: parent.id }),
    };
    return { studio: (await client.mutate({ mutation: CREATE_STUDIO, variables: { input } })).data.studioCreate, created: true };
  }

  function faceItemOf(post, element, playback) {
    if (post.kind === "image") return { type: "image", id: post.image.id };
    if (!post.scene) return undefined;
    const item = { type: "scene", id: post.scene.id, ...(post.start != null && { start: post.start }), ...(post.end != null && { end: post.end }) };
    if (!element || !playback || post.kind === "preview" || !Number.isFinite(element.currentTime)) return item;
    return { ...item, at: playback.clip ? post.start + element.currentTime : element.currentTime + playback.offset };
  }
