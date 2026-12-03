// Views for the "Mesa" screen: market, pairs in play, artifacts and places in
// play. Rows are compact; tapping one opens the full consultation. Views read
// the derived state of the table (see table.js).
import {
  PLAYERS,
  NAME_LENGTH,
  capacity,
  allRevealed,
  playing,
  seatName,
} from "./table.js";

const FACTIONS = [
  { name: "Alianza", banner: "assets/icons/alianza.webp" },
  { name: "Horda", banner: "assets/icons/horda.webp" },
  { name: "Neutral", banner: "" },
];
const MODE_CHOICES = {
  fisico: {
    label: "Con las losetas",
    hint: "Robas de las pilas y anotas qué pareja sale.",
  },
  generado: {
    label: "Lo reparte la app",
    hint: "Nada que anotar: la app baraja y te dice qué pareja poner en la columna.",
  },
};
export const MODE_LABELS = {
  fisico: "Mercado con las losetas",
  generado: "Mercado repartido por la app",
};

export function createMesaViews({ byId, esc, glyphs, views }) {
  const cost = (index) =>
    index === 0 ? "Gratis" : `${index} moneda${index > 1 ? "s" : ""}`;
  const pairName = (pair) =>
    `${esc(byId(pair.raceId).name)} + ${esc(byId(pair.powerId).name)}`;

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
  const playerChoices = (selected, action) =>
    `<div class="player-choices">${PLAYERS.map(
      (count) =>
        `<button type="button" class="player-choice" data-action="${action}" data-players="${count}" aria-pressed="${count === selected}" aria-label="${count} jugadores">${count}</button>`,
    ).join("")}</div>`;
  // Names in turn order: a numbered list, reordered by dragging the handle.
  // Five rows always; those past the number of players stay hidden.
  const nameList = (players, values = []) =>
    `<ol class="name-list">${Array.from(
      { length: 5 },
      (_, seat) =>
        `<li class="name-row"${seat >= players ? " hidden" : ""}>
          <span class="name-seat" aria-hidden="true">${seat + 1}</span>
          <input class="name-input" name="name" value="${esc(values[seat] ?? "")}" maxlength="${NAME_LENGTH}" placeholder="Jugador ${seat + 1}" autocomplete="off" aria-label="Jugador ${seat + 1}">
          <span class="drag-handle" title="Arrastra para cambiar el orden" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></span>
        </li>`,
    ).join("")}</ol>`;
  // New game: players with their names right under them (one field per
  // player, in turn order; empty means anonymous seats), then how the market
  // is dealt. `defaults` repeats the last game's choices.
  function setup(defaults = {}) {
    const players = defaults.players ?? null;
    const mode = defaults.mode ?? "fisico";
    return `<form class="setup-card" data-form="setup">
      <h2>Nueva partida</h2>
      <fieldset><legend>¿Cuántos jugadores?</legend>
        ${playerChoices(players, "setup-players")}
        <input type="hidden" name="players" value="${players ?? ""}">
        <div class="setup-names"${players ? "" : " hidden"}>
          <p class="field-hint">Nombres opcionales, en orden de turno. Arrastra <span aria-hidden="true">⠿</span> para reordenar.</p>
          ${nameList(players ?? 0, defaults.names ?? [])}
        </div>
      </fieldset>
      <fieldset><legend>Mercado</legend>
        <div class="mode-choices">${Object.entries(MODE_CHOICES)
          .map(
            ([value, choice]) =>
              `<button type="button" class="mode-choice" data-action="setup-mode" data-mode="${value}" data-hint="${choice.hint}" aria-pressed="${value === mode}">${choice.label}</button>`,
          )
          .join("")}</div>
        <input type="hidden" name="mode" value="${mode}">
        <p class="field-hint mode-hint">${MODE_CHOICES[mode].hint}</p>
      </fieldset>
      <button class="button primary" type="submit"${players ? "" : " disabled"}>Empezar</button>
    </form>`;
  }

  // The "⋯" sheet: players, names, sharing and starting over.
  function options(state) {
    const { players, mode, names } = state.setup;
    return `<h2>Partida</h2>
      <p class="muted">${MODE_LABELS[mode]}.</p>
      ${playerChoices(players, "players")}
      <form class="setup-names" data-form="names">
        <p class="field-label">Nombres</p>
        <p class="field-hint">En orden de turno; arrastra para reordenar. Vacíos: puestos anónimos.</p>
        ${nameList(players, names ?? [])}
        <button class="button small" type="submit">Guardar nombres</button>
      </form>
      <div class="dialog-actions">
        <button class="button primary" data-action="share"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/></svg> Compartir mesa</button>
        <button class="text-button danger" data-action="clear-table">Nueva partida</button>
      </div>`;
  }

  function market(state) {
    const generated = state.setup.mode === "generado";
    return `<p class="panel-note">${generated ? "La app reparte: pon estas parejas en la columna. Toca una para consultarla." : "Toca una pareja para consultarla."}</p>
      <ol class="mesa-list">${state.market
        .map((pair, index) =>
          pair
            ? `<li class="mesa-row${index === state.fresh ? " fresh" : ""}">
          <span class="cost-badge ${index ? "" : "free"}">${cost(index)}</span>
          <button class="pair-row" data-action="pair" data-from="market" data-index="${index}" aria-label="Consultar ${pairName(pair)}${index === state.fresh ? ", nueva: ponla en la columna" : ""}">
            ${thumbs(pair)}${names(
              pair,
              `<span class="row-chips"><span class="token-chip small" title="${total(pair)} fichas de raza"><img class="token-icon" src="assets/icons/ficha.webp" alt="" width="18" height="18"><strong>${total(pair)}</strong> fichas</span>${
                // Generated market: the pair the piles just added, to place.
                index === state.fresh
                  ? `<span class="new-chip" title="Ponla en la columna">Nueva</span>`
                  : ""
              }</span>`,
            )}
          </button>
          <button class="row-action take" data-action="take" data-index="${index}">Elegida</button>
        </li>`
            : `<li class="mesa-row empty">
          <span class="cost-badge ${index ? "" : "free"}">${cost(index)}</span>
          ${
            generated
              ? '<span class="add-row exhausted">Sin parejas: se agotaron las pilas</span>'
              : `<button class="add-row" data-action="fill-market" data-index="${index}"><span aria-hidden="true">+</span> Nueva pareja</button>`
          }
        </li>`,
        )
        .join("")}</ol>`;
  }

  // Two parts: active pairs, then pairs in Decline (in grey). Every row has
  // its faction banner next to the name, since a race keeps its faction in
  // Decline; a "!" marks pairs that still do something in Decline. With
  // names, each row says whose it is.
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
  // `tag`: the player's name, on the first row of their card.
  const playRow =
    (state, tag = "") =>
    (pair, index) => {
      const race = byId(pair.raceId),
        power = byId(pair.powerId);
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
      return `<li class="mesa-row${pair.declined ? " declined" : ""}">
      <button class="pair-row" data-action="pair" data-from="play" data-seat="${pair.seat}" data-declined="${pair.declined}" aria-label="${label}">${thumbs(pair)}<span class="pair-names"><strong class="play-name"><span>${esc(race.name)}</span>${factionBanner(pair)}${effect ? '<span class="decline-flag" title="Tiene efecto en Declive">!</span>' : ""}</strong><span>+ ${esc(power.name)}</span></span>${index === 0 ? tag : ""}</button>
    </li>`;
    };

  // With names, the question is "what does Jaqui have?": one block per
  // player in turn order, active pair first and the one in Decline (grey)
  // under it. Without names, "Puesto 3" means nothing at the table, so pairs
  // are split into active and in Decline.
  function inPlay(state) {
    const pairs = playing(state);
    if (!pairs.length)
      return '<p class="mesa-empty">Las parejas elegidas en el mercado aparecerán aquí.</p>';
    const rows = (list) =>
      `<ul class="mesa-list">${list.map(playRow(state)).join("")}</ul>`;
    // One card per player: the active pair with the name on its right, the
    // pair in Decline as a compact grey line under it.
    if (state.setup.names)
      return `<ul class="mesa-list">${state.seats
        .map((_, seat) => {
          const own = pairs.filter((pair) => pair.seat === seat);
          const tag = `<span class="seat-tag">${esc(seatName(state, seat))}</span>`;
          const items = own.map(playRow(state, tag)).join("");
          return `<li class="player-card"><ul class="mesa-list">${
            items ||
            `<li class="mesa-row empty-seat"><span class="pair-names"><span>Aún sin raza</span></span>${tag}</li>`
          }</ul></li>`;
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

  // One part of the table at a time, picked with tabs that also show counts.
  const MESA_TABS = [
    { id: "mercado", label: "Mercado", panel: market },
    { id: "en-juego", label: "En juego", panel: inPlay },
    { id: "componentes", label: "Artefactos y lugares", panel: components },
  ];
  const mesaTabs = MESA_TABS.map((tab) => tab.id);
  const tabCount = (id, state) =>
    id === "mercado"
      ? `${state.market.filter(Boolean).length}/${state.market.length}`
      : id === "en-juego"
        ? `${playing(state).length}/${capacity(state)}`
        : `${state.components.length}/${state.setup.players}`;

  function mesaView(state, selected, defaults) {
    const tab = MESA_TABS.find((item) => item.id === selected) ?? MESA_TABS[0];
    if (!state)
      return `<div class="page-heading"><span class="eyebrow">PARTIDA</span><h1>Mesa</h1></div>
        <div class="aid-main">${setup(defaults)}</div>`;
    // Phones hide the title (the bottom bar names the section), so the tabs
    // are the first thing on the page and never move when they stick.
    return `<div class="page-heading"><span class="eyebrow">PARTIDA · ${state.setup.players} JUGADORES</span><h1>Mesa</h1></div>
      <div class="aid-main mesa">
        <div class="sticky-bar"><div class="board-tabs mesa-tabs" role="group" aria-label="Partes de la mesa">${MESA_TABS.map(
          (item) =>
            `<button class="board-tab" data-action="mesa-tab" data-tab="${item.id}" aria-pressed="${item.id === tab.id}"><span>${item.label}</span><span class="tab-count">${tabCount(item.id, state)}</span></button>`,
        ).join(
          "",
        )}<div class="mesa-tools"><button class="board-tab mesa-icon mesa-history" data-action="history" aria-label="Historial: ${state.steps} cambios" title="Historial"${state.steps ? "" : " disabled"}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 7.5V12l3 2"/></svg></button><button class="board-tab mesa-icon mesa-more" data-action="setup" aria-label="Partida: jugadores, nombres, compartir y nueva partida" title="Partida"><span aria-hidden="true">⋯</span></button></div></div></div>
        <section class="board-panel mesa-panel" data-panel="${tab.id}" aria-label="${tab.label}">${tab.panel(state)}</section>
      </div>`;
  }

  // Full consultation of one pair, with the actions that make sense where it is.
  // One tappable row per half: art, name, effect and, only when there is one,
  // what remains in Decline. Tokens and faction belong to the pair: at the top.
  function pairDetail(state, pair, where, index) {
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
    const seat = `data-seat="${pair.seat}"`;
    const actions =
      where === "market"
        ? `<button class="button primary" data-action="take" data-index="${index}">Marcar como elegida</button>
           ${state.setup.mode === "fisico" ? `<button class="text-button" data-action="unmarket" data-index="${index}">Quitar del mercado</button>` : ""}`
        : !pair.declined
          ? `<button class="button" data-action="decline" ${seat}>Entrar en Declive</button>
             <button class="text-button" data-action="retire" ${seat} data-declined="false">Retirar de la mesa</button>`
          : `<button class="text-button" data-action="retire" ${seat} data-declined="true">Retirar de la mesa</button>`;
    return `
      <h2>${pairName(pair)}</h2>
      <p class="pair-meta">${tokens}${views.meta(race, { tokens: false })}</p>
      <div class="pair-halves">${half(race)}${half(power)}</div>
      <div class="dialog-actions">${actions}</div>`;
  }

  const pairEyebrow = (state, where, index, pair) =>
    where === "market"
      ? `MERCADO · ${cost(index).toUpperCase()}`
      : [
          "EN JUEGO",
          pair.declined ? "EN DECLIVE" : "",
          state.setup.names ? seatName(state, pair.seat).toUpperCase() : "",
        ]
          .filter(Boolean)
          .join(" · ");

  /**
   * Who takes the chosen pair, when the rules leave it open (`who` from
   * `recipients`). With names, pick the player; without, the race it
   * replaces, or whose race in Decline it joins.
   */
  function recipientChoice(state, chosen, who) {
    // Same rows as "En juego": the pair each player has now (in grey when it
    // is in Decline), with the player's name on the right when there are names.
    const row = (seat) => {
      const found = state.seats[seat];
      const pair = found.active ?? found.declined;
      const tag = state.setup.names
        ? `<span class="seat-tag">${esc(seatName(state, seat))}</span>`
        : "";
      return `<li class="mesa-row${found.active ? "" : " declined"}"><button class="pair-row" data-action="take-seat" data-seat="${seat}">${thumbs(pair)}${names(pair)}${tag}</button></li>`;
    };
    const intro = who.replace
      ? `Quien elige ${pairName(chosen)} pone su raza activa en Declive; la que tenía en Declive sale del mapa.`
      : `Varios jugadores entraron en Declive en su turno anterior. ¿Cuál elige ${pairName(chosen)}?`;
    const title =
      who.replace && !state.setup.names
        ? "¿Qué raza reemplaza?"
        : "¿Quién la elige?";
    return `<h2>${title}</h2><p class="muted">${intro}</p><ul class="mesa-list">${who.seats
      .map(row)
      .join("")}</ul>`;
  }
  /**
   * Every change in table language, newest first, numbered like the
   * messages about shared links ("desde el cambio 5"). Only the last one can
   * be undone: later changes depend on earlier ones.
   */
  function historyView(state, entries, restorable = 0) {
    const race = (pair) => esc(byId(pair.raceId).name);
    const piece = (id) => esc(byId(id).name);
    const who = (seat) =>
      state.setup.names
        ? `<strong>${esc(seatName(state, seat))}</strong> · `
        : "";
    const describe = (entry) => {
      switch (entry.type) {
        case "take":
          return [
            state.setup.names
              ? `<strong>${esc(seatName(state, entry.seat))}</strong> eligió ${pairName(entry.pair)}`
              : `Elegida: ${pairName(entry.pair)}`,
            entry.replaced && `${race(entry.replaced)} pasa a Declive`,
            entry.discarded && `${race(entry.discarded)} sale del mapa`,
            entry.added && `Nueva en el mercado: ${pairName(entry.added)}`,
          ];
        case "fill":
          return [`Al mercado: ${pairName(entry.pair)}`];
        case "decline":
          return [
            `${who(entry.seat)}${race(entry.pair)} entra en Declive`,
            entry.discarded && `${race(entry.discarded)} sale del mapa`,
          ];
        case "retire":
          return [
            `${who(entry.seat)}${race(entry.pair)} sale del mapa`,
            entry.declined ? "Estaba en Declive" : "Estaba activa",
          ];
        case "unmarket":
          return [`Quitada del mercado: ${pairName(entry.pair)}`];
        case "reveal":
          return [`Revelado: ${piece(entry.id)}`];
        case "conceal":
          return [`Quitado de la mesa: ${piece(entry.id)}`];
      }
    };
    const items = entries
      .map((entry, index) => {
        const [main, ...notes] = describe(entry);
        const later = entries.length - index - 1;
        return `<li class="history-item"><span class="history-n">${index + 1}</span><span class="history-text"><span>${main}</span>${notes
          .filter(Boolean)
          .map((note) => `<span class="history-note">${note}</span>`)
          .join(
            "",
          )}</span><button class="text-button small history-row-undo" data-action="undo-to" data-keep="${index}" title="${later ? `Deshace este cambio y ${later === 1 ? "el posterior" : `los ${later} posteriores`}` : "Deshace este cambio"}" aria-label="Deshacer hasta el cambio ${index + 1}">Deshacer</button></li>`;
      })
      .reverse()
      .join("");
    // Right after undoing: the changes can be brought back until the next one.
    const restore = restorable
      ? `<p class="history-restore"><span>Deshiciste ${restorable === 1 ? "1 cambio" : `${restorable} cambios`}.</span><button class="text-button small" data-action="restore">Recuperar</button></p>`
      : "";
    return `<h2>Historial</h2>
      <p class="muted">${entries.length ? "El cambio más reciente, arriba. Deshacer un cambio deshace también los posteriores." : "Todavía no hay cambios en esta partida."}</p>
      ${restore}
      ${
        entries.length
          ? `<button class="button history-undo" data-action="undo-to" data-keep="${entries.length - 1}">Deshacer el último</button>
             <ol class="history-list">${items}</ol>`
          : ""
      }`;
  }

  return {
    historyView,
    mesaView,
    mesaTabs,
    setup,
    options,
    pairDetail,
    pairEyebrow,
    recipientChoice,
  };
}
