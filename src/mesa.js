// Views for the "Mesa" screen: market, pairs in play, artifacts and places in
// play. Rows are compact; tapping one opens the full consultation.
import {
  PLAYERS,
  capacity,
  allRevealed,
  pairKey,
  activePairs,
  declinedPairs,
} from "./table.js";

const FACTIONS = [
  { name: "Alianza", banner: "assets/icons/alianza.webp" },
  { name: "Horda", banner: "assets/icons/horda.webp" },
  { name: "Neutral", banner: "" },
];

export function createMesaViews({ byId, esc, glyphs, views }) {
  const cost = (index) =>
    index === 0 ? "Gratis" : `${index} moneda${index > 1 ? "s" : ""}`;

  function thumbs(pair) {
    const race = byId(pair.raceId),
      power = byId(pair.powerId);
    return `<span class="pair-thumbs" aria-hidden="true">
      <img class="art-race" src="${race.image}" alt="" width="64" height="34" decoding="async">
      <img class="art-power" src="${power.image}" alt="" width="34" height="34" decoding="async">
    </span>`;
  }
  function names(pair, extra = "") {
    return `<span class="pair-names"><strong>${esc(byId(pair.raceId).name)}</strong><span>+ ${esc(byId(pair.powerId).name)}</span>${extra}</span>`;
  }
  const total = (pair) => byId(pair.raceId).value + byId(pair.powerId).value;

  // The "⋯" sheet: players, sharing and starting over.
  function options(table) {
    return `<h2>Partida</h2>
      <p class="muted">${table.players} jugadores: caben ${capacity(table)} parejas en juego y hay ${table.players} artefactos o lugares, uno por tablero.</p>
      <div class="player-choices">${PLAYERS.map(
        (count) =>
          `<button class="player-choice" data-action="players" data-players="${count}" aria-pressed="${count === table.players}" aria-label="${count} jugadores">${count}</button>`,
      ).join("")}</div>
      <div class="dialog-actions">
        <button class="button" data-action="share"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></svg> Compartir la mesa</button>
        <button class="text-button danger" data-action="clear-table">Vaciar la mesa</button>
      </div>`;
  }

  function setup(players) {
    return `<div class="setup-card">
      <h2>Nueva partida</h2>
      <p>¿Cuántos jugadores? Sirve para saber cuántas parejas caben en juego: 2 por jugador (una activa y una en Declive).</p>
      <div class="player-choices">${PLAYERS.map(
        (count) =>
          `<button class="player-choice" data-action="players" data-players="${count}" ${count === players ? 'aria-pressed="true"' : ""}>${count}</button>`,
      ).join("")}</div>
    </div>`;
  }

  function market(table) {
    return `<p class="panel-note">Toca una pareja para consultarla.</p>
      <ol class="mesa-list">${table.market
        .map((pair, index) =>
          pair
            ? `<li class="mesa-row">
          <span class="cost-badge ${index ? "" : "free"}">${cost(index)}</span>
          <button class="pair-row" data-action="pair" data-from="market" data-index="${index}" aria-label="Consultar ${esc(byId(pair.raceId).name)} + ${esc(byId(pair.powerId).name)}">
            ${thumbs(pair)}${names(
              pair,
              `<span class="token-chip small" title="${total(pair)} fichas de raza"><img class="token-icon" src="assets/icons/ficha.webp" alt="" width="18" height="18"><strong>${total(pair)}</strong> fichas</span>`,
            )}
          </button>
          <button class="row-action take" data-action="take" data-index="${index}">Elegida</button>
        </li>`
            : `<li class="mesa-row empty">
          <span class="cost-badge ${index ? "" : "free"}">${cost(index)}</span>
          <button class="add-row" data-action="fill-market" data-index="${index}"><span aria-hidden="true">+</span> Nueva pareja</button>
        </li>`,
        )
        .join("")}</ol>`;
  }

  // Two parts: active pairs, then pairs in Decline (in grey). Every row has
  // its faction banner next to the name, since a race keeps its faction in
  // Decline; a "!" marks pairs that still do something in Decline.
  const hasDeclineEffect = (pair) =>
    Boolean(byId(pair.raceId).decline || byId(pair.powerId).decline);
  const factionBanner = (pair) => {
    const faction = FACTIONS.find(
      (item) => item.name === byId(pair.raceId).faction,
    );
    return faction?.banner
      ? `<img class="row-banner" src="${faction.banner}" alt="" title="${faction.name}" width="12" height="16">`
      : "";
  };
  const playRow = (pair) => {
    const race = byId(pair.raceId),
      power = byId(pair.powerId);
    const effect = pair.declined && hasDeclineEffect(pair);
    const label = [
      `Consultar ${esc(race.name)} + ${esc(power.name)}`,
      race.faction && race.faction !== "Neutral" ? esc(race.faction) : "",
      pair.declined ? "en Declive" : "",
      effect ? "con efecto en Declive" : "",
    ]
      .filter(Boolean)
      .join(", ");
    return `<li class="mesa-row${pair.declined ? " declined" : ""}">
      <button class="pair-row" data-action="pair" data-from="play" data-key="${pairKey(pair)}" aria-label="${label}">${thumbs(pair)}<span class="pair-names"><strong class="play-name"><span>${esc(race.name)}</span>${factionBanner(pair)}${effect ? '<span class="decline-flag" title="Tiene efecto en Declive">!</span>' : ""}</strong><span>+ ${esc(power.name)}</span></span></button>
      ${pair.declined ? `<button class="row-action" data-action="retire" data-key="${pairKey(pair)}">Retirar</button>` : ""}
    </li>`;
  };

  function inPlay(table) {
    const section = (title, pairs, extra = "") =>
      pairs.length
        ? `<h3 class="play-head${extra}">${title} <span class="tab-count">${pairs.length}</span></h3><ul class="mesa-list">${pairs.map(playRow).join("")}</ul>`
        : "";
    return `${section("Activas", activePairs(table))}
      ${section("En Declive", declinedPairs(table), " decline-head")}
      ${table.inPlay.length ? "" : '<p class="mesa-empty">Las parejas elegidas en el mercado aparecerán aquí.</p>'}`;
  }

  function components(table) {
    return `<ul class="mesa-list">${table.components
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
      ${table.components.length ? "" : '<p class="mesa-empty">Añade los artefactos y lugares legendarios a medida que se revelen.</p>'}
      ${
        // One marker per board, one board per player.
        allRevealed(table)
          ? '<p class="panel-note all-revealed">Todos revelados · 1 por tablero</p>'
          : '<button class="add-row wide" data-action="add-component"><span aria-hidden="true">+</span> Añadir artefacto o lugar</button>'
      }`;
  }

  // One part of the table at a time, picked with tabs that also show counts.
  const MESA_TABS = [
    { id: "mercado", label: "Mercado", panel: market },
    { id: "en-juego", label: "En juego", panel: inPlay },
    { id: "componentes", label: "Artefactos y lugares", panel: components },
  ];
  const mesaTabs = MESA_TABS.map((tab) => tab.id);
  const tabCount = (id, table) =>
    id === "mercado"
      ? `${table.market.filter(Boolean).length}/${table.market.length}`
      : id === "en-juego"
        ? `${table.inPlay.length}/${capacity(table)}`
        : `${table.components.length}/${table.players}`;

  function mesaView(table, selected) {
    const tab = MESA_TABS.find((item) => item.id === selected) ?? MESA_TABS[0];
    if (table.players === null)
      return `<div class="page-heading"><span class="eyebrow">PARTIDA</span><h1>Mesa</h1></div>
        <div class="aid-main">${setup(null)}</div>`;
    // Phones hide the title (the bottom bar names the section), so the tabs
    // are the first thing on the page and never move when they stick.
    return `<div class="page-heading"><span class="eyebrow">PARTIDA · ${table.players} JUGADORES</span><h1>Mesa</h1></div>
      <div class="aid-main mesa">
        <div class="sticky-bar"><div class="board-tabs mesa-tabs" role="group" aria-label="Partes de la mesa">${MESA_TABS.map(
          (item) =>
            `<button class="board-tab" data-action="mesa-tab" data-tab="${item.id}" aria-pressed="${item.id === tab.id}"><span>${item.label}</span><span class="tab-count">${tabCount(item.id, table)}</span></button>`,
        ).join(
          "",
        )}<button class="board-tab mesa-more" data-action="setup" aria-label="Partida: jugadores, compartir y vaciar la mesa" title="Partida"><span aria-hidden="true">⋯</span></button></div></div>
        <section class="board-panel mesa-panel" data-panel="${tab.id}" aria-label="${tab.label}">${tab.panel(table)}</section>
      </div>`;
  }

  // Full consultation of one pair, with the actions that make sense where it is.
  // One tappable row per half: art, name, effect and, only when there is one,
  // what remains in Decline. Tokens and faction belong to the pair: at the top.
  function pairDetail(pair, where, index) {
    const race = byId(pair.raceId),
      power = byId(pair.powerId);
    const half = (entity) => `
      <button class="pair-half" data-action="detail" data-id="${entity.id}">
        <img class="art-${entity.kind}" src="${entity.image}" alt="" decoding="async">
        <span class="pair-half-text">
          <strong>${esc(entity.name)}</strong>
          <span class="pair-half-effect">${glyphs(entity.summary)}</span>
          ${entity.decline ? `<span class="pair-half-decline"><b>En Declive:</b> ${glyphs(entity.decline)}</span>` : ""}
          <span class="visually-hidden">Regla completa</span>
        </span>
        <span class="chevron" aria-hidden="true">›</span>
      </button>`;
    const tokens =
      where === "market"
        ? `<span class="token-chip" title="Raza ${race.value} + Poder ${power.value}"><img class="token-icon" src="assets/icons/ficha.webp" alt="" width="22" height="22"><strong>${race.value + power.value}</strong> fichas</span>`
        : "";
    const actions =
      where === "market"
        ? `<button class="button primary" data-action="take" data-index="${index}">Marcar como elegida</button>
           <button class="text-button" data-action="unmarket" data-index="${index}">Quitar del mercado</button>`
        : where === "play" && !pair.declined
          ? `<button class="button" data-action="decline" data-key="${pairKey(pair)}">Entrar en Declive</button>
             <button class="text-button" data-action="retire" data-key="${pairKey(pair)}">Retirar de la mesa</button>`
          : where === "play"
            ? `<button class="text-button" data-action="retire" data-key="${pairKey(pair)}">Retirar de la mesa</button>`
            : "";
    return `
      <h2>${esc(race.name)} + ${esc(power.name)}</h2>
      <p class="pair-meta">${tokens}${views.meta(race, { tokens: false })}</p>
      <div class="pair-halves">${half(race)}${half(power)}</div>
      ${actions ? `<div class="dialog-actions">${actions}</div>` : ""}`;
  }

  const pairEyebrow = (where, index, pair) =>
    where === "market"
      ? `MERCADO · ${cost(index).toUpperCase()}`
      : pair?.declined
        ? "EN JUEGO · EN DECLIVE"
        : "EN JUEGO";

  // Questions before a market pair goes into play.
  const choiceList = (pairs, action) =>
    `<ul class="mesa-list">${pairs
      .map(
        (pair) =>
          `<li class="mesa-row"><button class="pair-row" data-action="${action}" data-key="${pairKey(pair)}">${thumbs(pair)}${names(pair)}</button></li>`,
      )
      .join("")}</ul>`;
  function declineChoice(table, chosen) {
    return `<h2>¿Qué raza entra en Declive?</h2>
      <p class="muted">Quien elige ${esc(byId(chosen.raceId).name)} + ${esc(byId(chosen.powerId).name)} pone su raza activa en Declive.</p>
      ${choiceList(activePairs(table), "take-decline")}`;
  }
  function retireChoice(table) {
    return `<h2>¿Qué raza en Declive sale?</h2>
      <p class="muted">La mesa está completa (${capacity(table)} parejas): la raza que ese jugador tenía en Declive deja el mapa.</p>
      ${choiceList(declinedPairs(table), "take-retire")}`;
  }

  return {
    mesaView,
    mesaTabs,
    setup,
    options,
    pairDetail,
    pairEyebrow,
    declineChoice,
    retireChoice,
  };
}
