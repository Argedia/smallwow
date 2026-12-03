// Pieces shared by every rules consultation (races, powers, artifacts, places,
// rules, turn points and pairs), so all dialogs read the same way. Three
// levels of detail: our short answer on the card or row that opens a dialog;
// in the dialog, the official summary's wording (the aid sheet in the box);
// and, folded underneath, the full rulebook text.

const AID_TITLE = "La hoja de ayuda que viene en la caja del juego (PDF)";

export function createDetailParts({ esc, glyphs, byId, aid }) {
  const aidPage = aid.turn.pdfPage;
  // Some aid texts were cut mid-sentence in the PDF; start them in capitals.
  const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1);

  /**
   * Long texts as short paragraphs, easier to read: a new paragraph at each
   * "◆" point of the rulebook, and every two or three sentences (~260
   * characters) otherwise. The PDF text has no paragraph breaks of its own.
   */
  function paragraphs(text, className) {
    return text
      .split(/\s*◆\s*/)
      .filter(Boolean)
      .flatMap((block, index) => {
        const sentences = block.split(/(?<=[.!?])\s+(?=[¡¿A-ZÁÉÍÓÚÑ])/);
        const groups = [];
        for (const piece of sentences) {
          const last = groups.at(-1);
          if (last !== undefined && (last + " " + piece).length <= 260)
            groups[groups.length - 1] = `${last} ${piece}`;
          else groups.push(piece);
        }
        // Points after a "◆" keep a marker, like the printed rulebook.
        return groups.map((group, n) => ({
          text: group,
          point: index > 0 && n === 0,
        }));
      })
      .map(
        ({ text: part, point }) =>
          `<p class="${className}${point ? " rule-point" : ""}">${esc(part)}</p>`,
      )
      .join("");
  }

  /** The official summary's wording: the main text of a consultation. */
  const official = (text, page = aidPage) => `<section class="official">
      ${paragraphs(sentence(text), "official-text")}
      <a class="source-link" href="sb_helper_es.pdf#page=${page}" target="_blank" rel="noopener" title="${AID_TITLE}">Resumen oficial · p. ${page} ↗</a>
    </section>`;

  /**
   * The full rulebook text, folded under the official summary; open when
   * there is no official summary for it (general rules).
   */
  const rulebook = (
    entity,
    { open = false } = {},
  ) => `<details class="rule-fold"${open ? " open" : ""}>
      <summary>Reglamento completo <span class="muted">· p. ${esc(entity.printedPage)}</span></summary>
      ${paragraphs(entity.text, "original-rule")}
      <a class="source-link" href="sb_rules_es.pdf#page=${entity.sourcePage}" target="_blank" rel="noopener" title="El reglamento completo del juego (PDF)">Abrir en el PDF · p. ${esc(entity.printedPage)} ↗</a>
    </details>`;

  /** What still works in Decline; nothing at all when there is no effect. */
  const declineLine = (text) =>
    text
      ? `<p class="decline-line"><b>En Declive:</b> ${glyphs(text)}</p>`
      : "";

  const related = (ids) =>
    ids.length
      ? `<div class="related"><h3>Reglas relacionadas</h3>${ids
          .map(
            (id) =>
              `<button class="text-button" data-action="detail" data-id="${id}">${esc(byId(id).name)} →</button>`,
          )
          .join("")}</div>`
      : "";

  return { official, rulebook, declineLine, related };
}
