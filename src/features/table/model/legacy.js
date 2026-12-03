// Tables from earlier versions, and reading a saved table of any version.
import {
  VERSION,
  PLAYERS,
  emptyTable,
  newTable,
  record,
  checkTable,
} from "./table.js";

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

export function decodeSnapshotLink(params) {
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
  if (value?.version === VERSION) return checkTable(value);
  if (value?.version === 1 || value?.version === 2) return fromSnapshot(value);
  throw new Error("Mesa guardada inválida: versión desconocida.");
}
