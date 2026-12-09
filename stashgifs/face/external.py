"""Reads the face databases the face-crawler side project writes into <stashgifs-faces>/external/<site>/.

Format (see face-crawler's crawler.py): manifest.json gives the valid row counts; centroids.f16/.jsonl hold one
average face per performer with the offset/count of her rows in vectors.f16. numpy is needed for the size of these
databases; it is pip-installed once into <stashgifs-faces>/pylib (a persistent folder) when missing.
"""

import importlib
import json
import os
import subprocess
import sys

SHORTLIST = 25
THRESHOLD = 0.50
LOCAL_PREFERENCE = 0.05


def site_dirs(db_dir):
    root = os.path.join(db_dir, "external")
    if not os.path.isdir(root):
        return []
    return [os.path.join(root, d) for d in sorted(os.listdir(root))
            if os.path.exists(os.path.join(root, d, "manifest.json"))]


def ensure_numpy(db_dir):
    """numpy, installed into db_dir/pylib on first use; None if that isn't possible (e.g. no internet)."""
    lib = os.path.join(db_dir, "pylib")
    if lib not in sys.path:
        sys.path.insert(0, lib)
    for attempt in range(2):
        try:
            return importlib.import_module("numpy")
        except ImportError:
            if attempt:
                return None
        subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check",
                        "--break-system-packages", "--target", lib, "numpy"], capture_output=True, timeout=600)
        importlib.invalidate_caches()
    return None


def read_json(path, default):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


class Site:
    def __init__(self, path, np):
        self.np = np
        self.manifest = read_json(os.path.join(path, "manifest.json"), {})
        self.links = read_json(os.path.join(path, "links.json"), {})
        dim, performers, faces = self.manifest["dim"], self.manifest["performers"], self.manifest["faces"]
        with open(os.path.join(path, "centroids.jsonl"), "rb") as f:
            self.lines = f.read().split(b"\n", performers)[:performers]
        self.centroids = np.memmap(os.path.join(path, "centroids.f16"), "<f2", "r", shape=(performers, dim))
        self.vectors = np.memmap(os.path.join(path, "vectors.f16"), "<f2", "r", shape=(faces, dim))

    def match(self, face, exclude, local_names):
        """Best matches for one face: linked performers as local matches, the rest as new-from-site matches."""
        np = self.np
        face = np.asarray(face, np.float32)
        scores = self.centroids @ face
        out = []
        for i in np.argsort(-scores)[:SHORTLIST]:
            info = json.loads(self.lines[i])
            if "offset" not in info:
                continue
            rows = self.vectors[info["offset"]: info["offset"] + info["count"]]
            score = float((rows @ face).max())
            local_id = self.links.get(info["stash_id"])
            if local_id is not None:
                if local_id not in exclude and score >= THRESHOLD:
                    out.append({"id": local_id, "name": local_names.get(local_id, info["name"]),
                                "score": round(score, 3), "source": "local"})
            elif score >= THRESHOLD:
                out.append({"id": f"{self.manifest['site']}:{info['stash_id']}", "name": info["name"],
                            "disambiguation": info.get("disambiguation") or "", "score": round(score, 3),
                            "source": self.manifest["site"], "endpoint": self.manifest["endpoint"],
                            "stash_id": info["stash_id"], "image_url": info.get("image_url")})
        return out


def load_sites(db_dir, model):
    """(sites, problem): problem is "needs_numpy" when external data exists but numpy can't be loaded."""
    dirs = [d for d in site_dirs(db_dir)
            if (m := read_json(os.path.join(d, "manifest.json"), {})).get("model") == model and m.get("performers")]
    if not dirs:
        return [], None
    np = ensure_numpy(db_dir)
    if np is None:
        return [], "needs_numpy"
    return [Site(d, np) for d in dirs], None


def merge(local_matches, external_matches, top_k):
    """One entry per performer (best score); local performers rank above external ones of a similar score."""
    best = {}
    for m in local_matches + external_matches:
        if m["score"] > best.get(m["id"], {}).get("score", -1):
            best[m["id"]] = m
    ranked = sorted(best.values(), key=lambda m: m["score"] - (LOCAL_PREFERENCE if m.get("source", "local") != "local" else 0),
                    reverse=True)
    return ranked[:top_k]


def summary(db_dir, model):
    return [{"site": m.get("site"), "performers": m.get("performers", 0)}
            for m in (read_json(os.path.join(d, "manifest.json"), {}) for d in site_dirs(db_dir))
            if m.get("model") == model]
