// The two factions with their banner (extracted from the rulebook) and the
// neutral races, which have no banner in the game.
export const FACTIONS = [
  { name: "Alianza", key: "alianza", banner: "assets/icons/alianza.webp" },
  { name: "Horda", key: "horda", banner: "assets/icons/horda.webp" },
  { name: "Neutral", key: "neutral", banner: "" },
];

/** A faction by its name as the data writes it ("Alianza"). */
export const factionOf = (name) =>
  FACTIONS.find((faction) => faction.name === name);
