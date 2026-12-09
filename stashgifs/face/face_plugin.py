"""StashGifs face suggestions (Stash raw-interface plugin, stdlib only).

Face detection and embeddings come from an Immich machine-learning container (CUDA / ROCm / OpenVINO / CPU),
reached at FACE_ML_URL. This script keeps a gallery of face embeddings per performer and matches faces against it.

The gallery is built in two phases (task "Rebuild face gallery", incremental):
  1. profile pictures (see SOURCES)
  2. mining: frames from scenes and images the performer is tagged in. A face is only learned when it matches the
     performer's existing faces and nobody else better (see accept_faces), so untagged co-stars are never learned.

Modes (args.mode):
  identify  {image: base64 jpeg, exclude_ids, top_k, item?: {type: scene|image, id, start?, end?}}
            -> {problem, frames, faces: [{box, matches: [{id, name, score}]}]} (one entry: scores span all frames)
  refresh   rebuilds the gallery
  health    -> {problem, ml_url, performers, faces, built_at, external: [{site, performers}]}

problem is null when everything works, else the first broken link: "ml_unreachable", "gallery_empty" or
"needs_numpy" (faces from the face-crawler side project exist but numpy couldn't be installed).
Matches carry source "local", or the site (e.g. "stashdb.org") plus endpoint/stash_id/image_url for performers
not in this Stash yet (see external.py).
"""

import base64
import hashlib
import json
import math
import os
import subprocess
import sys
import urllib.error
import urllib.request
import uuid
from array import array
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import external  # noqa: E402  (sibling module, reads the face-crawler's external/ databases)


def env(name, default, kind=float):
    return kind(os.environ.get(name, default))


ML_URL = os.environ.get("FACE_ML_URL", "http://immich-ml:3003").rstrip("/")
MODEL = os.environ.get("FACE_MODEL", "buffalo_l")
MIN_FACE_SCORE = env("FACE_MIN_SCORE", "0.7")
# Matching compares faces with each performer's average face. Measured on 395 held-out tagged items: a single
# frame at 0.40 names the right performer 67% of the time (wrong one 5%); averaging CLIP_FRAMES frames of a clip
# at 0.35 gets 73% (wrong one 3.5%), and suggests someone for 5% of faces of performers who aren't in Stash.
# The default 0.25 favours finding the performer, since a person picks from the list: 83% with 8 frames (79% with
# one), but a wrong performer tops the list 8% of the time (14%), and a performer who isn't in Stash gets
# suggestions 34% of the time (71%).
MATCH_THRESHOLD = env("FACE_MATCH_THRESHOLD", "0.25")
MATCH_THRESHOLD_CLIP = env("FACE_MATCH_THRESHOLD_CLIP", "0.25")
CLIP_FRAMES = env("FACE_CLIP_FRAMES", "8", int)
MINE_SCENES = env("FACE_MINE_SCENES", "8", int)
MINE_IMAGES = env("FACE_MINE_IMAGES", "12", int)
MINE_FRAMES = (0.15, 0.38, 0.62, 0.85)[: env("FACE_MINE_FRAMES", "4", int)]
MAX_PER_PERFORMER = env("FACE_MAX_PER_PERFORMER", "16", int)
WORKERS = env("FACE_WORKERS", "3", int)
# Tagging already confirms who is in an item, so a face only has to resemble the tagged performer: different
# people score >= 0.25 against each other in under 0.1% of pairs (buffalo_l). It's still rejected when it
# resembles another tagged performer, or an untagged known performer clearly better (UNTAGGED_GUARD).
ACCEPT_SOLO = env("FACE_ACCEPT_SOLO", "0.25")
ACCEPT_MULTI = env("FACE_ACCEPT_MULTI", "0.30")
MULTI_MARGIN = 0.05
UNTAGGED_GUARD = 0.35
DUPLICATE = 0.92
BOOTSTRAP_FRAMES = 3
BOOTSTRAP_AGREE = 0.40
PROFILE_MIN_SCORE = 0.5
PROFILE_UPSCALE_BELOW = 480
# Bump when the learning rules change: items examined under older rules are examined again.
RULES = 2
LEARN_MIN_HEIGHT = env("FACE_LEARN_MIN_HEIGHT", "90")
LEARN_MIN_SCORE = env("FACE_LEARN_MIN_SCORE", "0.8")


def learnable(box):
    """Only sharp, reasonably large faces are learned; small or doubtful ones give noisy embeddings."""
    return box[3] - box[1] >= LEARN_MIN_HEIGHT and box[5] >= LEARN_MIN_SCORE


def log(level, msg):
    print(f"\x01{level}\x02{msg}", file=sys.stderr, flush=True)


def dot(a, b):
    return math.sumprod(a, b)


def centroid(embs):
    """Unit-length average of a performer's faces."""
    mean = [sum(col) / len(embs) for col in zip(*embs)]
    norm = math.sqrt(dot(mean, mean)) or 1.0
    return [v / norm for v in mean]


class Stash:
    def __init__(self, conn):
        self.base = f"{conn.get('Scheme', 'http')}://localhost:{conn.get('Port', 9999)}"
        cookie = conn.get("SessionCookie") or {}
        self.headers = {"Cookie": f"{cookie['Name']}={cookie['Value']}"} if cookie.get("Name") else {}

    def get(self, url):
        with urllib.request.urlopen(urllib.request.Request(url, headers=self.headers), timeout=30) as resp:
            return resp.read()

    def query(self, query):
        req = urllib.request.Request(
            f"{self.base}/graphql",
            data=json.dumps({"query": query}).encode(),
            headers={**self.headers, "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=300) as resp:
            body = json.load(resp)
        if body.get("errors"):
            raise RuntimeError(body["errors"][0].get("message", "graphql error"))
        return body["data"]

    def performers(self):
        return self.query("{ findPerformers(filter: {per_page: -1}) { performers { id name image_path } } }")[
            "findPerformers"
        ]["performers"]

    def tagged_items(self):
        """Scenes and images with at least one performer: [(item key, [performer ids], [(path, seconds|None)])]."""
        has_performers = "performer_count: {value: 0, modifier: GREATER_THAN}"
        scenes = self.query(
            f"{{ findScenes(filter: {{per_page: -1}}, scene_filter: {{{has_performers}}}) "
            "{ scenes { id performers { id } paths { screenshot } scene_markers { screenshot } files { path duration } } } }"
        )["findScenes"]["scenes"]
        images = self.query(
            f"{{ findImages(filter: {{per_page: -1}}, image_filter: {{{has_performers}}}) "
            "{ images { id performers { id } visual_files { ... on ImageFile { path } "
            "... on VideoFile { path duration } } } } }"
        )["findImages"]["images"]
        items = []
        for s in scenes:
            f = (s.get("files") or [None])[0]
            if f and f.get("duration"):
                frames = scene_frames(s, f)
                items.append((f"scene:{s['id']}", [p["id"] for p in s["performers"]], frames))
        for i in images:
            f = (i.get("visual_files") or [None])[0]
            if f and f.get("path"):
                if f.get("duration"):
                    frames = [(f["path"], round(f["duration"] * frac, 1)) for frac in MINE_FRAMES]
                else:
                    frames = [(f["path"], None)]
                items.append((f"image:{i['id']}", [p["id"] for p in i["performers"]], frames))
        return items


def spread(values, count):
    """Up to `count` items evenly spread over `values`."""
    if len(values) <= count:
        return list(values)
    return [values[round(i * (len(values) - 1) / max(count - 1, 1))] for i in range(count)]


def scene_frames(scene, file):
    """Frames to read from a scene: Stash's own full-size images first (cover, marker screenshots: no decoding),
    then keyframes from the video only for what's still missing to reach len(MINE_FRAMES)."""
    cover = (scene.get("paths") or {}).get("screenshot")
    markers = [m["screenshot"] for m in scene.get("scene_markers") or [] if m.get("screenshot")]
    stored = ([cover] if cover else []) + spread(markers, len(MINE_FRAMES))
    missing = max(len(MINE_FRAMES) + 1 - len(stored), 0)
    decoded = [(file["path"], round(file["duration"] * frac, 1)) for frac in spread(MINE_FRAMES, missing)]
    return [(url, None) for url in stored] + decoded


def ml_faces(image_bytes, min_score=MIN_FACE_SCORE):
    """Returns [(box, unit embedding)] from Immich ML, highest-confidence face first."""
    entries = {
        "facial-recognition": {
            "detection": {"modelName": MODEL, "options": {"minScore": min_score}},
            "recognition": {"modelName": MODEL},
        }
    }
    boundary = uuid.uuid4().hex
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="entries"\r\n\r\n{json.dumps(entries)}\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="frame.jpg"\r\n'
        "Content-Type: application/octet-stream\r\n\r\n"
    ).encode() + image_bytes + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(
        f"{ML_URL}/predict", data=body, headers={"Content-Type": f"multipart/form-data; boundary={boundary}"}
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        faces = json.load(resp).get("facial-recognition") or []
    out = []
    for face in sorted(faces, key=lambda f: f.get("score", 0), reverse=True):
        emb = face["embedding"]
        emb = json.loads(emb) if isinstance(emb, str) else emb
        norm = math.sqrt(dot(emb, emb)) or 1.0
        b = face["boundingBox"]
        area = (b["x2"] - b["x1"]) * (b["y2"] - b["y1"])
        box = [round(b["x1"]), round(b["y1"]), round(b["x2"]), round(b["y2"]), area, face.get("score", 0)]
        out.append((box, [v / norm for v in emb]))
    return out


def extract_frame(path, seconds):
    """JPEG of one frame (or a still image), longest side at most 1280 px. Videos give the keyframe nearest to
    `seconds` (no decoding forward from it, about 5x less CPU than an exact seek), on one thread."""
    seek = ["-ss", str(seconds), "-skip_frame", "nokey"] if seconds is not None else []
    cmd = ["ffmpeg", "-v", "error", "-threads", "1", *seek, "-i", path, "-frames:v", "1",
           "-vf", "scale='min(1280,iw)':-2", "-f", "image2pipe", "-c:v", "mjpeg", "-q:v", "3", "-"]
    out = subprocess.run(cmd, capture_output=True, timeout=60)
    if out.returncode != 0 or not out.stdout:
        raise RuntimeError(out.stderr.decode(errors="replace").strip()[:200] or "ffmpeg produced no frame")
    return out.stdout


def upscale_small(image_bytes):
    """Small pictures (thumbnails) enlarged so the detector finds their faces; others unchanged."""
    side = PROFILE_UPSCALE_BELOW
    cmd = ["ffmpeg", "-v", "error", "-i", "-", "-frames:v", "1",
           "-vf", f"scale='if(lt(max(iw,ih),{side}),iw*{side * 2}/max(iw,ih),iw)':-2:flags=lanczos",
           "-f", "image2pipe", "-c:v", "mjpeg", "-q:v", "2", "-"]
    out = subprocess.run(cmd, input=image_bytes, capture_output=True, timeout=60)
    return out.stdout if out.returncode == 0 and out.stdout else image_bytes


def profile_face(image_bytes):
    """The performer's face in a profile picture: the largest one, at a lower detection score than frames need
    (the picture is known to show the performer)."""
    faces = ml_faces(upscale_small(image_bytes), PROFILE_MIN_SCORE)
    return max(faces, key=lambda f: f[0][4])[1] if faces else None


def local_profile_pictures(performers):
    """Source: each performer's Stash profile picture. Yields (key, performer id, name, image url)."""
    for p in performers:
        path = p.get("image_path") or ""
        if path and "default=true" not in path:
            yield f"local:{p['id']}", p["id"], p["name"], path


# Future sources (e.g. StashDB/FansDB images of linked performers) yield more entries per performer.
SOURCES = [local_profile_pictures]


class Gallery:
    """meta.json: [{key, id, name, url, has_face, source}]; vectors.bin: embeddings of has_face rows, in order.
    centroids.bin: one average face per performer, in meta's "centroids" order (shortlist for fast matching).
    mined.json: {performer id: [item keys already examined]}."""

    def __init__(self, conn):
        self.dir = os.path.join(conn.get("Dir") or ".", "stashgifs-faces")
        self.meta_path = os.path.join(self.dir, "meta.json")
        self.vec_path = os.path.join(self.dir, "vectors.bin")
        self.centroid_path = os.path.join(self.dir, "centroids.bin")
        self.mined_path = os.path.join(self.dir, "mined.json")
        self.meta, self.vectors, self.dim, self.mined, self.rules = [], array("f"), 0, {}, 0
        self.centroid_ids, self.centroid_vectors = [], array("f")
        if os.path.exists(self.meta_path):
            with open(self.meta_path) as f:
                saved = json.load(f)
            if saved.get("version") == 2 and saved.get("model") == MODEL:
                self.meta, self.dim, self.rules = saved["entries"], saved["dim"], saved.get("rules", 1)
                with open(self.vec_path, "rb") as f:
                    self.vectors.frombytes(f.read())
                if saved.get("centroids") and os.path.exists(self.centroid_path):
                    self.centroid_ids = saved["centroids"]
                    with open(self.centroid_path, "rb") as f:
                        self.centroid_vectors.frombytes(f.read())
                if self.rules == RULES and os.path.exists(self.mined_path):
                    with open(self.mined_path) as f:
                        self.mined = json.load(f)

    def embeddings(self):
        i = 0
        for row in self.meta:
            if row["has_face"]:
                yield row, self.vectors[i * self.dim : (i + 1) * self.dim]
                i += 1

    def centroids(self):
        for i, pid in enumerate(self.centroid_ids):
            yield pid, self.centroid_vectors[i * self.dim : (i + 1) * self.dim]

    def save(self, rows, mined):
        """rows: [(meta row, embedding or None)]."""
        os.makedirs(self.dir, exist_ok=True)
        vectors, dim, groups = array("f"), self.dim, {}
        for row, emb in rows:
            if emb is not None:
                dim = len(emb)
                vectors.extend(emb)
                groups.setdefault(row["id"], []).append(emb)
        centroid_vectors = array("f")
        for embs in groups.values():
            centroid_vectors.extend(centroid(embs))
        writes = [
            (self.vec_path, lambda f: vectors.tofile(f), "wb"),
            (self.centroid_path, lambda f: centroid_vectors.tofile(f), "wb"),
            (self.mined_path, lambda f: json.dump(mined, f), "w"),
            (self.meta_path, lambda f: json.dump({"version": 2, "model": MODEL, "dim": dim, "rules": RULES,
                                                  "centroids": list(groups), "entries": [r for r, _ in rows]}, f), "w"),
        ]
        for path, write, mode in writes:
            with open(path + ".part", mode) as f:
                write(f)
        for path, _, _ in writes:
            os.replace(path + ".part", path)


def refresh_profiles(stash, gallery, performers):
    """Phase 1. Returns (rows, failed, changed performer ids)."""
    known_emb = {row["key"]: emb for row, emb in gallery.embeddings()}
    known_url = {row["key"]: row["url"] for row in gallery.meta}
    wanted = [entry for source in SOURCES for entry in source(performers)]
    rows, failed, changed = [], 0, set()
    for n, (key, pid, name, url) in enumerate(wanted):
        log("p", 0.2 * n / max(len(wanted), 1))
        emb = known_emb.get(key)
        if known_url.get(key) != url or (emb is None and gallery.rules != RULES):
            changed.add(pid)
            try:
                emb = profile_face(stash.get(url))
            except Exception as e:
                url = None
                failed += 1
                log("w", f"{key}: {e}")
        rows.append(({"key": key, "id": pid, "name": name, "url": url, "has_face": emb is not None,
                      "source": "profile"}, emb))
    return rows, failed, changed


def stable_order(pid, key):
    return hashlib.sha1(f"{pid}:{key}".encode()).hexdigest()


def pick_items(items, refs, mined, names):
    """Per performer, the next items to examine (solo first), within the per-performer caps."""
    by_performer = {}
    for item in items:
        for pid in item[1]:
            if pid in names:
                by_performer.setdefault(pid, []).append(item)
    picked = {}
    for pid, candidates in by_performer.items():
        if len(refs.get(pid, [])) >= MAX_PER_PERFORMER:
            continue
        seen = set(mined.get(pid, []))
        scenes_left = MINE_SCENES - sum(k.startswith("scene:") for k in seen)
        images_left = MINE_IMAGES - sum(k.startswith("image:") for k in seen)
        candidates = [c for c in candidates if c[0] not in seen and (refs.get(pid) or len(c[1]) == 1)]
        candidates.sort(key=lambda c: (len(c[1]) != 1, stable_order(pid, c[0])))
        for key, performer_ids, frames in candidates:
            if key.startswith("scene:") and scenes_left > 0:
                scenes_left -= 1
            elif key.startswith("image:") and images_left > 0:
                images_left -= 1
            else:
                continue
            picked.setdefault(key, (performer_ids, frames, set()))[2].add(pid)
    return picked


def read_item(stash, frames):
    """Learnable faces per frame: [[(box, emb), ...], ...], embeddings as compact float32 arrays (frames are kept
    in memory for the second learning pass). Raises if every frame failed."""
    result, errors = [], []
    for path, seconds in frames:
        try:
            image = stash.get(path) if path.startswith(("http://", "https://")) else extract_frame(path, seconds)
            faces = ml_faces(image)
            result.append([(box, array("f", emb)) for box, emb in faces if learnable(box)])
        except Exception as e:
            errors.append(str(e))
    if errors and not result:
        raise RuntimeError(errors[0])
    return result


class Matcher:
    """Snapshot of the gallery at the start of mining, so one run can't learn from its own guesses."""

    def __init__(self, refs):
        self.refs = refs
        self.centroids = {pid: centroid(embs) for pid, embs in refs.items()}

    def best(self, emb, pid):
        return max((dot(emb, e) for e in self.refs.get(pid, [])), default=-1.0)

    def best_untagged(self, emb, tagged):
        return max((dot(emb, c) for pid, c in self.centroids.items() if pid not in tagged), default=-1.0)


def accept_faces(matcher, tagged, wanted, frames):
    """Faces of the tagged performers in `wanted` from one item: {pid: [(score, emb, frame index)]}.
    A face goes to the tagged performer it resembles most; it needs ACCEPT_SOLO/ACCEPT_MULTI, a margin over the
    other tagged performers, and no untagged known performer that resembles it clearly better. At most one face
    per performer per frame."""
    accepted = {}
    known = [pid for pid in tagged if pid in matcher.refs]
    threshold = ACCEPT_SOLO if len(tagged) == 1 else ACCEPT_MULTI
    tagged_set = set(tagged)
    for index, faces in enumerate(frames):
        best_in_frame = {}
        for box, emb in faces:
            if not learnable(box):
                continue
            scores = sorted(((matcher.best(emb, pid), pid) for pid in known), reverse=True)
            if not scores:
                continue
            score, pid = scores[0]
            margin = score - scores[1][0] if len(scores) > 1 else 1.0
            if pid not in wanted or score < threshold or margin < MULTI_MARGIN:
                continue
            untagged = matcher.best_untagged(emb, tagged_set)
            if untagged >= UNTAGGED_GUARD and untagged >= score + MULTI_MARGIN:
                continue
            if score > best_in_frame.get(pid, (-1.0,))[0]:
                best_in_frame[pid] = (score, emb, index)
        for pid, face in best_in_frame.items():
            accepted.setdefault(pid, []).append(face)
    return accepted


def bootstrap_faces(frames_by_item):
    """Faces for a performer with no reference yet, from solo items only: the largest face per frame, then the
    biggest group that agrees with each other across at least BOOTSTRAP_FRAMES frames (one clip is enough)."""
    candidates = []
    for key, frames in frames_by_item.items():
        for index, faces in enumerate(frames):
            faces = [f for f in faces if learnable(f[0])]
            if faces:
                box, emb = max(faces, key=lambda f: f[0][4])
                candidates.append((key, index, emb))
    best_group = []
    for _, _, emb in candidates:
        group = [c for c in candidates if dot(emb, c[2]) >= BOOTSTRAP_AGREE]
        if len(group) > len(best_group):
            best_group = group
    if len(best_group) < BOOTSTRAP_FRAMES:
        return []
    return [(1.0, emb, (key, index)) for key, index, emb in best_group]


def add_diverse(existing, new, cap):
    """Appends faces from `new` (best first) that aren't near-duplicates of `existing`, up to `cap` in total."""
    added = []
    for item in sorted(new, key=lambda n: n[0], reverse=True):
        if len(existing) + len(added) >= cap:
            break
        emb = item[1]
        if all(dot(emb, e) < DUPLICATE for e in existing) and all(dot(emb, a[1]) < DUPLICATE for a in added):
            added.append(item)
    return added


def mine(stash, profile_rows, kept_rows, mined, names):
    """Phase 2. Returns (new rows, failed items)."""
    refs = {}
    for row, emb in profile_rows + kept_rows:
        if emb is not None:
            refs.setdefault(row["id"], []).append(emb)
    picked = pick_items(stash.tagged_items(), refs, mined, names)
    matcher = Matcher(refs)
    new_rows, failed, bootstrap = [], 0, {}
    faces_now = {pid: list(embs) for pid, embs in refs.items()}

    def work(entry):
        key, (tagged, frames, wanted) = entry
        return key, tagged, wanted, read_item(stash, frames)

    def learn(pid, key, faces):
        for score, emb, index in add_diverse(faces_now.setdefault(pid, []), faces, MAX_PER_PERFORMER):
            faces_now[pid].append(emb)
            new_rows.append(({"key": f"{key}#{index}:{pid}", "id": pid, "name": names[pid], "url": key,
                              "has_face": True, "source": "mined"}, emb))

    read = []
    with ThreadPoolExecutor(WORKERS) as pool:
        futures = [pool.submit(work, entry) for entry in picked.items()]
        for n, future in enumerate(futures):
            log("p", 0.2 + 0.8 * n / max(len(futures), 1))
            try:
                key, tagged, wanted, frames = future.result()
            except Exception as e:
                failed += 1
                log("w", f"{list(picked)[n]}: {e}")
                continue
            read.append((key, tagged, wanted, frames))
            for pid in wanted:
                mined.setdefault(pid, []).append(key)
            for pid, faces in accept_faces(matcher, tagged, wanted, frames).items():
                learn(pid, key, faces)
            if len(tagged) == 1 and tagged[0] in wanted and tagged[0] not in refs:
                bootstrap.setdefault(tagged[0], {})[key] = frames
    for pid, frames_by_item in bootstrap.items():
        found = bootstrap_faces(frames_by_item)
        for score, emb, (key, index) in add_diverse(faces_now.setdefault(pid, []), found, MAX_PER_PERFORMER):
            faces_now[pid].append(emb)
            new_rows.append(({"key": f"{key}#{index}:{pid}", "id": pid, "name": names[pid], "url": key,
                              "has_face": True, "source": "mined"}, emb))
    # Second pass over the same frames: faces learned above (other angles, bootstrapped performers) let more of
    # them be recognised. The matcher is still a fixed snapshot, so this pass can't feed on itself.
    matcher = Matcher({pid: embs for pid, embs in faces_now.items() if embs})
    for key, tagged, wanted, frames in read:
        for pid, faces in accept_faces(matcher, tagged, wanted, frames).items():
            learn(pid, key, faces)
    return new_rows, failed


def refresh(conn):
    os.nice(10)  # a background rebuild; ffmpeg children inherit this
    if not ml_reachable():
        raise RuntimeError(f"Immich ML isn't reachable at {ML_URL}")
    stash, gallery = Stash(conn), Gallery(conn)
    performers = stash.performers()
    names = {p["id"]: p["name"] for p in performers}
    profile_rows, failed, changed = refresh_profiles(stash, gallery, performers)
    mined = {pid: keys for pid, keys in gallery.mined.items() if pid in names and pid not in changed}
    kept_rows = [(row, emb) for row, emb in gallery.embeddings()
                 if row.get("source") == "mined" and row["id"] in mined]
    for row, _ in kept_rows:
        row["name"] = names[row["id"]]
    new_rows, mine_failed = mine(stash, profile_rows, kept_rows, mined, names)
    rows = profile_rows + kept_rows + new_rows
    gallery.save(rows, mined)
    performers_with_face = len({r["id"] for r, e in rows if e is not None})
    faces = sum(1 for _, e in rows if e is not None)
    failed += mine_failed
    retry = f", {failed} failed and will be retried next rebuild" if failed else ""
    log("i", f"face gallery: {performers_with_face} performers · {faces} faces "
             f"({len(new_rows)} new from scenes/images{retry})")
    return {"performers": performers_with_face, "faces": faces, "new": len(new_rows), "failed": failed}


def clip_frames(stash, item):
    """(path, seconds) of CLIP_FRAMES - 1 keyframes spread over the post's video: a scene (within the played
    start/end range) or an image that is a clip. Empty for still images and unknown items."""
    kind, item_id = (item or {}).get("type"), str((item or {}).get("id") or "")
    if not item_id.isdigit():
        return []
    if kind == "scene":
        files = stash.query(f"{{ findScene(id: {item_id}) {{ files {{ path duration }} }} }}")["findScene"]
        files = (files or {}).get("files") or []
    elif kind == "image":
        image = stash.query(f"{{ findImage(id: {item_id}) {{ visual_files {{ ... on VideoFile {{ path duration }} }} }} }}")
        files = (image["findImage"] or {}).get("visual_files") or []
    else:
        return []
    file = files[0] if files else {}
    if not file.get("path") or not file.get("duration"):
        return []
    start = max(float(item.get("start") or 0), 0.0)
    end = min(float(item.get("end") or file["duration"]), file["duration"])
    if end <= start:
        start, end = 0.0, file["duration"]
    count = CLIP_FRAMES - 1
    return [(file["path"], round(start + (end - start) * (k + 0.5) / count, 1)) for k in range(count)]


def clip_faces(stash, frames):
    """Faces of each readable frame; unreadable frames are skipped (the current frame alone still works)."""
    def read(frame):
        try:
            return ml_faces(extract_frame(*frame))
        except Exception as e:
            log("w", f"identify: skipping frame {frame[1]}s: {e}")
            return None
    with ThreadPoolExecutor(WORKERS) as pool:
        return [faces for faces in pool.map(read, frames) if faces is not None]


def identify(conn, args):
    """Scores each performer by their average face. With an item (`{type: scene|image, id, start, end}`) that is
    a video, frames spread over it are added and each performer's score is averaged over the frames with a face
    (best face per frame), which is steadier than any single frame."""
    gallery = Gallery(conn)
    if not gallery.meta:
        return {"problem": "gallery_empty", "faces": []}
    exclude = {str(i) for i in args.get("exclude_ids") or []}
    top_k = int(args.get("top_k") or 3)
    stash = Stash(conn)
    try:
        current = ml_faces(base64.b64decode(args["image"]))
        frames = [current] + clip_faces(stash, clip_frames(stash, args.get("item")))
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"Immich ML failed: HTTP {e.code}") from e
    except (urllib.error.URLError, TimeoutError, ConnectionError):
        return {"problem": "ml_unreachable", "faces": []}
    frames = [faces for faces in frames if faces]
    if not frames:
        return {"problem": None, "faces": []}
    centroids = [(pid, c) for pid, c in gallery.centroids() if pid not in exclude]
    totals = dict.fromkeys((pid for pid, _ in centroids), 0.0)
    for faces in frames:
        for pid, c in centroids:
            totals[pid] += max(dot(emb, c) for _, emb in faces)
    threshold = MATCH_THRESHOLD_CLIP if len(frames) >= 3 else MATCH_THRESHOLD
    names = {row["id"]: row["name"] for row in gallery.meta}
    local = [{"id": pid, "name": names.get(pid, pid), "score": round(total / len(frames), 3), "source": "local"}
             for pid, total in totals.items() if total / len(frames) >= threshold]
    try:
        sites, _ = external.load_sites(gallery.dir, MODEL)
    except Exception as e:  # a broken external/ folder must never break local suggestions
        log("w", f"ignoring external faces: {e}")
        sites = []
    found = []
    for _, face in current:
        for site in sites:
            try:
                found += site.match(face, exclude, names)
            except Exception as e:
                log("w", f"ignoring external faces from {site.manifest.get('site')}: {e}")
    box = max(current, key=lambda f: f[0][4])[0][:4] if current else []
    return {"problem": None, "faces": [{"box": box, "matches": external.merge(local, found, top_k)}],
            "frames": len(frames)}


def ml_reachable():
    try:
        with urllib.request.urlopen(f"{ML_URL}/ping", timeout=5) as resp:
            return resp.status == 200
    except Exception:
        return False


def health(conn):
    gallery = Gallery(conn)
    with_face = [m for m in gallery.meta if m["has_face"]]
    performers = len({m["id"] for m in with_face})
    try:
        _, external_problem = external.load_sites(gallery.dir, MODEL)
    except Exception as e:
        log("w", f"ignoring external faces: {e}")
        external_problem = None
    problem = ("ml_unreachable" if not ml_reachable() else "gallery_empty" if not performers
               else external_problem)
    built_at = os.path.getmtime(gallery.meta_path) if gallery.meta else None
    return {"problem": problem, "ml_url": ML_URL, "performers": performers, "faces": len(with_face),
            "built_at": built_at, "external": external.summary(gallery.dir, MODEL)}


def main():
    payload = json.load(sys.stdin)
    conn, args = payload.get("server_connection") or {}, payload.get("args") or {}
    mode = args.get("mode", "health")
    try:
        handlers = {"identify": lambda: identify(conn, args), "refresh": lambda: refresh(conn), "health": lambda: health(conn)}
        if mode not in handlers:
            raise ValueError(f"unknown mode {mode}")
        print(json.dumps({"output": handlers[mode]()}))
    except Exception as e:
        print(json.dumps({"error": f"face suggestions: {e}"}))


if __name__ == "__main__":
    main()
