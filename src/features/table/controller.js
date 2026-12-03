// What the Mesa's buttons and forms do: new game and settings, the market
// (fill, take, who takes it), pairs in play, artifacts and places, and the
// history. Views are in views.js, sheets.js and forms.js; the table and its
// saving in store.js.
import * as Table from "./model/table.js";
import { pressOne, showFirst } from "../../lib/dom.js";
import {
  openDialog,
  closeDialog,
  pushDialog,
  onDialogClose,
  dialogElement,
  dialogScroller,
} from "../../ui/dialog.js";
import { sortableNames, typedNames } from "./names.js";
import { settingsSheet } from "./forms.js";

export function createMesaController({
  app,
  store,
  sheets,
  picker,
  byId,
  esc,
}) {
  const { commit, current } = store;
  // The new-game form repeats the last game's choices.
  let setupDefaults = store.table.setup ?? {};
  // Market row waiting for the player to say who takes it.
  let pending = null;
  onDialogClose(() => (pending = null));

  /**
   * Fill an empty market row: race first, then power. Pieces on the table
   * are left out. `refill`: right after a pair went into play, with "Más
   * tarde".
   */
  function pickForMarket(index, refill = false) {
    const state = current();
    const common = {
      eyebrow: sheets.pairEyebrow(state, "market", index),
      exclude: Table.usedIds(state),
      seen: new Set(state.seen),
      skip: refill,
    };
    picker.openSelector({
      ...common,
      kinds: ["race"],
      title: refill ? "Reponer el mercado" : "Elegir raza",
      placeholder: "Orcos, Enanos…",
      onSelect: (raceId) => {
        pushDialog(); // "Volver" returns to the races
        picker.openSelector({
          ...common,
          kinds: ["power"],
          title: `Poder para ${esc(byId(raceId).name)}`,
          placeholder: "Forestales, Herreros…",
          onSelect: (powerId) => {
            closeDialog();
            commit(Table.fill(store.table, index, { raceId, powerId }));
          },
        });
      },
    });
  }

  /**
   * Take a market row. The rules usually say who takes it (first round, or
   * the only player who went into Decline last turn); otherwise ask: the
   * player, with names, or the race it replaces. Then, with the physical
   * market, offer to refill it.
   */
  function takeRow(index) {
    const state = current();
    const who = Table.recipients(state);
    if (who.seat === undefined) {
      openDialog(
        sheets.recipientChoice(state, state.market[index], who),
        "detail-drawer",
        "MESA",
      );
      pending = { index }; // after openDialog: its close handler clears pending
      return;
    }
    giveTo(index, who.seat);
  }
  function giveTo(index, seat) {
    const next = Table.take(store.table, index, seat);
    pending = null;
    closeDialog();
    commit(next);
    // Generated market: the piles refilled it (the new row is marked).
    if (current().setup.mode === "generado") return;
    const empty = current().market.indexOf(null);
    if (empty >= 0) pickForMarket(empty, true);
  }

  // "Historial": every change; after an undo it is redrawn in place.
  function showHistory(element) {
    const scroll = element ? 0 : dialogScroller().scrollTop;
    openDialog(
      sheets.historyView(
        current(),
        Table.timeline(store.table),
        store.restorable?.count ?? 0,
      ),
      "detail-drawer",
      "MESA",
    );
    dialogScroller().scrollTop = scroll;
  }

  /** Close the "⋯" tools menu, if open. */
  function closeToolMenu() {
    const menu = app.querySelector(".tool-menu");
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    app.querySelector(".mesa-menu")?.setAttribute("aria-expanded", "false");
  }

  const actions = {
    // Phones: "⋯" drops down the Mesa tools in place.
    "mesa-menu": (element) => {
      const menu = app.querySelector(".tool-menu");
      const open = menu.hidden;
      menu.hidden = !open;
      element.setAttribute("aria-expanded", String(open));
      if (open) menu.querySelector(".tool-item:not(:disabled)")?.focus();
    },

    // ---- New game and settings
    setup: () => {
      openDialog(settingsSheet(current()), "detail-drawer", "MESA");
      sortableNames(dialogElement);
    },
    // New-game form: the number of players shows that many name fields.
    "setup-players": (element) => {
      const form = element.closest("form");
      const players = Number(element.dataset.players);
      form.elements.players.value = players;
      pressOne(form.querySelectorAll(".player-choice"), element);
      showFirst(form.querySelectorAll(".name-row"), players);
      form.querySelector(".setup-names").hidden = false;
      form.querySelector('[type="submit"]').disabled = false;
    },
    "setup-mode": (element) => {
      const form = element.closest("form");
      form.elements.mode.value = element.dataset.mode;
      pressOne(form.querySelectorAll(".mode-choice"), element);
      form.querySelector(".mode-hint").textContent = element.dataset.hint;
    },
    // Settings: empty every name field; saving then leaves anonymous seats.
    "clear-names": (element) => {
      const inputs = element.closest("form").querySelectorAll(".name-input");
      for (const input of inputs) input.value = "";
      inputs[0]?.focus();
    },
    // Only before the first pair (see Table.setPlayers). The sheet stays
    // open, updated in place, so names being typed are kept.
    players: (element) => {
      const players = Number(element.dataset.players);
      commit(Table.setPlayers(store.table, players));
      const settings = element.closest("dialog");
      pressOne(settings.querySelectorAll('[data-action="players"]'), element);
      showFirst(settings.querySelectorAll(".name-row"), players);
    },
    "clear-table": () => {
      closeDialog();
      setupDefaults = store.table.setup ?? setupDefaults;
      commit(Table.emptyTable(), "Nueva partida: elige jugadores y mercado");
    },

    // ---- Market and pairs
    "fill-market": (element) => pickForMarket(Number(element.dataset.index)),
    pair: (element) => {
      const state = current();
      const { from } = element.dataset;
      const index = Number(element.dataset.index);
      const seat = Number(element.dataset.seat);
      const declined = element.dataset.declined === "true";
      const found = state.seats[seat];
      const pair =
        from === "market"
          ? state.market[index]
          : found && (declined ? found.declined : found.active);
      if (!pair) return;
      const shown = from === "market" ? pair : { ...pair, seat, declined };
      openDialog(
        sheets.pairDetail(state, shown, from, index),
        "detail-drawer",
        sheets.pairEyebrow(state, from, index, shown),
      );
    },
    take: (element) => takeRow(Number(element.dataset.index)),
    "take-seat": (element) =>
      pending && giveTo(pending.index, Number(element.dataset.seat)),
    unmarket: (element) => {
      closeDialog();
      commit(Table.unmarket(store.table, Number(element.dataset.index)));
    },
    decline: (element) => {
      closeDialog();
      commit(Table.decline(store.table, Number(element.dataset.seat)));
    },
    retire: (element) => {
      closeDialog();
      commit(
        Table.retire(
          store.table,
          Number(element.dataset.seat),
          element.dataset.declined === "true",
        ),
      );
    },

    // ---- Artifacts and places
    "add-component": () =>
      picker.openSelector({
        kinds: ["artifact", "place"],
        title: "Artefacto o lugar revelado",
        eyebrow: "MESA",
        placeholder: "Portal, Égida…",
        exclude: new Set(current().components),
        onSelect: (id) => {
          closeDialog();
          commit(Table.reveal(store.table, id));
        },
      }),
    conceal: (element) =>
      commit(Table.conceal(store.table, element.dataset.id)),

    // ---- History: undo back to any change; "Recuperar" until the next one.
    history: showHistory,
    "undo-to": (element) => {
      const before = store.table;
      const keep = Number(element.dataset.keep);
      commit(Table.undoTo(before, keep));
      store.restorable = { table: before, count: before.history.length - keep };
      showHistory();
    },
    restore: () => {
      if (!store.restorable) return;
      commit(store.restorable.table);
      showHistory();
    },
  };

  /** The new game and the players' names. Returns false for other forms. */
  function submit(form) {
    if (form.dataset.form === "setup") {
      const players = Number(form.elements.players.value);
      commit(
        Table.newTable({
          players,
          mode: form.elements.mode.value,
          names: typedNames(form, players),
        }),
      );
      return true;
    }
    if (form.dataset.form === "names") {
      const next = Table.setNames(
        store.table,
        typedNames(form, store.table.setup.players),
      );
      closeDialog();
      commit(next, next.setup.names ? "Nombres guardados" : "Puestos anónimos");
      return true;
    }
    return false;
  }

  return {
    actions,
    submit,
    closeToolMenu,
    get setupDefaults() {
      return setupDefaults;
    },
  };
}
