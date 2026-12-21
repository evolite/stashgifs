  const MAX_EDGE = 1280;
  const FACE_LIMIT = 3;
  const ON_SCREEN_SURE = 0.9;
  const onScreenScore = (score) => (score >= 0.6 ? 0.99 : Math.max(score, ON_SCREEN_SURE));
  const LOOK_AGAIN_MS = 3000;
  const AUTO_GAP = 2000;
  const AUTO_AT = [2500, 5000, 9000];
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
    if (!side || side <= 0) return null;
    const left = Math.min(Math.max(0, (x1 + x2) / 2 - side / 2), frame.width - side);
    const top = Math.min(Math.max(0, (y1 + y2) / 2 - side / 2), frame.height - side);
    const out = document.createElement("canvas");
    out.width = 256;
    out.height = 256;
    out.getContext("2d")?.drawImage(frame, left, top, side, side, 0, 0, 256, 256);
    return { src: out.toDataURL("image/jpeg", 0.9), whole: false };
  }

  async function unknownFaces(client, root, threshold = 0) {
    const video = root?.querySelector("video");
    if (video && !(video.readyState >= 2 && video.videoWidth > 0)) return [];
    const frame = captureFrame(root);
    if (!frame) return [];
    const result = await askStashNet(client, { mode: "identify", image: jpegOf(frame, 0.9), exclude_ids: [], limit: 1 });
    const area = ([x1, y1, x2, y2]) => (x2 - x1) * (y2 - y1);
    return (result?.faces || [])
      .filter((found) => (found.box || []).length >= 4 && !(found.matches || []).some((match) => (match.handle ? onScreenScore(match.score) : match.score) >= threshold))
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
    const read = await readText(client, item);
    if (!read) return NOTHING_WRITTEN;
    const studioLinks = hasStudio(read) ? [] : (await readStudio(client, item))?.links || [];
    const links = [...(read.links || []), ...studioLinks];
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

  async function lookedFor(client, frame, found, people) {
    const all = people.length === 0 ? found : (await askStashNet(client, { mode: "identify", image: jpegOf(frame, 0.9), exclude_ids: [], limit: FACE_LIMIT }).catch(() => null))?.faces ?? found;
    const area = ([x1, y1, x2, y2]) => (x2 - x1) * (y2 - y1);
    const faces = all
      .filter((face) => face.box?.length >= 4 && !(face.matches || []).some((match) => onPost(match, people)))
      .sort((a, b) => area(b.box) - area(a.box))
      .slice(0, FACE_LIMIT)
      .map((face) => ({ box: face.box }));
    return { faces, width: frame.width, height: frame.height };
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
    const shown = withWritten(matches, await written, frame, exclude, people, threshold);
    if (shown.length === 0) shown.looked = await lookedFor(client, frame, result?.faces || [], people);
    return shown;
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
    return sites ? `New from ${sites}` : "New";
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

  const scrapeSite = (client, { endpoint, stash_id: stashId }) => client.query({ query: SCRAPE_PERFORMER, variables: { endpoint, id: stashId }, fetchPolicy: "no-cache" })
    .then(({ data }) => data.scrapeSinglePerformer.find((candidate) => candidate.remote_site_id === stashId));

  const GENDERS = ["MALE", "FEMALE", "TRANSGENDER_MALE", "TRANSGENDER_FEMALE", "INTERSEX", "NON_BINARY"];
  const CIRCUMCISED = ["CUT", "UNCUT"];
  const SCRAPED_TEXT = ["birthdate", "death_date", "country", "ethnicity", "hair_color", "eye_color", "measurements", "fake_tits", "career_start", "career_end", "tattoos", "piercings", "details"];
  const oneOf = (list, value) => list.find((entry) => entry === value?.toUpperCase().replace(/[\s-]+/g, "_"));
  function scrapedInput(people, name) {
    const first = (field) => people.map((person) => String(person[field] ?? "").trim()).find(Boolean);
    const amount = (field) => Number.parseFloat(first(field)) || undefined;
    const whole = (field) => Math.round(amount(field) ?? 0) || undefined;
    const every = (read) => [...new Set(people.flatMap(read).filter(Boolean))];
    const aliases = new Map(every((person) => (person.aliases || "").split(",").map((alias) => alias.trim())).map((alias) => [alias.toLowerCase(), alias]));
    aliases.delete(name.toLowerCase());
    const input = {
      ...Object.fromEntries(SCRAPED_TEXT.map((field) => [field, first(field)])),
      gender: oneOf(GENDERS, first("gender")),
      circumcised: oneOf(CIRCUMCISED, first("circumcised")),
      height_cm: whole("height"),
      weight: whole("weight"),
      penis_length: amount("penis_length"),
      alias_list: [...aliases.values()],
      urls: every((person) => person.urls || []),
      tag_ids: every((person) => (person.tags || []).map((tag) => tag.stored_id)),
    };
    return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined && value.length !== 0));
  }

  async function createPerformer(client, match, stashIds) {
    const basic = { name: match.name, disambiguation: match.disambiguation || undefined, image: match.image_url, stash_ids: stashIds.map(({ endpoint, stash_id }) => ({ endpoint, stash_id })) };
    const create = async (input) => (await client.mutate({ mutation: CREATE_PERFORMER, variables: { input } })).data.performerCreate;
    const settled = await Promise.allSettled(stashIds.map((id) => scrapeSite(client, id)));
    const people = settled.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []));
    if (people.length > 0) {
      try {
        return { performer: await create({ ...scrapedInput(people, match.name), ...basic }), created: true };
      } catch (error) {
        console.warn("Creating the performer with scraped details failed", error);
      }
    }
    return { performer: await create(basic), created: true, bare: stashIds.length > 0 };
  }

  async function resolveMatch(client, match) {
    const find = async (filter) => (await client.query({ query: FIND_PERFORMER, variables: { filter }, fetchPolicy: "network-only" }))
      .data.findPerformers.performers[0];
    if (match.local) {
      const known = await client.query({ query: PERFORMER_BY_ID, variables: { id: match.id } }).then(({ data }) => data.findPerformer, () => null);
      return { performer: known ?? { id: match.id, name: match.name, image_path: stashPath.performerImage(match.id) }, created: false };
    }
    const stashIds = match.stash_ids || [];
    for (const stashId of stashIds) {
      const existing = await find({ stash_ids_endpoint: { endpoint: stashId.endpoint, stash_ids: [stashId.stash_id], modifier: "EQUALS" } });
      if (existing) return { performer: existing, created: false };
    }
    if (stashIds.length === 0) {
      const existing = await find({ name: { value: match.name, modifier: "EQUALS" } });
      if (existing) return { performer: existing, created: false };
    }
    return createPerformer(client, match, stashIds);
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
    const sites = (match.stash_ids || []).map((id) => scrapeSite(client, id)
      .then((found) => ({ person: found, pictures: found?.images ?? [], extra: [] })));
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
    const key = genders?.length ? [...genders].sort((a, b) => a.localeCompare(b)).join(",") : "any";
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
    const hash = [...String(match.name || "")].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) >>> 0, 7);
    return stashPath.performerImage(pool[hash % pool.length], true);
  }

  function GalleryPicture({ picture, placeholder, loaded, onLoaded, contain, name, empty }) {
    if (picture) {
      const photoClass = ["sg-gallery-photo", "sg-performer-photo", contain && "sg-contain", loaded === picture && "sg-ready"].filter(Boolean).join(" ");
      return [
        placeholder && loaded !== picture && h("img", { key: "placeholder", src: placeholder, alt: "", className: "sg-gallery-placeholder sg-performer-photo", draggable: false }),
        h("img", {
          key: picture, src: picture, alt: name || "", draggable: false, className: photoClass,
          onLoad: () => onLoaded(picture), onError: () => onLoaded(picture),
        }),
      ];
    }
    if (placeholder) return h("img", { src: placeholder, alt: "", className: "sg-gallery-placeholder sg-performer-photo", draggable: false });
    return h("span", { className: empty ? "sg-gallery-letter sg-empty" : "sg-gallery-letter" }, (name || "?").charAt(0).toUpperCase(),
      empty && h("span", { className: "sg-gallery-none" }, "No photo"));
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
      h("div", { className: "sg-gallery-frame" }, h(GalleryPicture, { picture, placeholder, loaded, onLoaded: setLoaded, contain, name, empty })),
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
        const where = link.label === "Stash" ? "In your Stash" : "From " + link.label;
        const title = `${where}: open ${match.name}`;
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

  function FacesFooter({ answering, loading, undoButton, onMaybe, onClose, onNo, onYes }) {
    if (!answering) return h("div", { className: "sg-faces-actions" }, undoButton, h(Button, { variant: "secondary", className: "sg-faces-close", onClick: onClose }, "OK"));
    return h("div", { className: loading ? "sg-faces-answer sg-faces-waiting" : "sg-faces-answer" },
      h("div", { className: "sg-faces-later" },
        undoButton,
        h(Button, { variant: "link", className: "sg-faces-maybe", onClick: onMaybe, disabled: loading, title: "Let me check (M)" }, "Let me check")),
      h("div", { className: "sg-faces-split" },
        h(Button, { variant: "secondary", className: "sg-faces-no", onClick: onNo, disabled: loading, title: "No (N)" }, h(Icon, { icon: Solid.faXmark }), " No"),
        h(Button, { variant: "primary", className: "sg-faces-yes", onClick: onYes, disabled: loading, title: "Yes (Y)" }, h(Icon, { icon: Solid.faCheck }), " Yes")));
  }

  function nobodyText(error, declined, tagged, marked) {
    if (error) return ["Can't check faces", withStashNetLinks(error)];
    if (declined) return ["That was everyone", "Said No by mistake? Undo brings them back."];
    if (marked === 0) return ["No face found", "None is clear enough in this frame."];
    if (marked === 1) return [tagged > 0 ? "No one else recognised" : "No one recognised", "This is the face I looked for. Think you can do better?"];
    if (marked > 1) return [tagged > 0 ? "No one else recognised" : "No one recognised", "These are the faces I looked for. Think you can do better?"];
    if (tagged === 1) return ["The performer is already added", "Do you disagree?"];
    if (tagged > 0) return ["All performers are already added", "Do you disagree?"];
    return ["No one recognised", "Think you can do better?"];
  }

  function zoomOn({ faces, width, height }) {
    const edge = (at, pick) => pick(...faces.map((face) => face.box[at]));
    const [left, top, right, bottom] = [edge(0, Math.min), edge(1, Math.min), edge(2, Math.max), edge(3, Math.max)];
    const tall = Math.min(height, Math.max(height / 2, (bottom - top) * 2.2, (right - left) * 2));
    const wide = Math.min(width, Math.max(tall * 0.8, (right - left) * 1.3));
    const x = Math.min(Math.max(0, (left + right - wide) / 2), width - wide);
    return [x, Math.max(0, (top + bottom) / 2 - tall * 0.3), wide, tall];
  }

  function FaceMarks({ frame, looked }) {
    return h("svg", { className: "sg-faces-marks", viewBox: zoomOn(looked).join(" "), preserveAspectRatio: "xMidYMin meet", "aria-hidden": "true" },
      h("image", { href: frame, width: looked.width, height: looked.height }),
      looked.faces.map(({ box: [x1, y1, x2, y2] }) => h("rect", { key: `${x1}:${y1}`, x: x1, y: y1, width: x2 - x1, height: y2 - y1 })));
  }

  function FacesNobody({ error, declined, tagged, looked, onEdit }) {
    const [title, why] = nobodyText(error, declined, tagged, looked?.faces.length);
    const kind = "sg-faces-ring sg-faces-unknown";
    const ring = !error && onEdit
      ? h("button", { type: "button", className: `${kind} sg-faces-ask`, onClick: onEdit, title: "Add a performer", "aria-label": "Add a performer" }, "?")
      : h("div", { className: kind, "aria-hidden": "true" }, "?");
    const who = h("div", { className: "sg-faces-who", role: "status" },
      h("h2", { className: "sg-faces-name" }, title),
      h("span", { className: "sg-faces-source sg-faces-why" }, why));
    return h("div", { className: "sg-faces-caption" }, ring, who);
  }

  function chipTitleOf(shown, score) {
    const handle = shown.handle ? "@" + shown.handle : "";
    if (shown.nameOnly) return `${handle || "Name"} on screen, no face match = ${score}%`;
    if (shown.written) return `Face match ${Math.round(shown.face * 100)}% + ${handle || "name"} on screen = ${score}%`;
    return `Face match ${score}%, name not read on screen`;
  }

  function FacesMatchCaption({ shown, frame, noPhoto, onFrame, onMaybe, undoButton, onNo, onYes }) {
    const scored = shown.score != null;
    const score = scored ? Math.round(shown.score * 100) : 100;
    const ring = scored ? scoreColor(shown.score) : "var(--sg-accent, var(--primary, #137cbd))";
    const handleText = shown.handle ? `@${shown.handle} on screen` : "Name on screen";
    const why = [scored && `${score}% confidence`, shown.written && handleText].filter(Boolean).join(" · ");
    const chipTitle = chipTitleOf(shown, score) + (noPhoto ? ", no photo found" : "");
    return h("div", { className: "sg-faces-caption" },
      frame && h("div", {
        className: "sg-faces-face", title: why,
        style: { background: `conic-gradient(${ring} ${score * 3.6}deg, rgba(255, 255, 255, 0.25) 0)` },
      },
        h("button", {
          type: "button", className: "sg-faces-inset", onClick: onFrame,
          title: shown.frames.length > 1 ? "The face in this frame (, and . for more)" : "The face in this frame",
          "aria-label": "The face in this frame",
        }, h("img", { src: frame.src, alt: "", className: frame.whole ? "sg-contain" : "", draggable: false }))),
      h("div", { className: "sg-faces-who" },
        h("h2", { className: "sg-faces-name", title: `${matchName(shown)} · ${matchSource(shown)}` }, shown.name,
          shown.disambiguation && h("span", { className: "sg-faces-disambiguation" }, `(${shown.disambiguation})`)),
        h("div", { className: "sg-faces-chips" }, scored && h("span", {
          className: "sg-faces-chip", style: { color: scoreText(shown.score) }, tabIndex: 0, title: chipTitle,
        }, `${score}% confidence`),
          h(Button, { variant: "link", className: "sg-faces-check", onClick: onMaybe, title: "Let me check (M)" }, "Let me check"),
          undoButton)),
      h("div", { className: "sg-faces-round" },
        h(Button, { variant: "secondary", className: "sg-faces-no", onClick: onNo, title: "No (N)", "aria-label": "No (N)" }, h(Icon, { icon: Solid.faXmark })),
        h(Button, { variant: "primary", className: "sg-faces-yes", onClick: onYes, title: "Yes (Y)", "aria-label": "Yes (Y)" }, h(Icon, { icon: Solid.faCheck }))));
  }

  function useMatchLooks(client, shown, genders, startRef) {
    const [lookUrl, setLookUrl] = useState(null);
    const [looks, setLooks] = useState([]);
    const [lookedAll, setLookedAll] = useState(false);
    const [details, setDetails] = useState({});
    const [portrait, setPortrait] = useState(null);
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
    return { looks, lookUrl, setLookUrl, lookedAll, details, portrait };
  }

  function FacesTool({ kind, info, onInfo, label, children }) {
    return h("button", {
      type: "button", className: info === kind ? "sg-faces-info sg-on" : "sg-faces-info", onClick: () => onInfo((was) => (was === kind ? false : kind)),
      "aria-expanded": String(info === kind), "aria-label": label, title: label,
    }, children);
  }

  function FacesTools({ hasDetails, lines, info, onInfo }) {
    const reading = info === "read";
    const readIcon = reading ? Solid.faClosedCaptioning : (Regular.faClosedCaptioning || Solid.faClosedCaptioning);
    return h("div", { className: "sg-faces-tools" },
      hasDetails && h(FacesTool, { kind: "info", info, onInfo, label: info === "info" ? "Hide details (I)" : "Details (I)" }, "i"),
      lines && h(FacesTool, { kind: "read", info, onInfo, label: reading ? "Hide what was read on screen" : "Read on screen" }, h(Icon, { icon: readIcon })));
  }

  const matchProfiles = (shown) => (shown ? shown.profiles : []);
  const flipInfo = (was) => (was === "info" ? false : "info");

  function FaceDialog({ load, preview, genders, onAdd, onReject, onUnreject, onNo, onClose, onLater, onEdit, tagged = 0, onShown, declinedBefore = [], startAt = null }) {
    const client = useApolloClient();
    const [state, setState] = useState({ matches: null, error: null });
    const [frameAt, setFrameAt] = useState(0);
    const startRef = useRef(startAt);
    const [info, setInfo] = useState(false);
    const [declined, setDeclined] = useState(declinedBefore);
    const [seen, setSeen] = useState([]);
    const [camRead, setCamRead] = useState(false);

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
    const linkRow = h(LinkRow, { key: `links:${shown?.id ?? "none"}`, links: readLinks(seen, matchProfiles(shown)) });
    useEffect(() => {
      for (const match of matches.slice(1)) {
        matchLooks(client, match).first.then((found) => {
          if (found.pictures[0]) new Image().src = found.pictures[0];
        }, () => {});
      }
    }, [client, state.matches]);

    const { looks, lookUrl, setLookUrl, lookedAll, details, portrait } = useMatchLooks(client, shown, genders, startRef);
    const lookAt = Math.max(0, looks.indexOf(lookUrl));
    useEffect(() => setFrameAt(0), [shown?.frames]);
    useEffect(() => { onShown?.(shown ? { ...shown, image_url: lookUrl || shown.image_url || looks[0], lookUrl } : null); }, [shown, looks, lookUrl]);

    const yes = () => shown && onAdd(shown);
    const no = () => {
      if (shown) {
        onReject(shown.id);
        return onNo(withSeen(matches.slice(1), seen, camRead), [...declined, shown]);
      }
      if (shown || declined.length > 0) onClose();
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
    const close = () => {
      if (info) setInfo(false);
      else away();
    };
    const toggleInfo = () => {
      if (Object.keys(details).length > 0) setInfo(flipInfo);
    };
    actions.current = { yes, no, undo, maybe: onLater || onClose, close, info: toggleInfo, look: (step) => setLookUrl(looks[wrapStep(looks.length, step)(lookAt)] ?? null), frame: (step) => setFrameAt(wrapStep(shown?.frames.length ?? 0, step)) };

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
    const footer = shown && !loading ? null : h(FacesFooter, { answering, loading, undoButton, onMaybe: onLater || onClose, onClose, onNo: no, onYes: yes });
    const tools = (hasDetails) => (hasDetails || lines) && h(FacesTools, { key: "tools", hasDetails, lines, info, onInfo: setInfo });
    const readPanel = info === "read" && lines && h("div", { key: "read", className: "sg-faces-details sg-faces-read" }, h("h3", null, "Read on screen"), lines);
    const card = (photo, bottom, ...overlays) => h("div", { className: "sg-faces-card" },
      preview && h("img", { key: "backdrop", className: "sg-faces-backdrop", src: preview, alt: "", "aria-hidden": "true", draggable: false }),
      photo, ...overlays, h("div", { className: "sg-faces-bottom" }, ...bottom, footer));
    const looked = state.matches?.looked;
    const marks = preview && declined.length === 0 && looked?.faces.length > 0;
    const still = (bottom, scanning = false) => card(h("div", { className: marks ? "sg-faces-still sg-faces-marked" : "sg-faces-still" },
      marks ? h(FaceMarks, { frame: preview, looked }) : preview && h("img", { src: preview, alt: "", draggable: false }),
      scanning && h("div", { className: "sg-faces-sweep", "aria-hidden": "true" })), bottom, tools(false), readPanel);
    const noPhoto = lookedAll && looks.length === 0;
    const placeholder = noPhoto ? null : portrait;
    let body;
    if (loading) {
      body = still([
        h("div", { key: "caption", className: "sg-faces-caption" },
          h("div", { className: "sg-faces-ring", "aria-hidden": "true" }),
          h("div", { className: "sg-faces-who", role: "status" },
            h("h2", { className: "sg-faces-name" }, "Looking…"))),
      ], true);
    } else if (!shown) {
      body = still([!state.error && linkRow, h(FacesNobody, {
        key: "caption", error: state.error, declined: declined.length > 0, tagged, looked, onEdit,
      })
      ]);
    } else {
      const frame = shown.frames[frameAt] ?? shown.frames[0];
      body = card(h(Gallery, { pictures: looks, index: lookAt, onStep: actions.current.look, name: shown.name, placeholder, empty: noPhoto, sources: h(MatchSources, { match: shown }) }), [
        linkRow,
        h(FacesMatchCaption, { key: "caption", shown, frame, noPhoto, onFrame: () => actions.current.frame(1), onMaybe: onLater || onClose, undoButton, onNo: no, onYes: yes }),
      ], tools(Object.keys(details).length > 0), readPanel,
        info === "info" && Object.keys(details).length > 0 && h("div", { key: "details", className: "sg-faces-details" },
          h(PerformerSheet, { title: matchName(shown), source: matchSource(shown), details })));
    }

    return h(Modal, { show: true, onHide: away, centered: true, keyboard: false, restoreFocus: false, className: "sg-faces", "aria-label": "Who's this?" },
      h("div", { className: "sg-faces-body", "aria-busy": String(loading) }, body));
  }


  function useWhosThis({ client, post, faces, active, held, box, video, playback, playbackRef, hasPlayback, people, editingRef, closedAt, onSetPaused, onAutoAdd }) {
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
    const fresh = (matches) => Object.assign(withSeen(matches.filter((match) => !rejected.current.has(match.id)), matches.seen, matches.cam), { looked: matches.looked });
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
      let played = 0;
      let attempt = 0;
      let busy = false;
      const step = 250;
      setChecking(true);
      const stop = () => {
        clearInterval(timer);
        setChecking(false);
      };
      const playing = (element) => element && !element.paused && element.readyState >= 2;
      const otherwiseBusy = () => askingRef.current || editingRef.current || Date.now() < quietUntil.current;
      const noneFound = () => {
        attempt += 1;
        if (attempt < AUTO_AT.length) return;
        nothingFound.add(post.key);
        stop();
      };
      const found = (element, faceList) => {
        stop();
        if (askingRef.current) return;
        const sure = faces.autoAdd != null && peopleRef.current.length === 0
          ? fresh(faceList).find((match) => match.local && !match.nameOnly && match.score >= faces.autoAdd) : null;
        if (sure && onAutoAdd?.current?.(sure)) return;
        if (element && !element.paused) {
          autoPaused.current = true;
          onSetPaused(post.key, true);
        }
        setAsking({ load: () => Promise.resolve(fresh(faceList)), auto: true });
      };
      const timer = setInterval(async () => {
        if (busy) return;
        const element = video.current;
        if (hasPlayback && !playing(element)) return;
        played += step;
        if (played < AUTO_AT[attempt]) return;
        if (otherwiseBusy()) {
          stop();
          return;
        }
        busy = true;
        try {
          const faceList = await autoFaces(client, box.current, excludedFaces(), faceItemOf(post, element, playbackRef.current), peopleRef.current, faces);
          if (!live) return;
          if (faceList?.length) found(element, faceList);
          else noneFound();
        } catch (error) {
          console.debug("ML auto check failed", error);
          if (live) stop();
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
