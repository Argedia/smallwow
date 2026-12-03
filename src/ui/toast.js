// Short messages at the bottom of the screen; with "Deshacer" when the
// change they report can be undone right there.
import { esc } from "../lib/html.js";

let timer;

export function notify(message, undoable = false) {
  const toast = document.querySelector("#toast");
  clearTimeout(timer);
  toast.innerHTML = `<span>${esc(message)}</span>${undoable ? '<button class="toast-undo" data-action="undo">Deshacer</button>' : ""}`;
  toast.classList.toggle("actionable", undoable);
  toast.classList.add("visible");
  timer = setTimeout(
    () => toast.classList.remove("visible", "actionable"),
    undoable ? 6000 : 3500,
  );
}
