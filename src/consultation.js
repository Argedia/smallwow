import { normalize } from "./text.js";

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
  // `tokens: false` keeps only the faction (tokens no longer matter once in play).
  function meta(entity, { tokens = true } = {}) {
    const isRace = entity.kind === "race";
    const faction = isRace && entity.faction;
    const factionKey = faction ? normalize(faction) : "";
    const banner = FACTION_BANNERS[factionKey];
    const count = isRace ? entity.value : `+${entity.value}`;
    const tokenLabel = isRace
      ? `${entity.value} fichas de raza`
      : `Suma ${entity.value} fichas a la raza`;
    return `<span class="entity-meta">
      ${tokens ? `<span class="token-chip" title="${tokenLabel}"><img class="token-icon" src="${BLANK_TOKEN}" alt="" width="22" height="22" loading="lazy" decoding="async"><strong>${count}</strong><span class="visually-hidden">fichas</span></span>` : ""}
      ${faction ? `<span class="faction-chip faction-${factionKey}" title="Facción: ${esc(faction)}">${banner ? `<img class="faction-banner" src="${banner}" alt="" width="14" height="18" decoding="async">` : ""}${esc(faction)}</span>` : ""}
    </span>`;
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

  return { meta, effects };
}
