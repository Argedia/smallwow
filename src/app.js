import {
  HISTORY_KEY,
  pairKey,
  validateHistory,
  rememberPair,
  forgetPair,
  normalize,
} from "./history.js";
import { createConsultationViews } from "./consultation.js";
import { createAidViews } from "./aid.js";
import { createGlyphs } from "./glyphs.js";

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

// Sections, addressed by URL hash so the back button and links work.
const icon = (paths) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
const SECTIONS = [
  {
    id: "combinar",
    label: "Combinar",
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
  SECTIONS.find((section) => `#${section.id}` === location.hash)?.id ??
  "combinar";
let section = sectionFromHash();
let boardTab = aidViews.boardTabs[0];
const labels = {
  race: "Raza",
  power: "Poder especial",
  rule: "Regla",
  artifact: "Artefacto",
  place: "Lugar legendario",
};

let history = { version: 1, pairs: [] };
let storageWarning = "";
try {
  const raw = localStorage.getItem(HISTORY_KEY);
  if (raw) history = validateHistory(JSON.parse(raw), entities);
} catch {
  storageWarning =
    "No se pudo recuperar el historial. Puedes seguir consultando combinaciones.";
}
let draft = { ...history.pairs[0] };
let consulted = history.pairs[0];
let selectorKind = "race";
let toastTimer;

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    storageWarning = "";
  } catch {
    storageWarning =
      "Este navegador no permite guardar las consultas. Estarán disponibles mientras mantengas esta pestaña abierta.";
  }
}

function notify(message) {
  const toast = document.querySelector("#toast");
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add("visible");
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3500);
}

function render() {
  app.innerHTML = `
    <header class="header"><div class="header-inner">
      <img class="logo" src="assets/branding/logo.webp" alt="Small World of Warcraft">
      <nav class="sections" aria-label="Secciones">${SECTIONS.map(
        (item) =>
          `<button class="section-tab" data-action="view" data-view="${item.id}" ${item.id === section ? 'aria-current="page"' : ""}>${item.icon}<span>${item.label}</span></button>`,
      ).join("")}</nav>
      <button class="history-shortcut" data-action="history" aria-label="Consultas anteriores (${history.pairs.length})">
        <svg class="history-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span class="shortcut-label">Consultas anteriores</span>
        <span class="count">${history.pairs.length}</span>
      </button>
    </div></header>
    <main data-section="${section}">
      ${
        section === "turno"
          ? aidViews.turnView()
          : section === "tablero"
            ? aidViews.boardView(boardTab)
            : combinationView()
      }
    </main>
    <footer><span>Reglas e ilustraciones originales · Days of Wonder / Blizzard, 2020</span><span class="footer-links"><a href="sb_helper_es.pdf" target="_blank" rel="noopener">Hoja de ayuda ↗</a><a href="sb_rules_es.pdf" target="_blank" rel="noopener">Reglamento ↗</a></span></footer>`;
}

function combinationView() {
  const complete = draft.raceId && draft.powerId;
  const current = consulted && pairKey(consulted) === pairKey(draft);
  return `
      <div class="page-heading"><span class="eyebrow">AYUDA DE REGLAS</span><h1>¿Qué hace esta combinación?</h1></div>
      ${storageWarning ? `<p class="warning" role="alert">${esc(storageWarning)}</p>` : ""}
      <div class="consultation-main">
        <section class="chooser ${current ? "consulted" : ""}" aria-label="Elegir combinación">
          <div class="pair-choices">${views.choice("race", draft.raceId, current)}<span class="pair-plus" aria-hidden="true">+${current ? views.totalBadge(consulted) : ""}</span>${views.choice("power", draft.powerId, current)}</div>
          ${
            current
              ? ""
              : `<div class="consult-actions">
            <button class="button primary" data-action="consult" ${complete ? "" : "disabled"}>Ver efectos <span aria-hidden="true">→</span></button>
            ${!draft.raceId && !draft.powerId ? '<span class="selection-hint">Selecciona ambos componentes para empezar.</span>' : ""}
          </div>`
          }
          ${current ? views.effects(consulted) : ""}
          ${
            current
              ? `<div class="new-consultation">
            <button class="button primary" data-action="new">Nueva consulta</button>
            ${history.pairs.length ? '<button class="button" data-action="history">Ver consulta pasada</button>' : ""}
          </div>`
              : ""
          }
        </section>
        ${current ? "" : '<div class="consultation-empty"><span aria-hidden="true">✧</span><p>Consulta una pareja para ver las fichas, los efectos de raza y poder y qué se conserva en Declive.</p></div>'}
      </div>`;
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
function openDialog(body, variant = "") {
  modal.className = variant;
  modal.style.transform = "";
  modal.innerHTML = `<div class="dialog-top"><span class="eyebrow">CONSULTA DE REGLAS</span><button class="icon-button" data-action="close" aria-label="Cerrar">×</button></div>${body}`;
  if (!modal.open) modal.showModal();
}

function showHistory() {
  const current = consulted && pairKey(consulted) === pairKey(draft);
  openDialog(
    `<h2>Consultas anteriores</h2><p class="muted">Vuelve a una pareja con un toque.</p>${views.previous(history, current ? pairKey(consulted) : "")}${
      history.pairs.length
        ? '<button class="text-button danger" data-action="clear-history">Borrar historial</button>'
        : ""
    }`,
    "detail-drawer",
  );
}

function showSelector(kind) {
  selectorKind = kind;
  openDialog(
    `<h2>Elegir ${kind === "race" ? "raza" : "poder"}</h2>
    <div class="selector-search">
      <label class="search-label" for="selector-query">Busca por nombre o efecto</label>
      <input id="selector-query" type="search" enterkeyhint="search" placeholder="${kind === "race" ? "Orcos, Enanos, conquista…" : "Forestales, Herreros, montaña…"}" autocomplete="off" autocapitalize="off" spellcheck="false">
    </div>
    <div class="selector-grid" id="selector-results"></div>`,
    "selector-sheet",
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
      entity.kind === selectorKind &&
      terms.every((term) =>
        normalize(`${entity.name} ${entity.alias} ${entity.summary}`).includes(
          term,
        ),
      ),
  );
  modal.querySelector("#selector-results").innerHTML =
    matches
      .map(
        (entity) => `
    <button class="selector-card" data-action="select" data-id="${entity.id}">
      <img class="art-${selectorKind}" src="${entity.image}" alt="" loading="lazy" decoding="async"><span><strong>${esc(entity.name)}</strong><small>${views.meta(entity)}</small><span>${glyphs(entity.summary)}</span></span>
    </button>`,
      )
      .join("") ||
    '<p class="muted">No hay coincidencias. Prueba con otro nombre o efecto.</p>';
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

function consult(pair) {
  const checked = validateHistory({ version: 1, pairs: [pair] }, entities)
    .pairs[0];
  draft = { ...checked };
  consulted = checked;
  history = rememberPair(history, checked);
  saveHistory();
  render();
}

// Each UI action has one handler; consultation and storage stay separate.
const actions = {
  choose: (element) => showSelector(element.dataset.kind),
  select: (element) => {
    draft[selectorKind === "race" ? "raceId" : "powerId"] = element.dataset.id;
    closeDialog();
    render();
    app
      .querySelector(`[data-action="choose"][data-kind="${selectorKind}"]`)
      .focus({ preventScroll: true });
  },
  consult: () => consult(draft),
  history: () => showHistory(),
  recall: (element) => {
    const pair = history.pairs.find(
      (pair) => pairKey(pair) === element.dataset.key,
    );
    if (!pair) return;
    consult(pair);
    closeDialog();
    goTo("combinar");
    const chooser = app.querySelector(".chooser");
    chooser.scrollIntoView({ block: "start" });
    chooser.querySelector('[data-action="new"]').focus({ preventScroll: true });
  },
  forget: (element) => {
    history = forgetPair(history, element.dataset.key);
    saveHistory();
    render();
    if (modal.open) showHistory();
    notify("Consulta quitada del historial");
  },
  "clear-history": () => {
    if (
      !confirm(
        "¿Borrar todo el historial de consultas? Esta acción no se puede deshacer.",
      )
    )
      return;
    history = { version: 1, pairs: [] };
    saveHistory();
    render();
    closeDialog();
    notify("Historial borrado");
  },
  new: () => {
    draft = {};
    consulted = undefined;
    render();
    app.querySelector('[data-action="choose"]').focus({ preventScroll: true });
  },
  detail: (element) => showDetail(element.dataset.id),
  aid: (element) =>
    openDialog(aidViews.pointDetail(element.dataset.id), "detail-drawer"),
  view: (element) => {
    closeDialog();
    goTo(element.dataset.view);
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
  if (event.key !== HISTORY_KEY) return;
  try {
    history = event.newValue
      ? validateHistory(JSON.parse(event.newValue), entities)
      : { version: 1, pairs: [] };
    render();
  } catch {
    notify("No se pudo leer el historial de otra pestaña.");
  }
});
render();
