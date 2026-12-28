  function PostStudio({ display, studio, studioGuess, studioAdded, onFilter, onTake, newStudioSite }) {
    const instead = studio ? `make it the studio instead of ${studio.name}` : "set it as the studio";
    const studioClass = ["sg-studio", studioGuess && "sg-studio-doubted", studioAdded && "sg-added sg-drop"].filter(Boolean).join(" ");
    return h("div", { className: "sg-post-studio" },
      display.studio && studio && h(HoverCard, { kind: "studio", id: studio.id }, h(Link, {
        className: studioClass, to: stashPath.studio(studio.id), onClickCapture: filterOnClick(onFilter, "studios", studio),
      }, h(StudioLogo, { studio }))),
      studioGuess?.id && h("button", {
        type: "button", className: "sg-studio-suggested", onClick: onTake,
        title: `The watermark says ${studioGuess.name}. Click to ${instead}.`,
        "aria-label": `Set studio to ${studioGuess.name}`,
      }, h("span", { className: "sg-ml-text" }, studio ? "→" : "+"),
        h(StudioLogo, { studio: studioGuess, pop: true })),
      studioGuess && !studioGuess.id && h("span", { className: "sg-studio-pitch" },
        h("button", {
          type: "button", onClick: onTake, "aria-label": `Add ${studioGuess.name} to Stash and set it as the studio`,
          title: `The watermark says ${studioGuess.name}, not in your Stash yet. Click to add it and ${instead}.`,
        }, `+ ${studioGuess.name}`),
        h("span", { className: "sg-studio-pitch-new" }, "New"),
        newStudioSite && h("a", {
          className: "sg-studio-pitch-link", href: stashBoxUrl(newStudioSite.origin, "studios", studioGuess.stash_id), target: "_blank", rel: "noopener noreferrer",
          title: `Open ${studioGuess.name} on ${newStudioSite.label}`, "aria-label": `Open ${studioGuess.name} on ${newStudioSite.label}`,
        }, h(Icon, { icon: Solid.faArrowUpRightFromSquare || Solid.faExternalLinkAlt }))));
  }

  function PostHeading({ post, editing, display, studio, studioGuess, studioAdded, newStudioSite, onFilter, onTakeStudio, title, shownTitle, onTitle, canSetStudio, StudioSelect, onStudio }) {
    if (editing) {
      return h("div", { className: "sg-post-title sg-editing" },
        canSetStudio && StudioSelect && h(SelectBox, {
          Select: StudioSelect, values: studio ? [studio] : [], onChange: (items) => onStudio(items[0] ?? null), placeholder: "Set studio", className: "sg-edit sg-edit-inline sg-edit-studio",
        }),
        display.title && h(TitleBox, { value: title, placeholder: post.target.type === "marker" ? "Marker title" : "Title", onSave: onTitle }));
    }
    const markerTitle = post.target.type === "marker" ? title : null;
    return h("div", { className: "sg-post-title" },
      h(PostStudio, { display, studio, studioGuess, studioAdded, onFilter, onTake: onTakeStudio, newStudioSite }),
      h("div", { className: "sg-post-heading" },
        display.title && shownTitle && h(Link, { to: post.link }, shownTitle),
        display.markerTitles && markerTitle && h("button", {
          type: "button", className: "sg-marker-title", onClick: () => onFilter?.("marker", { name: markerTitle }),
          title: `Show markers named ${markerTitle}`,
        }, h(Icon, { icon: Solid.faPlay }), markerTitle)));
  }

  function AskPerformer({ faces, onAsk, active, paused, suggestedName }) {
    if (!faces) return h("button", { type: "button", onClick: onAsk, title: "Add performer (E)", "aria-label": "Add performer" }, "Add performer");
    return h("button", { type: "button", onClick: onAsk, title: "Who's this?", "aria-label": "Who's this?" },
      h(GuessText, { kind: "performer", active, paused, still: "Who's this?", target: suggestedName }));
  }

  function PerformerRow({ post, editing, display, performers, people, onFilter, droppedId, allPeople, onMore, faces, onAsk, placeholderKey, active, looking, paused, suggestedName, PerformerSelect, onPick }) {
    if (editing) {
      return h("div", { className: "sg-post-row" },
        PerformerSelect && h(SelectBox, {
          Select: PerformerSelect, multi: true, people: true, values: people, onChange: onPick, placeholder: "Add performers", className: "sg-edit sg-edit-inline",
        }));
    }
    return h("div", { className: "sg-post-row" },
      h(PerformerGroup, {
        performers, date: post.date, showAge: display.age, tiers: display.tiers, check: display.check, onFilter, droppedId, all: allPeople, onMore, onAsk, ml: Boolean(faces),
      }),
      (people.length === 0 || Boolean(faces && (suggestedName || looking))) && h("span", { key: `placeholder:${placeholderKey}`, className: placeholderKey > 0 ? "sg-performer sg-placeholder sg-appear" : "sg-performer sg-placeholder" },
        h(AskPerformer, { faces, onAsk, active: active && looking, paused, suggestedName })));
  }

  function TagRow({ editing, onEdit, shownTags, allTags, onAllTags, tagChip, addedTagIds, TagSelect, tags, onTags, suggestions }) {
    if (editing) {
      return h("div", { className: "sg-post-row" },
        TagSelect && h(SelectBox, {
          Select: TagSelect, multi: true, values: tags, onChange: onTags, placeholder: "Add tags", className: "sg-edit sg-edit-inline",
        }),
        suggestions);
    }
    const hidden = allTags ? 0 : Math.max(0, shownTags.length - TAG_LIMIT);
    return h("div", { className: "sg-post-row" },
      h(EditPen, { onEdit }),
      shownTags.slice(0, shownTags.length - hidden).map((tag) => tagChip(tag, addedTagIds.has(String(tag.id)))),
      hidden > 0 && h("button", { type: "button", className: "sg-show-all", onClick: onAllTags, title: `Show ${hidden} more tags` }, `${hidden} more`),
      suggestions);
  }

  function DesktopPost({ autoNote, undoAuto, dismissAuto, post, box, mediaProps, paused, held, playback, active, display, editing, setEditing, toggleEdit, onFilter, faces,
    asking, askFaces, closeFaces, checkLater, noFace, addMatch, suggested, setSuggested, rejected, checking, searchingAgain, suggestedName,
    studio, studioGuess, studioAdded, newStudioSite, takeStudio, pickStudio, readItem, title, shownTitle, saveTitle,
    performers, people, droppedId, allPeople, setAllPeople, placeholderKey, addPicked, pick,
    tags, shownTags, allTags, setAllTags, tagChip, addedTagIds, addTags, suggesting, suggestions,
    TagSelect, PerformerSelect, StudioSelect, isImage, number, favorite, toggleFavorite, bookmarkable, bookmarked, toggleBookmark,
    views, oCount, organized, toggleOrganized, sfw, addO, rating, rate, seek, grab, drag, fill, tapPause }) {
    const [burst, love] = useHeartBurst(box, active, favorite, toggleFavorite);
    const onClick = (event) => {
      if (!held && event.detail === 2 && event.target.closest?.("video, .sg-poster, .sg-paused")) love(event);
    };
    return h("section", { className: `sg-reel-post sg-kind-${post.kind}`, ref: box, "data-post": post.key, onClick },
      h(PostMedia, { ...mediaProps, onClick: tapPause }),
      h(PausedButton, { show: paused && playback && !held, onClick: tapPause }),
      h(HeartBurst, { at: burst }),
      h("div", { className: "sg-reel-info" },
        h(LaterFace, { asking, suggested, onClick: askFaces }),
        h(AutoAdded, { note: autoNote, onUndo: undoAuto, onDismiss: dismissAuto }),
        h("div", { className: "sg-reel-meta" },
        h(PostHeading, {
          post, editing, display, studio, studioGuess, studioAdded, newStudioSite, onFilter, onTakeStudio: takeStudio, title, shownTitle,
          onTitle: saveTitle, canSetStudio: Boolean(readItem), StudioSelect, onStudio: pickStudio,
        }),
        h(PerformerRow, {
          post, editing, display, performers, people, onFilter, droppedId, allPeople, onMore: () => setAllPeople(true), faces, onAsk: faces ? askFaces : toggleEdit,
          placeholderKey, active, looking: checking || searchingAgain, paused, suggestedName, PerformerSelect, onPick: (items) => addPicked(pick(items)),
        }),
        h(TagRow, {
          editing, onEdit: toggleEdit, shownTags, allTags, onAllTags: () => setAllTags(true), tagChip, addedTagIds, TagSelect, tags,
          onTags: (items) => addTags(pick(items)), suggestions: suggesting && suggestions,
        }))),
      h(ActionButtons, {
        post, display, isImage, number, favorite, onFavorite: toggleFavorite, bookmarkable, bookmarked, onBookmark: toggleBookmark,
        views, oCount, organized, onOrganized: toggleOrganized, sfw, onO: addO, rating, onRate: rate,
      }),
      h(Progress, { show: Boolean(playback), onClick: seek, onPointerDown: grab, onPointerMove: drag, fill }),
      asking && !asking.later && h(FaceDialog, {
        load: asking.load, preview: asking.preview, genders: faces?.genders, onAdd: addMatch, onClose: () => closeFaces(), onLater: checkLater, onNo: noFace, onEdit: () => { closeFaces(); setEditing(true); }, declinedBefore: asking.declined, tagged: people.length, onShown: setSuggested, startAt: suggested && { id: suggested.id, url: suggested.lookUrl },
        onReject: (id) => rejected.current.add(id),
        onUnreject: (id) => rejected.current.delete(id),
      }));
  }
