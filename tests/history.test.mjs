import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import {
  rememberPair,
  forgetPair,
  pairKey,
  validateHistory,
} from "../src/history.js";

const entities = JSON.parse(
  await readFile(new URL("../src/data/entities.json", import.meta.url)),
);
const orcs = { raceId: "orcos", powerId: "forestales" };
const elves = { raceId: "elfos-noche", powerId: "acuartelados" };
const empty = () => ({ version: 1, pairs: [] });

test("consulting remembers only the pair and does not mutate the previous history", () => {
  const original = empty();
  const result = rememberPair(original, {
    ...orcs,
    coins: 5,
    player: "nobody",
  });
  assert.deepEqual(result.pairs, [orcs]);
  assert.deepEqual(original, empty());
});

test("reconsulting brings a pair to the front without duplicating it", () => {
  const history = rememberPair(rememberPair(empty(), orcs), elves);
  assert.deepEqual(rememberPair(history, orcs).pairs, [orcs, elves]);
});

test("removing one consultation preserves other pairs", () => {
  const history = rememberPair(rememberPair(empty(), orcs), elves);
  assert.deepEqual(forgetPair(history, pairKey(orcs)).pairs, [elves]);
  assert.deepEqual(forgetPair(history, "missing"), history);
});

test("stored history roundtrips and strips unrelated data", () => {
  const history = rememberPair(empty(), orcs);
  assert.deepEqual(
    validateHistory(JSON.parse(JSON.stringify(history)), entities),
    history,
  );
  assert.deepEqual(
    validateHistory(
      { ...history, players: ["removed"], pairs: [{ ...orcs, coins: 9 }] },
      entities,
    ),
    history,
  );
  assert.deepEqual(
    validateHistory({ version: 1, pairs: [orcs, orcs] }, entities),
    history,
  );
});

test("unknown or mismatched identifiers are rejected", () => {
  for (const value of [
    null,
    {},
    { version: 2, pairs: [] },
    { version: 1, pairs: [null] },
    { version: 1, pairs: [{ raceId: "unknown", powerId: "forestales" }] },
    { version: 1, pairs: [{ raceId: "forestales", powerId: "orcos" }] },
    { version: 1, pairs: Array(321).fill(orcs) },
  ]) {
    assert.throws(() => validateHistory(value, entities));
  }
});

test("every race and power has source artwork, original rules and correct token metadata", async () => {
  const races = entities.filter((entity) => entity.kind === "race");
  const powers = entities.filter((entity) => entity.kind === "power");
  assert.equal(races.length, 16);
  assert.equal(powers.length, 20);
  for (const entity of [...races, ...powers]) {
    assert.ok(Number.isInteger(entity.value));
    assert.ok(entity.text.length > 40);
    await access(new URL(`../${entity.image}`, import.meta.url));
  }
  assert.equal(
    entities.find((entity) => entity.id === "orcos").value +
      entities.find((entity) => entity.id === "forestales").value,
    10,
  );
  assert.ok(entities.find((entity) => entity.id === "acuartelados").decline);
  assert.equal(
    entities.find((entity) => entity.id === "forestales").decline,
    "",
  );
});
