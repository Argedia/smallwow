import {
	HISTORY_KEY,
	pairKey,
	validateHistory,
	rememberPair,
	forgetPair,
	normalize,
} from "./history.js";
import { createConsultationViews } from "./consultation.js";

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
const [entities, rules] = await Promise.all(
	["src/data/entities.json", "src/data/rules.json"].map(async (url) => {
		const response = await fetch(url);
		if (!response.ok) throw new Error("No se pudo cargar el reglamento.");
		return response.json();
	}),
);
const content = [...entities, ...rules];
const byId = (id) => content.find((entity) => entity.id === id);
const views = createConsultationViews({ byId, esc });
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
	const complete = draft.raceId && draft.powerId;
	const current = consulted && pairKey(consulted) === pairKey(draft);
	app.innerHTML = `
    <header class="header"><div class="header-inner">
      <img class="logo" src="assets/branding/logo.webp" alt="Small World of Warcraft">
      <button class="history-shortcut" data-action="history">Consultas anteriores <span>${history.pairs.length}</span></button>
    </div></header>
    <main>
      <div class="page-heading"><span class="eyebrow">AYUDA DE REGLAS</span><h1>¿Qué hace esta combinación?</h1></div>
      ${storageWarning ? `<p class="warning" role="alert">${esc(storageWarning)}</p>` : ""}
      <div class="consultation-main">
        <section class="chooser ${current ? "consulted" : ""}" aria-label="Elegir combinación">
          <div class="pair-choices">${views.choice("race", draft.raceId, current)}<span class="pair-plus" aria-hidden="true">+${current ? views.totalBadge(consulted) : ""}</span>${views.choice("power", draft.powerId, current)}</div>
          ${current
			? ""
			: `<div class="consult-actions">
            <button class="button primary" data-action="consult" ${complete ? "" : "disabled"}>Ver efectos <span aria-hidden="true">→</span></button>
            ${!draft.raceId && !draft.powerId ? '<span class="selection-hint">Selecciona ambos componentes para empezar.</span>' : ""}
          </div>`
		}
          ${current ? views.effects(consulted) : ""}
          ${current
			? `<div class="new-consultation">
            <button class="button primary" data-action="new">Nueva consulta</button>
            ${history.pairs.length ? '<button class="button" data-action="history">Ver consulta pasada</button>' : ""}
          </div>`
			: ""
		}
        </section>
        ${current ? "" : '<div class="consultation-empty"><span aria-hidden="true">✧</span><p>Consulta una pareja para ver las fichas, los efectos de raza y poder y qué se conserva en Declive.</p></div>'}
      </div>
    </main>
    <footer><span>Reglas e ilustraciones originales · Days of Wonder / Blizzard, 2020</span><a href="sb_rules_es.pdf" target="_blank" rel="noopener">Reglamento en español ↗</a></footer>`;
}

function closeDialog() {
	modal.close();
}
function openDialog(body, drawer = false) {
	modal.classList.toggle("detail-drawer", drawer);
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
		true,
	);
}

function showSelector(kind) {
	selectorKind = kind;
	openDialog(
		`<h2>Elegir ${kind === "race" ? "raza" : "poder"}</h2><label class="search-label" for="selector-query">Busca por nombre o efecto</label><input id="selector-query" placeholder="${kind === "race" ? "Orcos, Enanos, conquista…" : "Forestales, Herreros, montaña…"}" autocomplete="off"><div class="selector-grid" id="selector-results"></div>`,
	);
	renderSelector("");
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
      <img class="art-${selectorKind}" src="${entity.image}" alt=""><span><strong>${esc(entity.name)}</strong><small>${entity.value} fichas</small><span>${esc(entity.summary)}</span></span>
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
    <h3 class="original-heading">Texto original completo</h3><p class="original-rule">${esc(entity.text)}</p>
    <a class="source-link" href="sb_rules_es.pdf#page=${entity.sourcePage}" target="_blank" rel="noopener">Reglamento · p. ${entity.printedPage} ↗</a>
    ${related.length ? `<div class="related"><h3>Reglas relacionadas</h3>${related.map((relatedId) => `<button class="text-button" data-action="detail" data-id="${relatedId}">${esc(byId(relatedId).name)} →</button>`).join("")}</div>` : ""}
  `,
		true,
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
		if (!confirm("¿Borrar todo el historial de consultas? Esta acción no se puede deshacer.")) return;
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
	close: closeDialog,
};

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
