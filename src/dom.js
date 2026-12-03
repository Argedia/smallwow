// Small changes made in place, without redrawing (so fields being typed in
// keep their text).

/** Mark `chosen` as the pressed button of its group. */
export function pressOne(buttons, chosen) {
  for (const button of buttons)
    button.setAttribute("aria-pressed", String(button === chosen));
}

/** Show the first `count` rows and hide the rest (one name row per player). */
export function showFirst(rows, count) {
  rows.forEach((row, index) => (row.hidden = index >= count));
}
