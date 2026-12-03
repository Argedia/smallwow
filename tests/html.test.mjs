import test from "node:test";
import assert from "node:assert/strict";
import { esc, sheet, tabBar } from "../src/lib/html.js";
import { plural } from "../src/lib/text.js";
import { createPairParts } from "../src/features/table/pairs.js";
import { factionOf } from "../src/game/factions.js";

test("text helpers: escaping and counted nouns", () => {
  assert.equal(
    esc(`<a href="x">'&'</a>`),
    "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
  );
  assert.equal(esc(undefined), "");
  assert.equal(plural(1, "cambio"), "1 cambio");
  assert.equal(plural(3, "cambio"), "3 cambios");
  assert.equal(plural(2, "cambio nuevo", "cambios nuevos"), "2 cambios nuevos");
});

test("every sheet has the same layout: fixed head, then body, actions and after", () => {
  assert.equal(
    sheet({
      title: "Historial",
      intro: "Nota",
      extra: "<b>x</b>",
      body: "<ol></ol>",
      actions: "<button>A</button>",
      after: "<input>",
    }),
    '<header class="dialog-head"><h2>Historial</h2><p class="muted">Nota</p><b>x</b></header><ol></ol><div class="dialog-actions"><button>A</button></div><input>',
  );
  // Only what is given: no empty intro or actions row.
  assert.equal(
    sheet({ title: "T" }),
    '<header class="dialog-head"><h2>T</h2></header>',
  );
  assert.match(
    sheet({ heading: "<div>art</div>" }),
    /^<header class="dialog-head"><div>art<\/div><\/header>$/,
  );
});

test("tab bars press the selected tab and show icons and counts when given", () => {
  const bar = tabBar({
    action: "mesa-tab",
    label: "Partes",
    className: "mesa-tabs",
    tabs: [
      { id: "a", label: "A", count: "1/6" },
      { id: "b", label: "B", icon: "<i></i>" },
    ],
    selected: "a",
    extra: "<div>tools</div>",
  });
  assert.match(
    bar,
    /^<div class="board-tabs mesa-tabs" role="group" aria-label="Partes">/,
  );
  assert.match(
    bar,
    /data-tab="a" aria-pressed="true"><span>A<\/span><span class="tab-count">1\/6<\/span>/,
  );
  assert.match(
    bar,
    /data-tab="b" aria-pressed="false"><i><\/i><span>B<\/span><\/button>/,
  );
  assert.match(bar, /<div>tools<\/div><\/div>$/);
});

test("pair rows: art and names, data attributes, and a row without a pair", () => {
  const entities = {
    orcos: { name: "Orcos", value: 5, image: "o.webp" },
    forestales: { name: "Forestales", value: 4, image: "f.webp" },
  };
  const { pairName, total, pairRow } = createPairParts({
    byId: (id) => entities[id],
    esc,
  });
  const pair = { raceId: "orcos", powerId: "forestales" };
  assert.equal(pairName(pair), "Orcos + Forestales");
  assert.equal(total(pair), 9);
  const row = pairRow({
    pair,
    action: "pair",
    data: { from: "play", seat: 2 },
    classes: "declined",
    trailing: "<span>!</span>",
  });
  assert.match(
    row,
    /^<li class="mesa-row declined"><button class="pair-row" data-action="pair" data-from="play" data-seat="2">/,
  );
  assert.match(
    row,
    /<strong>Orcos<\/strong><span>\+ Forestales<\/span><\/span><span>!<\/span><\/button><\/li>$/,
  );
  assert.match(
    pairRow({ action: "take-seat" }),
    /<span class="pair-names"><span>Sin raza<\/span><\/span>/,
  );
});

test("factions: banner for Alliance and Horde, none for neutral races", () => {
  assert.equal(factionOf("Horda").banner, "assets/icons/horda.webp");
  assert.equal(factionOf("Neutral").banner, "");
  assert.equal(factionOf("Alianza").key, "alianza");
});
