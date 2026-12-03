// One picker for everything (races, powers, artifacts, places): search box,
// art and name, groups by kind, and what is already on the table left out.
import { normalize } from "../lib/text.js";
import { esc } from "../lib/html.js";
import { openDialog, onDialogClose, dialogElement } from "./dialog.js";

const GROUPS = {
  race: "Razas",
  power: "Poderes especiales",
  artifact: "Artefactos",
  place: "Lugares legendarios",
};

export function createPicker(content) {
  // Open picker: { kinds, title, eyebrow, placeholder, exclude, seen?, skip?, onSelect }.
  let selector = null;
  onDialogClose(() => (selector = null));

  function openSelector(config) {
    selector = config;
    openDialog(
      `<div class="selector-title"><h2>${config.title}</h2>${config.skip ? '<button class="text-button small" data-action="close">Más tarde</button>' : ""}</div>
    <div class="selector-search">
      <label class="visually-hidden" for="selector-query">Buscar por nombre</label>
      <input id="selector-query" type="search" enterkeyhint="search" placeholder="${config.placeholder}" autocomplete="off" autocapitalize="off" spellcheck="false">
    </div>
    <div id="selector-results"></div>`,
      "selector-sheet",
      config.eyebrow,
      {
        // "Volver" from the next step (the power after the race).
        onReopen: () => {
          selector = config;
          renderResults("");
        },
      },
    );
    renderResults("");
    // On touch screens, opening the keyboard would hide half of the list.
    if (matchMedia("(pointer: fine)").matches)
      dialogElement.querySelector("input").focus();
  }

  // Picking is upkeep: art and name only, sorted by name. Races and powers
  // that already reached the market go last, folded away: a retired race
  // returns to the bottom of the pile, so it can still come out again.
  function renderResults(query) {
    const terms = normalize(query).trim().split(/\s+/);
    const matches = content
      .filter(
        (entity) =>
          selector.kinds.includes(entity.kind) &&
          !selector.exclude.has(entity.id) &&
          terms.every((term) =>
            normalize(`${entity.name} ${entity.alias}`).includes(term),
          ),
      )
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
    const seen = selector.seen ?? new Set();
    const fresh = matches.filter((entity) => !seen.has(entity.id));
    const old = matches.filter((entity) => seen.has(entity.id));
    const tile = (entity) => `
    <button class="pick-tile" data-action="select" data-id="${entity.id}">
      <img class="art-${entity.kind}" src="${entity.image}" alt="" loading="lazy" decoding="async"><span>${esc(entity.name)}</span>
    </button>`;
    const tiles = (items) =>
      `<div class="pick-grid">${items.map(tile).join("")}</div>`;
    const groups = selector.kinds
      .map((kind) => ({ kind, items: fresh.filter((e) => e.kind === kind) }))
      .filter((group) => group.items.length)
      .map(
        (group) =>
          `${selector.kinds.length > 1 ? `<h3 class="picker-group">${GROUPS[group.kind]}</h3>` : ""}${tiles(group.items)}`,
      )
      .join("");
    const seenGroup = old.length
      ? `<details class="picker-seen"${query.trim() && !fresh.length ? " open" : ""}>
        <summary>Ya salieron <span class="tab-count">${old.length}</span></summary>
        <p class="muted">Una raza extinguida vuelve al fondo de la pila y puede salir de nuevo.</p>
        ${tiles(old)}
      </details>`
      : "";
    dialogElement.querySelector("#selector-results").innerHTML =
      groups || seenGroup
        ? groups + seenGroup
        : '<p class="muted">No hay coincidencias. Prueba con otro nombre.</p>';
  }

  dialogElement.addEventListener("input", (event) => {
    if (event.target.id === "selector-query") renderResults(event.target.value);
  });
  dialogElement.addEventListener("keydown", (event) => {
    // "Buscar" on a phone keyboard: hide the keyboard so the results show.
    if (event.key === "Enter" && event.target.id === "selector-query")
      event.target.blur();
  });

  return {
    openSelector,
    actions: { select: (element) => selector?.onSelect(element.dataset.id) },
  };
}
