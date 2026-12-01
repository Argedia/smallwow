import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  emptyTable,
  setPlayers,
  fillMarket,
  removeFromMarket,
  take,
  addToPlay,
  retire,
  reveal,
  conceal,
  isFull,
  usedIds,
  validateTable,
  pairKey,
} from "../src/table.js";

const entities = JSON.parse(
  await readFile(new URL("../src/data/entities.json", import.meta.url)),
);
const orcs = { raceId: "orcos", powerId: "forestales" };
const elves = { raceId: "elfos-noche", powerId: "acuartelados" };
const dwarves = { raceId: "enanos", powerId: "montaraces" };
const tauren = { raceId: "tauren", powerId: "herreros" };
const gnomes = { raceId: "gnomos", powerId: "navegantes" };

test("taking a market row moves it into play and shifts the rows below up", () => {
  let table = setPlayers(emptyTable(), 2);
  table = fillMarket(table, 0, orcs);
  table = fillMarket(table, 1, elves);
  table = fillMarket(table, 2, dwarves);
  const before = structuredClone(table);
  const after = take(table, 1);
  assert.deepEqual(table, before, "input is not mutated");
  assert.deepEqual(after.inPlay, [elves]);
  assert.deepEqual(after.market.slice(0, 3), [orcs, dwarves, null]);
  assert.equal(after.market.length, 6);
});

test("a full table asks which pair leaves; that pair is retired in the same step", () => {
  let table = setPlayers(emptyTable(), 2);
  for (const pair of [orcs, elves, dwarves, tauren])
    table = addToPlay(table, pair);
  assert.ok(isFull(table));
  table = fillMarket(table, 0, gnomes);
  assert.throws(() => take(table, 0), /completa/);
  const after = take(table, 0, pairKey(elves));
  assert.deepEqual(after.inPlay, [orcs, dwarves, tauren, gnomes]);
  assert.equal(after.market[0], null);
});

test("a race or power cannot be on the table twice", () => {
  let table = setPlayers(emptyTable(), 3);
  table = addToPlay(table, orcs);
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
});

test("stored tables are validated and stripped of unknown data", () => {
  const stored = {
    ...fillMarket(addToPlay(emptyTable(3), orcs), 2, elves),
    components: ["agonia-escarcha"],
    extra: "ignored",
  };
  const clean = validateTable(JSON.parse(JSON.stringify(stored)), entities);
  assert.equal(clean.extra, undefined);
  assert.deepEqual(clean.market[2], elves);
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
