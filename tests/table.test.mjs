import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as Table from "../src/features/table/model/table.js";
import * as Link from "../src/features/table/model/link.js";
import { restoreTable } from "../src/features/table/model/legacy.js";
import {
  RACES,
  POWERS,
  COMPONENTS,
} from "../src/features/table/model/catalog.js";

const entities = JSON.parse(
  await readFile(new URL("../src/data/entities.json", import.meta.url)),
);
const orcs = { raceId: "orcos", powerId: "forestales" };
const elves = { raceId: "elfos-noche", powerId: "acuartelados" };
const dwarves = { raceId: "enanos", powerId: "montaraces" };
const tauren = { raceId: "tauren", powerId: "herreros" };
const gnomes = { raceId: "gnomos", powerId: "navegantes" };

const physical = (players = 2, extra = {}) =>
  Table.newTable({ players, id: "M7K2", ...extra });
const state = Table.derive;
/** Put `pair` in the first market row and give it to whoever the rules say. */
function takeNew(table, pair, seat) {
  table = Table.fill(table, 0, pair);
  const who = Table.recipients(state(table));
  return Table.take(table, 0, seat ?? who.seat);
}
const seats = (table) =>
  state(table).seats.map(({ active, declined }) => [
    active?.raceId ?? null,
    declined?.raceId ?? null,
  ]);

test("every race, power, artifact and place has a stable number for links", () => {
  const ids = (kinds) =>
    entities.filter((e) => kinds.includes(e.kind)).map((e) => e.id);
  assert.deepEqual([...RACES].sort(), ids(["race"]).sort());
  assert.deepEqual([...POWERS].sort(), ids(["power"]).sort());
  assert.deepEqual([...COMPONENTS].sort(), ids(["artifact", "place"]).sort());
});

test("the first round fills the seats in turn order without asking", () => {
  let table = physical(3);
  assert.deepEqual(Table.recipients(state(table)), { seat: 0, first: true });
  table = takeNew(table, orcs);
  table = takeNew(table, elves);
  assert.deepEqual(Table.recipients(state(table)), { seat: 2, first: true });
  table = takeNew(table, dwarves);
  assert.deepEqual(seats(table), [
    ["orcos", null],
    ["elfos-noche", null],
    ["enanos", null],
  ]);
  // Everybody has an active race: the one who takes the next pair replaces it.
  assert.deepEqual(Table.recipients(state(table)), {
    seats: [0, 1, 2],
    replace: true,
  });
});

test("a new pair for a seat: its active race goes into Decline and the old one in Decline leaves", () => {
  let table = takeNew(takeNew(physical(2), orcs), elves);
  table = takeNew(table, dwarves, 1);
  assert.deepEqual(seats(table), [
    ["orcos", null],
    ["enanos", "elfos-noche"],
  ]);
  const before = structuredClone(table);
  // "Replace Dwarves": Tauren active, Dwarves in Decline, Night Elves leave.
  const after = takeNew(table, tauren, 1);
  assert.deepEqual(table, before, "input is not mutated");
  assert.deepEqual(seats(after), [
    ["orcos", null],
    ["tauren", "enanos"],
  ]);
  // One change per pair taken: the Decline and the discard are deduced.
  assert.deepEqual(after.history.at(-1), { type: "take", slot: 0, seat: 1 });
});

test("a player who went into Decline on an earlier turn receives the next pair", () => {
  let table = takeNew(takeNew(physical(3), orcs), elves);
  table = takeNew(table, dwarves);
  table = Table.decline(table, 1);
  assert.throws(() => Table.decline(table, 1), /no tiene raza activa/);
  assert.deepEqual(Table.recipients(state(table)), { seat: 1 });
  table = Table.decline(table, 2);
  assert.deepEqual(Table.recipients(state(table)), {
    seats: [1, 2],
    replace: false,
  });
  table = takeNew(table, tauren, 2);
  assert.deepEqual(seats(table), [
    ["orcos", null],
    [null, "elfos-noche"],
    ["tauren", "enanos"],
  ]);
  assert.deepEqual(
    Table.playing(state(table)).map((p) => [p.raceId, p.seat, p.declined]),
    [
      ["orcos", 0, false],
      ["tauren", 2, false],
      ["elfos-noche", 1, true],
      ["enanos", 2, true],
    ],
  );
});

test("physical market: rows shift up, pieces are unique, seen survives except mistakes", () => {
  let table = physical(2);
  table = Table.fill(table, 0, orcs);
  table = Table.fill(table, 1, elves);
  table = Table.fill(table, 2, dwarves);
  table = Table.take(table, 1, 0);
  assert.deepEqual(state(table).market.slice(0, 3), [orcs, dwarves, null]);
  assert.throws(
    () => Table.fill(table, 2, { raceId: "orcos", powerId: "herreros" }),
    /ya está en la mesa/,
  );
  assert.throws(() => Table.fill(table, 0, gnomes), /ya tiene pareja/);
  table = Table.unmarket(table, 1);
  assert.deepEqual([...state(table).seen].sort(), [
    "acuartelados",
    "elfos-noche",
    "forestales",
    "orcos",
  ]);
  // Once its race leaves the map, a pair's pieces can come out again.
  table = Table.retire(table, 0, false);
  assert.doesNotThrow(() => Table.fill(table, 1, elves));
});

test("generated market: the same seed deals the same pairs; taken rows refill from the piles", () => {
  const a = Table.newTable({ players: 2, mode: "generado", seed: 1234 });
  const b = Table.newTable({ players: 2, mode: "generado", seed: 1234 });
  const c = Table.newTable({ players: 2, mode: "generado", seed: 99 });
  assert.deepEqual(state(a).market, state(b).market);
  assert.notDeepEqual(state(a).market, state(c).market);
  assert.ok(state(a).market.every(Boolean));
  const first = state(a).market;
  const nextRace = state(a).races[0];
  let table = Table.take(a, 2, 0);
  const market = state(table).market;
  assert.deepEqual(market.slice(0, 5), [
    ...first.slice(0, 2),
    ...first.slice(3),
  ]);
  assert.equal(market[5].raceId, nextRace);
  assert.throws(() => Table.fill(table, 5, orcs), /generado/);
  assert.throws(() => Table.unmarket(table, 0), /generado/);
});

test("generated market: races that leave the map go to the bottom of the pile; powers run out", () => {
  let table = Table.newTable({ players: 2, mode: "generado", seed: 7 });
  table = Table.take(table, 0, 0);
  table = Table.take(table, 0, 1);
  const leaving = state(table).seats[0].active.raceId;
  table = Table.take(table, 0, 0); // seat 0's race goes into Decline
  table = Table.take(table, 0, 0); // ...and now leaves the map
  assert.equal(state(table).races.at(-1), leaving);
  // 20 powers: 6 in the first market, then one per refill.
  for (let n = 4; n < 15; n++) table = Table.take(table, 0, n % 2);
  assert.equal(state(table).powers.length, 0);
  assert.equal(state(table).market.filter(Boolean).length, 5);
  assert.equal(state(table).market[5], null);
});

test("one artifact or place per board; players and names change only if the table still fits", () => {
  let table = physical(2);
  table = Table.reveal(Table.reveal(table, "portal-oscuro"), "karazhan");
  assert.throws(() => Table.reveal(table, "roca-encuentro"), /todos revelados/);
  assert.throws(() => Table.reveal(table, "portal-oscuro"), /Ya está/);
  table = Table.conceal(table, "portal-oscuro");
  assert.deepEqual(state(table).components, ["karazhan"]);

  let named = physical(3, { names: ["Ariel", "Jaqui", "Cesar"] });
  // Before the first pair, more players get default names.
  named = Table.setPlayers(named, 4);
  assert.deepEqual(named.setup.names, ["Ariel", "Jaqui", "Cesar", "Jugador 4"]);
  named = takeNew(takeNew(takeNew(named, orcs), elves), dwarves);
  assert.throws(() => Table.setPlayers(named, 2), /se fija/);
  assert.equal(Table.seatName(state(named), 1), "Jaqui");
  assert.equal(Table.seatName(state(physical(2)), 1), "Puesto 2");
  named = Table.setNames(named, ["A, B", "  Jaqui ", "Cesar", "Ana"]);
  assert.deepEqual(named.setup.names, ["A B", "Jaqui", "Cesar", "Ana"]);
});

test("history format: count, kind and fields in bits, Base64URL without padding", () => {
  // 12 bits count (1), take (000), slot 1 (001), seat 1 (001), 3 zero bits.
  assert.equal(
    Link.encodeHistory([{ type: "take", slot: 1, seat: 1 }]),
    "ABBI",
  );
  assert.equal(Link.encodeHistory([]), "AAA");
  const history = [
    { type: "fill", slot: 0, raceId: "tauren", powerId: "pescadores" },
    { type: "take", slot: 0, seat: 4 },
    { type: "decline", seat: 4 },
    { type: "retire", seat: 4, declined: true },
    { type: "unmarket", slot: 5 },
    { type: "reveal", id: "roca-encuentro" },
    { type: "conceal", id: "agonia-escarcha" },
  ];
  const text = Link.encodeHistory(history);
  assert.match(text, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(Link.decodeHistory(text), history);
  // A long game still fits in a short link (well beyond 31 changes).
  const long = Array.from({ length: 200 }, (_, n) => ({
    type: "take",
    slot: n % 6,
    seat: n % 5,
  }));
  assert.deepEqual(Link.decodeHistory(Link.encodeHistory(long)), long);
  assert.ok(Link.encodeHistory(long).length < 400);
  for (const broken of ["ABBJ", "ABB", "ABBIAA", "A*B", "AB", "AOA"])
    assert.throws(() => Link.decodeHistory(broken), undefined, broken);
});

test("a shared link rebuilds the same table on another device, in both market modes", () => {
  let named = physical(3, { names: ["Ariel", "Jaqui", "Cesar"] });
  named = takeNew(takeNew(named, orcs), elves);
  named = Table.fill(Table.reveal(named, "portal-oscuro"), 2, gnomes);
  let dealt = Table.newTable({
    players: 4,
    mode: "generado",
    seed: 2 ** 32 - 1,
  });
  dealt = Table.take(Table.take(dealt, 3, 0), 0, 1);
  for (const table of [named, dealt]) {
    const query = Link.encodeShare(table);
    const copy = Link.decodeShare(query);
    assert.deepEqual(copy, JSON.parse(JSON.stringify(table)));
    assert.deepEqual(state(copy).market, state(table).market);
    assert.deepEqual(state(copy).seats, state(table).seats);
    assert.deepEqual(state(copy).components, state(table).components);
  }
  assert.match(
    Link.encodeShare(named),
    /^v=3&id=M7K2&j=3&m=fisico&n=Ariel%2CJaqui%2CCesar&h=/,
  );
  assert.match(Link.encodeShare(dealt), /&s=1z141z3&/);
  assert.equal(Link.decodeShare("foo=1"), null);
  // A history that breaks the rules is refused.
  const bad = Link.encodeHistory([{ type: "take", slot: 0, seat: 0 }]);
  assert.throws(
    () => Link.decodeShare(`v=3&id=M7K2&j=2&m=fisico&h=${bad}`),
    /vacía/,
  );
  assert.throws(
    () => Link.decodeShare("v=3&id=M7K2&j=2&m=fisico&n=Ana&h=AAA"),
    /nombres/,
  );
});

test("opening a link: late join, partial update, repeated, older, diverged or another table", () => {
  const a = takeNew(physical(2), orcs);
  const b = takeNew(a, elves);
  const c = takeNew(b, dwarves, 0);
  const fork = takeNew(b, tauren, 1);
  assert.deepEqual(Link.compare(Table.emptyTable(), c), { kind: "empty" });
  assert.deepEqual(Link.compare(physical(2), c), { kind: "empty" });
  assert.deepEqual(Link.compare(a, c), { kind: "ahead", pending: 4 });
  assert.deepEqual(Link.compare(c, c), { kind: "same" });
  assert.deepEqual(Link.compare(c, a), { kind: "behind", ahead: 4 });
  assert.deepEqual(Link.compare(c, fork), {
    kind: "diverged",
    common: 4,
    local: 6,
    shared: 6,
  });
  const other = takeNew(physical(2, { id: "ZZ99" }), orcs);
  assert.deepEqual(Link.compare(c, other), { kind: "other" });
  // A link from a device with another setup (e.g. an older app version).
  const otherSetup = { ...c, setup: { ...c.setup, players: 3 } };
  assert.deepEqual(Link.compare(c, otherSetup), {
    kind: "setup",
    reasons: ["jugadores: 2 aquí, 3 en el enlace"],
  });
  assert.deepEqual(
    Link.compare(c, Table.setNames(c, ["Ana", "Luis"])).reasons,
    ["los nombres no coinciden"],
  );
});

test("stored tables are validated; earlier snapshots become a history", () => {
  const table = takeNew(physical(2, { names: ["Ana", "Luis"] }), orcs);
  assert.deepEqual(
    restoreTable(JSON.parse(JSON.stringify(table))),
    JSON.parse(JSON.stringify(table)),
  );
  for (const broken of [
    { ...table, setup: { ...table.setup, players: 9 } },
    {
      ...table,
      history: [{ type: "take", slot: 0, seat: 0 }, ...table.history],
    },
    { ...table, history: [{ type: "fly" }] },
    { version: 7 },
  ])
    assert.throws(() => restoreTable(broken));

  // Version 2: no seats. Pairs in Decline and active pairs go to seats in order.
  const snapshot = {
    version: 2,
    players: 3,
    market: [gnomes, null, null, null, null, null],
    inPlay: [
      { ...orcs, declined: false },
      { ...elves, declined: true },
      { ...dwarves, declined: false },
    ],
    components: ["karazhan"],
    seen: [],
  };
  const upgraded = restoreTable(snapshot);
  assert.deepEqual(seats(upgraded), [
    ["orcos", "elfos-noche"],
    ["enanos", null],
    [null, null],
  ]);
  assert.deepEqual(state(upgraded).market[0], gnomes);
  assert.deepEqual(state(upgraded).components, ["karazhan"]);
  assert.equal(upgraded.setup.mode, "fisico");
  // Version 1 did not record Decline; no players yet means no table.
  const v1 = { ...snapshot, version: 1, inPlay: [orcs] };
  assert.deepEqual(seats(restoreTable(v1))[0], ["orcos", null]);
  assert.deepEqual(
    restoreTable({ ...snapshot, players: null }),
    Table.emptyTable(),
  );
  // Links shared by version 2 still open.
  const link = Link.decodeShare(
    "v=2&p=2&m=enanos.montaraces*_*_*_*_*_&a=orcos.forestales&d=&c=",
  );
  assert.deepEqual(seats(link), [
    ["orcos", null],
    [null, null],
  ]);
});

test("the history view: what each change involved, and undoing the last one", () => {
  let table = takeNew(takeNew(physical(2), orcs), elves);
  table = takeNew(table, dwarves, 0);
  table = takeNew(table, tauren, 0); // Dwarves into Decline, Orcs leave
  table = Table.decline(table, 1);
  table = Table.reveal(table, "portal-oscuro");
  const entries = Table.timeline(table);
  assert.equal(entries.length, table.history.length);
  const takes = entries.filter((entry) => entry.type === "take");
  assert.deepEqual(takes.at(-1), {
    type: "take",
    slot: 0,
    seat: 0,
    pair: tauren,
    replaced: dwarves,
    discarded: orcs,
    added: null,
  });
  assert.deepEqual(takes[0].replaced, null);
  assert.deepEqual(entries.at(-2), {
    type: "decline",
    seat: 1,
    pair: elves,
    discarded: null,
  });
  assert.deepEqual(entries.at(-1), { type: "reveal", id: "portal-oscuro" });
  // Undo goes back one change at a time.
  const undone = Table.undoLast(table);
  assert.deepEqual(state(undone).components, []);
  // Undoing a change takes the ones after it too.
  const firstRound = Table.undoTo(table, 4);
  assert.deepEqual(seats(firstRound), [
    ["orcos", null],
    ["elfos-noche", null],
  ]);
  assert.throws(() => Table.undoTo(table, table.history.length), /No hay/);
  assert.throws(() => Table.undoLast(physical(2)), /No hay cambios/);

  // Generated market: the take says which pair the piles added, and the
  // table marks that row as new until the next change.
  let dealt = Table.newTable({ players: 2, mode: "generado", seed: 5 });
  const next = {
    raceId: state(dealt).races[0],
    powerId: state(dealt).powers[0],
  };
  dealt = Table.take(dealt, 1, 0);
  assert.deepEqual(Table.timeline(dealt)[0].added, next);
  assert.equal(state(dealt).fresh, 5);
  assert.equal(state(Table.reveal(dealt, "karazhan")).fresh, null);
});

test("the number of players is fixed once the first pair is taken", () => {
  let table = physical(3);
  assert.equal(Table.hasStarted(table), false);
  table = Table.setPlayers(Table.fill(table, 0, orcs), 4);
  assert.equal(table.setup.players, 4);
  table = Table.take(table, 0, 0);
  assert.equal(Table.hasStarted(table), true);
  assert.throws(() => Table.setPlayers(table, 5), /se fija/);
  // Names can still be fixed.
  assert.deepEqual(Table.setNames(table, ["A", "B", "C", "D"]).setup.names, [
    "A",
    "B",
    "C",
    "D",
  ]);
});
