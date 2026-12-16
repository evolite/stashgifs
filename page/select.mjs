  const { useLayoutEffect } = React;
  const MORE_ROOM = 96;

  function useFit(box, count) {
    const [fit, setFit] = useState(Infinity);
    const [width, setWidth] = useState(0);
    useEffect(() => {
      const element = box.current;
      if (!element) return undefined;
      const watcher = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
      watcher.observe(element);
      return () => watcher.disconnect();
    }, []);
    useLayoutEffect(() => setFit(Infinity), [count, width]);
    useLayoutEffect(() => {
      if (fit !== Infinity) return;
      const row = box.current?.querySelector(".react-select__value-container");
      if (!row) return;
      const edge = row.getBoundingClientRect().right - MORE_ROOM;
      const chips = [...row.querySelectorAll(".react-select__multi-value")];
      const fits = chips.findIndex((chip) => chip.getBoundingClientRect().right > edge);
      setFit(fits === -1 ? chips.length : fits);
    }, [fit]);
    return fit;
  }

  function SelectBox({ Select, multi, values, onChange, placeholder, people, className = "" }) {
    const box = useRef(null);
    const [open, setOpen] = useState(false);
    const fit = useFit(box, multi ? values.length : 0);
    const shown = multi ? values.slice(0, fit) : values;
    const hidden = multi ? values.slice(shown.length) : [];
    useEffect(() => { if (hidden.length === 0) setOpen(false); }, [hidden.length]);
    const noun = people ? "performers" : "tags";
    return h("div", { ref: box, className: `sg-select${multi ? " sg-select-multi" : ""}${people ? " sg-select-people" : ""} ${className}` },
      h(Select, {
        isMulti: multi, creatable: multi, values: shown, noSelectionString: placeholder, menuPlacement: "top",
        onSelect: (items) => onChange(multi ? [...items, ...hidden] : items),
      }),
      hidden.length > 0 && h("button", {
        type: "button", className: "sg-select-more", "aria-expanded": String(open), onClick: () => setOpen((was) => !was),
        title: `Show all ${values.length} ${noun}`,
      }, `+${hidden.length} more`),
      open && h("div", { className: "sg-select-all sg-glass", role: "dialog", "aria-label": `All ${noun}` },
        h("div", { className: "sg-select-all-head" },
          h("span", null, `All ${values.length} ${noun}`),
          h("button", { type: "button", onClick: () => setOpen(false) }, "Done")),
        h("div", { className: "sg-select-all-list" }, values.map((value) => h("span", { key: value.id, className: "sg-select-value" },
          value.name,
          h("button", {
            type: "button", className: "sg-chip-remove", "aria-label": `Remove ${value.name}`, title: "Remove",
            onClick: () => onChange(values.filter((other) => other.id !== value.id)),
          }, h(Icon, { icon: Solid.faXmark })))))));
  }
