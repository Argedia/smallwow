// What is on the table right now: the market, the pairs in play and the
// artifacts/places revealed. No owners, no turns, no scores: only what a
// player would otherwise have to read off the physical table.
// Every function returns a new table and never mutates its input.

export const TABLE_KEY = "smallwow.table.v1";
export const MARKET_SIZE = 6;
export const PLAYERS = [2, 3, 4, 5];

export const pairKey = (pair) => `${pair.raceId}:${pair.powerId}`;

export function emptyTable(players = null) {
  return {
    version: 1,
    players,
    market: Array(MARKET_SIZE).fill(null),
    inPlay: [],
    components: [],
  };
}

// Each player has at most an active and a declined race on the board.
export const capacity = (table) => (table.players ?? 0) * 2;
export const isFull = (table) =>
  table.players !== null && table.inPlay.length >= capacity(table);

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
  if (!value || value.version !== 1) fail("versión desconocida");
  if (value.players !== null && !PLAYERS.includes(value.players))
    fail("número de jugadores");
  if (!Array.isArray(value.market) || value.market.length !== MARKET_SIZE)
    fail("mercado");
  if (!Array.isArray(value.inPlay) || !Array.isArray(value.components))
    fail("listas");
  const kindOf = new Map(entities.map((entity) => [entity.id, entity.kind]));
  const cleanPair = (pair) => {
    if (
      kindOf.get(pair?.raceId) !== "race" ||
      kindOf.get(pair?.powerId) !== "power"
    )
      fail("pareja desconocida");
    return { raceId: pair.raceId, powerId: pair.powerId };
  };
  const table = {
    version: 1,
    players: value.players,
    market: value.market.map((pair) => (pair ? cleanPair(pair) : null)),
    inPlay: value.inPlay.map(cleanPair),
    components: value.components.map((id) => {
      if (!["artifact", "place"].includes(kindOf.get(id))) fail("componente");
      return id;
    }),
  };
  const ids = [...table.market.filter(Boolean), ...table.inPlay].flatMap(
    (pair) => [pair.raceId, pair.powerId],
  );
  if (new Set(ids).size !== ids.length) fail("raza o poder repetido");
  if (new Set(table.components).size !== table.components.length)
    fail("componente repetido");
  if (table.players !== null && table.inPlay.length > capacity(table))
    fail("demasiadas parejas en juego");
  return table;
}

export function setPlayers(table, players) {
  if (!PLAYERS.includes(players)) throw new Error("Elige de 2 a 5 jugadores.");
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
  market[index] = { raceId: pair.raceId, powerId: pair.powerId };
  return { ...table, market };
}

/** Remove a market row (a mistake); the rows below move up, as in the game. */
export function removeFromMarket(table, index) {
  const market = table.market.filter((_, row) => row !== index);
  return { ...table, market: [...market, null] };
}

/** Retire a pair from play (its race left the board). */
export function retire(table, key) {
  return {
    ...table,
    inPlay: table.inPlay.filter((pair) => pairKey(pair) !== key),
  };
}

/**
 * Add a pair to play. When the table is full, `retireKey` names the pair that
 * leaves at the same time (in the game: the old declined race is removed).
 */
export function addToPlay(table, pair, retireKey) {
  let next = retireKey ? retire(table, retireKey) : table;
  if (isFull(next))
    throw new Error("La mesa está completa: retira una pareja.");
  assertFree(next, pair);
  return {
    ...next,
    inPlay: [...next.inPlay, { raceId: pair.raceId, powerId: pair.powerId }],
  };
}

/** Take a market row: it goes into play and the rows below move up. */
export function take(table, index, retireKey) {
  const pair = table.market[index];
  if (!pair) throw new Error("Esa fila del mercado está vacía.");
  return addToPlay(removeFromMarket(table, index), pair, retireKey);
}

export function reveal(table, id) {
  if (table.components.includes(id)) return table;
  return { ...table, components: [...table.components, id] };
}

export function conceal(table, id) {
  return {
    ...table,
    components: table.components.filter((item) => item !== id),
  };
}
