// The table is a setup (players, names, market mode) plus its history: the
// list of changes recorded so far. Everything shown (market, each player's
// active race and race in Decline, revealed artifacts and places) is derived
// by replaying that history, so a shared link carries the whole game and
// another device rebuilds it exactly, or adds only the changes it lacks.
// Tables are plain data; every function returns a new table.
//
// Links are in table-link.js; tables saved by earlier versions are read in
// table-legacy.js.

import { RACES, POWERS, COMPONENTS } from "./catalog.js";

export const TABLE_KEY = "smallwow.table.v1"; // storage key; data is version 3
export const VERSION = 3;
// Five combinations in the column plus the one on top of the piles.
export const MARKET_SIZE = 6;
export const PLAYERS = [2, 3, 4, 5];
export const MODES = ["fisico", "generado"];
export const NAME_LENGTH = 16;

// ---- Setup -------------------------------------------------------------

const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const randomUint = () => crypto.getRandomValues(new Uint32Array(1))[0];
/** A short table id, easy to read aloud ("M7K2"). */
export function newId() {
  return Array.from({ length: 4 }, () => ID_ALPHABET[randomUint() % 32]).join(
    "",
  );
}

/** Names travel in links separated by commas: no commas, single spaces. */
export const cleanName = (name) =>
  String(name ?? "")
    .replace(/[,\s]+/g, " ")
    .trim()
    .slice(0, NAME_LENGTH);

export function checkSetup(setup) {
  const fail = (reason) => {
    throw new Error(`Configuración de mesa inválida: ${reason}.`);
  };
  if (!setup || typeof setup !== "object") fail("vacía");
  if (!/^[0-9A-Z]{4}$/.test(setup.id ?? "")) fail("ID de mesa");
  if (!PLAYERS.includes(setup.players)) fail("número de jugadores");
  if (!MODES.includes(setup.mode)) fail("modo de mercado");
  let names = null;
  if (setup.names != null) {
    if (!Array.isArray(setup.names) || setup.names.length !== setup.players)
      fail("nombres");
    names = setup.names.map(cleanName);
    if (names.some((name) => !name)) fail("nombres");
  }
  let seed = null;
  if (setup.mode === "generado") {
    seed = setup.seed;
    if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32) fail("semilla");
  }
  return {
    id: setup.id,
    players: setup.players,
    mode: setup.mode,
    names,
    seed,
  };
}

export const emptyTable = () => ({
  version: VERSION,
  setup: null,
  history: [],
});

export function newTable({
  players,
  mode = "fisico",
  names = null,
  seed = randomUint(),
  id = newId(),
}) {
  const setup = checkSetup({ id, players, mode, names, seed });
  return { version: VERSION, setup, history: [] };
}

// ---- Generated market: seeded shuffle (part of link version 3) ---------

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---- Changes -----------------------------------------------------------

// Each kind of change and its fields, in the order they are written in a
// link. Field codecs check a value and give the bits it takes in a link
// (table-link.js).
export const FIELDS = {
  take: ["slot", "seat"],
  fill: ["slot", "raceId", "powerId"],
  decline: ["seat"],
  retire: ["seat", "declined"],
  unmarket: ["slot"],
  reveal: ["id"],
  conceal: ["id"],
};
export const TYPES = Object.keys(FIELDS);
const number = (max) => ({
  width: Math.ceil(Math.log2(max)),
  check: (value) => Number.isInteger(value) && value >= 0 && value < max,
  encode: (value) => value,
  decode: (value) => value,
});
const piece = (list, width) => ({
  width,
  check: (value) => list.includes(value),
  encode: (value) => list.indexOf(value),
  decode: (value) => list[value],
});
export const CODECS = {
  slot: number(MARKET_SIZE),
  seat: number(Math.max(...PLAYERS)),
  declined: {
    width: 1,
    check: (value) => typeof value === "boolean",
    encode: (value) => (value ? 1 : 0),
    decode: (value) => value === 1,
  },
  raceId: piece(RACES, 5),
  powerId: piece(POWERS, 5),
  id: piece(COMPONENTS, 4),
};

/** A clean copy of a change, or an error if it is malformed. */
export function checkAction(action) {
  const fields = FIELDS[action?.type];
  if (!fields) throw new Error("Cambio desconocido.");
  const clean = { type: action.type };
  for (const field of fields) {
    if (!CODECS[field].check(action[field]))
      throw new Error(`Cambio inválido (${field}).`);
    clean[field] = action[field];
  }
  return clean;
}
export const actionKey = (action) =>
  [action.type, ...FIELDS[action.type].map((field) => action[field])].join(":");

// ---- Replay ------------------------------------------------------------

const isGenerated = (state) => state.setup.mode === "generado";

function start(setup) {
  const state = {
    setup,
    market: Array(MARKET_SIZE).fill(null),
    // One seat per player, in turn order: its active race and race in Decline.
    seats: Array.from({ length: setup.players }, () => ({
      active: null,
      declined: null,
    })),
    components: [],
    seen: [], // physical market: races and powers that came out this game
    races: [], // generated market: the piles, top first
    powers: [],
    fresh: null, // generated market: row refilled by the last change
    steps: 0,
  };
  if (isGenerated(state)) {
    const random = mulberry32(setup.seed);
    state.races = shuffle(RACES, random);
    state.powers = shuffle(POWERS, random);
    refill(state);
  }
  return state;
}

/** Generated market: empty slots take the next race and power of the piles. */
function refill(state) {
  if (!isGenerated(state)) return;
  for (let slot = 0; slot < MARKET_SIZE; slot++)
    if (!state.market[slot] && state.races.length && state.powers.length)
      state.market[slot] = {
        raceId: state.races.shift(),
        powerId: state.powers.shift(),
      };
}

function onTable(state) {
  return new Set(
    [...state.market, ...state.seats.flatMap((s) => [s.active, s.declined])]
      .filter(Boolean)
      .flatMap((pair) => [pair.raceId, pair.powerId]),
  );
}

// A race that leaves the map goes back to the bottom of the race pile. Its
// power was discarded when it went into Decline and does not come back.
function discard(state, pair) {
  if (isGenerated(state)) state.races.push(pair.raceId);
}

function seatAt(state, seat) {
  const found = state.seats[seat];
  if (!found) throw new Error("Ese jugador no está en la mesa.");
  return found;
}

function declineSeat(state, seat) {
  const found = seatAt(state, seat);
  if (!found.active) throw new Error("Ese jugador no tiene raza activa.");
  if (found.declined) discard(state, found.declined);
  found.declined = found.active;
  found.active = null;
}

// The rows below a taken or removed one move up; the last one is left empty.
function shiftMarket(state, slot) {
  state.market.splice(slot, 1);
  state.market.push(null);
}

const STEPS = {
  // A player takes a market pair. If they still had an active race, it goes
  // into Decline now and their earlier race in Decline leaves the map.
  take(state, { slot, seat }) {
    const pair = state.market[slot];
    if (!pair) throw new Error("Esa casilla del mercado está vacía.");
    const found = seatAt(state, seat);
    if (found.active) declineSeat(state, seat);
    shiftMarket(state, slot);
    found.active = pair;
  },
  fill(state, { slot, raceId, powerId }) {
    if (isGenerated(state))
      throw new Error("En el mercado generado, la app repone las casillas.");
    if (state.market[slot])
      throw new Error("Esa casilla del mercado ya tiene pareja.");
    const used = onTable(state);
    if (used.has(raceId) || used.has(powerId))
      throw new Error("Esa raza o poder ya está en la mesa.");
    state.market[slot] = { raceId, powerId };
    for (const id of [raceId, powerId])
      if (!state.seen.includes(id)) state.seen.push(id);
  },
  decline(state, { seat }) {
    declineSeat(state, seat);
  },
  retire(state, { seat, declined }) {
    const found = seatAt(state, seat);
    const key = declined ? "declined" : "active";
    if (!found[key]) throw new Error("Esa raza ya no está en la mesa.");
    discard(state, found[key]);
    found[key] = null;
  },
  // A pair added by mistake: its race and power count as not seen again.
  unmarket(state, { slot }) {
    if (isGenerated(state))
      throw new Error("El mercado generado no se puede editar.");
    const pair = state.market[slot];
    if (!pair) throw new Error("Esa casilla del mercado está vacía.");
    shiftMarket(state, slot);
    state.seen = state.seen.filter(
      (id) => id !== pair.raceId && id !== pair.powerId,
    );
  },
  // One artifact or place per board, one board per player.
  reveal(state, { id }) {
    if (state.components.includes(id)) throw new Error("Ya está en la mesa.");
    if (state.components.length >= state.setup.players)
      throw new Error("Ya están todos revelados: hay uno por tablero.");
    state.components.push(id);
  },
  conceal(state, { id }) {
    if (!state.components.includes(id))
      throw new Error("Eso ya no está en la mesa.");
    state.components = state.components.filter((item) => item !== id);
  },
};

const derived = new WeakMap();
/**
 * The table as it stands after its history; null before the setup. The
 * result is cached per table object: treat it as read-only.
 */
export function derive(table) {
  if (!table.setup) return null;
  if (derived.has(table)) return derived.get(table);
  const state = replay(table);
  derived.set(table, state);
  return state;
}

/**
 * Replay the history; `watch(action, before, state)` sees each change with
 * the market and seats as they were just before it.
 */
function replay(table, watch) {
  const state = start(table.setup);
  table.history.forEach((action, index) => {
    const before = watch && {
      market: [...state.market],
      seats: state.seats.map((seat) => ({ ...seat })),
    };
    // Generated market: the row the piles refilled after the last change.
    state.fresh = null;
    try {
      STEPS[action.type](state, action);
      const empty = state.market.indexOf(null);
      refill(state);
      if (action.type === "take" && empty >= 0 && state.market[empty])
        state.fresh = empty;
    } catch (error) {
      throw new Error(`Cambio ${index + 1}: ${error.message}`);
    }
    watch?.(action, before, state);
  });
  state.steps = table.history.length;
  state.started = hasStarted(table);
  return state;
}

/**
 * The history as the table saw it: each change with what it involved
 * (the pair taken, the race that went into Decline, the one that left the
 * map, the pair the piles added...), for the history view.
 */
export function timeline(table) {
  if (!table.setup) return [];
  const entries = [];
  replay(table, (action, before, state) => {
    const entry = { ...action };
    const seat = before.seats[action.seat];
    if (action.type === "take") {
      entry.pair = before.market[action.slot];
      entry.replaced = seat.active;
      entry.discarded = seat.active ? seat.declined : null;
      entry.added = state.fresh === null ? null : state.market[state.fresh];
    } else if (action.type === "fill")
      entry.pair = { raceId: action.raceId, powerId: action.powerId };
    else if (action.type === "decline") {
      entry.pair = seat.active;
      entry.discarded = seat.declined;
    } else if (action.type === "retire")
      entry.pair = action.declined ? seat.declined : seat.active;
    else if (action.type === "unmarket")
      entry.pair = before.market[action.slot];
    entries.push(entry);
  });
  return entries;
}

/**
 * The table with only its first `keep` changes: a change is undone with all
 * the ones after it, since those may depend on it.
 */
export function undoTo(table, keep) {
  if (!Number.isInteger(keep) || keep < 0 || keep >= table.history.length)
    throw new Error("No hay cambios que deshacer.");
  return { ...table, history: table.history.slice(0, keep) };
}
export const undoLast = (table) => undoTo(table, table.history.length - 1);

/** Add one change to the history; throws if the rules do not allow it. */
export function record(table, action) {
  if (!table.setup) throw new Error("Configura primero la partida.");
  const next = { ...table, history: [...table.history, checkAction(action)] };
  try {
    derive(next);
  } catch (error) {
    // The message without the "Cambio N:" prefix: it is the one just made.
    throw new Error(error.message.replace(/^Cambio \d+: /, ""));
  }
  return next;
}

export const take = (table, slot, seat) =>
  record(table, { type: "take", slot, seat });
export const fill = (table, slot, { raceId, powerId }) =>
  record(table, { type: "fill", slot, raceId, powerId });
export const decline = (table, seat) =>
  record(table, { type: "decline", seat });
export const retire = (table, seat, declined) =>
  record(table, { type: "retire", seat, declined });
export const unmarket = (table, slot) =>
  record(table, { type: "unmarket", slot });
export const reveal = (table, id) => record(table, { type: "reveal", id });
export const conceal = (table, id) => record(table, { type: "conceal", id });

/** Change the setup and check that the history still fits it. */
function withSetup(table, changes, problem) {
  const next = { ...table, setup: checkSetup({ ...table.setup, ...changes }) };
  try {
    derive(next);
  } catch {
    throw new Error(problem);
  }
  return next;
}
export function setPlayers(table, players) {
  if (!PLAYERS.includes(players)) throw new Error("Elige de 2 a 5 jugadores.");
  if (hasStarted(table))
    throw new Error(
      "El número de jugadores se fija al elegir la primera pareja.",
    );
  const names = table.setup.names
    ? Array.from(
        { length: players },
        (_, seat) => table.setup.names[seat] ?? `Jugador ${seat + 1}`,
      )
    : null;
  return withSetup(
    table,
    { players, names },
    `No caben en ${players} jugadores: retira antes las razas, artefactos o lugares que sobran.`,
  );
}
export const setNames = (table, names) =>
  withSetup(
    table,
    { names: names?.map(cleanName) ?? null },
    "Nombres inválidos.",
  );

// ---- Reading the derived state ----------------------------------------

export const capacity = (state) => state.setup.players * 2;
/**
 * The game has started once a pair was taken. The number of players is
 * fixed from then on: it set up the boards (the map) and the artifacts and
 * places, one per board.
 */
export const hasStarted = (table) =>
  table.history.some((action) => action.type === "take");
export const allRevealed = (state) =>
  state.components.length >= state.setup.players;
export const usedIds = (state) => onTable(state);
export const seatName = (state, seat) =>
  state.setup.names?.[seat] ?? `Puesto ${seat + 1}`;

/** Every pair on the map, actives first, each with its seat. */
export function playing(state) {
  const all = (declined) =>
    state.seats.flatMap((found, seat) => {
      const pair = declined ? found.declined : found.active;
      return pair ? [{ ...pair, seat, declined }] : [];
    });
  return [...all(false), ...all(true)];
}

/**
 * Who receives the next pair taken from the market.
 * - `seat`: the rules decide. In the first round, the next player without a
 *   race (seats follow turn order); later, the only player who went into
 *   Decline on an earlier turn and has no active race.
 * - `seats` + `replace: false`: several players have no active race.
 * - `seats` + `replace: true`: everybody has an active race; the one taking
 *   the pair puts theirs into Decline now.
 */
export function recipients(state) {
  const seats = state.seats.map((found, seat) => ({ ...found, seat }));
  const empty = seats.filter((found) => !found.active && !found.declined);
  if (empty.length) return { seat: empty[0].seat, first: true };
  const free = seats.filter((found) => !found.active);
  if (free.length === 1) return { seat: free[0].seat };
  if (free.length)
    return { seats: free.map((found) => found.seat), replace: false };
  return { seats: seats.map((found) => found.seat), replace: true };
}

/**
 * A current-version table read from storage, checked. Throws if broken.
 * (Earlier versions: see table-legacy.js.)
 */
export function checkTable(value) {
  if (!Array.isArray(value?.history))
    throw new Error("Mesa guardada inválida.");
  const table = {
    version: VERSION,
    setup: value.setup ? checkSetup(value.setup) : null,
    history: value.history.map(checkAction),
  };
  derive(table);
  return table;
}
