import { sheet } from "../../lib/html.js";

// Views for the player aid's turn summary.
// Screens show short summaries; each point opens the aid's original wording and
// the rulebook topic it expands on.
export function createAidViews({ aid, byId, esc, glyphs, parts }) {
  const { turn } = aid;

  // Every turn point by id, with the step it belongs to (dialog eyebrow).
  const points = new Map();
  const add = (point, where) => points.set(point.id, { point, where });
  add(turn.intro, "");
  add(turn.next.outro, turn.next.title);
  turn.first.steps.forEach((step, index) =>
    step.points.forEach((point) => add(point, `${index + 1}. ${step.title}`)),
  );
  turn.next.options.forEach((option, index) =>
    option.points.forEach((point) =>
      add(point, `${String.fromCharCode(65 + index)}. ${option.title}`),
    ),
  );

  const chevron = '<span class="chevron" aria-hidden="true">›</span>';
  const pageLink = (rule, page) =>
    `<button class="page-link" data-action="detail" data-id="${rule}" aria-label="Regla completa, página ${page} del reglamento">p. ${page} <span aria-hidden="true">↗</span></button>`;

  function pointButton(point) {
    return `<li><button class="aid-point" data-action="aid" data-id="${point.id}">
      <span>${point.label ? `<strong>${esc(point.label)}</strong>` : ""}${glyphs(point.summary)}</span>${chevron}
    </button></li>`;
  }

  function turnView() {
    const steps = turn.first.steps
      .map(
        (step, index) => `<li class="turn-step">
        <div class="step-head">
          <span class="step-number" aria-hidden="true">${index + 1}</span>
          <h3>${esc(step.title)}</h3>
          ${pageLink(step.rule, step.page)}
        </div>
        ${step.lead ? `<p class="step-lead">${esc(step.lead)}</p>` : ""}
        <ul class="aid-points">${step.points.map(pointButton).join("")}</ul>
        ${index === 0 ? '<button class="text-button small step-cta" data-action="browse" data-tab="razas">Ver razas y poderes <span aria-hidden="true">→</span></button>' : ""}
      </li>`,
      )
      .join("");
    const options = turn.next.options
      .map(
        (
          option,
          index,
        ) => `${index ? '<div class="or-divider" aria-hidden="true"><span>o bien</span></div>' : ""}
        <div class="turn-option">
          <div class="step-head">
            <span class="step-number" aria-hidden="true">${String.fromCharCode(65 + index)}</span>
            <h3>${esc(option.title)}</h3>
            ${pageLink(option.rule, option.page)}
          </div>
          <ul class="aid-points">${option.points.map(pointButton).join("")}</ul>
        </div>`,
      )
      .join("");
    return `
      <div class="page-heading"><span class="eyebrow">RESUMEN OFICIAL</span><h1>Turno de juego</h1></div>
      <div class="aid-main">
        <ul class="aid-points intro-points">${pointButton(turn.intro)}</ul>
        <section class="turn-section" aria-labelledby="first-turn">
          <h2 id="first-turn"><span class="roman">I.</span> ${esc(turn.first.title)}</h2>
          <ol class="turn-steps">${steps}</ol>
        </section>
        <section class="turn-section" aria-labelledby="next-turns">
          <h2 id="next-turns"><span class="roman">II.</span> ${esc(turn.next.title)}</h2>
          <p class="step-lead">${esc(turn.next.lead)}:</p>
          <div class="turn-options">${options}</div>
          <ul class="aid-points outro-points">${pointButton(turn.next.outro)}</ul>
        </section>
      </div>`;
  }

  // Dialog for one turn point, like every consultation: the topic, the
  // official summary's wording and the full rulebook text folded (our short
  // answer is the button that opened it).
  const pointEyebrow = (id) => {
    const where = points.get(id)?.where;
    return where ? `TURNO · ${esc(where.toUpperCase())}` : "TURNO";
  };
  function pointDetail(id) {
    const { point } = points.get(id) ?? {};
    if (!point) return "";
    const rule = byId(point.rule);
    return sheet({
      title: esc(point.label || rule?.name || point.summary),
      body: `${parts.official(point.text)}${rule ? parts.rulebook(rule) : ""}`,
    });
  }

  return { turnView, pointDetail, pointEyebrow };
}
