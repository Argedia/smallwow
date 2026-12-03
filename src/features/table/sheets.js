// The Mesa's sheets: one pair with what can be done with it, who takes a
// pair when the rules leave it open, and the history. (Settings: forms.js.)
import { seatName } from "./model/table.js";
import { sheet } from "../../lib/html.js";
import { plural } from "../../lib/text.js";
import { cost, seatTag } from "./parts.js";

export function createMesaSheets({ byId, esc, glyphs, views, pairs }) {
  const { pairName, pairRow } = pairs;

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
          ? `<button class="button" data-action="decline" ${seat}>Entrar en Declive</button>`
          : // A race in Decline leaves the map when its last token is lost.
            `<button class="button" data-action="retire" ${seat} data-declined="true">Se extinguió</button>
             <p class="field-hint">Cuando pierde su última ficha en el mapa.</p>`;
    return sheet({
      title: pairName(pair),
      extra: `<p class="pair-meta">${tokens}${views.meta(race, { tokens: false })}</p>`,
      body: `<div class="pair-halves">${half(race)}${half(power)}</div>`,
      actions,
    });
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
   * replaces, or whose race in Decline it joins. Same rows as "En juego":
   * the pair each player has now (grey when in Decline) and their name.
   */
  function recipientChoice(state, chosen, who) {
    const row = (seat) => {
      const found = state.seats[seat];
      return pairRow({
        pair: found.active ?? found.declined,
        action: "take-seat",
        data: { seat },
        classes: found.active ? "" : "declined",
        trailing: state.setup.names ? seatTag(state, seat) : "",
      });
    };
    return sheet({
      title:
        who.replace && !state.setup.names
          ? "¿Qué raza reemplaza?"
          : "¿Quién la elige?",
      intro: who.replace
        ? `Quien elige ${pairName(chosen)} pone su raza activa en Declive; la que tenía en Declive sale del mapa.`
        : `Varios jugadores entraron en Declive en su turno anterior. ¿Cuál elige ${pairName(chosen)}?`,
      body: `<ul class="mesa-list">${who.seats.map(row).join("")}</ul>`,
    });
  }

  /**
   * Every change in table language, newest first, numbered like the
   * messages about shared links ("desde el cambio 5"). Undoing one undoes
   * the ones after it too: they may depend on it.
   */
  function historyView(state, entries, restorable = 0) {
    const race = (pair) => esc(byId(pair.raceId).name);
    const piece = (id) => esc(byId(id).name);
    const player = (seat) => `<strong>${esc(seatName(state, seat))}</strong>`;
    const who = (seat) => (state.setup.names ? `${player(seat)} · ` : "");
    const describe = (entry) => {
      switch (entry.type) {
        case "take":
          return [
            state.setup.names
              ? `${player(entry.seat)} eligió ${pairName(entry.pair)}`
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
            `${who(entry.seat)}${race(entry.pair)} ${entry.declined ? "se extinguió" : "sale del mapa"}`,
          ];
        case "unmarket":
          return [`Quitada del mercado: ${pairName(entry.pair)}`];
        case "reveal":
          return [`Revelado: ${piece(entry.id)}`];
        case "conceal":
          return [`Quitado de la mesa: ${piece(entry.id)}`];
      }
    };
    const item = (entry, index) => {
      const [main, ...notes] = describe(entry);
      const later = entries.length - index - 1;
      const title = later
        ? `Deshace este cambio y ${later === 1 ? "el posterior" : `los ${later} posteriores`}`
        : "Deshace este cambio";
      return `<li class="history-item"><span class="history-n">${index + 1}</span><span class="history-text"><span>${main}</span>${notes
        .filter(Boolean)
        .map((note) => `<span class="history-note">${note}</span>`)
        .join(
          "",
        )}</span><button class="text-button small history-row-undo" data-action="undo-to" data-keep="${index}" title="${title}" aria-label="Deshacer hasta el cambio ${index + 1}">Deshacer</button></li>`;
    };
    // Right after undoing: the changes can be brought back until the next one.
    const restore = restorable
      ? `<p class="history-restore"><span>Deshiciste ${plural(restorable, "cambio")}.</span><button class="text-button small" data-action="restore">Recuperar</button></p>`
      : "";
    return sheet({
      title: "Historial",
      intro: entries.length
        ? "El cambio más reciente, arriba. Deshacer un cambio deshace también los posteriores."
        : "Todavía no hay cambios en esta partida.",
      extra: `${restore}${entries.length ? `<button class="button history-undo" data-action="undo-to" data-keep="${entries.length - 1}">Deshacer el último</button>` : ""}`,
      body: entries.length
        ? `<ol class="history-list">${entries.map(item).reverse().join("")}</ol>`
        : "",
    });
  }

  return { pairDetail, pairEyebrow, recipientChoice, historyView };
}
