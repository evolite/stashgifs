  const pickRandom = (list, count) => [...list].sort(() => Math.random() - 0.5).slice(0, count);

  function bestFirst(list, text, count) {
    const wanted = text.toLowerCase();
    const rank = (name) => {
      const lower = name.toLowerCase();
      if (lower === wanted) return 0;
      if (lower.startsWith(wanted)) return 1;
      if (lower.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(wanted))) return 2;
      return 3;
    };
    return list.map((entry, order) => ({ entry, order, rank: rank(entry.name) }))
      .sort((a, b) => a.rank - b.rank || a.order - b.order).slice(0, count).map(({ entry }) => entry);
  }

  const SAVED_SECTIONS = new Set(["Favorites and saved", "Saved"]);

  function useSuggestions(client, text) {
    const [found, setFound] = useState({ text: null, tags: [], performers: [], studios: [] });
    useEffect(() => {
      const q = text.trim();
      const variables = { ...(q && { q }), sort: "scenes_count", direction: "DESC" };
      let live = true;
      const timer = setTimeout(() => {
        client.query({ query: SUGGEST, variables })
          .then(({ data }) => live && setFound(q ? {
            text: q, tags: bestFirst(data.findTags.tags, q, 6), performers: bestFirst(data.findPerformers.performers, q, 6), studios: bestFirst(data.findStudios.studios, q, 4),
          } : {
            text: q, tags: pickRandom(data.findTags.tags, 3), performers: pickRandom(data.findPerformers.performers, 3), studios: [],
          }))
          .catch(() => {});
      }, q ? 200 : 0);
      return () => {
        live = false;
        clearTimeout(timer);
      };
    }, [client, text]);
    return found;
  }


  function useMarkerTitles(client, text, on) {
    const [found, setFound] = useState({ text: null, titles: [] });
    useEffect(() => {
      const q = text.trim();
      if (!on || !q) return undefined;
      let live = true;
      const timer = setTimeout(() => {
        client.query({ query: MARKER_TITLES, variables: { q } })
          .then(({ data }) => {
            const titles = new Map();
            for (const marker of data.findSceneMarkers.scene_markers) {
              const title = marker.title?.trim();
              if (title && !titles.has(title.toLowerCase())) titles.set(title.toLowerCase(), title);
            }
            if (live) setFound({ text: q, titles: [...titles.values()].slice(0, 6) });
          })
          .catch(() => {});
      }, 200);
      return () => {
        live = false;
        clearTimeout(timer);
      };
    }, [client, text, on]);
    return on && found.text === text.trim() ? found.titles : [];
  }

  function searchSections({ q, found, titles, saved, visual, lookups, selected }) {
    const needle = q.toLowerCase();
    const entities = (kind, list, icon) => (lookups || kind === "performer" ? list : []).map((item) => ({
      kind, item, label: item.name, icon, image: item.image_path, on: selected[kind].has(String(item.id)),
    }));
    const sections = [];
    const add = (name, list) => { if (list.length > 0) sections.push([name, list]); };
    const savedOptions = (lookups ? saved : [])
      .filter((entry) => !q || entry.name.toLowerCase().includes(needle))
      .map((entry) => ({ kind: "saved", key: entry.key, label: entry.name, icon: entry.icon }));
    if (found.text === q) {
      const tags = entities("tag", found.tags, Solid.faTag);
      const performers = entities("performer", found.performers);
      if (q) {
        add("Tags", tags);
        add("Performers", performers);
        add("Studios", entities("studio", found.studios, Solid.faVideo));
      } else add("Suggested", [...tags, ...performers]);
    }
    if (!q && lookups) sections.push(["Favorites and saved", [{ kind: "favorites", label: "Favorites", icon: Solid.faHeart, on: selected.favorites }, ...savedOptions]]);
    if (q) add("Saved", savedOptions);
    if (q && visual) add("Visual search", [{ kind: "find", text: q, label: `Find “${q}”`, icon: Solid.faWandMagicSparkles }]);
    add("Marker titles", titles.map((title) => ({
      kind: "marker", key: title, label: title, icon: Solid.faPlay, on: selected.marker === title.toLowerCase(),
    })));
    return sections;
  }

  const ANYTHING = Symbol("anything");

  function useSearchIdeas(found, idle, visual) {
    const [names, setNames] = useState([]);
    const ideas = visual ? [ANYTHING] : names;
    const [turn, setTurn] = useState(0);
    useEffect(() => {
      if (found.text === "") setNames([...found.tags, ...found.performers].map((item) => item.name));
    }, [found]);
    useEffect(() => {
      if (!idle || ideas.length < 2) return undefined;
      const timer = setInterval(() => { if (!document.hidden) setTurn((value) => value + 1); }, 6000);
      return () => clearInterval(timer);
    }, [idle, ideas.length]);
    if (!ideas.length) return { turn, now: null, before: null };
    return { turn, now: ideas[turn % ideas.length], before: turn > 0 ? ideas[(turn - 1) % ideas.length] : null };
  }

  const ideaText = (value) => (value === ANYTHING
    ? ["Search ", h("b", { key: "b", className: "sg-ml-text" }, "anything")]
    : ["Try “", h("b", { key: "b" }, value), "”"]);

  const STAYS_OPEN = new Set(["tag", "performer", "studio", "marker", "favorites"]);

  function useSearch({ inputRef, visual, saved, pictureOnly, selected, markerTitles, onPick }) {
    const client = useApolloClient();
    const [text, setText] = useState("");
    const [open, setOpen] = useState(false);
    const [highlight, setHighlight] = useState(0);
    const found = useSuggestions(client, text);
    const titles = useMarkerTitles(client, text, markerTitles);
    const q = text.trim();
    const sections = searchSections({ q, found, titles, saved, visual, lookups: !(visual && pictureOnly), selected });
    const options = sections.flatMap(([, list]) => list);
    const idea = useSearchIdeas(found, !text && !open, visual);
    useEffect(() => setHighlight(0), [q, options.length]);
    const close = () => {
      setText("");
      setOpen(false);
      inputRef.current?.blur();
    };
    const pick = (option) => {
      if (!option) return;
      onPick(option);
      if (!STAYS_OPEN.has(option.kind)) close();
    };
    const nothing = Boolean(q) && found.text === q && options.every((option) => option.kind === "find");
    return { text, setText, open, setOpen, highlight, setHighlight, sections, options, idea, pick, close, nothing };
  }
