// A race + power pair as the Mesa shows it: its name, its art and the row
// used by every Mesa list (market, "En juego", who takes or replaces).

export function createPairParts({ byId, esc }) {
  const pairName = (pair) =>
    `${esc(byId(pair.raceId).name)} + ${esc(byId(pair.powerId).name)}`;
  const total = (pair) => byId(pair.raceId).value + byId(pair.powerId).value;

  function thumbs(pair) {
    const race = byId(pair.raceId),
      power = byId(pair.powerId);
    return `<span class="pair-thumbs" aria-hidden="true">
      <img class="art-race" src="${race.image}" alt="" width="64" height="34" decoding="async">
      <img class="art-power" src="${power.image}" alt="" width="34" height="34" decoding="async">
    </span>`;
  }

  /** Race above, "+ power" under it; `race` replaces the race line, `extra` goes last. */
  const names = (pair, { race, extra = "" } = {}) =>
    `<span class="pair-names">${race ?? `<strong>${esc(byId(pair.raceId).name)}</strong>`}<span>+ ${esc(byId(pair.powerId).name)}</span>${extra}</span>`;

  /**
   * One row of a Mesa list: a button with the pair's art and names (or the
   * `empty` text when there is no pair) that runs `action` with `data`.
   * `trailing` goes inside the button at its far right (a flag, a player's
   * name); `before` and `after` go beside the button (cost, "Elegida").
   */
  function pairRow({
    pair,
    action,
    data = {},
    label = "",
    classes = "",
    race,
    extra,
    trailing = "",
    before = "",
    after = "",
    empty = "Sin raza",
  }) {
    const attributes = Object.entries(data)
      .map(([key, value]) => ` data-${key}="${value}"`)
      .join("");
    const content = pair
      ? `${thumbs(pair)}${names(pair, { race, extra })}`
      : `<span class="pair-names"><span>${empty}</span></span>`;
    return `<li class="mesa-row${classes ? ` ${classes}` : ""}">${before}<button class="pair-row" data-action="${action}"${attributes}${label ? ` aria-label="${label}"` : ""}>${content}${trailing}</button>${after}</li>`;
  }

  return { pairName, total, thumbs, names, pairRow };
}
