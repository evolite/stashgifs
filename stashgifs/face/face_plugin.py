"""StashGifs face suggestions (Stash raw-interface plugin, stdlib only).

Face detection and embeddings come from an Immich machine-learning container (CUDA / ROCm / OpenVINO / CPU),
reached at FACE_ML_URL. This script keeps a gallery of one embedding per performer, built from profile
pictures (see SOURCES), and matches faces against it.

Modes (args.mode):
  identify  {image: base64 jpeg, exclude_ids, top_k} -> {problem, faces: [{box, matches: [{id, name, score}]}]}
  refresh   rebuilds the gallery (run as a Stash task; only changed profile pictures are re-embedded)
  health    -> {problem, ml_url, performers, built_at}

problem is null when everything works, else the first broken link: "ml_unreachable" or "gallery_empty".
"""

import base64
import json
import math
import os
import sys
import urllib.error
import urllib.request
import uuid
from array import array

ML_URL = os.environ.get("FACE_ML_URL", "http://immich-ml:3003").rstrip("/")
MODEL = os.environ.get("FACE_MODEL", "buffalo_l")
MIN_FACE_SCORE = float(os.environ.get("FACE_MIN_SCORE", "0.7"))
MATCH_THRESHOLD = float(os.environ.get("FACE_MATCH_THRESHOLD", "0.45"))


def log(level, msg):
    print(f"\x01{level}\x02{msg}", file=sys.stderr, flush=True)


class Stash:
    def __init__(self, conn):
        self.base = f"{conn.get('Scheme', 'http')}://localhost:{conn.get('Port', 9999)}"
        cookie = conn.get("SessionCookie") or {}
        self.headers = {"Cookie": f"{cookie['Name']}={cookie['Value']}"} if cookie.get("Name") else {}

    def get(self, url):
        with urllib.request.urlopen(urllib.request.Request(url, headers=self.headers), timeout=30) as resp:
            return resp.read()

    def performers(self):
        query = "{ findPerformers(filter: {per_page: -1}) { performers { id name image_path } } }"
        req = urllib.request.Request(
            f"{self.base}/graphql",
            data=json.dumps({"query": query}).encode(),
            headers={**self.headers, "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            body = json.load(resp)
        if body.get("errors"):
            raise RuntimeError(body["errors"][0].get("message", "graphql error"))
        return body["data"]["findPerformers"]["performers"]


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
        norm = math.sqrt(sum(v * v for v in emb)) or 1.0
        b = face["boundingBox"]
        out.append(([round(b["x1"]), round(b["y1"]), round(b["x2"]), round(b["y2"])], [v / norm for v in emb]))
    return out


def local_profile_pictures(stash):
    """Source: each performer's Stash profile picture. Yields (key, performer id, name, image url)."""
    for p in stash.performers():
        path = p.get("image_path") or ""
        if path and "default=true" not in path:
            yield f"local:{p['id']}", p["id"], p["name"], path


# Future sources (e.g. StashDB/FansDB images of linked performers) yield more entries per performer.
SOURCES = [local_profile_pictures]


class Gallery:
    """meta.json: [{key, id, name, url, has_face}], one row per source image; vectors.bin: embeddings of has_face rows."""

    def __init__(self, conn):
        self.dir = os.path.join(conn.get("Dir") or ".", "stashgifs-faces")
        self.meta_path = os.path.join(self.dir, "meta.json")
        self.vec_path = os.path.join(self.dir, "vectors.bin")
        self.meta, self.vectors, self.dim = [], array("f"), 0
        if os.path.exists(self.meta_path):
            with open(self.meta_path) as f:
                saved = json.load(f)
            if saved.get("version") == 2 and saved.get("model") == MODEL:
                self.meta, self.dim = saved["entries"], saved["dim"]
                with open(self.vec_path, "rb") as f:
                    self.vectors.frombytes(f.read())

    def embeddings(self):
        i = 0
        for row in self.meta:
            if row["has_face"]:
                yield row, self.vectors[i * self.dim : (i + 1) * self.dim]
                i += 1

    def save(self, meta, vectors, dim):
        os.makedirs(self.dir, exist_ok=True)
        with open(self.vec_path + ".part", "wb") as f:
            vectors.tofile(f)
        with open(self.meta_path + ".part", "w") as f:
            json.dump({"version": 2, "model": MODEL, "dim": dim, "entries": meta}, f)
        os.replace(self.vec_path + ".part", self.vec_path)
        os.replace(self.meta_path + ".part", self.meta_path)


def refresh(conn):
    if not ml_reachable():
        raise RuntimeError(f"Immich ML isn't reachable at {ML_URL}")
    stash, gallery = Stash(conn), Gallery(conn)
    known_emb = {row["key"]: emb for row, emb in gallery.embeddings()}
    known_url = {row["key"]: row["url"] for row in gallery.meta}
    wanted = [entry for source in SOURCES for entry in source(stash)]
    meta, vectors, dim, embedded, failed = [], array("f"), gallery.dim, 0, 0
    for n, (key, pid, name, url) in enumerate(wanted):
        log("p", n / max(len(wanted), 1))
        if known_url.get(key) == url:
            emb = known_emb.get(key)
        else:
            emb = None
            embedded += 1
            try:
                faces = ml_faces(stash.get(url))
                emb = faces[0][1] if faces else None
            except Exception as e:
                url = None
                failed += 1
                log("w", f"{key}: {e}")
        if emb is not None:
            dim = len(emb)
            vectors.extend(emb)
        meta.append({"key": key, "id": pid, "name": name, "url": url, "has_face": emb is not None})
    gallery.save(meta, vectors, dim)
    performers = len({m["id"] for m in meta if m["has_face"]})
    retry = f", {failed} failed and will be retried next rebuild" if failed else ""
    log("i", f"face gallery: {performers} performers with a face from {len(meta)} images ({embedded} newly read{retry})")
    return {"images": len(meta), "performers": performers, "embedded": embedded, "failed": failed}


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
    result = []
    for box, face in faces:
        best = {}
        for row, emb in rows:
            score = sum(a * b for a, b in zip(face, emb))
            if score >= MATCH_THRESHOLD and score > best.get(row["id"], {}).get("score", -1):
                best[row["id"]] = {"id": row["id"], "name": row["name"], "score": round(score, 3)}
        matches = sorted(best.values(), key=lambda m: m["score"], reverse=True)
        result.append({"box": box, "matches": matches[:top_k]})
    return {"problem": None, "faces": result}


def ml_reachable():
    try:
        with urllib.request.urlopen(f"{ML_URL}/ping", timeout=5) as resp:
            return resp.status == 200
    except Exception:
        return False


def health(conn):
    gallery = Gallery(conn)
    performers = len({m["id"] for m in gallery.meta if m["has_face"]})
    problem = "ml_unreachable" if not ml_reachable() else "gallery_empty" if not performers else None
    built_at = os.path.getmtime(gallery.meta_path) if gallery.meta else None
    return {"problem": problem, "ml_url": ML_URL, "performers": performers, "built_at": built_at}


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
