// The table on this device: its setup and history, read at start, saved on
// every change and kept in step with other tabs. Changes of the game go to
// its history (undone from "Historial"); changes of the whole table (new
// game, players, a shared link) can be undone from their message.
import * as Table from "./model/table.js";
import { restoreTable } from "./model/legacy.js";
import { notify } from "../../ui/toast.js";

/** `onChange` redraws the screen after every change. */
export function createStore(onChange) {
  let table = Table.emptyTable();
  let warning = "";
  try {
    const raw = localStorage.getItem(Table.TABLE_KEY);
    if (raw) table = restoreTable(JSON.parse(raw));
  } catch {
    // The unreadable copy stays in storage until the next change overwrites it.
    warning =
      "No se pudo recuperar la mesa guardada. Puedes empezar una nueva.";
  }
  const undoStack = []; // earlier whole tables, newest last
  // What "Recuperar" in the history brings back: the table before the last
  // undo there, and how many changes it had more. Any other change forgets it.
  let restorable = null;

  function save() {
    try {
      localStorage.setItem(Table.TABLE_KEY, JSON.stringify(table));
      warning = "";
    } catch {
      warning =
        "Este navegador no permite guardar la mesa. Se conservará mientras mantengas esta pestaña abierta.";
    }
  }

  /**
   * Apply a change and save it. With a `message`, the change replaces the
   * setup or the whole table: say so and offer to undo it right there.
   */
  function commit(next, message) {
    restorable = null;
    if (message) {
      undoStack.push(table);
      if (undoStack.length > 20) undoStack.shift();
    }
    table = next;
    save();
    onChange();
    if (message) notify(message, true);
  }

  function undo() {
    if (!undoStack.length) return;
    table = undoStack.pop();
    save();
    onChange();
    notify(
      "Cambio deshecho",
      undoStack.length > 0, // keep offering to undo the one before
    );
  }

  // Another tab changed the table.
  window.addEventListener("storage", (event) => {
    if (event.key !== Table.TABLE_KEY) return;
    restorable = null;
    try {
      table = event.newValue
        ? restoreTable(JSON.parse(event.newValue))
        : Table.emptyTable();
      onChange();
    } catch {
      notify("No se pudo leer la mesa de otra pestaña.");
    }
  });

  return {
    get table() {
      return table;
    },
    /** The table as its history leaves it (null before the setup). */
    current: () => Table.derive(table),
    get warning() {
      return warning;
    },
    get restorable() {
      return restorable;
    },
    set restorable(value) {
      restorable = value;
    },
    commit,
    actions: { undo },
  };
}
