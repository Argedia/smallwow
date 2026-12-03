// Stable numbering of the pieces for shared links: a link stores a race, a
// power or a component as its position in these lists. Never reorder or
// remove entries; new pieces go at the end. A unit test checks that every
// entity in the data has a place here.

export const RACES = [
  "draenei",
  "gnomos",
  "enanos",
  "elfos-sangre",
  "etereos",
  "goblins",
  "humanos",
  "elfos-noche",
  "huargen",
  "renegados",
  "kobolds",
  "nagas",
  "orcos",
  "pandaren",
  "trols",
  "tauren",
];

export const POWERS = [
  "acuartelados",
  "arqueologos",
  "caminalodos",
  "campeones",
  "pantanos",
  "defensivos",
  "enfurecidos",
  "exploradores",
  "forestales",
  "granjeros",
  "herboristas",
  "herreros",
  "intimidadores",
  "maestros-batalla",
  "maestros-bestias",
  "magos-portal",
  "mineros",
  "montaraces",
  "navegantes",
  "pescadores",
];

// Artifacts and legendary places.
export const COMPONENTS = [
  "agonia-escarcha",
  "cenizas-alar",
  "corazon-azeroth",
  "egida-aggramar",
  "martillo-maldito",
  "angel-resurreccion",
  "campo-batalla",
  "capilla-luz",
  "karazhan",
  "portal-oscuro",
  "pozo-eternidad",
  "roca-encuentro",
];
