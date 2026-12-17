  const MAX_EDGE = 1280;
  const FACE_LIMIT = 3;
  const ON_SCREEN_SURE = 0.9;
  const onScreenScore = (score) => (score >= 0.6 ? 0.99 : Math.max(score, ON_SCREEN_SURE));
  const LOOK_AGAIN_MS = 3000;
  const AUTO_GAP = 2000;
  const TYPE_AHEAD = 2000;
  const CHECKS = { once: [500], twice: [500, 2500] };
  const nothingFound = new Set();
  const QUIET_AFTER_CLOSE = 30_000;

  function captureFrame(root) {
    if (!root) return null;
    const video = [...root.querySelectorAll("video")].find((element) => element.readyState >= 2 && element.videoWidth > 0);
    const image = [...root.querySelectorAll("img.sg-poster")]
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

  async function unknownFaces(client, root) {
    const video = root?.querySelector("video");
    if (video && !(video.readyState >= 2 && video.videoWidth > 0)) return [];
    const frame = captureFrame(root);
    if (!frame) return [];
    const result = await askStashNet(client, { mode: "identify", image: jpegOf(frame, 0.9), exclude_ids: [], limit: 1 });
    const area = ([x1, y1, x2, y2]) => (x2 - x1) * (y2 - y1);
    return (result?.faces || [])
      .filter((found) => (found.box || []).length >= 4 && !(found.matches || []).length)
      .sort((a, b) => area(b.box) - area(a.box))
      .map((found) => ({ box: found.box, src: cropFace(frame, found.box)?.src }))
      .filter((found) => found.src);
  }

  const sameFace = (a, b) => {
    const [x, y] = [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2];
    return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
  };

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
        const match = found.handle ? { ...found, face: found.score, score: onScreenScore(found.score) } : found;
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
  const READ_MAX = 120;
  const READ_LINES = 6;
  const hostKey = (url) => {
    try { return textKey(new URL(url).hostname.replace(/^www\./, "")); } catch { return ""; }
  };
  const seenOn = (read, links = []) => {
    const handles = [...new Map((read.handles || []).map((handle) => [handle.handle, handle])).values()].map(({ handle, host, url }) => ({ handle, host, url }));
    const handleKeys = new Set(handles.map((handle) => textKey(handle.handle)));
    const lines = distinctLines(read.text || []).filter((line) => !handleKeys.has(textKey(line))).slice(0, READ_LINES)
      .map((line) => (line.length > READ_MAX ? `${line.slice(0, READ_MAX - 1)}…` : line));
    const handleUrls = new Set(handles.map((handle) => handle.url).filter(Boolean));
    const sites = [...new Map(links.filter((link) => link.url && !handleUrls.has(link.url)).map((link) => [link.url, link])).values()];
    return handles.length > 0 || lines.length > 0 ? [{ handles, lines, sites }] : [];
  };
  const marked = (line, name) => {
    const words = new Set(textKey(name).length > 0 ? String(name).split(/\s+/).map(textKey).filter((word) => word.length >= 3) : []);
    if (words.size === 0) return line;
    return line.split(/(\s+)/).map((part, index) => (words.has(textKey(part)) ? h("mark", { key: index }, part) : part));
  };
  const external = () => h(Icon, { icon: Solid.faArrowUpRightFromSquare || Solid.faExternalLinkAlt });
  const siteFor = (seen, line) => {
    const key = textKey(line);
    return seen[0].sites.find((link) => { const host = hostKey(link.url); return host && (key === host || (key.length >= 4 && host.startsWith(key))); });
  };
  const readLines = (seen, name) => seen.length > 0 && seen[0].lines.length > 0 && seen[0].lines.map((line, index) => {
    const site = siteFor(seen, line);
    return h("p", { key: index }, site
      ? h("a", { href: site.url, target: "_blank", rel: "noopener noreferrer", title: `Open ${site.name || site.url}` }, marked(line, name), " ", external())
      : marked(line, name));
  });
  const readLinks = (seen, profiles = []) => {
    const links = [
      ...profiles.map((profile) => ({ url: profile.url, label: `@${profile.handle}`, host: profile.host })),
      ...(seen[0]?.handles || []).filter((handle) => handle.url).map((handle) => ({ url: handle.url, label: `@${handle.handle}`, host: handle.host })),
      ...(seen[0]?.sites || []).map((link) => ({ url: link.url, label: link.kind === "studio" ? new URL(link.url).hostname.replace(/^www\./, "") : link.name || hostKey(link.url) })),
    ];
    return [...new Map(links.filter((link) => link.url).map((link) => [link.url, link])).values()];
  };
  const LINKS_SHOWN = 3;
  function LinkRow({ links }) {
    const [all, setAll] = useState(false);
    if (links.length === 0) return null;
    const shown = all ? links : links.slice(0, LINKS_SHOWN);
    return h("div", { className: `sg-faces-links${all ? " sg-all" : ""}` },
      shown.map((link) => h(Badge, { key: link.url, className: "tag-item sg-faces-link", variant: "secondary" },
        h("a", { href: link.url, target: "_blank", rel: "noopener noreferrer", title: `Open ${link.url}` },
          h("span", { className: "sg-faces-link-label" }, link.label), link.host && h("span", { className: "sg-faces-link-host" }, link.host), external()))),
      !all && links.length > LINKS_SHOWN && h(Badge, { className: "tag-item sg-faces-link sg-faces-more", variant: "secondary" },
        h("button", { type: "button", onClick: () => setAll(true), "aria-label": `Show ${links.length - LINKS_SHOWN} more links` }, `+${links.length - LINKS_SHOWN}`)));
  }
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


  const NAME_SCORES = { handle: 0.6, name: 0.5, alias: 0.45 };
  const nameScore = (person) => NAME_SCORES[person.via] - (person.shared ? 0.1 : 0);

  async function writtenPerformers(client, item) {
    if (item?.type !== "scene" && item?.type !== "image") return NOTHING_WRITTEN;
    const asked = { type: item.type, id: item.id };
    const [answer, studios] = await Promise.all([
      askCached(client, { mode: "text", item: asked, names: ["performer"] }).catch(() => null),
      askCached(client, { mode: "studio", item: asked }).catch(() => null),
    ]);
    const read = answer?.problem ? null : answer?.items?.[0];
    const links = [...(read?.links || []), ...(studios?.problem ? [] : studios?.items?.[0]?.links || [])];
    if (!read) return NOTHING_WRITTEN;
    const found = (read.found || []).filter((entry) => entry.kind === "performer");
    const fullName = (entry) => entry.key === textKey(entry.name);
    const insideLonger = (entry) => found.some((other) => other !== entry && other.key.length > entry.key.length && other.key.includes(entry.key));
    const hits = [
      ...found.filter((entry) => fullName(entry) || (entry.key.length >= 8 && !insideLonger(entry)))
        .map((entry) => ({ id: String(entry.id), name: entry.name, via: fullName(entry) ? "name" : "alias", key: entry.key })),
      ...(read.handles || []).filter((handle) => handle.performer)
        .map((handle) => ({ id: String(handle.performer.id), name: handle.performer.name, via: "handle", handle: handle.handle, key: textKey(handle.handle) })),
    ];
    const owners = (key) => new Set(hits.filter((hit) => hit.key === key).map((hit) => hit.id)).size;
    const people = new Map();
    for (const hit of hits.map((hit) => ({ ...hit, shared: owners(hit.key) > 1 }))) {
      if (!people.has(hit.id) || nameScore(hit) > nameScore(people.get(hit.id))) people.set(hit.id, hit);
    }
    const profiles = (read.handles || []).filter((handle) => handle.url).map((handle) => ({
      handle: handle.handle, host: handle.host, url: handle.url, id: handle.performer ? String(handle.performer.id) : null,
      stashIds: (handle.new_performer?.stash_ids || []).map((id) => id.stash_id),
    }));
    return { people: [...people.values()], text: textKey((read.text || []).join(" ")), seen: seenOn(read, links), profiles, cam: read.cam === true };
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
      .map((person) => ({ id: person.id, name: person.name, ...(person.handle && { handle: person.handle }), local: true, score: nameScore(person), nameOnly: true, written: true, frames: [smallFrame(frame)] }))
      .sort((a, b) => b.score - a.score);
    const lifted = flagged.map((match) => (match.written && match.score != null ? { ...match, face: match.face ?? match.score, score: onScreenScore(match.face ?? match.score) } : match));
    const ordered = [...lifted.filter((match) => match.written), ...extra, ...lifted.filter((match) => !match.written)].slice(0, FACE_LIMIT);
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
      return site ? [{ label: site.label, href: stashBoxUrl(site.origin, "performers", id.stash_id), icon: `${site.origin}/favicon.ico` }] : [];
    });
    return match.local ? [{ label: "Stash", to: stashPath.performer(match.id) }, ...sites] : sites;
  }
  const scoreHue = (score) => Math.round(Math.min(1, Math.max(0, (score - 0.25) / 0.4)) * 120);
  const scoreColor = (score) => `hsl(${scoreHue(score)}, 65%, 42%)`;
  const scoreText = (score) => `hsl(${scoreHue(score)}, 80%, 65%)`;

  async function resolveMatch(client, match) {
    const find = async (filter) => (await client.query({ query: FIND_PERFORMER, variables: { filter }, fetchPolicy: "network-only" }))
      .data.findPerformers.performers[0];
    if (match.local) {
      const known = await client.query({ query: PERFORMER_BY_ID, variables: { id: match.id } }).then(({ data }) => data.findPerformer, () => null);
      return { performer: known ?? { id: match.id, name: match.name, image_path: stashPath.performerImage(match.id) }, created: false };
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

  const lookCache = new Map();
  function matchLooks(client, match) {
    const key = match.local ? `local:${match.id}` : match.id;
    if (!lookCache.has(key)) lookCache.set(key, loadMatchLooks(client, match));
    return lookCache.get(key);
  }
  function loadMatchLooks(client, match) {
    const own = match.local
      ? client.query({ query: PERFORMER_LOOKS, variables: { id: match.id, performer: [match.id] } }).then(({ data }) => ({
        person: data.findPerformer,
        pictures: [data.findPerformer?.image_path],
        extra: [...data.findImages.images.map((image) => image.paths.thumbnail), ...data.findScenes.scenes.map((scene) => scene.paths.screenshot)],
      }))
      : Promise.resolve({ person: null, pictures: [match.image_url], extra: [] });
    const sites = (match.stash_ids || []).map((id) => client.query({ query: SCRAPE_PERFORMER, variables: { endpoint: id.endpoint, id: id.stash_id }, fetchPolicy: "no-cache" })
      .then(({ data }) => {
        const found = data.scrapeSinglePerformer.find((candidate) => candidate.remote_site_id === id.stash_id);
        return { person: found, pictures: found?.images ?? [], extra: [] };
      }));
    const gather = (results) => ({
      pictures: [...new Set([...results.flatMap((result) => result.pictures), ...results.flatMap((result) => result.extra)]
        .filter((url) => url && !url.includes("default=true")))].slice(0, 12),
      details: performerDetails(results.map((result) => result.person).filter(Boolean)),
    });
    const all = Promise.allSettled([own, ...sites]).then((settled) => gather(settled.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []))));
    return { first: own.then((result) => gather([result]), () => gather([])), all };
  }

  const portraitPools = new Map();
  function portraitPool(client, genders) {
    const key = genders?.length ? [...genders].sort().join(",") : "any";
    if (!portraitPools.has(key)) {
      const filter = genders?.length ? { gender: { value_list: genders, modifier: "INCLUDES" } } : undefined;
      portraitPools.set(key, client.query({ query: PERFORMER_IDS, variables: { filter } })
        .then(({ data }) => data.findPerformers.performers.map((performer) => performer.id), () => []));
    }
    return portraitPools.get(key);
  }
  async function defaultPortrait(client, match, genders) {
    if (match.local) return stashPath.performerImage(match.id, true);
    let pool = await portraitPool(client, genders);
    if (pool.length === 0 && genders?.length) pool = await portraitPool(client, null);
    if (pool.length === 0) return null;
    const hash = [...String(match.name || "")].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);
    return stashPath.performerImage(pool[hash % pool.length], true);
  }

  function Gallery({ pictures, index, onStep, contain, score, sources, name, placeholder, empty }) {
    const swipe = useRef(null);
    const [loaded, setLoaded] = useState(null);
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
          ? [
            placeholder && loaded !== picture && h("img", { key: "placeholder", src: placeholder, alt: "", className: "sg-gallery-placeholder", draggable: false }),
            h("img", {
              key: picture, src: picture, alt: name || "", draggable: false,
              className: `sg-gallery-photo${contain ? " sg-contain" : ""}${loaded === picture ? " sg-ready" : ""}`,
              onLoad: () => setLoaded(picture), onError: () => setLoaded(picture),
            }),
          ]
          : placeholder ? h("img", { src: placeholder, alt: "", className: "sg-gallery-placeholder", draggable: false })
            : h("span", { className: `sg-gallery-letter${empty ? " sg-empty" : ""}` }, (name || "?").charAt(0).toUpperCase(),
              empty && h("span", { className: "sg-gallery-none" }, "No photo"))),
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

  function FaceDialog({ load, preview, genders, onAdd, onReject, onUnreject, onNo, onClose, onLater, tagged = 0, onShown, declinedBefore = [], startAt = null }) {
    const client = useApolloClient();
    const [state, setState] = useState({ matches: null, error: null });
    const [frameAt, setFrameAt] = useState(0);
    const [lookUrl, setLookUrl] = useState(null);
    const [looks, setLooks] = useState([]);
    const [lookedAll, setLookedAll] = useState(false);
    const startRef = useRef(startAt);
    const lookAt = Math.max(0, looks.indexOf(lookUrl));
    const [details, setDetails] = useState({});
    const [portrait, setPortrait] = useState(null);
    const [info, setInfo] = useState(false);
    const [declined, setDeclined] = useState(declinedBefore);
    const [searching, setSearching] = useState(false);
    const [seen, setSeen] = useState([]);
    const [camRead, setCamRead] = useState(false);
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
    const lines = readLines(seen, shown?.name);
    const linkRow = h(LinkRow, { key: `links:${shown?.id ?? "none"}`, links: readLinks(seen, shown && !shown.picked ? shown.profiles : []) });
    useEffect(() => {
      for (const match of matches.slice(1)) {
        matchLooks(client, match).first.then((found) => {
          if (found.pictures[0]) new Image().src = found.pictures[0];
        }, () => {});
      }
    }, [client, state.matches]);

    useEffect(() => {
      const start = startRef.current;
      setLookUrl(start && shown && start.id === shown.id ? start.url : null);
      setLookedAll(false);
      if (!shown) return undefined;
      startRef.current = null;
      const quick = shown.image_url || (shown.local ? stashPath.performerImage(shown.id) : null);
      setLooks(quick ? [quick] : []);
      setDetails({});
      setPortrait(null);
      let live = true;
      defaultPortrait(client, shown, genders).then((src) => { if (live) setPortrait(src); }, () => {});
      const show = (found) => {
        if (!live) return;
        if (found.pictures.length > 0) setLooks(found.pictures);
        if (Object.keys(found.details).length > 0) setDetails(found.details);
      };
      const looking = matchLooks(client, shown);
      looking.first.then(show, () => {});
      looking.all.then((found) => {
        if (!live) return;
        show(found);
        if (found.pictures.length === 0) setLooks([]);
        setLookedAll(true);
      }, () => live && setLookedAll(true));
      return () => { live = false; };
    }, [client, shown]);
    useEffect(() => setFrameAt(0), [shown?.frames]);
    useEffect(() => { onShown?.(shown ? { ...shown, image_url: lookUrl || shown.image_url || looks[0], lookUrl } : null); }, [shown, looks, lookUrl]);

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
    actions.current = { yes, no, undo, maybe: onLater || onClose, close: () => (info ? setInfo(false) : away()), info: () => Object.keys(details).length > 0 && setInfo((was) => (was === "info" ? false : "info")), look: (step) => setLookUrl(looks[wrapStep(looks.length, step)(lookAt)] ?? null), frame: (step) => setFrameAt(wrapStep(shown?.frames.length ?? 0, step)) };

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

    const loading = !state.error && !state.matches;
    const answering = loading || shown;
    const undoButton = declined.length > 0 && h(Button, {
      variant: "link", className: "sg-faces-undo", onClick: undo,
      title: `Undo No on ${matchName(declined.at(-1))} (U)`, "aria-label": `Undo No on ${matchName(declined.at(-1))} (U)`,
    }, h(Icon, { icon: Solid.faRotateLeft }), " Undo");
    const footer = shown && !loading ? null : answering
        ? h("div", { className: `sg-faces-answer${loading ? " sg-faces-waiting" : ""}` },
          h("div", { className: "sg-faces-later" },
            undoButton,
            h(Button, { variant: "link", className: "sg-faces-maybe", onClick: onLater || onClose, disabled: loading, title: "Let me check (M)" }, "Let me check")),
          h("div", { className: "sg-faces-split" },
            h(Button, { variant: "secondary", className: "sg-faces-no", onClick: no, disabled: loading, title: "No (N)" }, h(Icon, { icon: Solid.faXmark }), " No"),
            h(Button, { variant: "primary", className: "sg-faces-yes", onClick: yes, disabled: loading, title: "Yes (Y)" }, h(Icon, { icon: Solid.faCheck }), " Yes")))
        : h("div", { className: "sg-faces-actions" }, undoButton, h(Button, { variant: "secondary", className: "sg-faces-close", onClick: onClose }, "OK"));
    const tool = (kind, icon, label) => h("button", {
      type: "button", className: `sg-faces-info${info === kind ? " sg-on" : ""}`, onClick: () => setInfo((was) => (was === kind ? false : kind)),
      "aria-expanded": String(info === kind), "aria-label": label, title: label,
    }, icon);
    const tools = (hasDetails) => (hasDetails || lines) && h("div", { key: "tools", className: "sg-faces-tools" },
      hasDetails && tool("info", "i", info === "info" ? "Hide details (I)" : "Details (I)"),
      lines && tool("read", h(Icon, { icon: info === "read" ? Solid.faClosedCaptioning : (Regular.faClosedCaptioning || Solid.faClosedCaptioning) }), info === "read" ? "Hide what was read on screen" : "Read on screen"));
    const readPanel = info === "read" && lines && h("div", { key: "read", className: "sg-faces-details sg-faces-read" }, h("h3", null, "Read on screen"), lines);
    const card = (photo, bottom, ...overlays) => h("div", { className: "sg-faces-card" },
      preview && h("img", { key: "backdrop", className: "sg-faces-backdrop", src: preview, alt: "", "aria-hidden": "true", draggable: false }),
      photo, ...overlays, h("div", { className: "sg-faces-bottom" }, ...bottom, footer));
    const still = (bottom, scanning = false) => card(h("div", { className: "sg-faces-still" },
      preview && h("img", { src: preview, alt: "", draggable: false }),
      scanning && h("div", { className: "sg-faces-sweep", "aria-hidden": "true" })), bottom, tools(false), readPanel);
    let body;
    if (loading) {
      body = still([
        h("div", { key: "caption", className: "sg-faces-caption" },
          h("div", { className: "sg-faces-ring", "aria-hidden": "true" }),
          h("div", { className: "sg-faces-who", role: "status" },
            h("h2", { className: "sg-faces-name" }, "Looking…"))),
      ], true);
    } else if (!shown) {
      const canSearch = !state.error && PerformerSelect;
      body = still([!state.error && linkRow, h("div", { key: "caption", className: "sg-faces-caption" },
        canSearch
          ? h("button", { type: "button", className: `sg-faces-ring sg-faces-unknown sg-faces-ask${searching ? " sg-on" : ""}`, onClick: () => setSearching((was) => !was), title: "Search for them", "aria-label": "Search for them" }, "?")
          : h("div", { className: "sg-faces-ring sg-faces-unknown", "aria-hidden": "true" }, "?"),
        searching && canSearch ? h("div", { className: "sg-faces-who sg-faces-find" },
          h("div", { className: "sg-select" }, h(PerformerSelect, { isMulti: false, values: [], onSelect: (items) => pick(items[0]), noSelectionString: "Who's this?", menuPlacement: "top", autoFocus: true })))
        : h("div", { className: "sg-faces-who", role: "status" },
          h("h2", { className: "sg-faces-name" }, state.error ? "Can't check faces" : declined.length > 0 ? "That was everyone" : tagged > 0 ? (tagged === 1 ? "The performer is already added" : "All performers are already added") : "No one recognised"),
          h("span", { className: "sg-faces-source sg-faces-why" }, state.error ? withStashNetLinks(state.error)
            : declined.length > 0 ? "Said No by mistake? Undo brings them back."
              : tagged > 0 ? "Do you disagree?" : "Think you can do better?"))),
      ]);
    } else {
      const frame = shown.frames[frameAt] ?? shown.frames[0];
      const scored = shown.score != null;
      const score = scored ? Math.round(shown.score * 100) : 100;
      const ring = scored ? scoreColor(shown.score) : "var(--sg-accent, var(--primary, #137cbd))";
      const onScreen = shown.written && (shown.handle ? `@${shown.handle} on screen` : "Name on screen");
      const why = [scored && `${score}% confidence`, onScreen].filter(Boolean).join(" · ");
      const noPhoto = lookedAll && looks.length === 0;
      const chipTitle = shown.nameOnly ? `${shown.handle ? `@${shown.handle}` : "Name"} on screen, no face match = ${score}%`
        : shown.written ? `Face match ${Math.round(shown.face * 100)}% + ${shown.handle ? `@${shown.handle}` : "name"} on screen = ${score}%`
          : `Face match ${score}%, name not read on screen`;
      body = card(h(Gallery, { pictures: looks, index: lookAt, onStep: actions.current.look, name: shown.name, placeholder: noPhoto ? null : portrait, empty: noPhoto, sources: h(MatchSources, { match: shown }) }), [
        !shown.picked && linkRow,
        h("div", { key: "caption", className: "sg-faces-caption" },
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
            h("h2", { className: "sg-faces-name", title: `${matchName(shown)} · ${matchSource(shown)}` }, shown.name,
              shown.disambiguation && h("span", { className: "sg-faces-disambiguation" }, `(${shown.disambiguation})`)),
            h("div", { className: "sg-faces-chips" }, !shown.picked && scored && h("span", {
                className: "sg-faces-chip", style: { color: scoreText(shown.score) }, tabIndex: 0,
                title: `${chipTitle}${noPhoto ? ", no photo found" : ""}`,
              }, `${score}% confidence`),
              h(Button, { variant: "link", className: "sg-faces-check", onClick: onLater || onClose, title: "Let me check (M)" }, "Let me check"),
              undoButton)),
          h("div", { className: "sg-faces-round" },
            h(Button, { variant: "secondary", className: "sg-faces-no", onClick: no, title: "No (N)", "aria-label": "No (N)" }, h(Icon, { icon: Solid.faXmark })),
            h(Button, { variant: "primary", className: "sg-faces-yes", onClick: yes, title: "Yes (Y)", "aria-label": "Yes (Y)" }, h(Icon, { icon: Solid.faCheck })))),
      ], tools(Object.keys(details).length > 0), readPanel,
        info === "info" && Object.keys(details).length > 0 && h("div", { key: "details", className: "sg-faces-details" },
          h(PerformerSheet, { title: matchName(shown), source: matchSource(shown), details })));
    }

    return h(Modal, { show: true, onHide: away, centered: true, keyboard: false, restoreFocus: false, className: "sg-faces", "aria-label": "Who's this?" },
      h("div", { className: "sg-faces-body", "aria-busy": String(loading) }, body));
  }


  function useWhosThis({ client, post, faces, active, held, box, video, playback, playbackRef, hasPlayback, people, editingRef, closedAt, onSetPaused }) {
    const [asking, setAsking] = useState(null);
    const askingRef = useRef(asking);
    askingRef.current = asking;
    const rejected = useRef(new Set());
    useEffect(() => { if (!active) rejected.current.clear(); }, [active]);
    const quietUntil = useRef(0);
    const [checking, setChecking] = useState(false);
    const autoPaused = useRef(false);
    const peopleRef = useRef(people);
    peopleRef.current = people;
    const excludedFaces = () => [...peopleRef.current.map((performer) => performer.id), ...rejected.current];
    const fresh = (matches) => withSeen(matches.filter((match) => !rejected.current.has(match.id)), matches.seen, matches.cam);
    const askFaces = () => {
      if (askingRef.current?.later) {
        setAsking({ ...askingRef.current, later: false });
        return;
      }
      const frame = captureFrame(box.current);
      const exclude = excludedFaces();
      const item = faceItemOf(post, video.current, playback);
      setAsking({
        preview: frame ? frame.toDataURL("image/jpeg", 0.8) : null,
        load: once(() => (frame ? identifyFrame(client, frame, exclude, item, peopleRef.current, faces) : Promise.reject(new Error(NO_FRAME))), fresh),
      });
    };
    const [suggested, setSuggested] = useState(null);
    const closeFaces = (keepName = false) => {
      closedAt.current = Date.now();
      if (!keepName) setSuggested(null);
      setAsking((was) => {
        if (was?.auto) quietUntil.current = Date.now() + QUIET_AFTER_CLOSE;
        return null;
      });
      if (autoPaused.current) {
        autoPaused.current = false;
        onSetPaused(post.key, false);
      }
    };
    const lookAgain = useRef(null);
    const [searchingAgain, setSearchingAgain] = useState(false);
    const stopLookingAgain = () => {
      clearTimeout(lookAgain.current);
      setSearchingAgain(false);
    };
    useEffect(() => () => clearTimeout(lookAgain.current), []);
    const noFace = (rest, declined) => {
      const preview = askingRef.current?.preview ?? null;
      closeFaces();
      stopLookingAgain();
      if (rest.length === 0) return;
      const wait = LOOK_AGAIN_MS + Math.random() * LOOK_AGAIN_MS;
      quietUntil.current = Date.now() + wait + AUTO_GAP;
      setSearchingAgain(true);
      lookAgain.current = setTimeout(() => {
        setSearchingAgain(false);
        if (askingRef.current || editingRef.current) return;
        const element = video.current;
        if (element && !element.paused) {
          autoPaused.current = true;
          onSetPaused(post.key, true);
        }
        setAsking({ load: () => Promise.resolve(fresh(rest)), preview, declined, auto: true });
      }, wait);
    };
    const checkLater = () => {
      closedAt.current = Date.now();
      setAsking((was) => was && { ...was, later: true });
      if (autoPaused.current) {
        autoPaused.current = false;
        onSetPaused(post.key, false);
      }
    };
    useEffect(() => {
      if (!faces?.auto || !active || held || nothingFound.has(post.key)) return undefined;
      let live = true;
      let busy = false;
      let played = 0;
      let round = 0;
      let found = false;
      let checkedStill = false;
      const times = CHECKS[faces.pace] || CHECKS.twice;
      const step = 250;
      let shown = null;
      const show = (on) => {
        if (shown === on) return;
        shown = on;
        setChecking(on);
      };
      show(true);
      const timer = setInterval(async () => {
        const element = video.current;
        const playing = Boolean(element && !element.paused && element.readyState >= 2);
        if (hasPlayback ? !playing : checkedStill) return;
        played += step;
        const next = times[round];
        show(busy || (next !== undefined && next - played <= TYPE_AHEAD));
        if (busy) return;
        if (next === undefined) {
          clearInterval(timer);
          show(false);
          if (!found) nothingFound.add(post.key);
          return;
        }
        if (played < next) return;
        round += 1;
        if (askingRef.current || editingRef.current || Date.now() < quietUntil.current) return;
        if (!hasPlayback) checkedStill = true;
        busy = true;
        try {
          const faceList = await autoFaces(client, box.current, excludedFaces(), faceItemOf(post, element, playbackRef.current), peopleRef.current, faces);
          if (!live || !faceList?.length || askingRef.current) return;
          found = true;
          if (element && !element.paused) {
            autoPaused.current = true;
            onSetPaused(post.key, true);
          }
          setAsking({ load: () => Promise.resolve(fresh(faceList)), auto: true });
        } catch (error) {
          console.debug("ML auto check failed", error);
        } finally {
          busy = false;
        }
      }, step);
      return () => {
        live = false;
        clearInterval(timer);
        setChecking(false);
      };
    }, [faces, active, held, hasPlayback, client, post, onSetPaused]);
    useEffect(() => {
      if (active) return;
      stopLookingAgain();
      setAsking(null);
      setSuggested(null);
    }, [active]);
    return { asking, askFaces, closeFaces, noFace, checkLater, suggested, setSuggested, searchingAgain, checking, rejected };
  }

  function faceItemOf(post, element, playback) {
    if (post.kind === "image") return { type: "image", id: post.image.id };
    if (!post.scene) return undefined;
    const item = { type: "scene", id: post.scene.id, ...(post.start != null && { start: post.start }), ...(post.end != null && { end: post.end }) };
    if (!element || !playback || post.kind === "preview" || !Number.isFinite(element.currentTime)) return item;
    return { ...item, at: playback.clip ? post.start + element.currentTime : element.currentTime + playback.offset };
  }
