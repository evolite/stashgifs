"""StashGifs face suggestions (Stash raw-interface plugin, stdlib only).

Face detection and embeddings come from an Immich machine-learning container (CUDA / ROCm / OpenVINO / CPU),
reached at FACE_ML_URL. This script keeps a gallery of face embeddings per performer and matches faces against it.

The gallery is built in two phases (task "Rebuild face gallery", incremental):
  1. profile pictures (see SOURCES)
  2. mining: frames from scenes and images the performer is tagged in. A face is only learned when it matches the
     performer's existing faces and nobody else better (see accept_faces), so untagged co-stars are never learned.

Modes (args.mode):
  identify  {image: base64 jpeg, exclude_ids, top_k} -> {problem, faces: [{box, matches: [{id, name, score}]}]}
  refresh   rebuilds the gallery
  health    -> {problem, ml_url, performers, faces, built_at, external: [{site, performers}]}

problem is null when everything works, else the first broken link: "ml_unreachable", "gallery_empty" or
"needs_numpy" (faces from the face-crawler side project exist but numpy couldn't be installed).
Matches carry source "local", or the site (e.g. "stashdb.org") plus endpoint/stash_id/image_url for performers
not in this Stash yet (see external.py).
"""

import base64
import hashlib
import heapq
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
MATCH_THRESHOLD = env("FACE_MATCH_THRESHOLD", "0.45")
MINE_SCENES = env("FACE_MINE_SCENES", "4", int)
MINE_IMAGES = env("FACE_MINE_IMAGES", "6", int)
MINE_FRAMES = (0.15, 0.38, 0.62, 0.85)[: env("FACE_MINE_FRAMES", "4", int)]
MAX_PER_PERFORMER = env("FACE_MAX_PER_PERFORMER", "12", int)
WORKERS = env("FACE_WORKERS", "6", int)
ACCEPT_SOLO = 0.50
ACCEPT_MULTI = 0.55
MULTI_MARGIN = 0.05
DUPLICATE = 0.92
BOOTSTRAP_FRAMES = 3
SHORTLIST = 25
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
            "{ scenes { id performers { id } files { path duration } } } }"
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
                frames = [(f["path"], round(f["duration"] * frac, 1)) for frac in MINE_FRAMES]
                items.append((f"scene:{s['id']}", [p["id"] for p in s["performers"]], frames))
        for i in images:
            f = (i.get("visual_files") or [None])[0]
            if f and f.get("path"):
                seconds = round(f["duration"] / 2, 1) if f.get("duration") else None
                items.append((f"image:{i['id']}", [p["id"] for p in i["performers"]], [(f["path"], seconds)]))
        return items


def ml_faces(image_bytes):
    """Returns [(box, unit embedding)] from Immich ML, highest-confidence face first."""
    entries = {
        "facial-recognition": {
            "detection": {"modelName": MODEL, "options": {"minScore": MIN_FACE_SCORE}},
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
    """JPEG of one frame (or a still image), longest side at most 1280 px."""
    seek = ["-ss", str(seconds)] if seconds is not None else []
    cmd = ["ffmpeg", "-v", "error", *seek, "-i", path, "-frames:v", "1",
           "-vf", "scale='min(1280,iw)':-2", "-f", "image2pipe", "-c:v", "mjpeg", "-q:v", "3", "-"]
    out = subprocess.run(cmd, capture_output=True, timeout=60)
    if out.returncode != 0 or not out.stdout:
        raise RuntimeError(out.stderr.decode(errors="replace").strip()[:200] or "ffmpeg produced no frame")
    return out.stdout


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
        self.meta, self.vectors, self.dim, self.mined = [], array("f"), 0, {}
        self.centroid_ids, self.centroid_vectors = [], array("f")
        if os.path.exists(self.meta_path):
            with open(self.meta_path) as f:
                saved = json.load(f)
            if saved.get("version") == 2 and saved.get("model") == MODEL:
                self.meta, self.dim = saved["entries"], saved["dim"]
                with open(self.vec_path, "rb") as f:
                    self.vectors.frombytes(f.read())
                if saved.get("centroids") and os.path.exists(self.centroid_path):
                    self.centroid_ids = saved["centroids"]
                    with open(self.centroid_path, "rb") as f:
                        self.centroid_vectors.frombytes(f.read())
                if os.path.exists(self.mined_path):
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
            (self.meta_path, lambda f: json.dump({"version": 2, "model": MODEL, "dim": dim,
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
        if known_url.get(key) == url:
            emb = known_emb.get(key)
        else:
            emb = None
            changed.add(pid)
            try:
                faces = ml_faces(stash.get(url))
                emb = faces[0][1] if faces else None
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


def read_item(frames):
    """Faces per frame: [[(box, emb), ...], ...]. Raises if every frame failed."""
    result, errors = [], []
    for path, seconds in frames:
        try:
            result.append(ml_faces(extract_frame(path, seconds)))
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

    def top_overall(self, emb):
        return max(self.centroids, key=lambda pid: dot(emb, self.centroids[pid]), default=None)


def accept_faces(matcher, tagged, wanted, frames):
    """Verified faces for the performers in `wanted` from one item: {pid: [(score, emb, frame index)]}."""
    accepted = {}
    known = [pid for pid in tagged if pid in matcher.refs]
    solo = len(tagged) == 1
    for index, faces in enumerate(frames):
        for box, emb in faces:
            if not learnable(box):
                continue
            scores = sorted(((matcher.best(emb, pid), pid) for pid in known), reverse=True)
            if not scores:
                continue
            score, pid = scores[0]
            margin = score - scores[1][0] if len(scores) > 1 else 1.0
            threshold = ACCEPT_SOLO if solo else ACCEPT_MULTI
            if pid in wanted and score >= threshold and margin >= MULTI_MARGIN and matcher.top_overall(emb) == pid:
                accepted.setdefault(pid, []).append((score, emb, index))
    return accepted


def bootstrap_faces(frames_by_item):
    """Faces for a performer with no reference yet, from solo items only: the largest face per frame, then the
    biggest group that agrees with each other across at least BOOTSTRAP_FRAMES frames from 2+ items."""
    candidates = []
    for key, frames in frames_by_item.items():
        for index, faces in enumerate(frames):
            faces = [f for f in faces if learnable(f[0])]
            if faces:
                box, emb = max(faces, key=lambda f: f[0][4])
                candidates.append((key, index, emb))
    best_group = []
    for _, _, emb in candidates:
        group = [c for c in candidates if dot(emb, c[2]) >= ACCEPT_SOLO]
        if len(group) > len(best_group):
            best_group = group
    if len(best_group) < BOOTSTRAP_FRAMES or len({c[0] for c in best_group}) < 2:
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
        return key, tagged, wanted, read_item(frames)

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
            for pid in wanted:
                mined.setdefault(pid, []).append(key)
            for pid, faces in accept_faces(matcher, tagged, wanted, frames).items():
                for score, emb, index in add_diverse(faces_now[pid], faces, MAX_PER_PERFORMER):
                    faces_now[pid].append(emb)
                    new_rows.append(({"key": f"{key}#{index}:{pid}", "id": pid, "name": names[pid], "url": key,
                                      "has_face": True, "source": "mined"}, emb))
            if len(tagged) == 1 and tagged[0] in wanted and tagged[0] not in refs:
                bootstrap.setdefault(tagged[0], {})[key] = frames
    for pid, frames_by_item in bootstrap.items():
        for score, emb, (key, index) in add_diverse([], bootstrap_faces(frames_by_item), MAX_PER_PERFORMER):
            new_rows.append(({"key": f"{key}#{index}:{pid}", "id": pid, "name": names[pid], "url": key,
                              "has_face": True, "source": "mined"}, emb))
    return new_rows, failed


def refresh(conn):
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


def identify(conn, args):
    gallery = Gallery(conn)
    exclude = {str(i) for i in args.get("exclude_ids") or []}
    top_k = int(args.get("top_k") or 3)
    rows = [(row, emb) for row, emb in gallery.embeddings() if row["id"] not in exclude]
    if not gallery.meta:
        return {"problem": "gallery_empty", "faces": []}
    try:
        faces = ml_faces(base64.b64decode(args["image"]))
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"Immich ML failed: HTTP {e.code}") from e
    except (urllib.error.URLError, TimeoutError, ConnectionError):
        return {"problem": "ml_unreachable", "faces": []}
    by_performer = {}
    for row, emb in rows:
        by_performer.setdefault(row["id"], []).append((row, emb))
    centroids = [(pid, c) for pid, c in gallery.centroids() if pid in by_performer]
    try:
        sites, _ = external.load_sites(gallery.dir, MODEL)
    except Exception as e:  # a broken external/ folder must never break local suggestions
        log("w", f"ignoring external faces: {e}")
        sites = []
    local_names = {row["id"]: row["name"] for row, _ in rows}
    result = []
    for box, face in faces:
        if centroids:
            shortlist = heapq.nlargest(SHORTLIST, centroids, key=lambda pc: dot(face, pc[1]))
            candidates = [entry for pid, _ in shortlist for entry in by_performer[pid]]
        else:
            candidates = rows
        best = {}
        for row, emb in candidates:
            score = dot(face, emb)
            if score >= MATCH_THRESHOLD and score > best.get(row["id"], {}).get("score", -1):
                best[row["id"]] = {"id": row["id"], "name": row["name"], "score": round(score, 3), "source": "local"}
        found = []
        for site in sites:
            try:
                found += site.match(face, exclude, local_names)
            except Exception as e:
                log("w", f"ignoring external faces from {site.manifest.get('site')}: {e}")
        result.append({"box": box[:4], "matches": external.merge(list(best.values()), found, top_k)})
    return {"problem": None, "faces": result}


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
