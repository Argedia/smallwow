// Small HTML builders shared by every view: escaping, the layout of every
// sheet (dialog) and bars of tabs. Values passed in are HTML unless noted.

/** Text made safe to put inside HTML. */
export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );

/**
 * The layout of every sheet: a head that stays fixed while the rest scrolls
 * (the dialog keeps `.dialog-head` in place), then the content.
 * - `title`: the heading; `heading` replaces the whole `<h2>` when a sheet
 *   needs more around it (art beside the name).
 * - `intro`: a muted line under the title; `extra`: anything else that
 *   belongs to the head (chips, a fixed button).
 * - `body`: the content; `actions`: a row of buttons after it; `after`:
 *   anything below that row.
 */
export function sheet({
  title = "",
  heading = `<h2>${title}</h2>`,
  intro = "",
  extra = "",
  body = "",
  actions = "",
  after = "",
}) {
  return `<header class="dialog-head">${heading}${intro ? `<p class="muted">${intro}</p>` : ""}${extra}</header>${body}${actions ? `<div class="dialog-actions">${actions}</div>` : ""}${after}`;
}

/**
 * A bar of tabs: the selected one is pressed. Each tab may have an `icon`
 * before its label and a `count` after it; `extra` goes at the end of the
 * bar (the Mesa tools).
 */
export function tabBar({
  action,
  label,
  className,
  tabs,
  selected,
  extra = "",
}) {
  return `<div class="board-tabs ${className}" role="group" aria-label="${label}">${tabs
    .map(
      (tab) =>
        `<button class="board-tab" data-action="${action}" data-tab="${tab.id}" aria-pressed="${tab.id === selected}">${tab.icon ?? ""}<span>${tab.label}</span>${tab.count === undefined ? "" : `<span class="tab-count">${tab.count}</span>`}</button>`,
    )
    .join("")}${extra}</div>`;
}
