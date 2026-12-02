import { normalize } from "./text.js";
import * as Table from "./table.js";
import { createConsultationViews } from "./consultation.js";
import { createAidViews } from "./aid.js";
import { createEncyclopediaViews } from "./encyclopedia.js";
import { createMesaViews } from "./mesa.js";
import { createGlyphs } from "./glyphs.js";

const { pairKey } = Table;

const app = document.querySelector("#app");
const modal = document.querySelector("#modal");
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
const [entities, rules, aid] = await Promise.all(
  ["src/data/entities.json", "src/data/rules.json", "src/data/aid.json"].map(
    async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error("No se pudo cargar el reglamento.");
      return response.json();
    },
  ),
);
const content = [...entities, ...rules];
const byId = (id) => content.find((entity) => entity.id === id);
const glyphs = createGlyphs(esc);
const views = createConsultationViews({ byId, esc, glyphs });
const aidViews = createAidViews({ aid, byId, esc, glyphs });
const encyclopedia = createEncyclopediaViews({
  aid,
  content,
  byId,
  esc,
  glyphs,
  views,
});
const mesaViews = createMesaViews({ byId, esc, glyphs, views });

// Sections, addressed by URL hash so the back button and links work.
const icon = (paths) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
const SECTIONS = [
  {
    id: "mesa",
    label: "Mesa",
    icon: icon(
      '<rect x="3" y="5" width="8" height="14" rx="2"/><rect x="13" y="5" width="8" height="14" rx="2"/>',
    ),
  },
  {
    id: "turno",
    label: "Turno",
    icon: icon(
      '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4"/><path d="M12 8v4l2.5 2"/>',
    ),
  },
  {
    id: "enciclopedia",
    label: "Enciclopedia",
    icon: icon(
      '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7M9 11.5h5"/>',
    ),
  },
];
// "#tablero" was the encyclopedia's earlier name; old links still land there.
const sectionFromHash = () =>
  location.hash === "#tablero"
    ? "enciclopedia"
    : (SECTIONS.find((item) => `#${item.id}` === location.hash)?.id ?? "mesa");
let section = sectionFromHash();
// Encyclopedia filter: none (everything) or one group; kept across sections
// and reloads.
const BOARD_TAB_KEY = "smallwow.encyclopedia.tab";
let boardTab = null;
try {
  const stored = localStorage.getItem(BOARD_TAB_KEY);
  if (encyclopedia.tabs.includes(stored)) boardTab = stored;
} catch {
  // Storage blocked: start with everything.
}
function setBoardTab(tab) {
  boardTab = tab;
  try {
    if (tab) localStorage.setItem(BOARD_TAB_KEY, tab);
    else localStorage.removeItem(BOARD_TAB_KEY);
  } catch {
    // The filter still works for this visit.
  }
}
let encyclopediaQuery = "";
let mesaTab = "mercado";
const labels = {
  race: "Raza",
  power: "Poder especial",
  rule: "Regla",
  artifact: "Artefacto",
  place: "Lugar legendario",
};

let table = Table.emptyTable();
let storageWarning = "";
try {
  const raw = localStorage.getItem(Table.TABLE_KEY);
  if (raw) table = Table.validateTable(JSON.parse(raw), entities);
} catch {
  // The unreadable copy stays in storage until the next change overwrites it.
  storageWarning =
    "No se pudo recuperar la mesa guardada. Puedes empezar una nueva.";
}
let previousTable; // one-step undo
// Open picker: { kinds, title, eyebrow, placeholder, exclude, seen?, onSelect }.
let selector = null;
// Action waiting for the player to choose which pair leaves a full table.
let pending = null;
let toastTimer;

function saveTable() {
  try {
    localStorage.setItem(Table.TABLE_KEY, JSON.stringify(table));
    storageWarning = "";
  } catch {
    storageWarning =
      "Este navegador no permite guardar la mesa. Se conservará mientras mantengas esta pestaña abierta.";
  }
}

/** Apply a table change, save it and offer to undo it. */
function commit(next, message) {
  previousTable = table;
  table = next;
  saveTable();
  render();
  notify(message, true);
}

function notify(message, undoable = false) {
  const toast = document.querySelector("#toast");
  clearTimeout(toastTimer);
  toast.innerHTML = `<span>${esc(message)}</span>${undoable ? '<button class="toast-undo" data-action="undo">Deshacer</button>' : ""}`;
  toast.classList.toggle("actionable", undoable);
  toast.classList.add("visible");
  toastTimer = setTimeout(
    () => toast.classList.remove("visible", "actionable"),
    undoable ? 6000 : 3500,
  );
}

function render() {
  app.innerHTML = `
    <header class="header"><div class="header-inner">
      <img class="logo" src="assets/branding/logo.webp" alt="Small World of Warcraft" width="532" height="214">
      <nav class="sections" aria-label="Secciones">${SECTIONS.map(
        (item) =>
          `<button class="section-tab" data-action="view" data-view="${item.id}" ${item.id === section ? 'aria-current="page"' : ""}>${item.icon}<span>${item.label}</span></button>`,
      ).join("")}</nav>
    </div></header>
    <main data-section="${section}">
      ${storageWarning ? `<p class="warning" role="alert">${esc(storageWarning)}</p>` : ""}
      ${
        section === "turno"
          ? aidViews.turnView()
          : section === "enciclopedia"
            ? encyclopedia.encyclopediaView(boardTab, encyclopediaQuery)
            : mesaViews.mesaView(table, mesaTab)
      }
    </main>
    <footer><span title="Reglas e ilustraciones originales">© 2020 Days of Wonder / Blizzard</span><a href="sb_helper_es.pdf" target="_blank" rel="noopener">Hoja de ayuda ↗</a><a href="sb_rules_es.pdf" target="_blank" rel="noopener">Reglamento ↗</a></footer>`;
  revealBoardTab();
  measureHeader();
}

// Desktop keeps the top bar stuck at the top; sticky parts sit under it.
function measureHeader() {
  const header = app.querySelector(".header");
  document.documentElement.style.setProperty(
    "--header-h",
    `${header?.offsetHeight ?? 0}px`,
  );
}
window.addEventListener("resize", measureHeader);

// Each screen is left where it was: every section and every tab inside it
// (Mesa tabs, encyclopedia groups) keeps its own scroll position.
const scrollMemory = new Map();
const screenKey = () =>
  section === "mesa"
    ? `mesa:${mesaTab}`
    : section === "enciclopedia"
      ? `enciclopedia:${boardTab ?? "todo"}`
      : section;
function rememberScroll() {
  scrollMemory.set(screenKey(), window.scrollY);
}
/** Back to where this screen was left; `fallback` the first time. */
function restoreScroll(fallback = () => window.scrollTo(0, 0)) {
  const saved = scrollMemory.get(screenKey());
  if (saved === undefined) fallback();
  else window.scrollTo(0, saved);
}
/**
 * First visit to a tab while the page is scrolled past its start: show the
 * panel from its first row, right under what stays stuck at the top (the
 * Mesa tabs, or the encyclopedia search).
 */
function scrollToPanelStart() {
  const panel = app.querySelector(".board-panel, #encyclopedia-body");
  const stuck = app.querySelector(".mesa-tabs, .encyclopedia-search");
  if (!panel || !stuck) return;
  const below =
    (parseFloat(getComputedStyle(stuck).top) || 0) + stuck.offsetHeight + 12;
  const target = Math.max(
    0,
    panel.getBoundingClientRect().top + window.scrollY - below,
  );
  if (window.scrollY > target) window.scrollTo(0, target);
}
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

// On phones the encyclopedia tabs scroll sideways. Keep the strip where it was
// (`from`) and scroll only as much as needed to show the selected tab whole.
function revealBoardTab(from = 0) {
  const tab = app.querySelector('.encyclopedia-tabs [aria-pressed="true"]');
  if (!tab) return;
  const strip = tab.parentElement;
  const pad = 4;
  const left =
    tab.getBoundingClientRect().left -
    strip.getBoundingClientRect().left +
    strip.scrollLeft;
  const start = left - pad;
  const end = left + tab.offsetWidth + pad - strip.clientWidth;
  strip.scrollLeft = Math.min(Math.max(from, end), start);
}

function goTo(target) {
  if (target === section) return;
  // pushState keeps the current path (and <base>) intact; back/forward fire hashchange.
  window.history.pushState(
    null,
    "",
    `${location.pathname}${location.search}#${target}`,
  );
  rememberScroll();
  section = target;
  render();
  restoreScroll();
}

// What the dialog shows now, and the dialogs it was opened from (for "Volver").
let dialogState = null;
let dialogStack = [];

function closeDialog() {
  dialogStack = [];
  modal.close();
}
// variant: "detail-drawer" (side panel on desktop) or "selector-sheet"
// (centered on desktop). Both become bottom sheets on phones.
function openDialog(body, variant = "", eyebrow = "CONSULTA DE REGLAS") {
  dialogState = { body, variant, eyebrow, selector };
  modal.className = variant;
  modal.style.transform = "";
  const back = dialogStack.length
    ? '<button class="icon-button dialog-back" data-action="dialog-back" aria-label="Volver" title="Volver">‹</button>'
    : "";
  modal.innerHTML = `<div class="dialog-top">${back}<span class="eyebrow">${eyebrow}</span><button class="icon-button" data-action="close" aria-label="Cerrar">×</button></div>${body}`;
  if (modal.open) modal.scrollTop = 0;
  else modal.showModal();
}
/** Keep the current dialog to come back to before opening another over it. */
function pushDialog() {
  if (modal.open && dialogState)
    dialogStack.push({ ...dialogState, scroll: modal.scrollTop });
}
function backDialog() {
  const previous = dialogStack.pop();
  if (!previous) return;
  selector = previous.selector;
  openDialog(previous.body, previous.variant, previous.eyebrow);
  if (selector) renderSelector("");
  modal.scrollTop = previous.scroll;
}
// Actions that open a dialog over the current one, with a way back.
const NESTED = new Set(["detail", "aid"]);

const SELECTOR_GROUPS = {
  race: "Razas",
  power: "Poderes especiales",
  artifact: "Artefactos",
  place: "Lugares legendarios",
};

/** One picker for everything: search box, cards, groups by kind, exclusions. */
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
  );
  renderSelector("");
  // On touch screens, opening the keyboard would hide half of the list.
  if (matchMedia("(pointer: fine)").matches)
    modal.querySelector("input").focus();
}

// Picking is upkeep: art and name only, sorted by name. Races and powers that
// already reached the market go last, folded away: a retired race returns to
// the bottom of the pile, so it can still come out again.
function renderSelector(query) {
  const terms = normalize(query).trim().split(/\s+/);
  const matches = entities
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
        `${selector.kinds.length > 1 ? `<h3 class="picker-group">${SELECTOR_GROUPS[group.kind]}</h3>` : ""}${tiles(group.items)}`,
    )
    .join("");
  const seenGroup = old.length
    ? `<details class="picker-seen"${query.trim() && !fresh.length ? " open" : ""}>
        <summary>Ya salieron <span class="tab-count">${old.length}</span></summary>
        <p class="muted">Una raza extinguida vuelve al fondo de la pila y puede salir de nuevo.</p>
        ${tiles(old)}
      </details>`
    : "";
  modal.querySelector("#selector-results").innerHTML =
    groups || seenGroup
      ? groups + seenGroup
      : '<p class="muted">No hay coincidencias. Prueba con otro nombre.</p>';
}

function showDetail(id) {
  const entity = byId(id);
  if (!entity) return;
  const related =
    entity.related ||
    rules.filter((rule) => rule.related?.includes(id)).map((rule) => rule.id);
  openDialog(
    `
    <div class="detail-heading">${entity.image ? `<img src="${entity.image}" alt="${esc(entity.name)}">` : ""}<div><span class="eyebrow">${labels[entity.kind]}</span><h2>${esc(entity.name)}</h2></div></div>
    ${
      // Races and powers: chips, short answer and what remains in Decline.
      ["race", "power"].includes(entity.kind)
        ? `<p class="detail-meta">${views.meta(entity)}</p>
    <p class="detail-summary">${glyphs(entity.summary)}</p>
    ${entity.decline ? `<div class="decline-note"><h3>En Declive</h3><p>${glyphs(entity.decline)}</p></div>` : ""}`
        : entity.aid
          ? `<p class="detail-summary">${glyphs(entity.summary)}</p>`
          : ""
    }
    ${
      // Artifacts and places: the aid's wording first; the rulebook's only if it differs.
      entity.aid && entity.aid !== entity.text
        ? `<h3 class="original-heading">Hoja de ayuda</h3><p class="original-rule">${esc(entity.aid)}</p>
    <a class="source-link" href="sb_helper_es.pdf#page=${aid.turn.pdfPage}" target="_blank" rel="noopener">Hoja de ayuda · p. ${aid.turn.pdfPage} ↗</a>
    <h3 class="original-heading">Reglamento</h3>`
        : `<h3 class="original-heading">Texto original completo</h3>`
    }<p class="original-rule">${esc(entity.text)}</p>
    <a class="source-link" href="sb_rules_es.pdf#page=${entity.sourcePage}" target="_blank" rel="noopener">Reglamento · p. ${entity.printedPage} ↗</a>
    ${related.length ? `<div class="related"><h3>Reglas relacionadas</h3>${related.map((relatedId) => `<button class="text-button" data-action="detail" data-id="${relatedId}">${esc(byId(relatedId).name)} →</button>`).join("")}</div>` : ""}
  `,
    "detail-drawer",
  );
}

/**
 * Fill an empty market row: race first, then power. Pieces on the table are
 * hidden. `refill`: right after a pair went into play, with "Más tarde".
 */
function pickForMarket(index, refill = false) {
  const common = {
    eyebrow: mesaViews.pairEyebrow("market", index),
    exclude: Table.usedIds(table),
    seen: new Set(table.seen),
    skip: refill,
  };
  openSelector({
    ...common,
    kinds: ["race"],
    title: refill ? "Reponer el mercado" : "Elegir raza",
    placeholder: "Orcos, Enanos…",
    onSelect: (raceId) => {
      pushDialog(); // "Volver" returns to the races
      openSelector({
        ...common,
        kinds: ["power"],
        title: `Poder para ${esc(byId(raceId).name)}`,
        placeholder: "Forestales, Herreros…",
        onSelect: (powerId) => {
          closeDialog();
          commit(
            Table.fillMarket(table, index, { raceId, powerId }),
            "Pareja añadida al mercado",
          );
        },
      });
    },
  });
}
/**
 * Take a market row. Before it goes into play, ask what the rules need: which
 * active race goes into Decline (after the first round) and, on a full table,
 * which race in Decline leaves. Then offer to refill the market.
 */
function takeRow(step) {
  const needs = Table.takeNeeds(table);
  const chosen = table.market[step.index];
  if (needs.decline && !step.declineKey) {
    openDialog(mesaViews.declineChoice(table, chosen), "detail-drawer", "MESA");
    pending = step; // after openDialog: its close handler clears pending
    return;
  }
  if (needs.retire && !step.retireKey) {
    openDialog(mesaViews.retireChoice(table), "detail-drawer", "MESA");
    pending = step;
    return;
  }
  const next = Table.take(table, step.index, step);
  pending = null;
  closeDialog();
  commit(next, "Pareja elegida: ya está en juego");
  const empty = table.market.indexOf(null);
  if (empty >= 0) pickForMarket(empty, true);
}

// A shared link carries a whole table; opening it replaces this one.
let sharedTable = null;
function tableIsEmpty(value) {
  return (
    !value.market.some(Boolean) &&
    !value.inPlay.length &&
    !value.components.length
  );
}
function openShared() {
  const params = new URLSearchParams(location.search);
  if (!params.has("v")) return;
  let shared = null;
  try {
    shared = Table.decodeShare(location.search, entities);
  } catch {
    notify("El enlace compartido no es válido.");
  }
  // Clean the address: reloading must not ask again.
  window.history.replaceState(null, "", `${location.pathname}#mesa`);
  if (!shared) return;
  section = "mesa";
  if (tableIsEmpty(table)) {
    commit(shared, "Mesa compartida abierta");
    return;
  }
  sharedTable = shared;
  const pairs = shared.inPlay.length;
  openDialog(
    `<h2>Abrir la mesa compartida</h2>
    <p class="muted">${shared.players ? `${shared.players} jugadores · ` : ""}${shared.market.filter(Boolean).length} parejas en el mercado · ${pairs} en juego · ${shared.components.length} artefactos y lugares.</p>
    <p>Reemplaza la mesa de este dispositivo. Podrás deshacerlo.</p>
    <div class="dialog-actions"><button class="button primary" data-action="load-shared">Abrir la mesa compartida</button><button class="text-button" data-action="close">Mantener la mía</button></div>`,
    "detail-drawer",
    "MESA COMPARTIDA",
  );
}

async function shareTable() {
  const url = `${location.origin}${location.pathname}?${Table.encodeShare(table)}#mesa`;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title: "Mesa · Small World of Warcraft", url });
    } catch {
      // Cancelled by the player.
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    notify("Enlace copiado: muestra la mesa tal como está ahora.");
  } catch {
    openDialog(
      `<h2>Compartir la mesa</h2>
      <p class="muted">Copia este enlace. Muestra la mesa tal como está ahora; no se actualiza sola.</p>
      <label class="visually-hidden" for="share-link">Enlace</label>
      <input id="share-link" readonly value="${esc(url)}">`,
      "detail-drawer",
      "MESA",
    );
    modal.querySelector("#share-link").select();
  }
}

// Each UI action has one handler; consultation and storage stay separate.
const actions = {
  select: (element) => selector?.onSelect(element.dataset.id),
  // Mesa
  setup: () => openDialog(mesaViews.options(table), "detail-drawer", "MESA"),
  players: (element) => {
    const players = Number(element.dataset.players);
    if (table.inPlay.length > players * 2)
      throw new Error(
        `Hay ${table.inPlay.length} parejas en juego: retira algunas antes.`,
      );
    closeDialog();
    commit(Table.setPlayers(table, players), `Partida de ${players} jugadores`);
  },
  "clear-table": () => {
    closeDialog();
    commit(Table.emptyTable(table.players), "Mesa vaciada");
  },
  "fill-market": (element) => pickForMarket(Number(element.dataset.index)),
  "add-component": () =>
    openSelector({
      kinds: ["artifact", "place"],
      title: "Artefacto o lugar revelado",
      eyebrow: "MESA",
      placeholder: "Portal, Égida…",
      exclude: new Set(table.components),
      onSelect: (id) => {
        closeDialog();
        commit(Table.reveal(table, id), "Añadido a la mesa");
      },
    }),
  pair: (element) => {
    const { from } = element.dataset;
    const index = Number(element.dataset.index);
    const pair =
      from === "market"
        ? table.market[index]
        : table.inPlay.find((item) => pairKey(item) === element.dataset.key);
    if (pair)
      openDialog(
        mesaViews.pairDetail(pair, from, index),
        "detail-drawer",
        mesaViews.pairEyebrow(from, index, pair),
      );
  },
  take: (element) => takeRow({ index: Number(element.dataset.index) }),
  "take-decline": (element) =>
    pending && takeRow({ ...pending, declineKey: element.dataset.key }),
  "take-retire": (element) =>
    pending && takeRow({ ...pending, retireKey: element.dataset.key }),
  decline: (element) => {
    closeDialog();
    commit(Table.decline(table, element.dataset.key), "Pareja en Declive");
  },
  share: () => {
    closeDialog();
    shareTable();
  },
  "load-shared": () => {
    if (!sharedTable) return;
    const shared = sharedTable;
    sharedTable = null;
    closeDialog();
    commit(shared, "Mesa compartida abierta");
  },
  unmarket: (element) => {
    closeDialog();
    commit(
      Table.removeFromMarket(table, Number(element.dataset.index)),
      "Pareja quitada del mercado",
    );
  },
  retire: (element) => {
    closeDialog();
    commit(Table.retire(table, element.dataset.key), "Pareja retirada");
  },
  conceal: (element) =>
    commit(Table.conceal(table, element.dataset.id), "Quitado de la mesa"),
  undo: () => {
    if (!previousTable) return;
    table = previousTable;
    previousTable = undefined;
    saveTable();
    render();
    notify("Cambio deshecho");
  },
  detail: (element) => showDetail(element.dataset.id),
  aid: (element) =>
    openDialog(aidViews.pointDetail(element.dataset.id), "detail-drawer"),
  view: (element) => {
    closeDialog();
    goTo(element.dataset.view);
  },
  "mesa-tab": (element) => {
    rememberScroll();
    mesaTab = element.dataset.tab;
    render();
    restoreScroll(scrollToPanelStart);
    app
      .querySelector(`[data-action="mesa-tab"][data-tab="${mesaTab}"]`)
      .focus({ preventScroll: true });
  },
  // From the turn summary to one group of the encyclopedia.
  browse: (element) => {
    setBoardTab(element.dataset.tab);
    encyclopediaQuery = "";
    goTo("enciclopedia");
  },
  "board-tab": (element) => {
    const strip = element.parentElement.scrollLeft;
    rememberScroll();
    // Tapping the chosen group again shows everything.
    const tapped = element.dataset.tab;
    setBoardTab(boardTab === tapped ? null : tapped);
    render();
    restoreScroll(scrollToPanelStart);
    const tab = app.querySelector(
      `[data-action="board-tab"][data-tab="${tapped}"]`,
    );
    // The redrawn strip keeps where the player had scrolled it.
    revealBoardTab(strip);
    tab.focus({ preventScroll: true });
  },
  close: closeDialog,
  "dialog-back": backDialog,
};
window.addEventListener("hashchange", () => {
  rememberScroll();
  section = sectionFromHash();
  render();
  restoreScroll();
});

document.addEventListener("click", (event) => {
  const element = event.target.closest("[data-action]");
  if (!element || element.disabled) return;
  const handler = actions[element.dataset.action];
  if (!handler) return;
  const nested = NESTED.has(element.dataset.action) && modal.contains(element);
  const shown = dialogState;
  if (nested) pushDialog();
  try {
    handler(element);
  } catch (error) {
    notify(error.message);
  }
  // Nothing new opened (unknown id, error): no step to go back to.
  if (nested && dialogState === shown) dialogStack.pop();
});
// Search in the encyclopedia: redraw the results only, so the field keeps focus.
app.addEventListener("input", (event) => {
  if (event.target.id !== "encyclopedia-query") return;
  encyclopediaQuery = event.target.value;
  app.querySelector("#encyclopedia-body").innerHTML = encyclopedia.body(
    boardTab,
    encyclopediaQuery,
  );
  revealBoardTab();
});
app.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.id === "encyclopedia-query")
    event.target.blur();
});
modal.addEventListener("input", (event) => {
  if (event.target.id === "selector-query") renderSelector(event.target.value);
});
modal.addEventListener("keydown", (event) => {
  // "Buscar" on a phone keyboard: hide the keyboard so the results are visible.
  if (event.key === "Enter" && event.target.id === "selector-query")
    event.target.blur();
});

// Swipe down on a bottom sheet to close it, only when its content is at the top.
const sheetQuery = matchMedia("(max-width: 760px)");
let swipe;
modal.addEventListener(
  "touchstart",
  (event) => {
    swipe =
      sheetQuery.matches && modal.scrollTop <= 0 && event.touches.length === 1
        ? { startY: event.touches[0].clientY, distance: 0 }
        : undefined;
  },
  { passive: true },
);
modal.addEventListener(
  "touchmove",
  (event) => {
    if (!swipe) return;
    swipe.distance = event.touches[0].clientY - swipe.startY;
    if (swipe.distance < 0 || modal.scrollTop > 0) {
      swipe = undefined;
      modal.style.transform = "";
      return;
    }
    modal.style.transform = `translateY(${swipe.distance}px)`;
  },
  { passive: true },
);
modal.addEventListener("touchend", () => {
  if (!swipe) return;
  const shouldClose = swipe.distance > 90;
  swipe = undefined;
  modal.style.transform = "";
  if (shouldClose) closeDialog();
});
modal.addEventListener("touchcancel", () => {
  swipe = undefined;
  modal.style.transform = "";
});
modal.addEventListener("click", (event) => {
  if (event.target !== modal) return;
  const bounds = modal.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    closeDialog();
});
window.addEventListener("storage", (event) => {
  if (event.key !== Table.TABLE_KEY) return;
  try {
    table = event.newValue
      ? Table.validateTable(JSON.parse(event.newValue), entities)
      : Table.emptyTable();
    render();
  } catch {
    notify("No se pudo leer la mesa de otra pestaña.");
  }
});
// Closing a dialog abandons any half-finished pick or retire choice. The event
// is asynchronous: skip it if another dialog was opened in the meantime.
modal.addEventListener("close", () => {
  if (modal.open) return;
  selector = null;
  pending = null;
  dialogState = null;
  dialogStack = [];
  modal.replaceChildren(); // no hidden copies of buttons left behind
});
render();
openShared();
