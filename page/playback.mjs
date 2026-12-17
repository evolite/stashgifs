  const canPlay = (mime) => {
    try {
      return Boolean(document.createElement("video").canPlayType(mime));
    } catch {
      return false;
    }
  };

  function directPlayable(scene) {
    const codec = (scene.files || []).find((file) => file.video_codec)?.video_codec?.toLowerCase();
    if (!codec || codec.includes("264") || codec.includes("avc")) return true;
    if (codec.includes("hevc") || codec.includes("265")) return canPlay('video/mp4; codecs="hvc1"') || canPlay('video/mp4; codecs="hev1"');
    if (codec.includes("av1") || codec.includes("av01")) return canPlay('video/mp4; codecs="av01.0.05M.08"');
    if (codec.includes("vp9")) return canPlay('video/webm; codecs="vp9"');
    if (codec.includes("vp8")) return canPlay('video/webm; codecs="vp8"');
    return true;
  }

  const RESOLUTIONS = [[240, "LOW"], [480, "STANDARD"], [720, "STANDARD_HD"], [1080, "FULL_HD"], [Infinity, "FOUR_K"]];
  const withResolution = (url, cap) => {
    const [base, hash] = url.split("#");
    const [path, query = ""] = base.split("?");
    const params = [...query.split("&").filter((param) => param && !param.startsWith("resolution=")), `resolution=${cap}`];
    const tail = hash ? "#" + hash : "";
    return `${path}?${params.join("&")}${tail}`;
  };
  const sourceCache = new WeakMap();
  function sceneSources(scene, maxRes) {
    const cached = sourceCache.get(scene) ?? new Map();
    sourceCache.set(scene, cached);
    if (!cached.has(maxRes)) cached.set(maxRes, buildSources(scene, maxRes));
    return cached.get(maxRes);
  }
  function buildSources(scene, maxRes) {
    const streams = scene.sceneStreams || [];
    const label = (stream) => (stream.label || "").toLowerCase();
    const mime = (stream) => (stream.mime_type || "").toLowerCase();
    const isDirect = (stream) => label(stream).includes("direct");
    const isHls = (stream) => mime(stream).includes("mpegurl") || label(stream).includes("hls");
    const isDash = (stream) => mime(stream).includes("dash") || label(stream).includes("dash");
    const nativeHls = canPlay("application/vnd.apple.mpegurl");
    const direct = streams.filter(isDirect).map((stream) => ({ url: stream.url, transcoded: false }));
    const files = streams.filter((stream) => !isDirect(stream) && !isHls(stream) && !isDash(stream))
      .filter((stream) => canPlay(stream.mime_type || "video/mp4"))
      .map((stream) => ({ url: stream.url, transcoded: true }));
    const hls = nativeHls ? streams.filter(isHls).map((stream) => ({ url: stream.url, transcoded: false })) : [];
    const height = scene.files?.[0]?.height ?? 0;
    if (maxRes > 0 && height > maxRes && files.length > 0) {
      const cap = RESOLUTIONS.find(([px]) => maxRes <= px)[1];
      return [...files, ...hls].map((source) => ({ ...source, url: withResolution(source.url, cap) }));
    }
    const ordered = directPlayable(scene) ? [...direct, ...files, ...hls] : [...files, ...hls, ...direct];
    if (ordered.length === 0 && scene.paths.stream) ordered.push({ url: scene.paths.stream, transcoded: false });
    return ordered;
  }

  const withStart = (url, seconds) => {
    if (!seconds) return url;
    const [base, hash] = url.split("#");
    const tail = hash ? "#" + hash : "";
    return `${base}${base.includes("?") ? "&" : "?"}start=${Math.floor(seconds)}${tail}`;
  };

  function playbackOf(post, useScene, toEnd, sourceIndex, maxRes, resumeAt = null) {
    if (post.kind === "image") return post.isVideo ? { src: post.media, from: 0, to: null, native: true, offset: 0 } : null;
    if (post.kind === "preview") return { src: post.clip, from: 0, to: null, native: true, offset: 0 };
    if (post.kind === "marker" && !useScene) return { src: post.clip, from: 0, to: null, native: true, offset: 0, clip: true };
    let from = post.start;
    let to = post.end;
    if (post.kind === "shortform") {
      from = 0;
      to = null;
    } else if (post.kind === "marker" && to == null && !toEnd) {
      to = post.start + SNIPPET;
    }
    const sources = sceneSources(post.scene, maxRes);
    const source = sources[sourceIndex];
    if (!source) return { failed: true };
    const native = from === 0 && to == null;
    if (source.transcoded) {
      const start = resumeAt ?? from;
      return { src: withStart(source.url, start), from, to, native: native && start === from, offset: start, transcoded: true, more: sourceIndex + 1 < sources.length };
    }
    return { src: from > 0 ? `${source.url}#t=${from}` : source.url, from, to, native, offset: 0, more: sourceIndex + 1 < sources.length };
  }
