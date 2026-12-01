import { normalize } from "./history.js";

// Faction banners extracted from the rulebook (see scripts/extract_content.py).
// Neutral races have no banner in the game, so their chip is text only.
const FACTION_BANNERS = {
  alianza: "assets/icons/alianza.webp",
  horda: "assets/icons/horda.webp",
};
const BLANK_TOKEN = "assets/icons/ficha.webp";

export function createConsultationViews({ byId, esc, glyphs }) {
  // Token count and, for races, faction — shown as chips instead of a text line.
  // Same blue token disc for both; a power adds tokens, so it shows "+N".
  function meta(entity) {
    const isRace = entity.kind === "race";
    const faction = isRace && entity.faction;
    const factionKey = faction ? normalize(faction) : "";
    const banner = FACTION_BANNERS[factionKey];
    const count = isRace ? entity.value : `+${entity.value}`;
    const tokenLabel = isRace
      ? `${entity.value} fichas de raza`
      : `Suma ${entity.value} fichas a la raza`;
    return `<span class="entity-meta">
      <span class="token-chip" title="${tokenLabel}"><img class="token-icon" src="${BLANK_TOKEN}" alt="" width="22" height="22" loading="lazy" decoding="async"><strong>${count}</strong><span class="visually-hidden">fichas</span></span>
      ${faction ? `<span class="faction-chip faction-${factionKey}" title="Facción: ${esc(faction)}">${banner ? `<img class="faction-banner" src="${banner}" alt="" width="14" height="18" decoding="async">` : ""}${esc(faction)}</span>` : ""}
    </span>`;
  }

  function choice(kind, id, locked) {
    const entity = byId(id);
    const label = kind === "race" ? "raza" : "poder";
    const tag = locked ? "div" : "button";
    return `<div class="choice-column">
      <${tag} class="choice-card ${entity ? "filled" : ""} ${locked ? "locked" : ""}" ${locked ? "" : `data-action="choose" data-kind="${kind}"`} aria-label="${locked ? `${label === "raza" ? "Raza" : "Poder"} de la partida actual` : `${entity ? "Cambiar" : "Elegir"} ${label}`}">
        <span class="eyebrow">${label === "raza" ? "RAZA" : "PODER ESPECIAL"}</span>
        ${entity ? `<img class="art-${kind}" src="${entity.image}" alt="${esc(entity.name)}" decoding="async">` : '<span class="empty-art" aria-hidden="true">+</span>'}
        <strong>${esc(entity?.name || `Elegir ${label}`)}</strong>
        ${entity ? `<span class="choice-caption">${meta(entity)}</span>` : '<span class="choice-caption">Buscar por nombre o efecto</span>'}
      </${tag}>
      ${
        locked && entity
          ? `<div class="choice-effect">
        <p>${glyphs(entity.summary)}</p>
        <button class="text-button small" data-action="detail" data-id="${entity.id}">Regla completa <span aria-hidden="true">↗</span></button>
      </div>`
          : ""
      }
    </div>`;
  }

  function totalBadge(pair) {
    const race = byId(pair.raceId),
      power = byId(pair.powerId);
    const total = race.value + power.value;
    return `<div class="total-badge" title="${race.value} + ${power.value} = ${total} fichas de raza en total"><strong>${total}</strong><span>fichas</span></div>`;
  }

  function effects(pair) {
    const race = byId(pair.raceId),
      power = byId(pair.powerId);
    const decline = [race, power].filter((entity) => entity.decline);
    return `<div class="effects" aria-label="Efectos de la combinación">
      ${
        decline.length
          ? `<details class="decline-info"><summary>¿Qué pasa en Declive?</summary>
        ${decline.map((entity) => `<p><strong>${esc(entity.name)}:</strong> ${glyphs(entity.decline)}</p>`).join("")}
        <p class="muted">Los demás efectos de la combinación dejan de estar activos.</p>
      </details>`
          : '<p class="decline-none">Sin efecto especial en Declive.</p>'
      }
    </div>`;
  }

  function previous(history, activeKey) {
    return `
      ${
        history.pairs.length
          ? `<div class="history-list">${history.pairs
              .map((pair) => {
                const race = byId(pair.raceId),
                  power = byId(pair.powerId),
                  key = `${race.id}:${power.id}`;
                return `<div class="history-row ${activeKey === key ? "current" : ""}">
          <button class="history-pair" data-action="recall" data-key="${key}" aria-label="Consultar ${esc(race.name)} + ${esc(power.name)}" ${activeKey === key ? 'aria-current="true"' : ""}>
            <span class="history-thumbs" aria-hidden="true">
              <img class="art-race" src="${race.image}" alt="" width="76" height="40" loading="lazy" decoding="async">
              <img class="art-power" src="${power.image}" alt="" width="40" height="40" loading="lazy" decoding="async">
            </span>
            <span class="history-names"><strong>${esc(race.name)}</strong><span>+ ${esc(power.name)}</span></span>
            <span class="history-total">${race.value + power.value}<small>fichas</small></span>
          </button>
          <button class="icon-button remove-pair" data-action="forget" data-key="${key}" aria-label="Quitar ${esc(race.name)} + ${esc(power.name)} del historial">×</button>
        </div>`;
              })
              .join("")}</div>`
          : '<div class="history-empty"><span aria-hidden="true">✧</span><p>Tu primera consulta aparecerá aquí.</p><small>Se guarda automáticamente en este navegador.</small></div>'
      }
    `;
  }

  return { choice, meta, totalBadge, effects, previous };
}
