import { normalize } from "./text.js";
import * as Table from "./table.js";
import { createConsultationViews } from "./consultation.js";
import { createAidViews } from "./aid.js";
import { createEncyclopediaViews } from "./encyclopedia.js";
import { createMesaViews, MODE_LABELS } from "./mesa.js";
import { createGlyphs } from "./glyphs.js";
import { createDetailParts } from "./detail.js";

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
const parts = createDetailParts({
  esc,
  glyphs,
  byId,
  aidPage: aid.turn.pdfPage,
});
const aidViews = createAidViews({ aid, byId, esc, glyphs, parts });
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

// The table: its setup and history. `current()` is what that history leads to.
let table = Table.emptyTable();
let storageWarning = "";
try {
  const raw = localStorage.getItem(Table.TABLE_KEY);
  if (raw) table = Table.restoreTable(JSON.parse(raw));
} catch {
  // The unreadable copy stays in storage until the next change overwrites it.
  storageWarning =
    "No se pudo recuperar la mesa guardada. Puedes empezar una nueva.";
}
const current = () => Table.derive(table);
const undoStack = []; // earlier tables, newest last
// What "Recuperar" in the history brings back: the table before the last
// undo there, and how many changes it had more. Any other change forgets it.
let restorable = null;
// The new-game form repeats the last game's choices.
let setupDefaults = table.setup ?? {};
// Open picker: { kinds, title, eyebrow, placeholder, exclude, seen?, onSelect }.
let selector = null;
// Market row waiting for the player to say who takes it.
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

/**
 * Apply a table change and save it. Changes of the game itself go to its
 * history, shown (and undone) from "Historial": no message. With a
 * `message`, the change replaces the setup or the whole table (new game,
 * players, a shared link): say so and offer to undo it right there.
 */
function commit(next, message) {
  restorable = null;
  if (message) {
    undoStack.push(table);
    if (undoStack.length > 20) undoStack.shift();
  }
  table = next;
  saveTable();
  render();
  if (message) notify(message, true);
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
            : mesaViews.mesaView(current(), mesaTab, setupDefaults)
      }
    </main>
    <footer><span title="Reglas e ilustraciones originales">© 2020 Days of Wonder / Blizzard</span><a href="sb_helper_es.pdf" target="_blank" rel="noopener" title="La hoja de ayuda que viene en la caja del juego (PDF)">Resumen oficial ↗</a><a href="sb_rules_es.pdf" target="_blank" rel="noopener" title="El reglamento completo del juego (PDF)">Reglamento ↗</a></footer>`;
  revealBoardTab();
  measureHeader();
  sortableNames(app);
}

/**
 * Name lists are reordered by dragging their handle (SortableJS, loaded the
 * first time a list is shown). Shown rows stay first and are renumbered, so
 * the list order is the turn order.
 */
function renumberNames(list) {
  const rows = [...list.children];
  for (const row of [
    ...rows.filter((row) => !row.hidden),
    ...rows.filter((row) => row.hidden),
  ])
    list.append(row);
  [...list.children].forEach((row, seat) => {
    row.querySelector(".name-seat").textContent = seat + 1;
    const input = row.querySelector(".name-input");
    input.placeholder = `Jugador ${seat + 1}`;
    input.setAttribute("aria-label", `Jugador ${seat + 1}`);
  });
}
async function sortableNames(root) {
  const lists = root.querySelectorAll(".name-list:not([data-sortable])");
  if (!lists.length) return;
  try {
    await import("./vendor/sortable.min.js"); // sets self.Sortable
  } catch {
    return; // names can still be typed, just not reordered
  }
  for (const list of lists) {
    list.dataset.sortable = "";
    self.Sortable.create(list, {
      handle: ".drag-handle",
      draggable: ".name-row",
      animation: 150,
      ghostClass: "name-row-ghost",
      chosenClass: "name-row-chosen",
      onEnd: () => renumberNames(list),
    });
  }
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
  const stuck = app.querySelector(".sticky-bar");
  if (!panel || !stuck) return;
  const below =
    (parseFloat(getComputedStyle(stuck).top) || 0) + stuck.offsetHeight + 4;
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
  // A dialog with a `.dialog-head` (title and what defines it) keeps it fixed
  // under the top bar; only what follows scrolls. A line marks the cut once
  // the content has moved.
  const head = modal.querySelector(":scope > .dialog-head");
  if (head) {
    const scroll = document.createElement("div");
    scroll.className = "dialog-scroll";
    while (head.nextSibling) scroll.append(head.nextSibling);
    modal.append(scroll);
    modal.classList.add("has-head");
    scroll.addEventListener(
      "scroll",
      () => head.classList.toggle("scrolled", scroll.scrollTop > 0),
      { passive: true },
    );
  }
  modal.scrollTop = 0;
  if (!modal.open) modal.showModal();
}
/** What scrolls in the open dialog: its content area, or the whole dialog. */
const dialogScroller = () =>
  modal.querySelector(":scope > .dialog-scroll") ?? modal;
/** Keep the current dialog to come back to before opening another over it. */
function pushDialog() {
  if (modal.open && dialogState)
    dialogStack.push({ ...dialogState, scroll: dialogScroller().scrollTop });
}
function backDialog() {
  const previous = dialogStack.pop();
  if (!previous) return;
  selector = previous.selector;
  openDialog(previous.body, previous.variant, previous.eyebrow);
  if (selector) renderSelector("");
  dialogScroller().scrollTop = previous.scroll;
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
  // Same structure as every consultation: what it is (eyebrow), title, chips,
  // the official summary's wording, Decline, the full rulebook folded and
  // related rules. Our short answer was on the card that opened it.
  // Races and powers are on page 2 of the aid sheet; the rest on page 1.
  const aidPage = ["race", "power"].includes(entity.kind)
    ? 2
    : aid.turn.pdfPage;
  openDialog(
    `
    <header class="dialog-head">
    <div class="detail-heading">${entity.image ? `<img src="${entity.image}" alt="">` : ""}<h2>${esc(entity.name)}</h2></div>
    ${["race", "power"].includes(entity.kind) ? `<p class="detail-meta">${views.meta(entity)}</p>` : ""}
    </header>
    ${entity.aid ? parts.official(entity.aid, aidPage) : ""}
    ${parts.declineLine(entity.decline)}
    ${parts.rulebook(entity, { open: !entity.aid })}
    ${parts.related(related)}
  `,
    "detail-drawer",
    labels[entity.kind].toUpperCase(),
  );
}

/**
 * Fill an empty market row: race first, then power. Pieces on the table are
 * hidden. `refill`: right after a pair went into play, with "Más tarde".
 */
function pickForMarket(index, refill = false) {
  const state = current();
  const common = {
    eyebrow: mesaViews.pairEyebrow(state, "market", index),
    exclude: Table.usedIds(state),
    seen: new Set(state.seen),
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
          commit(Table.fill(table, index, { raceId, powerId }));
        },
      });
    },
  });
}
/**
 * Take a market row. The rules usually say who takes it (first round, or the
 * only player who went into Decline last turn); otherwise ask: the player,
 * with names, or the race it replaces. Then, with the physical market, offer
 * to refill it.
 */
function takeRow(index) {
  const state = current();
  const who = Table.recipients(state);
  if (who.seat === undefined) {
    openDialog(
      mesaViews.recipientChoice(state, state.market[index], who),
      "detail-drawer",
      "MESA",
    );
    pending = { index }; // after openDialog: its close handler clears pending
    return;
  }
  giveTo(index, who.seat);
}
function giveTo(index, seat) {
  const next = Table.take(table, index, seat);
  pending = null;
  closeDialog();
  commit(next);
  // Generated market: the new row is marked "Nueva" until the next change.
  if (current().setup.mode === "generado") return;
  const empty = current().market.indexOf(null);
  if (empty >= 0) pickForMarket(empty, true);
}

// A shared link (or its QR) carries the setup and the whole history. Opening
// it again later adds only what this device is missing; anything else that
// would lose changes asks first.
let sharedTable = null;
const changes = (count) => `${count} cambio${count === 1 ? "" : "s"}`;
const describe = (value) => {
  const { players, mode, names } = value.setup;
  return `${players} jugadores${names ? ` (${esc(names.join(", "))})` : ""} · ${MODE_LABELS[mode].toLowerCase()} · ${changes(value.history.length)}`;
};
function sharedParams() {
  const inHash = location.hash.indexOf("?");
  if (inHash >= 0) return location.hash.slice(inHash + 1);
  // Version-2 links carried the table in the query string.
  return new URLSearchParams(location.search).has("v") ? location.search : "";
}
function openShared() {
  const params = sharedParams();
  if (!params) return;
  // Clean the address: reloading must not ask again.
  window.history.replaceState(null, "", `${location.pathname}#mesa`);
  section = "mesa";
  let shared = null;
  try {
    shared = Table.decodeShare(params);
  } catch (error) {
    render();
    notify(`El enlace compartido no es válido. ${error.message}`);
    return;
  }
  if (!shared) return render();
  const relation = Table.compare(table, shared);
  const kind = relation.kind;
  if (kind === "empty") return commit(shared, "Mesa compartida abierta");
  if (kind === "ahead")
    return commit(
      shared,
      `Mesa al día: ${changes(relation.pending)} ${relation.pending === 1 ? "nuevo" : "nuevos"}`,
    );
  render();
  if (kind === "same") return notify("Ya tenías esta mesa al día.");
  if (kind === "behind")
    return notify(
      `El enlace es anterior a tu mesa (que va ${changes(relation.ahead)} por delante): se conserva tu progreso.`,
    );
  // Another table, or this one with differences: ask, and keep ours unless
  // the player chooses the link's.
  sharedTable = shared;
  const reason =
    kind === "other"
      ? "Es otra mesa. Abrirla reemplaza la que tienes ahora."
      : kind === "setup"
        ? `Es tu mesa, pero no coincide: ${relation.reasons.join("; ")}.`
        : `Es tu mesa, pero desde el cambio ${relation.common + 1} los historiales son distintos (${changes(relation.local)} aquí, ${relation.shared} en el enlace).`;
  openDialog(
    `<header class="dialog-head"><h2>${kind === "other" ? "Abrir otra mesa" : "La mesa del enlace es distinta"}</h2>
    <p>${reason}</p></header>
    <p class="muted share-compare"><span>En el enlace: ${describe(shared)}</span><span>En este dispositivo: ${describe(table)}</span></p>
    <div class="dialog-actions"><button class="text-button" data-action="close">Mantener la mía</button><button class="button" data-action="load-shared">${kind === "other" ? "Abrir la del enlace" : "Usar la del enlace"}</button></div>`,
    "detail-drawer",
    "MESA COMPARTIDA",
  );
}

const shareUrl = () =>
  `${location.origin}${location.pathname}#mesa?${Table.encodeShare(table)}`;
/** One QR and the same link, for a late player or to bring a device up to date. */
async function shareTable() {
  const url = shareUrl();
  const { default: qrcode } = await import("./vendor/qrcode.js");
  const qr = qrcode(0, "M");
  qr.addData(url, "Byte");
  qr.make();
  openDialog(
    `<header class="dialog-head"><h2>Compartir mesa</h2>
    <p class="muted">Escanéalo con otro móvil para seguir esta mesa. Para ponerlo al día más tarde, vuelve a escanearlo: solo se añaden los cambios nuevos.</p></header>
    <div class="share-qr">${qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true, title: "QR de la mesa" })}</div>
    <p class="share-id">${describe(table)}</p>
    <div class="dialog-actions">
      <button class="button primary" data-action="copy-link">Copiar enlace</button>
      ${navigator.share ? '<button class="button" data-action="send-link">Enviar…</button>' : ""}
    </div>
    <label class="visually-hidden" for="share-link">Enlace</label>
    <input id="share-link" class="share-link" readonly value="${esc(url)}">`,
    "detail-drawer",
    "MESA",
  );
}
async function copyLink() {
  const url = shareUrl();
  try {
    await navigator.clipboard.writeText(url);
    notify("Enlace copiado");
  } catch {
    modal.querySelector("#share-link")?.select();
    notify("Copia el enlace seleccionado.");
  }
}

// Each UI action has one handler; consultation and storage stay separate.
const actions = {
  select: (element) => selector?.onSelect(element.dataset.id),
  // Mesa
  // Phones: "⋯" drops down the Mesa tools in place.
  "mesa-menu": (element) => {
    const menu = app.querySelector(".tool-menu");
    const open = menu.hidden;
    menu.hidden = !open;
    element.setAttribute("aria-expanded", String(open));
    if (open) menu.querySelector(".tool-item:not(:disabled)")?.focus();
  },
  setup: () => {
    openDialog(mesaViews.options(current()), "detail-drawer", "MESA");
    sortableNames(modal);
  },
  // New-game form: the number of players shows that many name fields.
  "setup-players": (element) => {
    const form = element.closest("form");
    const players = Number(element.dataset.players);
    form.elements.players.value = players;
    for (const button of form.querySelectorAll(".player-choice"))
      button.setAttribute("aria-pressed", String(button === element));
    form
      .querySelectorAll(".name-row")
      .forEach((row, seat) => (row.hidden = seat >= players));
    form.querySelector(".setup-names").hidden = false;
    form.querySelector('[type="submit"]').disabled = false;
  },
  // Settings: empty every name field; saving then leaves anonymous seats.
  "clear-names": (element) => {
    const inputs = element.closest("form").querySelectorAll(".name-input");
    for (const input of inputs) input.value = "";
    inputs[0]?.focus();
  },
  "setup-mode": (element) => {
    const form = element.closest("form");
    form.elements.mode.value = element.dataset.mode;
    for (const button of form.querySelectorAll(".mode-choice"))
      button.setAttribute("aria-pressed", String(button === element));
    form.querySelector(".mode-hint").textContent = element.dataset.hint;
  },
  // Only before the first pair (see Table.setPlayers).
  players: (element) => {
    const players = Number(element.dataset.players);
    commit(Table.setPlayers(table, players));
    // Stay in the sheet, updated in place: names being typed are kept.
    const sheet = element.closest("dialog");
    for (const button of sheet.querySelectorAll('[data-action="players"]'))
      button.setAttribute("aria-pressed", String(button === element));
    sheet
      .querySelectorAll(".name-row")
      .forEach((row, seat) => (row.hidden = seat >= players));
  },
  "clear-table": () => {
    closeDialog();
    setupDefaults = table.setup ?? setupDefaults;
    commit(Table.emptyTable(), "Nueva partida: elige jugadores y mercado");
  },
  "fill-market": (element) => pickForMarket(Number(element.dataset.index)),
  "add-component": () =>
    openSelector({
      kinds: ["artifact", "place"],
      title: "Artefacto o lugar revelado",
      eyebrow: "MESA",
      placeholder: "Portal, Égida…",
      exclude: new Set(current().components),
      onSelect: (id) => {
        closeDialog();
        commit(Table.reveal(table, id));
      },
    }),
  pair: (element) => {
    const state = current();
    const { from } = element.dataset;
    const index = Number(element.dataset.index);
    const seat = Number(element.dataset.seat);
    const declined = element.dataset.declined === "true";
    const found = state.seats[seat];
    const pair =
      from === "market"
        ? state.market[index]
        : found && (declined ? found.declined : found.active);
    if (!pair) return;
    const shown = from === "market" ? pair : { ...pair, seat, declined };
    openDialog(
      mesaViews.pairDetail(state, shown, from, index),
      "detail-drawer",
      mesaViews.pairEyebrow(state, from, index, shown),
    );
  },
  take: (element) => takeRow(Number(element.dataset.index)),
  "take-seat": (element) =>
    pending && giveTo(pending.index, Number(element.dataset.seat)),
  decline: (element) => {
    closeDialog();
    commit(Table.decline(table, Number(element.dataset.seat)));
  },
  share: () => {
    closeDialog();
    return shareTable();
  },
  "copy-link": () => copyLink(),
  "send-link": async () => {
    try {
      await navigator.share({
        title: "Mesa · Small World of Warcraft",
        url: shareUrl(),
      });
    } catch {
      // Cancelled by the player.
    }
  },
  "load-shared": () => {
    if (!sharedTable) return;
    const shared = sharedTable;
    sharedTable = null;
    closeDialog();
    commit(shared, "Mesa del enlace abierta");
  },
  unmarket: (element) => {
    closeDialog();
    commit(Table.unmarket(table, Number(element.dataset.index)));
  },
  retire: (element) => {
    closeDialog();
    commit(
      Table.retire(
        table,
        Number(element.dataset.seat),
        element.dataset.declined === "true",
      ),
    );
  },
  conceal: (element) => commit(Table.conceal(table, element.dataset.id)),
  // "Historial" (tab bar): every change, and undoing back to any of them.
  history: (element) => {
    // Redrawn after an undo (no element): stay where the list was.
    const scroll = element ? 0 : dialogScroller().scrollTop;
    openDialog(
      mesaViews.historyView(
        current(),
        Table.timeline(table),
        restorable?.count ?? 0,
      ),
      "detail-drawer",
      "MESA",
    );
    dialogScroller().scrollTop = scroll;
  },
  // Undo a change and the ones after it; they can be brought back with
  // "Recuperar" until the next change.
  "undo-to": (element) => {
    const before = table;
    const keep = Number(element.dataset.keep);
    commit(Table.undoTo(table, keep));
    restorable = { table: before, count: before.history.length - keep };
    actions.history();
  },
  restore: () => {
    if (!restorable) return;
    commit(restorable.table);
    actions.history();
  },
  undo: () => {
    if (!undoStack.length) return;
    table = undoStack.pop();
    saveTable();
    render();
    notify(
      "Cambio deshecho",
      undoStack.length > 0, // keep offering to undo the one before
    );
  },
  detail: (element) => showDetail(element.dataset.id),
  aid: (element) =>
    openDialog(
      aidViews.pointDetail(element.dataset.id),
      "detail-drawer",
      aidViews.pointEyebrow(element.dataset.id),
    ),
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
// Forms: the new game (players, market, names) and renaming the players.
function names(form, players) {
  // In list order: that is the turn order after any reordering.
  const typed = [...form.querySelectorAll(".name-input")]
    .slice(0, players)
    .map((input) => Table.cleanName(input.value));
  // No names at all: anonymous seats. Some names: the rest get a default.
  return typed.some(Boolean)
    ? typed.map((name, seat) => name || `Jugador ${seat + 1}`)
    : null;
}
document.addEventListener("submit", (event) => {
  const form = event.target;
  event.preventDefault();
  try {
    if (form.dataset.form === "setup") {
      const players = Number(form.elements.players.value);
      commit(
        Table.newTable({
          players,
          mode: form.elements.mode.value,
          names: names(form, players),
        }),
      );
    } else if (form.dataset.form === "names") {
      const next = Table.setNames(table, names(form, table.setup.players));
      closeDialog();
      commit(next, next.setup.names ? "Nombres guardados" : "Puestos anónimos");
    }
  } catch (error) {
    notify(error.message);
  }
});
window.addEventListener("hashchange", () => {
  // A shared link opened in a tab that was already showing the app.
  if (location.hash.includes("?")) return openShared();
  rememberScroll();
  section = sectionFromHash();
  render();
  restoreScroll();
});

/** Close the "⋯" tools menu, if open. */
function closeToolMenu() {
  const menu = app.querySelector(".tool-menu");
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  app.querySelector(".mesa-menu")?.setAttribute("aria-expanded", "false");
}
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeToolMenu();
});
document.addEventListener("click", (event) => {
  // Any click closes the tools menu, except the one on "⋯" (it toggles it);
  // a click on one of its items still runs that item.
  if (!event.target.closest(".mesa-menu")) closeToolMenu();
  const element = event.target.closest("[data-action]");
  if (!element || element.disabled) return;
  const handler = actions[element.dataset.action];
  if (!handler) return;
  const nested = NESTED.has(element.dataset.action) && modal.contains(element);
  const shown = dialogState;
  if (nested) pushDialog();
  try {
    handler(element)?.catch?.((error) => notify(error.message));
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
      sheetQuery.matches &&
      // Only from the top of what scrolls (the content under a fixed head).
      dialogScroller().scrollTop <= 0 &&
      event.touches.length === 1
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
    if (swipe.distance < 0 || dialogScroller().scrollTop > 0) {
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
  restorable = null; // another tab changed the table
  try {
    table = event.newValue
      ? Table.restoreTable(JSON.parse(event.newValue))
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
// Cache images offline-first. Skipped on the local dev server so edited images
// show up on the next live reload instead of the cached copy.
if (
  "serviceWorker" in navigator &&
  !["localhost", "127.0.0.1"].includes(location.hostname)
)
  navigator.serviceWorker.register("sw.js").catch(() => {});
