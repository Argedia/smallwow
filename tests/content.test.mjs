import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";

const entities = JSON.parse(
  await readFile(new URL("../src/data/entities.json", import.meta.url)),
);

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
