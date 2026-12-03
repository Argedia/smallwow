// Rules consultations in the dialog: a race, power, artifact, place or rule,
// and a point of the turn summary.
import { sheet } from "../../lib/html.js";
import { openDialog } from "../../ui/dialog.js";

const LABELS = {
  race: "Raza",
  power: "Poder especial",
  rule: "Regla",
  artifact: "Artefacto",
  place: "Lugar legendario",
};

export function createConsultation({
  aid,
  content,
  esc,
  byId,
  views,
  parts,
  aidViews,
}) {
  const rules = content.filter((entity) => entity.kind === "rule");

  // Same structure as every consultation: what it is (eyebrow), title,
  // chips, the official summary's wording, Decline, the full rulebook folded
  // and related rules. Our short answer was on the card that opened it.
  function showDetail(id) {
    const entity = byId(id);
    if (!entity) return;
    const related =
      entity.related ||
      rules.filter((rule) => rule.related?.includes(id)).map((rule) => rule.id);
    // Races and powers are on page 2 of the aid sheet; the rest on page 1.
    const aidPage = ["race", "power"].includes(entity.kind)
      ? 2
      : aid.turn.pdfPage;
    openDialog(
      sheet({
        heading: `<div class="detail-heading">${entity.image ? `<img src="${entity.image}" alt="">` : ""}<h2>${esc(entity.name)}</h2></div>`,
        extra: ["race", "power"].includes(entity.kind)
          ? `<p class="detail-meta">${views.meta(entity)}</p>`
          : "",
        body: `${entity.aid ? parts.official(entity.aid, aidPage) : ""}${parts.declineLine(entity.decline)}${parts.rulebook(entity, { open: !entity.aid })}${parts.related(related)}`,
      }),
      "detail-drawer",
      LABELS[entity.kind].toUpperCase(),
    );
  }

  return {
    actions: {
      detail: (element) => showDetail(element.dataset.id),
      aid: (element) =>
        openDialog(
          aidViews.pointDetail(element.dataset.id),
          "detail-drawer",
          aidViews.pointEyebrow(element.dataset.id),
        ),
    },
  };
}
