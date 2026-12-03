// Start-up and the frame of the app: loads the rules data, builds the views,
// draws the section shown (Mesa, Turno, Enciclopedia) and sends every click
// on a `data-action` to the module that handles it.
import { createGlyphs } from "./game/glyphs.js";
import { esc } from "./lib/html.js";
import { ICONS } from "./lib/icons.js";
import { createConsultationViews } from "./features/consult/views.js";
import { createDetailParts } from "./features/consult/parts.js";
import { createPairParts } from "./features/table/pairs.js";
import { createAidViews } from "./features/turn/views.js";
import { createEncyclopediaViews } from "./features/encyclopedia/views.js";
import { createMesaViews } from "./features/table/views.js";
import { createMesaSheets } from "./features/table/sheets.js";
import { notify } from "./ui/toast.js";
import {
  dialogActions,
  closeDialog,
  openOver,
  dialogElement,
} from "./ui/dialog.js";
import { createPicker } from "./ui/picker.js";
import { createScroll } from "./ui/scroll.js";
import { keepAwake } from "./ui/wake.js";
import { createConsultation } from "./features/consult/actions.js";
import { createStore } from "./features/table/store.js";
import { createSharing } from "./features/table/share.js";
import { createMesaController } from "./features/table/controller.js";
import { sortableNames } from "./features/table/names.js";

const app = document.querySelector("#app");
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
// What every view needs, built once and handed to each of them.
const context = { aid, content, esc, byId, glyphs: createGlyphs(esc) };
context.views = createConsultationViews(context);
context.parts = createDetailParts(context);
context.pairs = createPairParts(context);
const aidViews = createAidViews(context);
const encyclopedia = createEncyclopediaViews(context);
const mesaViews = createMesaViews(context);

// ---- Sections, addressed by URL hash so the back button and links work.
const SECTIONS = [
  { id: "mesa", label: "Mesa", icon: ICONS.mesa },
  { id: "turno", label: "Turno", icon: ICONS.turno },
  { id: "enciclopedia", label: "Enciclopedia", icon: ICONS.enciclopedia },
];
// "#tablero" was the encyclopedia's earlier name; old links still land there.
const sectionFromHash = () =>
  location.hash === "#tablero"
    ? "enciclopedia"
    : (SECTIONS.find((item) => `#${item.id}` === location.hash)?.id ?? "mesa");
let section = sectionFromHash();
let mesaTab = "mercado";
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

// ---- Modules
const scroll = createScroll(app, () =>
  section === "mesa"
    ? `mesa:${mesaTab}`
    : section === "enciclopedia"
      ? `enciclopedia:${boardTab ?? "todo"}`
      : section,
);
const store = createStore(render);
const picker = createPicker(content);
const consultation = createConsultation({ ...context, aidViews });
const mesa = createMesaController({
  ...context,
  app,
  store,
  picker,
  sheets: createMesaSheets(context),
});
const sharing = createSharing({
  store,
  render,
  showMesa: () => (section = "mesa"),
});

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
      ${store.warning ? `<p class="warning" role="alert">${esc(store.warning)}</p>` : ""}
      ${
        section === "turno"
          ? aidViews.turnView()
          : section === "enciclopedia"
            ? encyclopedia.encyclopediaView(boardTab, encyclopediaQuery)
            : mesaViews.mesaView(store.current(), mesaTab, mesa.setupDefaults)
      }
    </main>
    <footer><span title="Reglas e ilustraciones originales">© 2020 Days of Wonder / Blizzard</span><a href="sb_helper_es.pdf" target="_blank" rel="noopener" title="La hoja de ayuda que viene en la caja del juego (PDF)">Resumen oficial ↗</a><a href="sb_rules_es.pdf" target="_blank" rel="noopener" title="El reglamento completo del juego (PDF)">Reglamento ↗</a></footer>`;
  scroll.revealBoardTab();
  scroll.measureHeader();
  sortableNames(app);
  // A game on the table: the screen stays on, in every section.
  keepAwake(Boolean(store.table.setup));
}

function goTo(target) {
  if (target === section) return;
  // pushState keeps the current path (and <base>) intact; back/forward fire hashchange.
  window.history.pushState(
    null,
    "",
    `${location.pathname}${location.search}#${target}`,
  );
  scroll.remember();
  section = target;
  render();
  scroll.restore();
}

// ---- Actions: one handler per `data-action`, from every module.
const actions = {
  ...dialogActions,
  ...picker.actions,
  ...consultation.actions,
  ...store.actions,
  ...sharing.actions,
  ...mesa.actions,
  view: (element) => {
    closeDialog();
    goTo(element.dataset.view);
  },
  "mesa-tab": (element) => {
    scroll.remember();
    mesaTab = element.dataset.tab;
    render();
    scroll.restore(scroll.toPanelStart);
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
    scroll.remember();
    // Tapping the chosen group again shows everything.
    const tapped = element.dataset.tab;
    setBoardTab(boardTab === tapped ? null : tapped);
    render();
    scroll.restore(scroll.toPanelStart);
    const tab = app.querySelector(
      `[data-action="board-tab"][data-tab="${tapped}"]`,
    );
    // The redrawn strip keeps where the player had scrolled it.
    scroll.revealBoardTab(strip);
    tab.focus({ preventScroll: true });
  },
};
// Actions that open a dialog over the current one, with a way back.
const NESTED = new Set(["detail", "aid"]);

document.addEventListener("click", (event) => {
  // Any click closes the tools menu, except the one on "⋯" (it toggles it);
  // a click on one of its items still runs that item.
  if (!event.target.closest(".mesa-menu")) mesa.closeToolMenu();
  const element = event.target.closest("[data-action]");
  if (!element || element.disabled) return;
  const handler = actions[element.dataset.action];
  if (!handler) return;
  const run = () => handler(element);
  try {
    const nested =
      NESTED.has(element.dataset.action) && dialogElement.contains(element);
    (nested ? openOver(run) : run())?.catch?.((error) => notify(error.message));
  } catch (error) {
    notify(error.message);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") mesa.closeToolMenu();
});
document.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    mesa.submit(event.target);
  } catch (error) {
    notify(error.message);
  }
});
window.addEventListener("hashchange", () => {
  // A shared link opened in a tab that was already showing the app.
  if (location.hash.includes("?")) return sharing.openShared();
  scroll.remember();
  section = sectionFromHash();
  render();
  scroll.restore();
});

// Search in the encyclopedia: redraw the results only, so the field keeps focus.
app.addEventListener("input", (event) => {
  if (event.target.id !== "encyclopedia-query") return;
  encyclopediaQuery = event.target.value;
  app.querySelector("#encyclopedia-body").innerHTML = encyclopedia.body(
    boardTab,
    encyclopediaQuery,
  );
  scroll.revealBoardTab();
});
app.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.id === "encyclopedia-query")
    event.target.blur();
});

render();
sharing.openShared();
// Cache images offline-first. Skipped on the local dev server so edited images
// show up on the next live reload instead of the cached copy.
if (
  "serviceWorker" in navigator &&
  !["localhost", "127.0.0.1"].includes(location.hostname)
)
  navigator.serviceWorker.register("sw.js").catch(() => {});
