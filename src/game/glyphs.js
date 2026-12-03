// Inline symbols for short summaries: the game's own icons next to the terms
// they stand for ("Región de entrada" gets the anchor, "Cavernas" the cave...).
// Original rule texts are never decorated; they stay verbatim.

const icon = (src, alt = "", className = "glyph") =>
  `<img class="${className}" src="${src}" alt="${alt}" width="18" height="18" decoding="async">`;

// Each rule: a regex source (non-capturing groups only), the icon, and whether
// the icon replaces the matched words or goes in front of them.
const RULES = [
  // "Región de entrada (ancla)": the icon already says "ancla", so drop the parenthesis.
  // Listed first so it wins over the bare "ancla" rule below.
  {
    pattern: String.raw`Regi(?:ón|ones) de entrada(?: \(ancla\))?|\bentradas?\b`,
    src: "assets/icons/entrada.webp",
    strip: " (ancla)",
  },
  {
    pattern: String.raw`\bancla\b`,
    src: "assets/icons/entrada.webp",
    alt: "ancla",
    replace: true,
  },
  {
    pattern: String.raw`Regi(?:ón|ones) Mágicas?`,
    src: "assets/icons/magia.webp",
  },
  { pattern: String.raw`\b[Cc]avernas?\b`, src: "assets/icons/cavernas.webp" },
  { pattern: String.raw`dado de Refuerzos`, src: "assets/icons/dado.webp" },
  {
    pattern: String.raw`\b[Aa]rtefactos?\b`,
    src: "assets/icons/artefacto.webp",
  },
  {
    pattern: String.raw`\b[Ll]ugar(?:es)?(?: legendarios?)?\b`,
    src: "assets/icons/lugar.webp",
  },
  // Special tokens of some races and powers (capitalized, as in the rules).
  {
    pattern: String.raw`Objetivos? militar(?:es)?`,
    src: "assets/tokens/objetivo-militar.webp",
  },
  {
    pattern: String.raw`Muros? de fuegos fatuos`,
    src: "assets/tokens/muro-fuegos-fatuos.webp",
  },
  {
    pattern: String.raw`\bTorres?(?: de vigilancia)?\b`,
    src: "assets/tokens/torre-vigilancia.webp",
  },
  {
    pattern: String.raw`\bFuertes?\b`,
    src: "assets/tokens/fuerte.webp",
  },
  {
    pattern: String.raw`\bArmonía`,
    src: "assets/tokens/armonia.webp",
  },
  {
    pattern: String.raw`\bCampeón\b`,
    src: "assets/tokens/campeon.webp",
  },
  {
    pattern: String.raw`\bBestias?\b`,
    src: "assets/tokens/bestia.webp",
  },
  {
    pattern: String.raw`\bBombas?\b`,
    src: "assets/tokens/bomba.webp",
  },
  {
    pattern: String.raw`\bAlianza\b`,
    src: "assets/icons/alianza.webp",
    className: "glyph banner",
  },
  {
    pattern: String.raw`\bHorda\b`,
    src: "assets/icons/horda.webp",
    className: "glyph banner",
  },
  {
    pattern: String.raw`Tierras? de labranza`,
    src: "assets/terrain/labranza.webp",
    className: "glyph terrain",
  },
  {
    pattern: String.raw`\bBosques?\b`,
    src: "assets/terrain/bosques.webp",
    className: "glyph terrain",
  },
  {
    pattern: String.raw`\bColinas?\b`,
    src: "assets/terrain/colinas.webp",
    className: "glyph terrain",
  },
  {
    pattern: String.raw`\bPantanos?\b`,
    src: "assets/terrain/pantanos.webp",
    className: "glyph terrain",
  },
  {
    pattern: String.raw`\bMontañas?`,
    src: "assets/terrain/montanas.webp",
    className: "glyph terrain",
  },
  {
    pattern: String.raw`\bMares y Lagos\b|\bMar(?:es)?\b(?: o (?:de )?Lagos?\b)?|\bLagos?\b`,
    src: "assets/terrain/mares.webp",
    className: "glyph terrain",
  },
];
const combined = new RegExp(
  RULES.map((rule) => `(${rule.pattern})`).join("|"),
  "g",
);

export function createGlyphs(esc) {
  // Escape first, then decorate in a single pass so inserted markup is never re-matched.
  return function glyphs(text) {
    return esc(text).replace(combined, (match, ...groups) => {
      const rule = RULES[groups.findIndex((group) => group !== undefined)];
      const image = icon(
        rule.src,
        rule.replace ? rule.alt : "",
        rule.className,
      );
      return rule.replace
        ? image
        : `<span class="glyph-term">${image}${rule.strip ? match.replace(rule.strip, "") : match}</span>`;
    });
  };
}
