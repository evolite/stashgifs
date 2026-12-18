  function useKeyboardInset(on) {
    const [inset, setInset] = useState(0);
    useEffect(() => {
      const view = window.visualViewport;
      if (!on || !view) return undefined;
      const fit = () => setInset(Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop)));
      fit();
      view.addEventListener("resize", fit);
      view.addEventListener("scroll", fit);
      return () => {
        view.removeEventListener("resize", fit);
        view.removeEventListener("scroll", fit);
        setInset(0);
      };
    }, [on]);
    return inset;
  }

  function SearchOption({ option, onPick }) {
    const performer = option.kind === "performer";
    return h("button", { type: "button", className: `sg-m-option${option.on ? " sg-on" : ""}${performer ? " sg-m-option-face" : ""}`, onClick: () => onPick(option), "aria-pressed": String(Boolean(option.on)) },
      option.image
        ? h("img", { className: performer ? "sg-m-option-image sg-performer-photo" : "sg-m-option-image", src: option.image, alt: "" })
        : h("span", { className: "sg-m-option-icon" }, h(Icon, { icon: option.icon })),
      h("span", { className: option.kind === "find" ? "sg-m-option-name sg-ml-text" : "sg-m-option-name" }, option.label),
      option.on && h(Icon, { icon: Solid.faCheck, className: "sg-m-option-check" }));
  }

  function MobileChips({ chips, naming, setNaming, saveSearch }) {
    if (chips.length === 0) return null;
    return h("div", { className: "sg-m-chips" },
      chips.map(({ item, kind, remove }) => h("span", { key: `${kind}:${item.id}`, className: "sg-m-chip" },
        kind === "marker" && h(Icon, { icon: Solid.faPlay }), item.name,
        h("button", { type: "button", className: "sg-m-chip-remove", onClick: remove, "aria-label": `Remove ${item.name}` }, h(Icon, { icon: Solid.faXmark })))),
      naming
        ? h("input", {
          type: "text", className: "sg-m-save-name", placeholder: "Name this search", autoFocus: true, "aria-label": "Name this search", enterKeyHint: "done",
          onKeyDown: (event) => { if (event.key === "Enter") saveSearch(event.currentTarget.value); },
          onBlur: (event) => (event.currentTarget.value.trim() ? saveSearch(event.currentTarget.value) : setNaming(false)),
        })
        : h("button", { type: "button", className: "sg-m-chip sg-m-chip-save", onClick: () => setNaming(true) }, h(Icon, { icon: Solid.faBookmark }), "Save"));
  }

  function MobileSearch({ open, onClose, inputRef, visual, saved, pictureOnly, selected, markerTitles, onPick, chips, naming, setNaming, saveSearch }) {
    const leave = (option) => {
      onPick(option);
      if (!STAYS_OPEN.has(option.kind)) onClose();
    };
    const { text, setText, sections, pick, nothing } = useSearch({ inputRef, visual, saved, pictureOnly, selected, markerTitles, onPick: leave });
    const inset = useKeyboardInset(open);
    useEffect(() => {
      if (!open) {
        setText("");
        return undefined;
      }
      const timer = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }, [open]);
    return h(MobileSheet, { open, onClose, label: "Search", className: "sg-m-search-sheet", style: { bottom: inset } },
      h("div", { className: "sg-m-results" }, h("div", { className: "sg-m-results-list" },
        sections.map(([title, list]) => h("div", { key: title, className: "sg-m-section" },
          h("div", { className: "sg-m-heading" }, title),
          h("div", { className: "sg-m-options" }, list.map((option) => h(SearchOption, { key: `${option.kind}:${option.item?.id ?? option.key ?? option.text}`, option, onPick: pick }))))),
        nothing && h("p", { className: "sg-m-muted" }, "Didn't find what you were looking for? ",
          h("a", { href: NEW_ISSUE_URL, target: "_blank", rel: "noopener noreferrer" }, "Request it")))),
      h(MobileChips, { chips, naming, setNaming, saveSearch }),
      h("form", { className: "sg-m-search-row", role: "search", onSubmit: (event) => { event.preventDefault(); pick(sections[0]?.[1][0]); } },
        h("label", { className: "sg-m-search-field" },
          h(Icon, { icon: Solid.faMagnifyingGlass }),
          h("input", {
            ref: inputRef, type: "search", value: text, enterKeyHint: "search", autoComplete: "off", placeholder: visual ? "Search anything" : "Search tags, people, studios",
            "aria-label": "Search", onChange: (event) => setText(event.target.value),
          })),
        h(Button, { variant: "link", className: "sg-m-done", onClick: onClose }, "Done")));
  }
