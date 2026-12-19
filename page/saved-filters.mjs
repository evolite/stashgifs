  const SAVED_RESOLUTIONS = {
    "144p": "VERY_LOW", "240p": "LOW", "360p": "R360P", "480p": "STANDARD", "540p": "WEB_HD", "720p": "STANDARD_HD",
    "1080p": "FULL_HD", "1440p": "QUAD_HD", "4k": "FOUR_K", "5k": "FIVE_K", "6k": "SIX_K", "7k": "SEVEN_K", "8k": "EIGHT_K", "8k+": "HUGE",
  };
  const TEXT_CRITERIA = new Set(["title", "details", "path", "url", "code", "photographer", "checksum", "name"]);
  const ID_CRITERIA = new Set(["tags", "scene_tags", "performer_tags", "studios", "galleries", "parent_folder", "scene_performers", "performers", "groups", "movies", "scenes"]);
  const NUMBER_ID_CRITERIA = new Set(["scene_performers", "performers"]);
  const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const isNestedFilter = (key) => key === "AND" || key === "OR" || key === "NOT" || key.endsWith("_filter");

  const listOf = (saved) => {
    if (Array.isArray(saved?.items)) return saved.items;
    if (Array.isArray(saved)) return saved;
    return saved == null ? [] : [saved];
  };

  function idsIn(saved) {
    return listOf(saved).map((item) => Number.parseInt(String(item?.id ?? item?.value ?? item), 10)).filter((id) => !Number.isNaN(id));
  }

  function idCriterion(key, saved) {
    const typed = (ids) => (NUMBER_ID_CRITERIA.has(key) ? ids : ids.map(String));
    if (Array.isArray(saved)) {
      const ids = idsIn(saved);
      return ids.length > 0 ? { value: typed(ids), modifier: "INCLUDES" } : undefined;
    }
    if (!isPlainObject(saved)) return undefined;
    const ids = idsIn(saved.value);
    if (ids.length === 0) return undefined;
    const inner = isPlainObject(saved.value) ? saved.value : {};
    const excludes = idsIn(saved.excludes ?? inner.excludes ?? inner.excluded);
    const rawDepth = saved.depth ?? inner.depth ?? saved.include_subtags ?? inner.include_subtags;
    const depth = rawDepth === true ? 1 : Number.parseInt(String(rawDepth), 10);
    return {
      value: typed(ids), modifier: saved.modifier ?? inner.modifier ?? "INCLUDES",
      ...(excludes.length > 0 && { excludes: typed(excludes) }),
      ...(Number.isFinite(depth) && { depth }),
    };
  }

  const BOOLEAN_CRITERIA = new Set(["organized", "performer_favorite", "interactive"]);
  const STRING_CRITERIA = new Set(["has_markers", "is_missing"]);
  const DUPLICATION_FIELDS = ["distance", "phash", "url", "stash_id", "title"];
  const bareValue = (saved) => (isPlainObject(saved) && "value" in saved ? saved.value : saved);
  const asBoolean = (value) => {
    if (value === true || value === "true") return true;
    if (value === false || value === "false") return false;
    return undefined;
  };

  const asText = (value) => (value == null || value === "" ? undefined : String(asBoolean(value) ?? value));
  const orientationOf = (value) => {
    const list = (Array.isArray(value) ? value : [value]).filter(Boolean).map((item) => String(item).toUpperCase());
    return list.length > 0 ? { value: list } : undefined;
  };
  const duplicationOf = (value) => {
    const fields = isPlainObject(value) ? { phash: value.duplicated, ...value } : { phash: asBoolean(value) };
    const picked = Object.fromEntries(DUPLICATION_FIELDS.filter((field) => fields[field] != null).map((field) => [field, fields[field]]));
    return Object.keys(picked).length > 0 ? picked : undefined;
  };

  function criterionReader(key) {
    if (BOOLEAN_CRITERIA.has(key)) return asBoolean;
    if (STRING_CRITERIA.has(key)) return asText;
    return key === "orientation" ? orientationOf : duplicationOf;
  }

  function plainCriterion(key, saved) {
    return criterionReader(key)(bareValue(saved));
  }

  function rangeCriterion(key, base, value) {
    if (!("value" in value)) return undefined;
    const blank = value.value == null;
    if (blank && base.modifier !== "IS_NULL" && base.modifier !== "NOT_NULL") return undefined;
    const empty = TEXT_CRITERIA.has(key) ? "" : 0;
    return { ...base, value: blank ? empty : value.value, ...(value.value2 != null && { value2: value.value2 }) };
  }

  const CAPTION_CODES = {
    Deutsche: "de", English: "en", "Español": "es", "Français": "fr", Italiano: "it", "日本": "ja", "한국인": "ko",
    "Holandés": "nl", "Português": "pt", "Русский": "ru", Unknown: "00",
  };
  const SHAPED_CRITERIA = {
    captions: ({ value, modifier }) => ({ value: CAPTION_CODES[value] ?? value ?? "", modifier }),
    stash_id_endpoint: ({ value, modifier }) => ({ endpoint: value?.endpoint ?? "", stash_id: value?.stashID ?? value?.stash_id ?? "", modifier }),
    phash_distance: ({ value, modifier }) => ({ value: value?.value ?? value ?? "", modifier, ...(value?.distance != null && { distance: value.distance }) }),
  };

  function valueCriterion(key, saved) {
    if (saved == null) return undefined;
    if (BOOLEAN_CRITERIA.has(key) || STRING_CRITERIA.has(key) || key === "orientation" || key === "duplicated") return plainCriterion(key, saved);
    if (saved === "true" || saved === "false") return saved === "true";
    if (!isPlainObject(saved) || !("modifier" in saved || "value" in saved)) return saved;
    const { modifier, value } = saved;
    const base = modifier ? { modifier } : {};
    if (isPlainObject(value)) return rangeCriterion(key, base, value);
    if (key === "resolution" && typeof value === "string") return { ...base, value: SAVED_RESOLUTIONS[value.toLowerCase()] ?? value };
    return { ...base, value };
  }

  function criterionFor(key, value) {
    if (ID_CRITERIA.has(key)) return idCriterion(key, value);
    if (Object.hasOwn(SHAPED_CRITERIA, key) && isPlainObject(value)) return SHAPED_CRITERIA[key](value);
    if (!isNestedFilter(key)) return valueCriterion(key, value);
    return isPlainObject(value) ? savedObjectFilter(value) : undefined;
  }

  function savedObjectFilter(saved) {
    if (!isPlainObject(saved)) return {};
    const { folder, ...rest } = saved;
    const input = folder ? { ...rest, files_filter: { ...rest.files_filter, parent_folder: folder } } : rest;
    const out = {};
    for (const [key, value] of Object.entries(input)) {
      const next = criterionFor(key, value);
      if (next !== undefined) out[key] = next;
    }
    return out;
  }
