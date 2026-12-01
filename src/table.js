// What is on the table right now: the market, the pairs in play (active or in
// Decline) and the artifacts/places revealed. No owners, no turns, no scores:
// only what a player would otherwise have to read off the physical table.
// `seen` lists the races and powers that have reached the market this game, so
// the picker can put the ones still in the pile first.
// Every function returns a new table and never mutates its input.

export const TABLE_KEY = "smallwow.table.v1"; // storage key; data is version 2
export const MARKET_SIZE = 6;
export const PLAYERS = [2, 3, 4, 5];

export const pairKey = (pair) => `${pair.raceId}:${pair.powerId}`;
const copyPair = (pair) =>
  pair ? { raceId: pair.raceId, powerId: pair.powerId } : null;

export function emptyTable(players = null) {
  return {
    version: 2,
    players,
    market: Array(MARKET_SIZE).fill(null),
    inPlay: [], // { raceId, powerId, declined }
    components: [],
    seen: [],
  };
}

// Each player has at most an active and a declined race on the board.
export const capacity = (table) => (table.players ?? 0) * 2;
export const isFull = (table) =>
  table.players !== null && table.inPlay.length >= capacity(table);
export const activePairs = (table) =>
  table.inPlay.filter((pair) => !pair.declined);
export const declinedPairs = (table) =>
  table.inPlay.filter((pair) => pair.declined);

/** Race and power ids already on the table (they cannot appear twice). */
export function usedIds(table) {
  return new Set(
    [...table.market.filter(Boolean), ...table.inPlay].flatMap((pair) => [
      pair.raceId,
      pair.powerId,
    ]),
  );
}

export function validateTable(value, entities) {
  const fail = (reason) => {
    throw new Error(`Mesa guardada inválida: ${reason}.`);
  };
  if (!value || ![1, 2].includes(value.version)) fail("versión desconocida");
  if (value.players !== null && !PLAYERS.includes(value.players))
    fail("número de jugadores");
  if (!Array.isArray(value.market) || value.market.length !== MARKET_SIZE)
    fail("mercado");
  if (!Array.isArray(value.inPlay) || !Array.isArray(value.components))
    fail("listas");
  if (value.seen !== undefined && !Array.isArray(value.seen)) fail("listas");
  const kindOf = new Map(entities.map((entity) => [entity.id, entity.kind]));
  const cleanPair = (pair) => {
    if (
      kindOf.get(pair?.raceId) !== "race" ||
      kindOf.get(pair?.powerId) !== "power"
    )
      fail("pareja desconocida");
    return copyPair(pair);
  };
  const market = value.market.map((pair) => (pair ? cleanPair(pair) : null));
  // Version 1 did not record Decline: every pair counts as active.
  const inPlay = value.inPlay.map((pair) => ({
    ...cleanPair(pair),
    declined: pair.declined === true,
  }));
  const ids = [...market.filter(Boolean), ...inPlay].flatMap((pair) => [
    pair.raceId,
    pair.powerId,
  ]);
  const table = {
    version: 2,
    players: value.players,
    market,
    inPlay,
    components: value.components.map((id) => {
      if (!["artifact", "place"].includes(kindOf.get(id))) fail("componente");
      return id;
    }),
    // Tables saved before `seen` existed: what is on the table has been seen.
    seen: [
      ...new Set([
        ...(value.seen ?? []).map((id) => {
          if (!["race", "power"].includes(kindOf.get(id))) fail("ya salidas");
          return id;
        }),
        ...ids,
      ]),
    ],
  };
  if (new Set(ids).size !== ids.length) fail("raza o poder repetido");
  if (new Set(table.components).size !== table.components.length)
    fail("componente repetido");
  if (table.players !== null && table.inPlay.length > capacity(table))
    fail("demasiadas parejas en juego");
  return table;
}

export function setPlayers(table, players) {
  if (!PLAYERS.includes(players)) throw new Error("Elige de 2 a 5 jugadores.");
  if (table.inPlay.length > players * 2)
    throw new Error(
      `Hay ${table.inPlay.length} parejas en juego: retira algunas antes.`,
    );
  return { ...table, players };
}

function assertFree(table, pair) {
  const used = usedIds(table);
  if (used.has(pair.raceId) || used.has(pair.powerId))
    throw new Error("Esa raza o poder ya está en la mesa.");
}

/** Put a newly revealed pair in an empty market row. */
export function fillMarket(table, index, pair) {
  if (table.market[index])
    throw new Error("Esa fila del mercado ya tiene pareja.");
  assertFree(table, pair);
  const market = [...table.market];
  market[index] = copyPair(pair);
  const seen = new Set([...table.seen, pair.raceId, pair.powerId]);
  return { ...table, market, seen: [...seen] };
}

/** Move the rows below `index` up and leave an empty row at the bottom. */
function shiftMarket(table, index) {
  const market = table.market.filter((_, row) => row !== index);
  return { ...table, market: [...market, null] };
}

/**
 * Remove a market row added by mistake: the rows below move up and its race
 * and power count as not seen again.
 */
export function removeFromMarket(table, index) {
  const pair = table.market[index];
  const next = shiftMarket(table, index);
  if (!pair) return next;
  return {
    ...next,
    seen: table.seen.filter((id) => id !== pair.raceId && id !== pair.powerId),
  };
}

/** Retire a pair from play (its race left the board). */
export function retire(table, key) {
  return {
    ...table,
    inPlay: table.inPlay.filter((pair) => pairKey(pair) !== key),
  };
}

/** An active pair goes into Decline. */
export function decline(table, key) {
  const pair = table.inPlay.find((item) => pairKey(item) === key);
  if (!pair) throw new Error("Esa pareja ya no está en juego.");
  if (pair.declined) throw new Error("Esa pareja ya está en Declive.");
  return {
    ...table,
    inPlay: table.inPlay.map((item) =>
      item === pair ? { ...item, declined: true } : item,
    ),
  };
}

/**
 * What must be decided before taking a pair from the market:
 * - decline: every player already has an active race, so the one taking the
 *   pair puts theirs into Decline (after the first round, always).
 * - retire: the table is full even after that, so a pair in Decline leaves
 *   (the old declined race of that player).
 */
export function takeNeeds(table) {
  if (table.players === null)
    throw new Error("Elige primero el número de jugadores.");
  return {
    decline: activePairs(table).length >= table.players,
    retire: isFull(table),
  };
}

/**
 * Take a market row: it goes into play as the active pair and the rows below
 * move up. `declineKey` names the active pair that goes into Decline and
 * `retireKey` the declined pair that leaves, when `takeNeeds` asks for them.
 */
export function take(table, index, { declineKey, retireKey } = {}) {
  const pair = table.market[index];
  if (!pair) throw new Error("Esa fila del mercado está vacía.");
  const needs = takeNeeds(table);
  if (needs.decline && !declineKey)
    throw new Error("Elige qué raza entra en Declive.");
  if (needs.retire && !retireKey)
    throw new Error("La mesa está completa: elige qué pareja sale.");
  let next = shiftMarket(table, index);
  if (declineKey) next = decline(next, declineKey);
  if (retireKey) {
    const leaving = next.inPlay.find((item) => pairKey(item) === retireKey);
    if (!leaving?.declined)
      throw new Error("Solo sale de la mesa una pareja en Declive.");
    next = retire(next, retireKey);
  }
  return {
    ...next,
    inPlay: [...next.inPlay, { ...copyPair(pair), declined: false }],
  };
}

// Setup: as many artifacts and places as players, one face down per board.
export const allRevealed = (table) =>
  table.players !== null && table.components.length >= table.players;

export function reveal(table, id) {
  if (table.components.includes(id)) return table;
  if (allRevealed(table))
    throw new Error("Ya están todos revelados: hay uno por tablero.");
  return { ...table, components: [...table.components, id] };
}

export function conceal(table, id) {
  return {
    ...table,
    components: table.components.filter((item) => item !== id),
  };
}

// Sharing: the whole table in a short query string. Lists are separated by
// "*", a pair is "race.power" and an empty market row "_"; these characters
// stay as they are in a URL, so the link is readable and compact.
const encodePair = (pair) => (pair ? `${pair.raceId}.${pair.powerId}` : "_");
const decodePair = (text) => {
  if (!text || text === "_") return null;
  const [raceId, powerId] = text.split(".");
  return { raceId, powerId };
};
const list = (text) => (text ? text.split("*") : []);

export function encodeShare(table) {
  const used = usedIds(table);
  return new URLSearchParams({
    v: "2",
    p: String(table.players ?? ""),
    m: table.market.map(encodePair).join("*"),
    a: activePairs(table).map(encodePair).join("*"),
    d: declinedPairs(table).map(encodePair).join("*"),
    c: table.components.join("*"),
    x: table.seen.filter((id) => !used.has(id)).join("*"),
  }).toString();
}

/** The table in a shared link, or null when there is none. Throws if broken. */
export function decodeShare(search, entities) {
  const params = new URLSearchParams(search);
  if (params.get("v") !== "2" || !params.has("m")) return null;
  const pairs = (key, declined) =>
    list(params.get(key)).map((text) => ({ ...decodePair(text), declined }));
  return validateTable(
    {
      version: 2,
      players: params.get("p") ? Number(params.get("p")) : null,
      market: list(params.get("m")).map(decodePair),
      inPlay: [...pairs("a", false), ...pairs("d", true)],
      components: list(params.get("c")),
      seen: list(params.get("x")),
    },
    entities,
  );
}
