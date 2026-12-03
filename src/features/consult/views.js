import { factionOf } from "../../game/factions.js";

const BLANK_TOKEN = "assets/icons/ficha.webp";

export function createConsultationViews({ esc }) {
  // Token count and, for races, faction — shown as chips instead of a text line.
  // Same blue token disc for both; a power adds tokens, so it shows "+N".
  // `tokens: false` keeps only the faction (tokens no longer matter once in play);
  // `faction: false` keeps only the tokens (under a faction heading).
  function meta(entity, { tokens = true, faction: showFaction = true } = {}) {
    const isRace = entity.kind === "race";
    const faction = showFaction && isRace && entity.faction;
    // Neutral races have no banner in the game: their chip is text only.
    const factionKey = faction ? factionOf(faction).key : "";
    const banner = faction ? factionOf(faction).banner : "";
    const count = isRace ? entity.value : `+${entity.value}`;
    const tokenLabel = isRace
      ? `${entity.value} fichas de raza`
      : `Suma ${entity.value} fichas a la raza`;
    return `<span class="entity-meta">
      ${tokens ? `<span class="token-chip" title="${tokenLabel}"><img class="token-icon" src="${BLANK_TOKEN}" alt="" width="22" height="22" loading="lazy" decoding="async"><strong>${count}</strong><span class="visually-hidden">fichas</span></span>` : ""}
      ${faction ? `<span class="faction-chip faction-${factionKey}" title="Facción: ${esc(faction)}">${banner ? `<img class="faction-banner" src="${banner}" alt="" width="14" height="18" decoding="async">` : ""}${esc(faction)}</span>` : ""}
    </span>`;
  }

  return { meta };
}
