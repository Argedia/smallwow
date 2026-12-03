// Players' names in forms: a list in turn order, reordered by dragging its
// handle (SortableJS, loaded the first time a list is shown).
import { cleanName } from "./model/table.js";

/** Shown rows stay first and are renumbered: list order is turn order. */
function renumber(list) {
  const rows = [...list.children];
  for (const row of [
    ...rows.filter((row) => !row.hidden),
    ...rows.filter((row) => row.hidden),
  ])
    list.append(row);
  [...list.children].forEach((row, seat) => {
    row.querySelector(".name-seat").textContent = seat + 1;
    const input = row.querySelector(".name-input");
    input.placeholder = `Jugador ${seat + 1}`;
    input.setAttribute("aria-label", `Jugador ${seat + 1}`);
  });
}

/** Make the name lists under `root` reorderable by dragging. */
export async function sortableNames(root) {
  const lists = root.querySelectorAll(".name-list:not([data-sortable])");
  if (!lists.length) return;
  try {
    await import("../../vendor/sortable.min.js"); // sets self.Sortable
  } catch {
    return; // names can still be typed, just not reordered
  }
  for (const list of lists) {
    list.dataset.sortable = "";
    self.Sortable.create(list, {
      handle: ".drag-handle",
      draggable: ".name-row",
      animation: 150,
      ghostClass: "name-row-ghost",
      chosenClass: "name-row-chosen",
      onEnd: () => renumber(list),
    });
  }
}

/**
 * The names typed for `players` seats, in list order (the turn order after
 * any reordering). No names at all: anonymous seats (null). Some names: the
 * rest get a default.
 */
export function typedNames(form, players) {
  const typed = [...form.querySelectorAll(".name-input")]
    .slice(0, players)
    .map((input) => cleanName(input.value));
  return typed.some(Boolean)
    ? typed.map((name, seat) => name || `Jugador ${seat + 1}`)
    : null;
}
