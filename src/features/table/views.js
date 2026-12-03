// The Mesa screen: the new-game form, or the table in three tabs (market,
// pairs in play, artifacts and places) with its tools. Rows are compact;
// tapping one opens a sheet (sheets.js). Views read the derived state of the
// table (see model/table.js).
import { capacity, allRevealed, playing, seatName } from "./model/table.js";
import { tabBar } from "../../lib/html.js";
import { ICONS } from "../../lib/icons.js";
import { factionOf } from "../../game/factions.js";
import { plural } from "../../lib/text.js";
import { setupForm } from "./forms.js";
import { cost, seatTag } from "./parts.js";

// The Mesa tools: history, sharing and the game's settings.
const TOOLS = [
  { action: "history", label: "Historial" },
  {
    action: "share",
    label: "Compartir mesa",
    hint: "QR y enlace para otro móvil",
  },
  {
    action: "setup",
    label: "Configuración",
    hint: "Jugadores, nombres y nueva partida",
  },
];

export function createMesaViews({ byId, esc, glyphs, pairs }) {
  const { pairName, total, pairRow } = pairs;
  const costBadge = (index) =>
    `<span class="cost-badge ${index ? "" : "free"}">${cost(index)}</span>`;
  const historyHint = (state) => plural(state.steps, "cambio");

  // ---- Market --------------------------------------------------------------

  const smallTokens = (pair) =>
    `<span class="token-chip small" title="${total(pair)} fichas de raza"><img class="token-icon" src="assets/icons/ficha.webp" alt="" width="18" height="18"><strong>${total(pair)}</strong> fichas</span>`;

  function market(state) {
    const generated = state.setup.mode === "generado";
    // Like the other tabs' notes, only until it has done its job: before
    // anyone takes a pair (then the refilled row is marked instead).
    const note = playing(state).length
      ? ""
      : `<p class="panel-note">${generated ? "La app reparte: pon estas parejas en la columna. Toca una para consultarla." : "Toca una pareja para consultarla."}</p>`;
    const row = (pair, index) => {
      const fresh = index === state.fresh;
      if (pair)
        return pairRow({
          pair,
          action: "pair",
          data: { from: "market", index },
          classes: fresh ? "fresh" : "",
          label: `Consultar ${pairName(pair)}${fresh ? ", nueva: ponla en la columna" : ""}`,
          extra: smallTokens(pair),
          before: costBadge(index),
          after: `<button class="row-action take" data-action="take" data-index="${index}">Elegida</button>`,
        });
      return `<li class="mesa-row empty">${costBadge(index)}${
        generated
          ? '<span class="add-row exhausted">Sin parejas: se agotaron las pilas</span>'
          : `<button class="add-row" data-action="fill-market" data-index="${index}"><span aria-hidden="true">+</span> Nueva pareja</button>`
      }</li>`;
    };
    return `${note}<ol class="mesa-list">${state.market.map(row).join("")}</ol>`;
  }

  // ---- In play -------------------------------------------------------------

  // Every row has its faction banner next to the race, since a race keeps
  // its faction in Decline; a "!" at the far right marks pairs that still do
  // something in Decline.
  const hasDeclineEffect = (pair) =>
    Boolean(byId(pair.raceId).decline || byId(pair.powerId).decline);
  const factionBanner = (pair) => {
    const faction = factionOf(byId(pair.raceId).faction);
    return faction?.banner
      ? `<img class="row-banner" src="${faction.banner}" alt="" title="${faction.name}" width="12" height="16">`
      : "";
  };

  // `tag`: the player's name, on the first row of their card.
  const playRow =
    (state, tag = "") =>
    (pair, index) => {
      const race = byId(pair.raceId);
      const effect = pair.declined && hasDeclineEffect(pair);
      const label = [
        `Consultar ${pairName(pair)}`,
        state.setup.names ? esc(seatName(state, pair.seat)) : "",
        race.faction && race.faction !== "Neutral" ? esc(race.faction) : "",
        pair.declined ? "en Declive" : "",
        effect ? "con efecto en Declive" : "",
      ]
        .filter(Boolean)
        .join(", ");
      return pairRow({
        pair,
        action: "pair",
        data: { from: "play", seat: pair.seat, declined: pair.declined },
        classes: pair.declined ? "declined" : "",
        label,
        race: `<strong class="play-name"><span>${esc(race.name)}</span>${factionBanner(pair)}</strong>`,
        trailing: `${effect ? '<span class="decline-flag" title="Tiene efecto en Declive">!</span>' : ""}${index === 0 ? tag : ""}`,
      });
    };

  // With names, the question is "what does Jaqui have?": one card per
  // player in turn order, the active pair with the name on its right and the
  // pair in Decline as a compact grey line under it. Without names, "Puesto
  // 3" means nothing at the table, so pairs are split into active and in
  // Decline.
  function inPlay(state) {
    const pairs = playing(state);
    if (!pairs.length)
      return '<p class="mesa-empty">Las parejas elegidas en el mercado aparecerán aquí.</p>';
    const rows = (list, tag) =>
      `<ul class="mesa-list">${list.map(playRow(state, tag)).join("")}</ul>`;
    if (state.setup.names)
      return `<ul class="mesa-list">${state.seats
        .map((_, seat) => {
          const own = pairs.filter((pair) => pair.seat === seat);
          const tag = seatTag(state, seat);
          return `<li class="player-card">${
            own.length
              ? rows(own, tag)
              : `<ul class="mesa-list"><li class="mesa-row empty-seat"><span class="pair-names"><span>Aún sin raza</span></span>${tag}</li></ul>`
          }</li>`;
        })
        .join("")}</ul>`;
    const section = (title, list, extra = "") =>
      list.length
        ? `<h3 class="play-head${extra}">${title} <span class="tab-count">${list.length}</span></h3>${rows(list)}`
        : "";
    return `${section(
      "Activas",
      pairs.filter((pair) => !pair.declined),
    )}${section(
      "En Declive",
      pairs.filter((pair) => pair.declined),
      " decline-head",
    )}`;
  }

  // ---- Artifacts and places --------------------------------------------------

  function components(state) {
    return `<ul class="mesa-list">${state.components
      .map((id) => {
        const entity = byId(id);
        return `<li class="mesa-row">
          <button class="pair-row component-row" data-action="detail" data-id="${id}">
            <img src="${entity.image}" alt="" width="40" height="40" decoding="async">
            <span class="pair-names"><strong>${esc(entity.name)}</strong><span>${glyphs(entity.summary)}</span></span>
          </button>
          <button class="icon-button" data-action="conceal" data-id="${id}" aria-label="Quitar ${esc(entity.name)} de la mesa">×</button>
        </li>`;
      })
      .join("")}</ul>
      ${state.components.length ? "" : '<p class="mesa-empty">Añade los artefactos y lugares legendarios a medida que se revelen.</p>'}
      ${
        // One marker per board, one board per player.
        allRevealed(state)
          ? '<p class="panel-note all-revealed">Todos revelados · 1 por tablero</p>'
          : '<button class="add-row wide" data-action="add-component"><span aria-hidden="true">+</span> Añadir artefacto o lugar</button>'
      }`;
  }

  // ---- The screen ------------------------------------------------------------

  // One part of the table at a time, picked with tabs that also show counts.
  const MESA_TABS = [
    { id: "mercado", label: "Mercado", panel: market },
    { id: "en-juego", label: "En juego", panel: inPlay },
    { id: "componentes", label: "Artefactos y lugares", panel: components },
  ];
  const tabCount = (id, state) =>
    id === "mercado"
      ? `${state.market.filter(Boolean).length}/${state.market.length}`
      : id === "en-juego"
        ? `${playing(state).length}/${capacity(state)}`
        : `${state.components.length}/${state.setup.players}`;

  // Wide screens show the three tools; phones, where they do not fit next to
  // the tabs, show "⋯", which drops down a short list of them in place.
  const toolDisabled = (state, action) =>
    action === "history" && !state.steps ? " disabled" : "";
  const tools = (state) =>
    `${TOOLS.map(
      ({ action, label }) =>
        `<button class="board-tab mesa-icon mesa-tool" data-action="${action}" aria-label="${action === "history" ? `${label}: ${historyHint(state)}` : label}" title="${label}"${toolDisabled(state, action)}>${ICONS[action]}</button>`,
    ).join(
      "",
    )}<button class="board-tab mesa-icon mesa-menu" data-action="mesa-menu" aria-haspopup="menu" aria-expanded="false" aria-controls="tool-menu" aria-label="Más: historial, compartir y configuración" title="Más"><span aria-hidden="true">⋯</span></button>
    <div class="tool-menu" id="tool-menu" role="menu" hidden>${TOOLS.map(
      ({ action, label, hint }) =>
        `<button class="tool-item" role="menuitem" data-action="${action}"${toolDisabled(state, action)}>${ICONS[action]}<span><strong>${label}</strong><small>${action === "history" ? historyHint(state) : hint}</small></span></button>`,
    ).join("")}</div>`;

  function mesaView(state, selected, defaults) {
    const tab = MESA_TABS.find((item) => item.id === selected) ?? MESA_TABS[0];
    if (!state)
      return `<div class="page-heading"><span class="eyebrow">PARTIDA</span><h1>Mesa</h1></div>
        <div class="aid-main">${setupForm(defaults)}</div>`;
    // Phones hide the title (the bottom bar names the section), so the tabs
    // are the first thing on the page and never move when they stick.
    return `<div class="page-heading"><span class="eyebrow">PARTIDA · ${state.setup.players} JUGADORES</span><h1>Mesa</h1></div>
      <div class="aid-main mesa">
        <div class="sticky-bar">${tabBar({
          action: "mesa-tab",
          label: "Partes de la mesa",
          className: "mesa-tabs",
          tabs: MESA_TABS.map(({ id, label }) => ({
            id,
            label,
            count: tabCount(id, state),
          })),
          selected: tab.id,
          extra: `<div class="mesa-tools">${tools(state)}</div>`,
        })}</div>
        <section class="board-panel mesa-panel" data-panel="${tab.id}" aria-label="${tab.label}">${tab.panel(state)}</section>
      </div>`;
  }

  return { mesaView };
}
