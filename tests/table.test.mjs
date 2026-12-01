import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  emptyTable,
  setPlayers,
  fillMarket,
  removeFromMarket,
  take,
  takeNeeds,
  decline,
  retire,
  reveal,
  conceal,
  usedIds,
  validateTable,
  pairKey,
  encodeShare,
  decodeShare,
} from "../src/table.js";

const entities = JSON.parse(
  await readFile(new URL("../src/data/entities.json", import.meta.url)),
);
const orcs = { raceId: "orcos", powerId: "forestales" };
const elves = { raceId: "elfos-noche", powerId: "acuartelados" };
const dwarves = { raceId: "enanos", powerId: "montaraces" };
const tauren = { raceId: "tauren", powerId: "herreros" };
const gnomes = { raceId: "gnomos", powerId: "navegantes" };
const active = (pair) => ({ ...pair, declined: false });
const declined = (pair) => ({ ...pair, declined: true });

/** Put `pair` in the first market row and take it with the given answers. */
const takeNew = (table, pair, answers) =>
  take(fillMarket(table, 0, pair), 0, answers);

test("taking a market row moves it into play and shifts the rows below up", () => {
  let table = setPlayers(emptyTable(), 2);
  table = fillMarket(table, 0, orcs);
  table = fillMarket(table, 1, elves);
  table = fillMarket(table, 2, dwarves);
  const before = structuredClone(table);
  const after = take(table, 1);
  assert.deepEqual(table, before, "input is not mutated");
  assert.deepEqual(after.inPlay, [active(elves)]);
  assert.deepEqual(after.market.slice(0, 3), [orcs, dwarves, null]);
  assert.equal(after.market.length, 6);
});

test("after the first round, each new pair puts an active race into Decline", () => {
  let table = emptyTable(2);
  table = takeNew(table, orcs);
  table = takeNew(table, elves);
  assert.deepEqual(takeNeeds(table), { decline: true, retire: false });
  assert.throws(() => takeNew(table, dwarves), /Declive/);
  table = takeNew(table, dwarves, { declineKey: pairKey(orcs) });
  table = takeNew(table, tauren, { declineKey: pairKey(elves) });
  assert.deepEqual(table.inPlay, [
    declined(orcs),
    declined(elves),
    active(dwarves),
    active(tauren),
  ]);
  // Full table: the old declined race of that player leaves the map.
  assert.deepEqual(takeNeeds(table), { decline: true, retire: true });
  assert.throws(
    () => takeNew(table, gnomes, { declineKey: pairKey(dwarves) }),
    /completa/,
  );
  assert.throws(
    () =>
      takeNew(table, gnomes, {
        declineKey: pairKey(dwarves),
        retireKey: pairKey(tauren),
      }),
    /Declive/,
  );
  table = takeNew(table, gnomes, {
    declineKey: pairKey(dwarves),
    retireKey: pairKey(orcs),
  });
  assert.deepEqual(table.inPlay, [
    declined(elves),
    declined(dwarves),
    active(tauren),
    active(gnomes),
  ]);
});

test("a player can go into Decline before taking the next pair", () => {
  let table = takeNew(takeNew(emptyTable(2), orcs), elves);
  table = decline(table, pairKey(orcs));
  assert.throws(() => decline(table, pairKey(orcs)), /ya está en Declive/);
  // One active race for two players: the next pair needs no question.
  assert.deepEqual(takeNeeds(table), { decline: false, retire: false });
  table = takeNew(table, dwarves);
  assert.deepEqual(table.inPlay, [
    declined(orcs),
    active(elves),
    active(dwarves),
  ]);
});

test("a race or power cannot be on the table twice", () => {
  let table = takeNew(emptyTable(3), orcs);
  assert.throws(
    () => fillMarket(table, 0, { raceId: "orcos", powerId: "herreros" }),
    /ya está/,
  );
  assert.deepEqual([...usedIds(table)].sort(), ["forestales", "orcos"]);
  // Once retired, both can come back.
  table = retire(table, pairKey(orcs));
  assert.doesNotThrow(() => fillMarket(table, 0, orcs));
});

test("removing a market row keeps six rows; components toggle without duplicates", () => {
  let table = fillMarket(emptyTable(4), 0, orcs);
  table = removeFromMarket(table, 0);
  assert.deepEqual(table.market, Array(6).fill(null));
  table = reveal(reveal(table, "portal-oscuro"), "portal-oscuro");
  assert.deepEqual(table.components, ["portal-oscuro"]);
  assert.deepEqual(conceal(table, "portal-oscuro").components, []);
  // One artifact or place per board, one board per player.
  for (const id of ["agonia-escarcha", "pozo-eternidad", "karazhan"])
    table = reveal(table, id);
  assert.throws(() => reveal(table, "roca-encuentro"), /todos revelados/);
});

test("stored tables are validated, upgraded from version 1 and stripped of unknown data", () => {
  const stored = {
    ...fillMarket(takeNew(emptyTable(3), orcs), 2, elves),
    components: ["agonia-escarcha"],
    extra: "ignored",
  };
  const clean = validateTable(JSON.parse(JSON.stringify(stored)), entities);
  assert.equal(clean.extra, undefined);
  assert.deepEqual(clean.market[2], elves);
  // Version 1: no Decline recorded, every pair is active.
  const old = { ...stored, version: 1, inPlay: [orcs] };
  assert.deepEqual(validateTable(old, entities).inPlay, [active(orcs)]);
  for (const broken of [
    { ...stored, players: 9 },
    { ...stored, market: [] },
    { ...stored, inPlay: [{ raceId: "forestales", powerId: "orcos" }] },
    { ...stored, inPlay: [orcs, orcs] },
    { ...stored, components: ["orcos"] },
  ])
    assert.throws(() => validateTable(broken, entities), /inválida/);
});

test("races and powers that reached the market stay seen, except mistakes", () => {
  let table = fillMarket(emptyTable(2), 0, orcs);
  table = fillMarket(table, 1, elves);
  table = retire(take(table, 0), pairKey(orcs));
  assert.deepEqual(table.seen.sort(), [
    "acuartelados",
    "elfos-noche",
    "forestales",
    "orcos",
  ]);
  // A row added by mistake and removed does not count as seen.
  table = removeFromMarket(table, 0);
  assert.deepEqual(table.seen.sort(), ["forestales", "orcos"]);
  // Tables saved before `seen` existed get it from what is on the table.
  const { seen, ...old } = fillMarket(emptyTable(2), 0, elves);
  assert.deepEqual(validateTable(old, entities).seen.sort(), [
    "acuartelados",
    "elfos-noche",
  ]);
  assert.throws(
    () => validateTable({ ...old, seen: ["portal-oscuro"] }, entities),
    /inválida/,
  );
});

test("a shared link carries the whole table in a short, readable query", () => {
  let table = takeNew(takeNew(emptyTable(2), orcs), elves);
  table = decline(table, pairKey(orcs));
  table = fillMarket(table, 0, dwarves);
  table = fillMarket(table, 1, gnomes);
  table = reveal(table, "portal-oscuro");
  table = { ...table, seen: [...table.seen, "kobolds"] };
  const query = encodeShare(table);
  assert.ok(query.length < 300, query);
  assert.doesNotMatch(query, /%/, "no escaped characters");
  const shared = decodeShare(`?${query}`, entities);
  const byKey = (pairs) =>
    [...pairs].sort((a, b) => pairKey(a).localeCompare(pairKey(b)));
  assert.deepEqual(shared.market, table.market);
  assert.deepEqual(byKey(shared.inPlay), byKey(table.inPlay));
  assert.deepEqual(shared.components, ["portal-oscuro"]);
  assert.deepEqual(new Set(shared.seen), new Set(table.seen));
  assert.equal(decodeShare("?foo=1", entities), null);
  assert.throws(
    () => decodeShare("?v=2&p=2&m=orcos.nada", entities),
    /inválida/,
  );
});
