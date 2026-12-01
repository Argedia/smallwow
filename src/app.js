import { normalize } from "./text.js";
import * as Table from "./table.js";
import { createConsultationViews } from "./consultation.js";
import { createAidViews } from "./aid.js";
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
const aidViews = createAidViews({ aid, content, byId, esc, glyphs });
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
    id: "tablero",
    label: "Tablero",
    icon: icon(
      '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    ),
  },
];
const sectionFromHash = () =>
  SECTIONS.find((item) => `#${item.id}` === location.hash)?.id ?? "mesa";
let section = sectionFromHash();
let boardTab = aidViews.boardTabs[0];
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
// Open picker: { kinds, title, eyebrow, placeholder, exclude, onSelect }.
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
      <img class="logo" src="assets/branding/logo.webp" alt="Small World of Warcraft">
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
          : section === "tablero"
            ? aidViews.boardView(boardTab)
            : mesaViews.mesaView(table, mesaTab)
      }
    </main>
    <footer><span title="Reglas e ilustraciones originales">© 2020 Days of Wonder / Blizzard</span><a href="sb_helper_es.pdf" target="_blank" rel="noopener">Hoja de ayuda ↗</a><a href="sb_rules_es.pdf" target="_blank" rel="noopener">Reglamento ↗</a></footer>`;
}

function goTo(target) {
  if (target === section) return;
  // pushState keeps the current path (and <base>) intact; back/forward fire hashchange.
  window.history.pushState(
    null,
    "",
    `${location.pathname}${location.search}#${target}`,
  );
  section = target;
  render();
  window.scrollTo(0, 0);
}

function closeDialog() {
  modal.close();
}
// variant: "detail-drawer" (side panel on desktop) or "selector-sheet"
// (centered on desktop). Both become bottom sheets on phones.
function openDialog(body, variant = "", eyebrow = "CONSULTA DE REGLAS") {
  modal.className = variant;
  modal.style.transform = "";
  modal.innerHTML = `<div class="dialog-top"><span class="eyebrow">${eyebrow}</span><button class="icon-button" data-action="close" aria-label="Cerrar">×</button></div>${body}`;
  if (!modal.open) modal.showModal();
}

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
    `<h2>${config.title}</h2>
    <div class="selector-search">
      <label class="search-label" for="selector-query">Busca por nombre o efecto</label>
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

function renderSelector(query) {
  const terms = normalize(query).trim().split(/\s+/);
  const matches = entities.filter(
    (entity) =>
      selector.kinds.includes(entity.kind) &&
      !selector.exclude.has(entity.id) &&
      terms.every((term) =>
        normalize(`${entity.name} ${entity.alias} ${entity.summary}`).includes(
          term,
        ),
      ),
  );
  const card = (entity) => `
    <button class="selector-card" data-action="select" data-id="${entity.id}">
      <img class="art-${entity.kind}" src="${entity.image}" alt="" loading="lazy" decoding="async"><span><strong>${esc(entity.name)}</strong>${["race", "power"].includes(entity.kind) ? `<small>${views.meta(entity)}</small>` : ""}<span>${glyphs(entity.summary)}</span></span>
    </button>`;
  const groups = selector.kinds
    .map((kind) => ({ kind, items: matches.filter((e) => e.kind === kind) }))
    .filter((group) => group.items.length);
  modal.querySelector("#selector-results").innerHTML = groups.length
    ? groups
        .map(
          (group) =>
            `${selector.kinds.length > 1 ? `<h3 class="picker-group">${SELECTOR_GROUPS[group.kind]}</h3>` : ""}<div class="selector-grid">${group.items.map(card).join("")}</div>`,
        )
        .join("")
    : '<p class="muted">No hay coincidencias. Prueba con otro nombre o efecto.</p>';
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
    ${entity.aid ? `<p class="detail-summary">${glyphs(entity.summary)}</p>` : ""}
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

/** Fill an empty market row: race first, then power. Pieces on the table are hidden. */
function pickForMarket(index) {
  const common = {
    eyebrow: mesaViews.pairEyebrow("market", index),
    exclude: Table.usedIds(table),
  };
  openSelector({
    ...common,
    kinds: ["race"],
    title: "Elegir raza",
    placeholder: "Orcos, Enanos, conquista…",
    onSelect: (raceId) =>
      openSelector({
        ...common,
        kinds: ["power"],
        title: `Poder para ${esc(byId(raceId).name)}`,
        placeholder: "Forestales, Herreros, montaña…",
        onSelect: (powerId) => {
          closeDialog();
          commit(
            Table.fillMarket(table, index, { raceId, powerId }),
            "Pareja añadida al mercado",
          );
        },
      }),
  });
}
/** Take a market row; on a full table, first ask which pair leaves. */
function takeRow(index, retireKey) {
  if (!retireKey && Table.isFull(table)) {
    openDialog(mesaViews.retireChoice(table), "detail-drawer", "MESA");
    pending = { index }; // after openDialog: its close handler clears pending
    return;
  }
  commit(
    Table.take(table, index, retireKey),
    retireKey
      ? "Pareja en juego; la otra sale de la mesa"
      : "Pareja elegida: ya está en juego",
  );
  // The emptied bottom row stays as "+ Nueva pareja", to refill whenever suits.
}

// Each UI action has one handler; consultation and storage stay separate.
const actions = {
  select: (element) => selector?.onSelect(element.dataset.id),
  // Mesa
  setup: () =>
    openDialog(
      `${mesaViews.setup(table.players)}<button class="text-button danger" data-action="clear-table">Vaciar la mesa</button>`,
      "detail-drawer",
      "PARTIDA",
    ),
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
      placeholder: "Portal, Égida, monedas…",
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
        mesaViews.pairEyebrow(from, index),
      );
  },
  take: (element) => {
    closeDialog();
    takeRow(Number(element.dataset.index));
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
  "retire-and-continue": (element) => {
    const action = pending;
    closeDialog();
    if (action) takeRow(action.index, element.dataset.key);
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
    mesaTab = element.dataset.tab;
    render();
    app
      .querySelector(`[data-action="mesa-tab"][data-tab="${mesaTab}"]`)
      .focus({ preventScroll: true });
  },
  "board-tab": (element) => {
    boardTab = element.dataset.tab;
    render();
    app
      .querySelector(`[data-action="board-tab"][data-tab="${boardTab}"]`)
      .focus({ preventScroll: true });
  },
  close: closeDialog,
};
window.addEventListener("hashchange", () => {
  section = sectionFromHash();
  render();
});

document.addEventListener("click", (event) => {
  const element = event.target.closest("[data-action]");
  if (!element || element.disabled) return;
  const handler = actions[element.dataset.action];
  if (!handler) return;
  try {
    handler(element);
  } catch (error) {
    notify(error.message);
  }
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
  modal.replaceChildren(); // no hidden copies of buttons left behind
});
render();
