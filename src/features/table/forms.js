// New game and settings: how many players, their names (a list in turn order,
// reordered by dragging; see names.js) and how the market is dealt.
import { PLAYERS, NAME_LENGTH } from "./model/table.js";
import { esc, sheet } from "../../lib/html.js";
import { ICONS } from "../../lib/icons.js";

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

const playerChoices = (selected, action, locked = false) =>
  `<div class="player-choices">${PLAYERS.map(
    (count) =>
      `<button type="button" class="player-choice" data-action="${action}" data-players="${count}" aria-pressed="${count === selected}" aria-label="${count} jugadores"${locked && count !== selected ? " disabled" : ""}>${count}</button>`,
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
          <span class="drag-handle" title="Arrastra para cambiar el orden" aria-hidden="true">${ICONS.grip}</span>
        </li>`,
  ).join("")}</ol>`;

/**
 * New game: players with their names right under them (one field per
 * player, in turn order; empty means anonymous seats), then how the market
 * is dealt. `defaults` repeats the last game's choices.
 */
export function setupForm(defaults = {}) {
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

/**
 * Settings: players with their names (cleared or saved together), the
 * market mode, then starting over, set apart at the bottom.
 */
export function settingsSheet(state) {
  const { players, mode, names } = state.setup;
  return sheet({
    title: "Configuración",
    body: `<p class="field-label">Jugadores</p>
      ${playerChoices(players, "players", state.started)}
      ${state.started ? '<p class="field-hint">No se puede cambiar una vez empezada la partida.</p>' : ""}
      <form class="setup-names" data-form="names">
        <div class="field-row">
          <p class="field-label">Nombres</p>
          <button type="button" class="text-button small" data-action="clear-names">Limpiar</button>
        </div>
        <p class="field-hint">En orden de turno; arrastra para reordenar. Vacíos: puestos anónimos.</p>
        ${nameList(players, names ?? [])}
        <button class="button primary wide" type="submit">Guardar nombres</button>
      </form>
      <p class="field-label setting-gap">Mercado</p>
      <p class="setting-value">${MODE_CHOICES[mode].label}</p>
      <p class="field-hint">No se puede cambiar una vez creada la partida.</p>
      <section class="settings-end">
        <button class="button danger-button wide" data-action="clear-table">Nueva partida</button>
        <p class="field-hint">Vuelves al formulario con estos jugadores. Podrás deshacerlo.</p>
      </section>`,
  });
}
