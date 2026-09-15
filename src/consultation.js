export function createConsultationViews({ byId, esc }) {
  function choice(kind, id, locked) {
    const entity = byId(id);
    const label = kind === "race" ? "raza" : "poder";
    const tag = locked ? "div" : "button";
    return `<div class="choice-column">
      <${tag} class="choice-card ${entity ? "filled" : ""} ${locked ? "locked" : ""}" ${locked ? "" : `data-action="choose" data-kind="${kind}"`} aria-label="${locked ? `${label === "raza" ? "Raza" : "Poder"} de la partida actual` : `${entity ? "Cambiar" : "Elegir"} ${label}`}">
        <span class="eyebrow">${label === "raza" ? "RAZA" : "PODER ESPECIAL"}</span>
        ${entity ? `<img class="art-${kind}" src="${entity.image}" alt="${esc(entity.name)}">` : '<span class="empty-art" aria-hidden="true">+</span>'}
        <strong>${esc(entity?.name || `Elegir ${label}`)}</strong>
        <span class="choice-caption">${entity ? `${entity.value} fichas${kind === "race" && entity.faction ? ` · ${esc(entity.faction)}` : ""}` : "Buscar por nombre o efecto"}</span>
      </${tag}>
      ${
        locked && entity
          ? `<div class="choice-effect">
        <p>${esc(entity.summary)}</p>
        <button class="text-button small" data-action="detail" data-id="${entity.id}">Regla completa <span aria-hidden="true">↗</span></button>
      </div>`
          : ""
      }
    </div>`;
  }

  function totalBadge(pair) {
    const race = byId(pair.raceId),
      power = byId(pair.powerId);
    return `<div class="total-badge" title="${race.value + power.value} fichas de raza en total"><strong>${race.value + power.value}</strong><span>fichas</span></div>`;
  }

  function effects(pair) {
    const race = byId(pair.raceId),
      power = byId(pair.powerId);
    const decline = [race, power].filter((entity) => entity.decline);
    return `<div class="effects" aria-label="Efectos de la combinación">
      ${
        decline.length
          ? `<details class="decline-info"><summary>¿Qué pasa en Declive?</summary>
        ${decline.map((entity) => `<p><strong>${esc(entity.name)}:</strong> ${esc(entity.decline)}</p>`).join("")}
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
            <span class="history-art">
              <span class="history-item"><img class="art-race" src="${race.image}" alt=""><strong>${esc(race.name)}</strong></span>
              <span class="history-item"><img class="art-power" src="${power.image}" alt=""><strong>${esc(power.name)}</strong></span>
            </span>
          </button>
          <button class="icon-button remove-pair" data-action="forget" data-key="${key}" aria-label="Quitar ${esc(race.name)} + ${esc(power.name)} del historial">×</button>
        </div>`;
              })
              .join("")}</div>`
          : '<div class="history-empty"><span aria-hidden="true">✧</span><p>Tu primera consulta aparecerá aquí.</p><small>Se guarda automáticamente en este navegador.</small></div>'
      }
    `;
  }

  return { choice, totalBadge, effects, previous };
}
