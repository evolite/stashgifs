  function DetailsPerson({ performer, date, showAge, check, onPick }) {
    const age = showAge ? ageOf(performer.birthdate, date) : null;
    return h("button", { type: "button", className: "sg-m-row", onClick: onPick },
      h("span", { className: "sg-m-row-face" }, h(PerformerFace, { performer, check })),
      h("span", { className: "sg-m-row-text" }, performer.name, age && h("small", null, `Age ${age}`)),
      h(Icon, { icon: Solid.faChevronRight, className: "sg-m-row-go" }));
  }

  function DetailsEdit({ post, display, studio, title, saveTitle, readItem, StudioSelect, pickStudio, PerformerSelect, people, addPicked, pick, TagSelect, tags, addTags, suggesting, suggestions, onDone }) {
    return h("div", { className: "sg-m-edit" },
      h(PostHeading, { post, editing: true, display, studio, title, onTitle: saveTitle, canSetStudio: Boolean(readItem), StudioSelect, onStudio: pickStudio }),
      h(PerformerRow, { post, editing: true, display, people, PerformerSelect, onPick: (items) => addPicked(pick(items)) }),
      h(TagRow, { editing: true, TagSelect, tags, onTags: (items) => addTags(pick(items)), suggestions: suggesting && suggestions }),
      h(Button, { variant: "primary", className: "sg-m-done", onClick: onDone }, "Done"));
  }

  function StudioGuess({ studio, studioGuess, takeStudio }) {
    if (!studioGuess) return null;
    const words = studio ? `Make ${studioGuess.name} the studio` : `Set studio to ${studioGuess.name}`;
    return h("button", { type: "button", className: "sg-m-suggest", onClick: takeStudio },
      h("span", { className: "sg-ml-text" }, "Watermark"), studioGuess.id ? words : `Add ${studioGuess.name} to Stash as the studio`);
  }

  function MobileDetails(model) {
    const { open, onClose, post, display, editing, setEditing, onFilter, faces, askFaces, studio, shownTitle, performers, shownTags, suggesting, suggestions } = model;
    const filter = (kind, item) => {
      onClose();
      onFilter(kind, item);
    };
    const when = [studio?.name, post.date].filter(Boolean).join(" · ");
    const marker = display.markerButton && post.kind === "snippet";
    return h(MobileSheet, { open, onClose, label: "About this post", className: "sg-m-details" },
      editing ? h(DetailsEdit, { ...model, onDone: () => setEditing(false) }) : h(React.Fragment, null,
        h("div", { className: "sg-m-details-head" },
          h("h2", { className: "sg-m-details-title" }, shownTitle || "Untitled"),
          when && h("div", { className: "sg-m-muted" }, when)),
        h(StudioGuess, model),
        (performers.length > 0 || faces) && h("div", { className: "sg-m-section" },
          h("div", { className: "sg-m-heading" }, "Performers"),
          performers.map((performer) => h(DetailsPerson, { key: performer.id, performer, date: post.date, showAge: display.age, check: display.check, onPick: () => filter("performers", performer) })),
          faces && h("button", { type: "button", className: "sg-m-row", onClick: () => { onClose(); askFaces(); } },
            h("span", { className: "sg-m-row-face sg-m-ask" }, "?"),
            h("span", { className: "sg-m-row-text" }, "Who's this?"))),
        h("div", { className: "sg-m-section" },
          h("div", { className: "sg-m-heading" }, "Tags",
            h("button", { type: "button", className: "sg-m-link", onClick: () => setEditing(true) }, "Edit")),
          h("div", { className: "sg-m-tags sg-m-wrap" },
            shownTags.map((tag) => h("button", { key: tag.id, type: "button", className: "sg-m-tag", onClick: () => filter("tags", tag) }, tag.name))),
          suggesting && suggestions),
        h("div", { className: "sg-m-actions" },
          h(Button, { variant: "secondary", onClick: () => setEditing(true) }, h(Icon, { icon: Solid.faPen }), " Edit post"),
          h(Link, { className: "btn btn-secondary", to: post.link, onClick: onClose }, h(Icon, { icon: Solid.faUpRightFromSquare }), " Open in Stash"),
          marker && h("div", { className: "sg-m-marker" }, h(MarkerButton, { post })))));
  }
