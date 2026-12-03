// The table is a setup (players, names, market mode) plus its history: the
// list of changes recorded so far. Everything shown (market, each player's
// active race and race in Decline, revealed artifacts and places) is derived
// by replaying that history, so a shared link carries the whole game and
// another device rebuilds it exactly, or adds only the changes it lacks.
// Tables are plain data; every function returns a new table.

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

function checkSetup(setup) {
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
// link. Field codecs give the bits each one takes.
const FIELDS = {
  take: ["slot", "seat"],
  fill: ["slot", "raceId", "powerId"],
  decline: ["seat"],
  retire: ["seat", "declined"],
  unmarket: ["slot"],
  reveal: ["id"],
  conceal: ["id"],
};
const TYPES = Object.keys(FIELDS);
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
const CODECS = {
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
function checkAction(action) {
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
const actionKey = (action) =>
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

// ---- Links -------------------------------------------------------------
// Version 3: the setup in readable parameters and the history packed in
// bits, then Base64URL without padding. History: 12 bits with the number of
// changes, then per change 3 bits for its kind and its fields
// (slot 3, seat 3, race 5, power 5, artifact or place 4, Decline 1).

const COUNT_BITS = 12;
const TYPE_BITS = 3;

function bitWriter() {
  const bytes = [];
  let length = 0;
  return {
    bytes,
    put(value, width) {
      for (let bit = width - 1; bit >= 0; bit--) {
        if (length % 8 === 0) bytes.push(0);
        if ((value >>> bit) & 1)
          bytes[bytes.length - 1] |= 0x80 >>> (length % 8);
        length++;
      }
    },
  };
}
function bitReader(bytes) {
  let position = 0;
  return {
    get(width) {
      let value = 0;
      for (let i = 0; i < width; i++) {
        if (position >= bytes.length * 8)
          throw new Error("El historial está incompleto.");
        value =
          (value << 1) | ((bytes[position >> 3] >>> (7 - (position & 7))) & 1);
        position++;
      }
      return value;
    },
    rest: () => bytes.length * 8 - position,
  };
}

const toBase64Url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
function fromBase64Url(text) {
  if (!/^[A-Za-z0-9_-]*$/.test(text))
    throw new Error("El historial no es válido.");
  const binary = atob(
    text.replace(/-/g, "+").replace(/_/g, "/") +
      "===".slice((text.length + 3) % 4),
  );
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function encodeHistory(history) {
  if (history.length >= 2 ** COUNT_BITS)
    throw new Error("El historial es demasiado largo para un enlace.");
  const out = bitWriter();
  out.put(history.length, COUNT_BITS);
  for (const action of history) {
    out.put(TYPES.indexOf(action.type), TYPE_BITS);
    for (const field of FIELDS[action.type])
      out.put(CODECS[field].encode(action[field]), CODECS[field].width);
  }
  return toBase64Url(out.bytes);
}

export function decodeHistory(text) {
  const bits = bitReader(fromBase64Url(text));
  const count = bits.get(COUNT_BITS);
  const history = [];
  for (let n = 0; n < count; n++) {
    const type = TYPES[bits.get(TYPE_BITS)];
    if (!type) throw new Error("El historial no es válido.");
    const action = { type };
    for (const field of FIELDS[type])
      action[field] = CODECS[field].decode(bits.get(CODECS[field].width));
    history.push(checkAction(action));
  }
  // Only the zeros that complete the last byte may remain.
  if (bits.rest() >= 8 || (bits.rest() && bits.get(bits.rest())))
    throw new Error("El historial no es válido.");
  return history;
}

export function encodeShare(table) {
  const { id, players, mode, names, seed } = table.setup;
  const params = new URLSearchParams({
    v: String(VERSION),
    id,
    j: String(players),
    m: mode,
  });
  if (seed !== null) params.set("s", seed.toString(36));
  if (names) params.set("n", names.join(","));
  params.set("h", encodeHistory(table.history));
  return params.toString();
}

/**
 * The table in a shared link's parameters (from the address fragment, or
 * the query of version-2 links), or null when there is none. Throws if it is
 * broken or the history breaks the rules.
 */
export function decodeShare(search) {
  const params = new URLSearchParams(search);
  const version = params.get("v");
  if (version === "2") return decodeSnapshotLink(params);
  if (version !== String(VERSION)) return null;
  const seed = params.has("s") ? parseInt(params.get("s"), 36) : null;
  const table = {
    version: VERSION,
    setup: checkSetup({
      id: params.get("id"),
      players: Number(params.get("j")),
      mode: params.get("m"),
      names: params.has("n") ? params.get("n").split(",") : null,
      seed,
    }),
    history: decodeHistory(params.get("h") ?? ""),
  };
  derive(table);
  return table;
}

/**
 * How a shared table relates to the one on this device:
 * - empty: nothing to lose here (no setup or no changes yet).
 * - other: a different table (another id).
 * - setup: same table, different players, names or market (`reasons`).
 * - same: identical history.
 * - behind: the link is older (`ahead`: changes only here).
 * - ahead: the link has `pending` changes after this device's history.
 * - diverged: both have changes after the first `common` ones.
 */
export function compare(local, shared) {
  if (!local.setup || !local.history.length) return { kind: "empty" };
  if (local.setup.id !== shared.setup.id) return { kind: "other" };
  const reasons = setupDifferences(local.setup, shared.setup);
  if (reasons.length) return { kind: "setup", reasons };
  const mine = local.history.map(actionKey);
  const theirs = shared.history.map(actionKey);
  let common = 0;
  while (
    common < mine.length &&
    common < theirs.length &&
    mine[common] === theirs[common]
  )
    common++;
  if (common === mine.length && common === theirs.length)
    return { kind: "same" };
  if (common === theirs.length)
    return { kind: "behind", ahead: mine.length - common };
  if (common === mine.length)
    return { kind: "ahead", pending: theirs.length - common };
  return {
    kind: "diverged",
    common,
    local: mine.length,
    shared: theirs.length,
  };
}

function setupDifferences(local, shared) {
  const reasons = [];
  if (local.players !== shared.players)
    reasons.push(
      `jugadores: ${local.players} aquí, ${shared.players} en el enlace`,
    );
  if (local.mode !== shared.mode || local.seed !== shared.seed)
    reasons.push("el mercado se reparte de otra forma");
  else if ((local.names ?? []).join(",") !== (shared.names ?? []).join(","))
    reasons.push("los nombres no coinciden");
  return reasons;
}

// ---- Earlier versions ---------------------------------------------------
// Versions 1 and 2 stored a snapshot (market, pairs in play, components)
// without players' seats. Rebuild it as a history: pairs in Decline and
// active pairs are dealt to seats in order, then the market is filled.

function fromSnapshot(snapshot) {
  if (
    !Array.isArray(snapshot?.market) ||
    !Array.isArray(snapshot.inPlay) ||
    !Array.isArray(snapshot.components)
  )
    throw new Error("Mesa guardada inválida.");
  if (!PLAYERS.includes(snapshot.players)) return emptyTable();
  let table = newTable({ players: snapshot.players });
  const add = (action) => {
    table = record(table, action);
  };
  const dealt = (pairs, declined) =>
    pairs.forEach((pair, seat) => {
      add({
        type: "fill",
        slot: 0,
        raceId: pair.raceId,
        powerId: pair.powerId,
      });
      add({ type: "take", slot: 0, seat });
      if (declined) add({ type: "decline", seat });
    });
  dealt(
    snapshot.inPlay.filter((pair) => pair.declined === true),
    true,
  );
  dealt(
    snapshot.inPlay.filter((pair) => pair.declined !== true),
    false,
  );
  snapshot.market.forEach(
    (pair, slot) =>
      pair &&
      add({ type: "fill", slot, raceId: pair.raceId, powerId: pair.powerId }),
  );
  snapshot.components.forEach((id) => add({ type: "reveal", id }));
  return table;
}

function decodeSnapshotLink(params) {
  const list = (key) => (params.get(key) ? params.get(key).split("*") : []);
  const pair = (text) => {
    if (!text || text === "_") return null;
    const [raceId, powerId] = text.split(".");
    return { raceId, powerId };
  };
  return fromSnapshot({
    players: params.get("p") ? Number(params.get("p")) : null,
    market: list("m").map(pair),
    inPlay: [
      ...list("a").map((text) => ({ ...pair(text), declined: false })),
      ...list("d").map((text) => ({ ...pair(text), declined: true })),
    ],
    components: list("c"),
  });
}

/** A table read from storage, from any version. Throws if it is broken. */
export function restoreTable(value) {
  if (value?.version === VERSION) {
    if (!Array.isArray(value.history))
      throw new Error("Mesa guardada inválida.");
    const table = {
      version: VERSION,
      setup: value.setup ? checkSetup(value.setup) : null,
      history: value.history.map(checkAction),
    };
    derive(table);
    return table;
  }
  if (value?.version === 1 || value?.version === 2) return fromSnapshot(value);
  throw new Error("Mesa guardada inválida: versión desconocida.");
}
