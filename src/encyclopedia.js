// Encyclopedia: every race, power, artifact, place, terrain and map symbol, one
// group at a time, plus a search across all of them and the rulebook topics.
// Cards show short summaries; each opens the original texts.
import { normalize } from "./text.js";

const FACTIONS = [
  { name: "Alianza", banner: "assets/icons/alianza.webp" },
  { name: "Horda", banner: "assets/icons/horda.webp" },
  { name: "Neutral" },
];

export function createEncyclopediaViews({
  aid,
  content,
  byId,
  esc,
  glyphs,
  views,
}) {
  const { board } = aid;
  const chevron = '<span class="chevron" aria-hidden="true">›</span>';
  const byName = (a, b) => a.name.localeCompare(b.name, "es");
  const ofKind = (kind) =>
    content.filter((entity) => entity.kind === kind).sort(byName);

  // Same card as the picker, opening the detail instead of selecting.
  // Under a faction heading the faction chip would repeat it.
  const card = (entity, faction = true) => `
    <button class="selector-card" data-action="detail" data-id="${entity.id}">
      <img class="art-${entity.kind}" src="${entity.image}" alt="" loading="lazy" decoding="async"><span><strong>${esc(entity.name)}</strong>${["race", "power"].includes(entity.kind) ? `<small>${views.meta(entity, { faction })}</small>` : ""}<span>${glyphs(entity.summary)}</span></span>
    </button>`;
  const grid = (items, faction = true) =>
    `<div class="selector-grid">${items.map((item) => card(item, faction)).join("")}</div>`;

  // Races, powers, artifacts, places and rules whose text mentions a terrain or symbol.
  const searchable = content.map((entity) => ({
    entity,
    text: normalize(`${entity.name} ${entity.summary} ${entity.aid || ""}`),
  }));
  function usedBy(item) {
    const pattern = new RegExp(item.match);
    const matches = searchable
      .filter(({ text }) => pattern.test(text))
      .map(({ entity }) => entity);
    if (!matches.length) return "";
    return `<div class="used-by"><span class="used-by-label">Relacionado</span>${matches
      .map(
        (entity) =>
          `<button class="mini-chip kind-${entity.kind}" data-action="detail" data-id="${entity.id}">${esc(entity.name)}</button>`,
      )
      .join("")}</div>`;
  }

  // General rule for the whole group, from the rulebook topics.
  const sectionNote = (ruleId) => {
    const rule = byId(ruleId);
    return `<p class="section-note">${glyphs(rule.summary)} <button class="text-button small" data-action="detail" data-id="${rule.id}">Regla <span aria-hidden="true">↗</span></button></p>`;
  };

  const races = ofKind("race");
  const TABS = [
    {
      id: "razas",
      label: "Razas",
      icon: "assets/icons/ficha.webp",
      panel: () => `${sectionNote("faccion")}
        ${FACTIONS.map((faction) => {
          const members = races.filter((race) => race.faction === faction.name);
          return `<h3 class="picker-group faction-group">${faction.banner ? `<img class="faction-banner" src="${faction.banner}" alt="" width="14" height="18">` : ""}${faction.name} <span class="tab-count">${members.length}</span></h3>${grid(members, false)}`;
        }).join("")}`,
    },
    {
      id: "poderes",
      label: "Poderes",
      icon: ofKind("power")[0].image,
      panel: () => `${sectionNote("declive")}${grid(ofKind("power"))}`,
    },
    {
      id: "artefactos",
      label: "Artefactos",
      icon: board.artifactIcon,
      panel: () => `${sectionNote("artefactos")}${grid(ofKind("artifact"))}`,
    },
    {
      id: "lugares",
      label: "Lugares",
      icon: board.placeIcon,
      panel: () => `${sectionNote("lugares")}${grid(ofKind("place"))}`,
    },
    {
      id: "terrenos",
      label: "Terrenos",
      icon: board.terrains[1].image,
      panel: () =>
        `<div class="terrain-grid">${board.terrains
          .map(
            (terrain) => `<article class="terrain-card">
          <img src="${terrain.image}" alt="" loading="lazy" decoding="async">
          <h3>${esc(terrain.name)}</h3>
          ${usedBy(terrain)}
        </article>`,
          )
          .join("")}</div>`,
    },
    {
      id: "simbolos",
      label: "Símbolos",
      icon: board.symbols[2].image,
      panel: () =>
        `<div class="symbol-list">${board.symbols
          .map(
            (symbol) => `<article class="symbol-row">
          <img src="${symbol.image}" alt="" width="40" height="40" loading="lazy" decoding="async">
          <div><h3>${esc(symbol.name)}</h3><p>${esc(symbol.summary)}</p>${usedBy(symbol)}</div>
        </article>`,
          )
          .join("")}</div>`,
    },
  ];
  const tabs = TABS.map((tab) => tab.id);

  // Search: every entity and rulebook topic, grouped like the tabs.
  const GROUPS = [
    { kind: "race", title: "Razas" },
    { kind: "power", title: "Poderes especiales" },
    { kind: "artifact", title: "Artefactos" },
    { kind: "place", title: "Lugares legendarios" },
    { kind: "rule", title: "Reglas" },
  ];
  const index = content.map((entity) => ({
    entity,
    text: normalize(
      `${entity.name} ${entity.alias || ""} ${entity.summary} ${entity.faction || ""}`,
    ),
  }));
  const ruleRow = (rule) =>
    `<li><button class="aid-point" data-action="detail" data-id="${rule.id}"><span><strong>${esc(rule.name)}</strong>${glyphs(rule.summary)}</span>${chevron}</button></li>`;

  function results(query) {
    const terms = normalize(query).trim().split(/\s+/);
    const matches = index
      .filter(({ text }) => terms.every((term) => text.includes(term)))
      .map(({ entity }) => entity);
    const groups = GROUPS.map((group) => ({
      ...group,
      items: matches
        .filter((entity) => entity.kind === group.kind)
        .sort(byName),
    })).filter((group) => group.items.length);
    if (!groups.length)
      return '<p class="muted">No hay coincidencias. Prueba con otro nombre o efecto.</p>';
    return groups
      .map(
        (group) =>
          `<h3 class="picker-group">${group.title} <span class="tab-count">${group.items.length}</span></h3>${
            group.kind === "rule"
              ? `<ul class="aid-points rule-results">${group.items.map(ruleRow).join("")}</ul>`
              : grid(group.items)
          }`,
      )
      .join("");
  }

  /** Tabs and the selected group, or search results when there is a query. */
  function body(selected, query) {
    if (query.trim()) return results(query);
    const tab = TABS.find((item) => item.id === selected) ?? TABS[0];
    return `<div class="board-tabs encyclopedia-tabs" role="group" aria-label="Grupos de la enciclopedia">${TABS.map(
      (item) =>
        `<button class="board-tab" data-action="board-tab" data-tab="${item.id}" aria-pressed="${item.id === tab.id}"><img src="${item.icon}" alt="" width="28" height="28"><span>${item.label}</span></button>`,
    ).join("")}</div>
      <section class="board-panel" data-panel="${tab.id}"><h2 class="visually-hidden">${tab.label}</h2>${tab.panel()}</section>`;
  }

  function encyclopediaView(selected, query) {
    return `
      <div class="page-heading"><span class="eyebrow">CONSULTA</span><h1>Enciclopedia</h1></div>
      <div class="aid-main board">
        <div class="encyclopedia-search">
          <label class="visually-hidden" for="encyclopedia-query">Buscar en la enciclopedia</label>
          <input id="encyclopedia-query" type="search" enterkeyhint="search" placeholder="Raza, poder, regla, efecto…" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(query)}">
        </div>
        <div id="encyclopedia-body">${body(selected, query)}</div>
      </div>`;
  }

  return { encyclopediaView, body, tabs };
}
