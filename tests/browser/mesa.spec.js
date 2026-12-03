import { test, expect } from "@playwright/test";

const KEY = "smallwow.table.v1";
const stored = (page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
/** The table this page shows: market, seats [active, declined] and more. */
const derived = (page) =>
  page.evaluate(async (key) => {
    const Table = await import("/src/features/table/model/table.js");
    const { restoreTable } =
      await import("/src/features/table/model/legacy.js");
    const table = restoreTable(JSON.parse(localStorage.getItem(key)));
    const state = Table.derive(table);
    return {
      id: table.setup.id,
      changes: table.history.length,
      market: state.market.map((pair) => pair?.raceId ?? null),
      seats: state.seats.map((seat) => [
        seat.active?.raceId ?? null,
        seat.declined?.raceId ?? null,
      ]),
      components: state.components,
    };
  }, KEY);
const noHorizontalScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

const tab = (page, id) =>
  page.locator(`[data-action="mesa-tab"][data-tab="${id}"]`);
const tabCount = (page, id) => tab(page, id).locator(".tab-count");
const panel = (page) => page.locator(".mesa-panel");
const toast = (page) => page.locator("#toast");

/** New game from the setup form. */
async function newGame(page, players, { names = [], dealt = false } = {}) {
  await page
    .locator(`[data-action="setup-players"][data-players="${players}"]`)
    .click();
  if (dealt) await page.getByText("Lo reparte la app").click();
  if (names.length) {
    for (const [seat, name] of names.entries())
      await page.locator(".name-input").nth(seat).fill(name);
  }
  await page.getByRole("button", { name: "Empezar" }).click();
  await expect(tab(page, "mercado")).toBeVisible();
}
/** Close the refill picker that follows taking a pair. */
async function later(page) {
  await page
    .locator("dialog")
    .getByRole("button", { name: "Más tarde" })
    .click();
  await expect(page.locator("dialog")).not.toBeVisible();
}
const takeButton = (page, index = 0) =>
  page.locator(`main [data-action="take"][data-index="${index}"]`);
/** Take a market row when the rules say who receives it. */
async function takeFirst(page) {
  await takeButton(page).click();
  await later(page);
}
/** Take a market row for the seat chosen in the question. */
async function takeFor(page, seat, index = 0) {
  await takeButton(page, index).click();
  await page
    .locator(`dialog [data-action="take-seat"][data-seat="${seat}"]`)
    .click();
  await later(page);
}
/**
 * A Mesa tool (history, share, setup): its icon on wide screens; on phones,
 * "⋯" and then the tool in the list.
 */
async function openTool(page, action) {
  const icon = page.locator(`main .mesa-tool[data-action="${action}"]`);
  if (await icon.isVisible()) return icon.click();
  await page.locator("main .mesa-menu").click();
  await expect(page.locator("main .tool-menu .tool-item")).toHaveText([
    /Historial/,
    /Compartir mesa/,
    /Configuración/,
  ]);
  await page.locator(`main .tool-item[data-action="${action}"]`).click();
}
/** Open "Historial": the history list, newest first. */
async function openHistory(page) {
  await openTool(page, "history");
  await expect(page.locator("dialog h2")).toHaveText("Historial");
  return page.locator("dialog .history-item");
}
async function fillMarket(page, index, race, power) {
  await page
    .locator(`[data-action="fill-market"][data-index="${index}"]`)
    .click();
  await page.locator(`[data-action="select"][data-id="${race}"]`).click();
  await expect(page.locator("dialog h2")).toContainText("Poder para");
  await page.locator(`[data-action="select"][data-id="${power}"]`).click();
}

test("market, seats, Decline and components follow the table with undo and reload", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Mesa");
  await expect(page.getByRole("button", { name: "Empezar" })).toBeDisabled();
  await newGame(page, 2);
  // Tabs: one part of the table at a time, each with its count.
  await expect(tab(page, "mercado")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".eyebrow").first()).toContainText(
    "PARTIDA · 2 JUGADORES",
  );
  await expect(tabCount(page, "mercado")).toHaveText("0/6");
  await expect(tabCount(page, "en-juego")).toHaveText("0/4");
  await expect(tabCount(page, "componentes")).toHaveText("0/2");

  await fillMarket(page, 0, "orcos", "forestales");
  await fillMarket(page, 1, "elfos-noche", "acuartelados");
  await fillMarket(page, 2, "enanos", "montaraces");
  await fillMarket(page, 3, "tauren", "herreros");
  await fillMarket(page, 4, "pandaren", "navegantes");
  // Races and powers already on the table are not offered again.
  await page.locator('[data-action="fill-market"][data-index="5"]').click();
  await expect(
    page.locator('[data-action="select"][data-id="orcos"]'),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Market rows show cost and token total.
  const second = page.locator(".mesa-row").nth(1);
  await expect(second).toContainText("1 moneda");
  await expect(second).toContainText("7 fichas");

  // Market consultation: tokens once (total and split), not per card.
  await page
    .locator('[data-action="pair"][data-from="market"][data-index="1"]')
    .click();
  await expect(page.locator("dialog .token-chip")).toHaveCount(1);
  await expect(page.locator("dialog .pair-meta")).toContainText("7 fichas");
  await page.keyboard.press("Escape");

  // Marking row 2 as chosen: first round, so the first seat takes it without
  // a question. The rows below shift up and the market asks to be refilled.
  await expect(takeButton(page, 1)).toHaveText("Elegida");
  await takeButton(page, 1).click();
  await expect(page.locator("dialog h2")).toHaveText("Reponer el mercado");
  await expect(page.locator("dialog .eyebrow")).toHaveText(
    "MERCADO · 4 MONEDAS",
  );
  await later(page);
  let table = await derived(page);
  expect(table.seats).toEqual([
    ["elfos-noche", null],
    [null, null],
  ]);
  expect(table.market).toEqual([
    "orcos",
    "enanos",
    "tauren",
    "pandaren",
    null,
    null,
  ]);

  // No toast for changes of the game: they are in "Historial", newest first,
  // numbered, and undone one by one from the last.
  await expect(toast(page)).not.toContainText("en juego");
  const history = await openHistory(page);
  await expect(history).toHaveCount(6);
  // Only the list scrolls; the title and "Deshacer el último" stay put.
  expect(
    await page
      .locator("dialog .dialog-scroll")
      .evaluate((list) => getComputedStyle(list).overflowY),
  ).toBe("auto");
  await expect(history.first()).toContainText(
    "6Elegida: Elfos de la noche + Acuartelados",
  );
  await expect(history.last()).toContainText("1Al mercado: Orcos + Forestales");
  // Each row undoes its change and the ones after it; "Recuperar" brings
  // them back until the next change.
  await history.nth(2).getByRole("button", { name: "Deshacer" }).click();
  await expect(history).toHaveCount(3);
  await expect(page.locator("dialog .history-restore")).toContainText(
    "Deshiciste 3 cambios",
  );
  await page.getByRole("button", { name: "Recuperar" }).click();
  await expect(history).toHaveCount(6);
  await expect(page.locator("dialog .history-restore")).toHaveCount(0);
  await page.getByRole("button", { name: "Deshacer el último" }).click();
  await expect(history).toHaveCount(5);
  await page.keyboard.press("Escape");
  table = await derived(page);
  expect(table.seats).toEqual([
    [null, null],
    [null, null],
  ]);
  expect(table.market[1]).toBe("elfos-noche");

  // First round: one pair per player, no questions.
  await takeFirst(page);
  await takeFirst(page);
  // Then everybody has an active race: which one does the new pair replace?
  await takeButton(page).click();
  await expect(page.locator("dialog h2")).toHaveText("¿Qué raza reemplaza?");
  await expect(page.locator('dialog [data-action="take-seat"]')).toHaveCount(2);
  await page.locator('dialog [data-action="take-seat"][data-seat="0"]').click();
  await later(page);
  await takeFor(page, 1);
  await expect(tabCount(page, "en-juego")).toHaveText("4/4");
  await expect(tabCount(page, "mercado")).toHaveText("1/6");

  // In play: active pairs, then those in Decline, in grey; "!" on
  // the ones that still do something in Decline. No token totals.
  await tab(page, "en-juego").click();
  await expect(panel(page).locator(".play-head")).toHaveText([
    "Activas 2",
    "En Declive 2",
  ]);
  // Every row keeps its faction banner, active or in Decline.
  await expect(panel(page).locator(".row-banner")).toHaveCount(4);
  const declinedRows = panel(page).locator(".mesa-row.declined");
  await expect(declinedRows).toHaveCount(2);
  await expect(declinedRows.last()).toContainText("Elfos de la noche");
  expect(
    await declinedRows
      .first()
      .locator(".pair-thumbs img")
      .first()
      .evaluate((img) => getComputedStyle(img).filter),
  ).toContain("grayscale");
  await expect(declinedRows.locator(".decline-flag")).toHaveCount(1);
  // Same height as the active rows: banner and "!" sit beside the name.
  const heights = await panel(page)
    .locator(".mesa-row")
    .evaluateAll((rows) =>
      rows.map((row) => Math.round(row.getBoundingClientRect().height)),
    );
  expect(heights, heights.join()).toEqual(heights.map(() => heights[0]));
  await expect(
    declinedRows.filter({ hasText: "Elfos" }).locator(".decline-flag"),
  ).toHaveCount(1);
  await expect(panel(page).locator(".token-chip")).toHaveCount(0);
  await tab(page, "mercado").click();

  // Replacing a race again: it goes into Decline and the race that player
  // had in Decline leaves the map. Nothing else to ask.
  await takeFor(page, 0);
  table = await derived(page);
  expect(table.seats).toEqual([
    ["pandaren", "enanos"],
    ["tauren", "elfos-noche"],
  ]);

  // Consulting a pair in Decline, then retiring it from its dialog.
  await tab(page, "en-juego").click();
  await page
    .locator(
      '[data-action="pair"][data-from="play"][data-seat="0"][data-declined="true"]',
    )
    .click();
  await expect(page.locator("dialog h2")).toHaveText("Enanos + Montaraces");
  await expect(page.locator("dialog .eyebrow")).toHaveText(
    "EN JUEGO · EN DECLIVE",
  );
  await expect(page.locator("dialog .token-chip")).toHaveCount(0);
  await page
    .locator("dialog")
    .getByRole("button", { name: "Se extinguió" })
    .click();
  await expect(tabCount(page, "en-juego")).toHaveText("3/4");
  // An active pair goes into Decline on its own turn; its player's earlier
  // race in Decline leaves.
  await page
    .locator(
      '[data-action="pair"][data-from="play"][data-seat="1"][data-declined="false"]',
    )
    .click();
  await page
    .locator("dialog")
    .getByRole("button", { name: "Entrar en Declive", exact: true })
    .click();
  await expect(panel(page).locator(".mesa-row.declined")).toHaveCount(1);
  await expect(tabCount(page, "en-juego")).toHaveText("2/4");

  // Refilling the market: art and name only; what already came out goes last,
  // folded, since a retired race can come back from the bottom of the pile.
  await tab(page, "mercado").click();
  await page.locator('main [data-action="fill-market"]').first().click();
  const seen = page.locator("dialog .picker-seen");
  await expect(seen).not.toHaveAttribute("open");
  await expect(seen.locator(".tab-count")).toHaveText("3");
  await expect(seen.locator('[data-id="orcos"]')).toBeAttached();
  await expect(seen.locator('[data-id="elfos-noche"]')).toBeAttached();
  await expect(
    page.locator('dialog .pick-grid:not(.picker-seen *) [data-id="orcos"]'),
  ).toHaveCount(0);
  await expect(page.locator("dialog .pick-tile").first()).not.toContainText(
    "fichas",
  );
  await page.locator("#selector-query").fill("orcos");
  await expect(seen).toHaveAttribute("open");
  await seen.locator('[data-id="orcos"]').click();
  await expect(page.locator("dialog h2")).toHaveText("Poder para Orcos");
  await page.locator('[data-action="select"][data-id="granjeros"]').click();
  // The only player who went into Decline last turn takes the next pair.
  await takeButton(page).click();
  await later(page);
  table = await derived(page);
  expect(table.seats).toEqual([
    ["pandaren", null],
    ["orcos", "tauren"],
  ]);

  // Artifacts and places in play.
  await tab(page, "componentes").click();
  await page.locator('[data-action="add-component"]').click();
  // Same picker as for races: search box, cards, grouped by kind.
  await expect(page.locator("#selector-query")).toBeVisible();
  await expect(page.locator("dialog .picker-group")).toHaveText([
    "Artefactos",
    "Lugares legendarios",
  ]);
  await page.locator("#selector-query").fill("portal");
  await expect(page.locator("dialog .pick-tile")).toHaveCount(1);
  await page.locator('[data-action="select"][data-id="portal-oscuro"]').click();
  await expect(panel(page).locator(".mesa-row")).toHaveCount(1);
  await expect(tabCount(page, "componentes")).toHaveText("1/2");
  await page.locator('[data-action="add-component"]').click();
  await expect(
    page.locator('[data-action="select"][data-id="portal-oscuro"]'),
  ).toHaveCount(0);
  // One per board: with two players, the second one completes the set.
  await page.locator('[data-action="select"][data-id="karazhan"]').click();
  await expect(tabCount(page, "componentes")).toHaveText("2/2");
  await expect(page.locator('[data-action="add-component"]')).toHaveCount(0);
  await expect(panel(page)).toContainText("Todos revelados · 1 por tablero");

  // Everything survives a reload.
  await page.reload();
  await expect(tabCount(page, "en-juego")).toHaveText("3/4");
  await tab(page, "en-juego").click();
  await expect(panel(page).locator(".mesa-row.declined")).toHaveCount(1);
  await tab(page, "componentes").click();
  await expect(panel(page)).toContainText("Portal Oscuro");
  expect(await noHorizontalScroll(page)).toBeTruthy();
  expect(errors).toEqual([]);
});

test("names are a list in turn order, reordered by dragging", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('[data-action="setup-players"][data-players="3"]').click();
  await expect(page.locator(".name-row:not([hidden])")).toHaveCount(3);
  for (const [seat, name] of ["Ariel", "Jaqui", "Cesar"].entries())
    await page.locator(".name-input").nth(seat).fill(name);
  // Cesar's handle onto the first row: he plays first now.
  const handle = page.locator(".name-row .drag-handle").nth(2);
  const first = await page.locator(".name-row").first().boundingBox();
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 10; step++)
    await page.mouse.move(
      box.x + box.width / 2,
      box.y + box.height / 2 + ((first.y + 4 - box.y) * step) / 10,
    );
  // Rest on the target until the rows finish moving (150 ms), as a hand would.
  await page.waitForTimeout(250);
  await page.mouse.move(box.x + box.width / 2, first.y + 2);
  await page.mouse.up();
  await expect(page.locator(".name-row:not([hidden]) .name-seat")).toHaveText([
    "1",
    "2",
    "3",
  ]);
  await page.getByRole("button", { name: "Empezar" }).click();
  expect((await stored(page)).setup.names).toEqual(["Cesar", "Ariel", "Jaqui"]);
});

test("with names, the player who takes a pair is chosen by name", async ({
  page,
}) => {
  await page.goto("/");
  await newGame(page, 3, { names: ["Ariel", "Jaqui", "Cesar"] });
  // Before the first pair the number can change; the sheet stays open to
  // type the new name.
  await openTool(page, "setup");
  await page
    .locator('dialog [data-action="players"][data-players="4"]')
    .click();
  await expect(page.locator("dialog h2")).toHaveText("Configuración");
  await expect(page.locator("dialog .name-row:not([hidden])")).toHaveCount(4);
  await page
    .locator('dialog [data-action="players"][data-players="3"]')
    .click();
  await expect(page.locator("dialog .name-row:not([hidden])")).toHaveCount(3);
  await expect(page.locator("dialog .name-input").first()).toHaveValue("Ariel");
  await page.keyboard.press("Escape");
  expect((await stored(page)).setup.players).toBe(3);
  await fillMarket(page, 0, "orcos", "forestales");
  await fillMarket(page, 1, "elfos-noche", "acuartelados");
  await fillMarket(page, 2, "enanos", "montaraces");
  await fillMarket(page, 3, "tauren", "herreros");
  // First round in turn order: no question.
  await takeFirst(page);
  await takeFirst(page);
  await takeFirst(page);
  await takeButton(page).click();
  await expect(page.locator("dialog h2")).toHaveText("¿Quién la elige?");
  await expect(page.locator('dialog [data-action="take-seat"]')).toHaveText([
    /Orcos\s*\+ Forestales\s*Ariel/,
    /Elfos de la noche\s*\+ Acuartelados\s*Jaqui/,
    /Enanos\s*\+ Montaraces\s*Cesar/,
  ]);
  await page.locator("dialog").getByRole("button", { name: /Jaqui/ }).click();
  await later(page);
  // The history names who took what, and what it set off.
  const history = await openHistory(page);
  await expect(history.first()).toContainText("Jaqui eligió Tauren + Herreros");
  await expect(history.first()).toContainText(
    "Elfos de la noche pasa a Declive",
  );
  await expect(history.nth(1)).toContainText(
    "Cesar eligió Enanos + Montaraces",
  );
  await page.keyboard.press("Escape");
  // With names, "En juego" is one card per player, in turn order: the
  // active pair with the name, then the one in Decline as a compact line.
  await tab(page, "en-juego").click();
  await expect(panel(page).locator(".player-card .seat-tag")).toHaveText([
    "Ariel",
    "Jaqui",
    "Cesar",
  ]);
  const jaqui = panel(page).locator(".player-card").nth(1);
  await expect(jaqui.locator(".mesa-row")).toHaveCount(2);
  await expect(jaqui.locator(".mesa-row").first()).toContainText("Tauren");
  await expect(jaqui.locator(".mesa-row.declined")).toContainText(
    "Elfos de la noche",
  );
  // Names can be fixed later from "⋯"; the seats stay the same.
  await openTool(page, "setup");
  await expect(page.locator("dialog h2")).toHaveText("Configuración");
  await page.locator("dialog .name-input").nth(1).fill("Jacqueline");
  await page.getByRole("button", { name: "Guardar nombres" }).click();
  await expect(panel(page).locator(".player-card .seat-tag").nth(1)).toHaveText(
    "Jacqueline",
  );
  expect((await stored(page)).setup.names).toEqual([
    "Ariel",
    "Jacqueline",
    "Cesar",
  ]);
  // "Limpiar" empties the names; saved, the seats are anonymous again and
  // "En juego" goes back to active and in Decline.
  await openTool(page, "setup");
  await page.getByRole("button", { name: "Limpiar" }).click();
  await expect(page.locator("dialog .name-input").first()).toHaveValue("");
  await page.getByRole("button", { name: "Guardar nombres" }).click();
  expect((await stored(page)).setup.names).toBeNull();
  await expect(panel(page).locator(".play-head")).toHaveText([
    "Activas 3",
    "En Declive 1",
  ]);
  // An active pair only goes into Decline: no way to drop it by hand.
  await page.locator('[data-action="pair"][data-seat="2"]').click();
  await expect(page.locator('dialog [data-action="retire"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  // The number of players is fixed once the game has started.
  await openTool(page, "setup");
  for (const count of ["2", "4", "5"])
    await expect(
      page.locator(`dialog [data-action="players"][data-players="${count}"]`),
    ).toBeDisabled();
  await expect(page.locator("dialog")).toContainText(
    "No se puede cambiar una vez empezada la partida",
  );
});

test("a market dealt by the app refills itself from the shuffled piles", async ({
  page,
}) => {
  await page.goto("/");
  await newGame(page, 2, { dealt: true });
  await expect(tabCount(page, "mercado")).toHaveText("6/6");
  await expect(panel(page)).toContainText("La app reparte");
  await expect(page.locator('[data-action="fill-market"]')).toHaveCount(0);
  const before = await derived(page);
  await takeButton(page, 2).click();
  // The note has done its job once a pair is taken.
  await expect(panel(page).locator(".panel-note")).toHaveCount(0);
  // No refill picker: the new row is marked until the next change.
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(page.locator(".mesa-row.fresh")).toHaveCount(1);
  await expect(page.locator(".mesa-row").nth(5)).toHaveClass(/fresh/);
  const after = await derived(page);
  expect(after.market.slice(0, 5)).toEqual([
    ...before.market.slice(0, 2),
    ...before.market.slice(3),
  ]);
  expect(after.market[5]).not.toBeNull();
  await page
    .locator('[data-action="pair"][data-from="market"][data-index="0"]')
    .click();
  await expect(
    page.locator("dialog").getByRole("button", { name: "Quitar del mercado" }),
  ).toHaveCount(0);
});

test("unreadable saved tables are reported and left untouched until a change", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("smallwow.consultations.v1", "old history stays");
    localStorage.setItem("smallwow.table.v1", "{broken");
  });
  await page.goto("/");
  await expect(page.locator('[role="alert"]')).toContainText(
    "No se pudo recuperar la mesa",
  );
  expect(
    await page.evaluate(() => localStorage.getItem("smallwow.table.v1")),
  ).toBe("{broken");
  await newGame(page, 4);
  expect((await stored(page)).setup.players).toBe(4);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("smallwow.consultations.v1"),
    ),
  ).toBe("old history stays");
});

test("one QR or link: late join, partial update, repeated, older, diverged and other tables", async ({
  page,
  browser,
}, info) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  /** Open the share sheet and read the link the QR carries. */
  async function shareLink() {
    await openTool(page, "share");
    await expect(page.locator("dialog h2")).toHaveText("Compartir mesa");
    await expect(page.locator("dialog .share-qr svg")).toBeVisible();
    const link = await page.locator("#share-link").inputValue();
    await page.keyboard.press("Escape");
    return link;
  }
  await page.goto("/");
  await newGame(page, 2, { names: ["Ana", "Luis"] });
  await fillMarket(page, 0, "orcos", "forestales");
  await fillMarket(page, 1, "elfos-noche", "acuartelados");
  await takeFirst(page);
  const first = await shareLink();
  expect(first).toMatch(
    /^http:\/\/127\.0\.0\.1:5173\/#mesa\?v=3&id=[0-9A-Z]{4}&j=2&m=fisico&n=Ana%2CLuis&h=[\w-]+$/,
  );

  // Another browser: nothing there yet, so the link rebuilds the table.
  const other = await browser.newContext({ baseURL: info.project.use.baseURL });
  const late = await other.newPage();
  await late.goto(first);
  await expect(toast(late)).toContainText("Mesa compartida abierta");
  await expect(late).toHaveURL(/\/#mesa$/);
  expect(await derived(late)).toEqual(await derived(page));

  // More changes here; the new link only adds what the other one lacks.
  await takeFirst(page);
  await page.reload();
  const second = await shareLink();
  await late.goto(second);
  await expect(toast(late)).toContainText("1 cambio nuevo");
  expect(await derived(late)).toEqual(await derived(page));
  // The same QR again, or an older one: nothing is lost.
  await late.goto(second);
  await expect(toast(late)).toContainText("Ya tenías esta mesa al día");
  await late.goto(first);
  await expect(toast(late)).toContainText("El enlace es anterior");
  expect(await derived(late)).toEqual(await derived(page));

  // Both devices change the table differently: the link says so and the
  // local table stays unless the player picks the link's.
  await tab(late, "en-juego").click();
  await late.locator('[data-action="pair"][data-seat="0"]').click();
  await late
    .getByRole("button", { name: "Entrar en Declive", exact: true })
    .click();
  await page.reload();
  await tab(page, "en-juego").click();
  await page.locator('[data-action="pair"][data-seat="1"]').click();
  await page
    .getByRole("button", { name: "Entrar en Declive", exact: true })
    .click();
  const third = await shareLink();
  await late.goto(third);
  await expect(late.locator("dialog h2")).toHaveText(
    "La mesa del enlace es distinta",
  );
  await expect(late.locator("dialog")).toContainText("desde el cambio 5");
  await late.getByRole("button", { name: "Mantener la mía" }).click();
  expect((await derived(late)).seats[0]).toEqual([null, "orcos"]);
  await late.goto(third);
  await late.getByRole("button", { name: "Usar la del enlace" }).click();
  expect(await derived(late)).toEqual(await derived(page));

  // A link of another table names it before replacing anything.
  await late.goto("/#mesa?v=3&id=ZZ99&j=3&m=fisico&h=AAA");
  await expect(late.locator("dialog h2")).toHaveText("Abrir otra mesa");
  await late.getByRole("button", { name: "Mantener la mía" }).click();
  expect((await derived(late)).id).toBe((await derived(page)).id);
  // A broken link is reported and leaves the table alone.
  await late.goto("/#mesa?v=3&id=ZZ99&j=3&m=fisico&h=AOA");
  await expect(toast(late)).toContainText("no es válido");
  expect((await derived(late)).id).toBe((await derived(page)).id);
  await other.close();

  // Desktop: "Copiar enlace" puts the same link on the clipboard.
  if (info.project.name === "desktop") {
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await openTool(page, "share");
    await page.getByRole("button", { name: "Copiar enlace" }).click();
    await expect(toast(page)).toContainText("Enlace copiado");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      await page.locator("#share-link").inputValue(),
    );
  }
  expect(errors).toEqual([]);
});

test("links shared by the earlier version still open", async ({ page }) => {
  await page.goto(
    "/?v=2&p=2&m=orcos.forestales*_*_*_*_*_&a=enanos.montaraces&d=tauren.herreros&c=portal-oscuro&x=",
  );
  await expect(toast(page)).toContainText("Mesa compartida abierta");
  await expect(page).toHaveURL(/\/#mesa$/);
  await expect(tabCount(page, "mercado")).toHaveText("1/6");
  await expect(tabCount(page, "en-juego")).toHaveText("2/4");
  await expect(tabCount(page, "componentes")).toHaveText("1/2");
  expect((await derived(page)).seats).toEqual([
    ["enanos", "tauren"],
    [null, null],
  ]);
});

test("the Mesa tabs stay at the top while the top bar scrolls away", async ({
  page,
}, info) => {
  // On a desktop screen the lists fit without scrolling.
  test.skip(info.project.name === "desktop");
  await page.goto(
    "/?v=2&p=5&m=goblins.herboristas*kobolds.mineros*trols.campeones*nagas.pescadores*renegados.exploradores*etereos.defensivos&a=elfos-noche.montaraces*pandaren.magos-portal*humanos.navegantes*orcos.forestales*enanos.acuartelados&d=gnomos.pantanos*tauren.herreros*draenei.arqueologos&c=&x=",
  );
  const top = (selector) =>
    page.locator(selector).evaluate((el) => el.getBoundingClientRect().top);
  // No title on phones: the tabs start where they stick, so they never move.
  expect(await top(".mesa-tabs")).toBe(12);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(() => top(".mesa-tabs")).toBe(12);
  expect(await top(".header")).toBeLessThan(-40);
  // A new tab starts at its first row, right under the tabs.
  await tab(page, "en-juego").click();
  await expect.poll(() => top(".mesa-tabs")).toBe(12);
  await expect(panel(page).locator(".play-head").first()).toBeInViewport();
  // Back at the top, the top bar is there again.
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(await top(".header")).toBe(0);
});

test("each section and each tab inside it keeps its scroll position", async ({
  page,
}, info) => {
  test.skip(info.project.name === "desktop");
  await page.goto(
    "/?v=2&p=5&m=goblins.herboristas*kobolds.mineros*trols.campeones*nagas.pescadores*renegados.exploradores*etereos.defensivos&a=elfos-noche.montaraces*pandaren.magos-portal*humanos.navegantes*orcos.forestales*enanos.acuartelados&d=gnomos.pantanos*tauren.herreros*draenei.arqueologos&c=&x=",
  );
  const scrollY = () => page.evaluate(() => Math.round(window.scrollY));
  await tab(page, "en-juego").click();
  await page.evaluate(() => window.scrollTo(0, 400));
  const left = await scrollY();
  // Another Mesa tab and back.
  await tab(page, "mercado").click();
  await page.evaluate(() => window.scrollTo(0, 120));
  await tab(page, "en-juego").click();
  expect(await scrollY()).toBe(left);
  await tab(page, "mercado").click();
  expect(await scrollY()).toBe(120);
  // Another section and back.
  await tab(page, "en-juego").click();
  await page.getByRole("button", { name: "Enciclopedia" }).click();
  expect(await scrollY()).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 700));
  await page.getByRole("button", { name: "Mesa", exact: true }).click();
  expect(await scrollY()).toBe(left);
  await page.goBack(); // browser back keeps it too
  await expect(page.locator("h1")).toHaveText("Enciclopedia");
  expect(await scrollY()).toBe(700);
});

test("on desktop the top bar stays at the top, with the Mesa tabs under it", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop");
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto(
    "/?v=2&p=3&m=enanos.mineros*kobolds.intimidadores*draenei.maestros-batalla*goblins.herreros*tauren.enfurecidos*humanos.granjeros&a=&d=&c=&x=",
  );
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const box = (selector) =>
    page
      .locator(selector)
      .evaluate((el) => el.getBoundingClientRect().toJSON());
  const header = await box(".header");
  expect(header.top).toBe(0);
  expect((await box(".mesa-tabs")).top).toBeCloseTo(header.bottom + 8, 0);
});

test("the screen stays on while there is a game on the table", async ({
  page,
}) => {
  // A stand-in for the Screen Wake Lock API that records what is held.
  await page.addInitScript(() => {
    window.wakeLog = [];
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async (type) => {
          window.wakeLog.push(`request ${type}`);
          const lock = new EventTarget();
          lock.release = async () => {
            window.wakeLog.push("release");
            lock.dispatchEvent(new Event("release"));
          };
          return lock;
        },
      },
    });
  });
  const log = () => page.evaluate(() => window.wakeLog);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Empezar" })).toBeVisible();
  expect(await log()).toEqual([]);
  await newGame(page, 2);
  await expect.poll(log).toEqual(["request screen"]);
  // Other sections, during the game: still on, asked only once.
  await page.locator('[data-action="view"][data-view="enciclopedia"]').click();
  await page.locator('[data-action="view"][data-view="mesa"]').click();
  expect(await log()).toEqual(["request screen"]);
  // A new game starts from the empty form: the screen may turn off again.
  await openTool(page, "setup");
  await page.getByRole("button", { name: "Nueva partida" }).click();
  await expect.poll(log).toEqual(["request screen", "release"]);
});
