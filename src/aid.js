// Views for the player aid's first page: turn summary and board components.
// Screens show short summaries; each point opens the aid's original wording and
// the rulebook topic it expands on.
import { normalize } from "./history.js";

export function createAidViews({ aid, content, byId, esc, glyphs }) {
  const { turn, board } = aid;

  // Every turn point by id, for the detail dialog.
  const points = new Map();
  for (const point of [
    turn.intro,
    turn.next.outro,
    ...turn.first.steps.flatMap((step) => step.points),
    ...turn.next.options.flatMap((option) => option.points),
  ])
    points.set(point.id, point);

  const chevron = '<span class="chevron" aria-hidden="true">›</span>';
  const pageLink = (rule, page) =>
    `<button class="page-link" data-action="detail" data-id="${rule}" aria-label="Regla completa, página ${page} del reglamento">p. ${page} <span aria-hidden="true">↗</span></button>`;

  function pointButton(point) {
    return `<li><button class="aid-point" data-action="aid" data-id="${point.id}">
      <span>${point.label ? `<strong>${esc(point.label)}</strong>` : ""}${glyphs(point.summary)}</span>${chevron}
    </button></li>`;
  }

  function turnView() {
    const steps = turn.first.steps
      .map(
        (step, index) => `<li class="turn-step">
        <div class="step-head">
          <span class="step-number" aria-hidden="true">${index + 1}</span>
          <h3>${esc(step.title)}</h3>
          ${pageLink(step.rule, step.page)}
        </div>
        ${step.lead ? `<p class="step-lead">${esc(step.lead)}</p>` : ""}
        <ul class="aid-points">${step.points.map(pointButton).join("")}</ul>
        ${index === 0 ? '<button class="text-button small step-cta" data-action="view" data-view="combinar">Consultar una combinación <span aria-hidden="true">→</span></button>' : ""}
      </li>`,
      )
      .join("");
    const options = turn.next.options
      .map(
        (
          option,
          index,
        ) => `${index ? '<div class="or-divider" aria-hidden="true"><span>o bien</span></div>' : ""}
        <div class="turn-option">
          <div class="step-head">
            <span class="step-number" aria-hidden="true">${String.fromCharCode(65 + index)}</span>
            <h3>${esc(option.title)}</h3>
            ${pageLink(option.rule, option.page)}
          </div>
          <ul class="aid-points">${option.points.map(pointButton).join("")}</ul>
        </div>`,
      )
      .join("");
    return `
      <div class="page-heading"><span class="eyebrow">HOJA DE AYUDA</span><h1>Turno de juego</h1></div>
      <div class="aid-main">
        <ul class="aid-points intro-points">${pointButton(turn.intro)}</ul>
        <section class="turn-section" aria-labelledby="first-turn">
          <h2 id="first-turn"><span class="roman">I.</span> ${esc(turn.first.title)}</h2>
          <ol class="turn-steps">${steps}</ol>
        </section>
        <section class="turn-section" aria-labelledby="next-turns">
          <h2 id="next-turns"><span class="roman">II.</span> ${esc(turn.next.title)}</h2>
          <p class="step-lead">${esc(turn.next.lead)}:</p>
          <div class="turn-options">${options}</div>
          <ul class="aid-points outro-points">${pointButton(turn.next.outro)}</ul>
        </section>
      </div>`;
  }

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

  function componentCards(kind) {
    return content
      .filter((entity) => entity.kind === kind)
      .map(
        (
          entity,
        ) => `<button class="component-card" data-action="detail" data-id="${entity.id}">
        <img src="${entity.image}" alt="" width="64" height="64" loading="lazy" decoding="async">
        <span><strong>${esc(entity.name)}</strong><span>${glyphs(entity.summary)}</span></span>${chevron}
      </button>`,
      )
      .join("");
  }

  // One group at a time, picked with the segmented control at the top.
  const BOARD_TABS = [
    { id: "artefactos", label: "Artefactos", icon: board.artifactIcon },
    { id: "lugares", label: "Lugares", icon: board.placeIcon },
    { id: "terrenos", label: "Terrenos", icon: board.terrains[1].image },
    { id: "simbolos", label: "Símbolos", icon: board.symbols[2].image },
  ];
  const boardTabs = BOARD_TABS.map((tab) => tab.id);

  function boardView(selected) {
    const tab = boardTabs.includes(selected) ? selected : boardTabs[0];
    // General rule for the whole category, from the rulebook topics.
    const sectionNote = (ruleId) => {
      const rule = byId(ruleId);
      return `<p class="section-note">${glyphs(rule.summary)} <button class="text-button small" data-action="detail" data-id="${rule.id}">Regla <span aria-hidden="true">↗</span></button></p>`;
    };
    const panels = {
      artefactos: () => `<h2 class="visually-hidden">Artefactos</h2>
          ${sectionNote("artefactos")}
          <div class="component-grid">${componentCards("artifact")}</div>`,
      lugares: () => `<h2 class="visually-hidden">Lugares legendarios</h2>
          ${sectionNote("lugares")}
          <div class="component-grid">${componentCards("place")}</div>`,
      terrenos: () => `<h2 class="visually-hidden">Tipos de terreno</h2>
          <div class="terrain-grid">${board.terrains
            .map(
              (terrain) => `<article class="terrain-card">
              <img src="${terrain.image}" alt="" loading="lazy" decoding="async">
              <h3>${esc(terrain.name)}</h3>
              ${usedBy(terrain)}
            </article>`,
            )
            .join("")}</div>`,
      simbolos: () => `<h2 class="visually-hidden">Símbolos del mapa</h2>
          <div class="symbol-list">${board.symbols
            .map(
              (symbol) => `<article class="symbol-row">
              <img src="${symbol.image}" alt="" width="40" height="40" loading="lazy" decoding="async">
              <div><h3>${esc(symbol.name)}</h3><p>${esc(symbol.summary)}</p>${usedBy(symbol)}</div>
            </article>`,
            )
            .join("")}</div>`,
    };
    return `
      <div class="page-heading"><span class="eyebrow">HOJA DE AYUDA</span><h1>Tablero</h1></div>
      <div class="aid-main board">
        <div class="board-tabs" role="group" aria-label="Elementos del tablero">${BOARD_TABS.map(
          (item) =>
            `<button class="board-tab" data-action="board-tab" data-tab="${item.id}" aria-pressed="${item.id === tab}"><img src="${item.icon}" alt="" width="28" height="28"><span>${item.label}</span></button>`,
        ).join("")}</div>
        <section class="board-panel" data-panel="${tab}">${panels[tab]()}</section>
      </div>`;
  }

  // Dialog body for one turn point: short answer, aid wording, rulebook link.
  function pointDetail(id) {
    const point = points.get(id);
    if (!point) return "";
    const rule = byId(point.rule);
    return `
      <div class="detail-heading"><div><span class="eyebrow">TURNO DE JUEGO</span><h2>${esc(point.label || point.summary)}</h2></div></div>
      ${point.label ? `<p class="detail-summary">${glyphs(point.summary)}</p>` : ""}
      <h3 class="original-heading">Hoja de ayuda</h3><p class="original-rule">${esc(point.text)}</p>
      <a class="source-link" href="sb_helper_es.pdf#page=${turn.pdfPage}" target="_blank" rel="noopener">Hoja de ayuda · p. ${turn.pdfPage} ↗</a>
      ${rule ? `<div class="related"><h3>En el reglamento</h3><button class="text-button" data-action="detail" data-id="${rule.id}">${esc(rule.name)} →</button></div>` : ""}`;
  }

  return { turnView, boardView, boardTabs, pointDetail };
}
