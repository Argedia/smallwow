import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";

const load = async (path) =>
  JSON.parse(await readFile(new URL(`../src/data/${path}`, import.meta.url)));
const entities = await load("entities.json");
const rules = await load("rules.json");
const { turn, board } = await load("aid.json");
const ids = new Set([...entities, ...rules].map((item) => item.id));
const exists = (path) => access(new URL(`../${path}`, import.meta.url));

test("every turn point has a short answer, the aid's wording and a rulebook topic", () => {
  const points = [
    turn.intro,
    turn.next.outro,
    ...turn.first.steps.flatMap((step) => step.points),
    ...turn.next.options.flatMap((option) => option.points),
  ];
  assert.equal(turn.first.steps.length, 3);
  assert.equal(turn.next.options.length, 2);
  assert.equal(new Set(points.map((point) => point.id)).size, points.length);
  for (const point of points) {
    assert.ok(point.summary.length > 10, point.id);
    assert.ok(point.text.length >= point.summary.length / 2, point.id);
    assert.ok(ids.has(point.rule), `${point.id} → ${point.rule}`);
    assert.doesNotMatch(point.text, /[◆●\u0007]/, point.id);
  }
  for (const step of [...turn.first.steps, ...turn.next.options])
    assert.ok(ids.has(step.rule), step.title);
});

test("artifacts and places carry both the aid text and the rulebook text", () => {
  const components = entities.filter((entity) =>
    ["artifact", "place"].includes(entity.kind),
  );
  assert.equal(components.length, 12);
  for (const entity of components) {
    assert.ok(entity.aid?.length > 20, entity.id);
    assert.ok(entity.summary.length > 10, entity.id);
  }
});

test("terrain and map symbols have artwork and valid cross-reference patterns", async () => {
  assert.equal(board.terrains.length, 6);
  assert.equal(board.symbols.length, 3);
  for (const item of [...board.terrains, ...board.symbols]) {
    await exists(item.image);
    assert.doesNotThrow(() => new RegExp(item.match), item.id);
  }
  await exists(board.artifactIcon);
  await exists(board.placeIcon);
});
