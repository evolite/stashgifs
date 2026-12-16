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
    const fit = useFit(box, multi && !open ? values.length : -1);
    const shown = multi && !open ? values.slice(0, fit) : values;
    const hidden = values.slice(shown.length);
    const leave = (event) => { if (!box.current?.contains(event.relatedTarget)) setOpen(false); };
    return h("div", {
      ref: box, className: `sg-select${multi ? " sg-select-multi" : ""}${open ? " sg-open" : ""}${people ? " sg-select-people" : ""} ${className}`,
      onFocus: multi ? () => setOpen(true) : undefined, onBlur: multi ? leave : undefined,
    },
      h(Select, {
        isMulti: multi, ...(!multi && { creatable: false }), values: shown, noSelectionString: placeholder, menuPlacement: "top",
        onSelect: (items) => onChange(multi ? [...items, ...hidden] : items),
      }),
      hidden.length > 0 && h("button", {
        type: "button", className: "sg-select-more", title: `Show all ${values.length} ${people ? "performers" : "tags"}`,
        onClick: () => box.current?.querySelector("input")?.focus(),
      }, `+${hidden.length} more`));
  }

  function TitleBox({ value, placeholder, onSave }) {
    const [text, setText] = useState(value);
    useEffect(() => setText(value), [value]);
    return h("div", { className: "sg-select sg-edit sg-edit-inline sg-edit-title" },
      h("input", {
        type: "text", className: "sg-field", value: text, placeholder, "aria-label": placeholder,
        onChange: (event) => setText(event.target.value),
        onBlur: (event) => onSave(event.target.value),
        onKeyDown: (event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setText(value);
        },
      }));
  }
