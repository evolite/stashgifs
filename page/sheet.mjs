  const yearsSince = (date) => {
    const born = new Date(date);
    if (Number.isNaN(born.getTime())) return null;
    const now = new Date();
    return now.getFullYear() - born.getFullYear() - (now < new Date(now.getFullYear(), born.getMonth(), born.getDate()) ? 1 : 0);
  };
  const DETAIL_FIELDS = {
    tattoos: (p) => p.tattoos,
    piercings: (p) => p.piercings,
    hair: (p) => p.hair_color,
    eyes: (p) => p.eye_color,
    ethnicity: (p) => p.ethnicity,
    breasts: (p) => p.fake_tits,
    height: (p) => {
      if (p.height_cm) return `${p.height_cm} cm`;
      return p.height && /^\d+$/.test(p.height) ? `${p.height} cm` : p.height;
    },
    measurements: (p) => p.measurements,
    born: (p) => p.birthdate,
    country: (p) => p.country,
    active: (p) => (p.career_start || p.career_end) && `${p.career_start || "?"}–${p.career_end || ""}`,
    aliases: (p) => (Array.isArray(p.alias_list) ? p.alias_list.join(", ") : p.aliases),
  };
  const breastsOf = (value) => {
    if (/^(true|yes|fake|augmented)$/i.test(value)) return "fake";
    if (/^(false|no|natural)$/i.test(value)) return "natural";
    return value;
  };

  function performerDetails(sources) {
    return Object.fromEntries(Object.entries(DETAIL_FIELDS).flatMap(([field, read]) => {
      const value = sources.map((source) => read(source)).find((found) => found != null && String(found).trim() !== "");
      return value == null ? [] : [[field, String(value).trim()]];
    }));
  }

  const SWATCHES = [
    [/black|dark/, "#1b1410"], [/brown|brunette|chestnut/, "#6b4423"], [/blond|gold/, "#e3c47a"], [/red|auburn|ginger/, "#a5442a"],
    [/gr[ae]y|silver/, "#9a9a9a"], [/white/, "#eeeeee"], [/blue/, "#3d7cc9"], [/green/, "#4f8a4b"], [/hazel|amber/, "#8e7344"],
    [/pink/, "#e88bb4"], [/purple|violet/, "#7a4fb0"],
  ];
  const swatchOf = (colour) => SWATCHES.find(([pattern]) => pattern.test(String(colour).toLowerCase()))?.[1] ?? null;

  const SPOTS = [
    [/lower back|tramp/, [[40, 80]]], [/back|spine/, [[40, 58]]], [/neck|throat/, [[40, 29]]], [/ear/, [[28, 15], [52, 15]]],
    [/lip|tongue|mouth|nose|face|eyebrow|cheek|chin|labret|septum|monroe/, [[40, 18]]], [/head/, [[40, 10]]],
    [/shoulder/, [[23, 36], [57, 36]]], [/nipple|breast|chest|boob/, [[34, 46], [46, 46]]], [/rib|side/, [[29, 58], [51, 58]]],
    [/navel|belly|stomach|tummy|abdomen/, [[40, 66]]], [/hip|pelvi|groin|pubic|vagina|clit|hood|labia/, [[40, 84]]],
    [/wrist|forearm/, [[17, 74], [63, 74]]], [/hand|finger|knuckle/, [[17, 88], [63, 88]]], [/arm|bicep/, [[17, 52], [63, 52]]],
    [/ankle|foot|feet|toe/, [[32, 160], [48, 160]]], [/calf|shin|knee|leg/, [[32, 128], [48, 128]]], [/thigh|butt|ass/, [[32, 102], [48, 102]]],
  ];
  function marksOf(text) {
    if (!text || /^(none|no|n\/a|-)$/i.test(text.trim())) return [];
    const parts = text.includes(";") ? text.split(";") : text.split(/,(?=\s*(?:left|right|upper|lower|both)\b)/i);
    return parts.map((part) => part.trim()).filter(Boolean).map((part) => {
      const lower = part.toLowerCase();
      const spot = SPOTS.find(([pattern]) => pattern.test(lower));
      let side = null;
      if (/\bleft\b/.test(lower)) side = 1;
      else if (/\bright\b/.test(lower)) side = 0;
      let points = [];
      if (spot) points = side == null || spot[1].length === 1 ? spot[1] : [spot[1][side]];
      const [where, ...what] = part.split(/,\s*|:\s*/);
      const label = what.length > 0 && spot?.[0].test(where.toLowerCase()) ? `${where} · ${what.join(", ")}` : part;
      return { label: label.charAt(0).toUpperCase() + label.slice(1), points };
    });
  }

  function countryOf(code) {
    const text = String(code).trim();
    if (!/^[A-Za-z]{2}$/.test(text)) return text;
    const upper = text.toUpperCase();
    const flag = String.fromCodePoint(...[...upper].map((letter) => 0x1f1a5 + letter.codePointAt(0)));
    let name = upper;
    try { name = new Intl.DisplayNames([navigator.language || "en"], { type: "region" }).of(upper) || upper; } catch { }
    return `${flag} ${name}`;
  }

  function BodyMap({ marks }) {
    return h("svg", { className: "sg-sheet-body", viewBox: "0 0 80 170", "aria-hidden": "true" },
      h("g", { className: "sg-sheet-figure" },
        h("circle", { cx: 40, cy: 15, r: 12 }), h("rect", { x: 26, y: 30, width: 28, height: 58, rx: 11 }),
        h("rect", { x: 12, y: 32, width: 10, height: 56, rx: 5 }), h("rect", { x: 58, y: 32, width: 10, height: 56, rx: 5 }),
        h("rect", { x: 27, y: 86, width: 11, height: 78, rx: 5.5 }), h("rect", { x: 42, y: 86, width: 11, height: 78, rx: 5.5 })),
      marks.flatMap((mark, index) => mark.points.map(([cx, cy]) => h("circle", { key: `${index}:${cx}:${cy}`, cx, cy, r: mark.kind === "tattoo" ? 4.5 : 3.2, className: `sg-sheet-dot sg-sheet-${mark.kind}` }))));
  }

  function PerformerSheet({ title, source, details }) {
    const age = details.born ? yearsSince(details.born) : null;
    const body = [details.measurements, details.breasts && breastsOf(details.breasts)].filter(Boolean).join(" · ");
    const stats = [["Age", age != null ? String(age) : details.born], ["From", details.country && countryOf(details.country)], ["Height", details.height], ["Body", body], ["Ethnicity", details.ethnicity], ["Active", details.active]]
      .filter(([, value]) => value);
    const looks = [["Hair", details.hair], ["Eyes", details.eyes]].filter(([, value]) => value);
    const marks = [...marksOf(details.tattoos).map((mark) => ({ ...mark, kind: "tattoo" })), ...marksOf(details.piercings).map((mark) => ({ ...mark, kind: "piercing" }))];
    return h(React.Fragment, null,
      h("h3", null, title),
      h("p", null, source),
      h("div", { className: "sg-sheet-top" },
        marks.some((mark) => mark.points.length > 0) && h(BodyMap, { marks }),
        h("div", { className: "sg-sheet-stats" },
          stats.map(([label, value]) => h("div", { key: label, className: "sg-sheet-stat" }, h("span", null, label), h("b", null, value))),
          looks.length > 0 && h("div", { className: "sg-sheet-chips" }, looks.map(([label, value]) => h("span", { key: label, className: "sg-sheet-chip" },
            swatchOf(value) && h("span", { className: "sg-sheet-swatch", style: { background: swatchOf(value) } }), h("span", { className: "sg-sheet-label" }, label), ` ${value}`))))),
      marks.length > 0 && h("div", { className: "sg-sheet-chips" }, marks.map((mark, index) => h("span", { key: index, className: "sg-sheet-chip", title: mark.kind === "tattoo" ? "Tattoo" : "Piercing" },
        h("span", { className: `sg-sheet-key sg-sheet-${mark.kind}` }), mark.label))),
      details.aliases && h("p", { className: "sg-sheet-aka" }, "Also known as ", h("span", null, details.aliases)));
  }
