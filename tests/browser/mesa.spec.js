import { test, expect } from "@playwright/test";

const stored = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("smallwow.table.v1")));
const noHorizontalScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

const tab = (page, id) =>
  page.locator(`[data-action="mesa-tab"][data-tab="${id}"]`);
const tabCount = (page, id) => tab(page, id).locator(".tab-count");
const panel = (page) => page.locator(".mesa-panel");

async function fillMarket(page, index, race, power) {
  await page
    .locator(`[data-action="fill-market"][data-index="${index}"]`)
    .click();
  await page.locator(`[data-action="select"][data-id="${race}"]`).click();
  await expect(page.locator("dialog h2")).toContainText("Poder para");
  await page.locator(`[data-action="select"][data-id="${power}"]`).click();
}

test("market, pairs in play and components follow the table with undo and reload", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Mesa");
  await page.locator('[data-action="players"][data-players="2"]').click();
  // Tabs: one part of the table at a time, each with its count.
  await expect(tab(page, "mercado")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".eyebrow").first()).toHaveText(
    "PARTIDA · 2 JUGADORES",
  );
  await expect(tabCount(page, "mercado")).toHaveText("0/6");
  await expect(tabCount(page, "en-juego")).toHaveText("0/4");
  await expect(tabCount(page, "componentes")).toHaveText("0");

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

  // Marking row 2 as chosen moves it into play and shifts the rows below up,
  // without asking for the replacement (the empty row waits for later).
  await expect(
    page.locator('main [data-action="take"][data-index="1"]'),
  ).toHaveText("Elegida");
  await page.locator('main [data-action="take"][data-index="1"]').click();
  await expect(page.locator("dialog")).not.toBeVisible();
  let table = await stored(page);
  expect(table.inPlay).toEqual([
    { raceId: "elfos-noche", powerId: "acuartelados" },
  ]);
  expect(table.market[1]).toEqual({ raceId: "enanos", powerId: "montaraces" });
  expect(table.market[5]).toBeNull();

  // Undo restores the previous table.
  await page.getByRole("button", { name: "Deshacer" }).click();
  table = await stored(page);
  expect(table.inPlay).toEqual([]);
  expect(table.market[1]).toEqual({
    raceId: "elfos-noche",
    powerId: "acuartelados",
  });

  for (let n = 0; n < 4; n++)
    await page.locator('main [data-action="take"][data-index="0"]').click();
  await expect(tabCount(page, "en-juego")).toHaveText("4/4");
  await expect(tabCount(page, "mercado")).toHaveText("1/6");
  // In play: grouped by faction, without token totals or a manual add.
  await tab(page, "en-juego").click();
  await expect(page.locator(".faction-head")).toHaveText(["Alianza", "Horda"]);
  await expect(panel(page).locator(".token-chip")).toHaveCount(0);
  await expect(page.locator('[data-action="add-play"]')).toHaveCount(0);
  await tab(page, "mercado").click();

  // A full table asks which pair leaves.
  await page.locator('main [data-action="take"][data-index="0"]').click();
  await expect(page.locator("dialog h2")).toHaveText("Mesa completa");
  await page
    .locator(
      '[data-action="retire-and-continue"][data-key="elfos-noche:acuartelados"]',
    )
    .click();
  table = await stored(page);
  expect(table.inPlay.map((pair) => pair.raceId)).toEqual([
    "orcos",
    "enanos",
    "tauren",
    "pandaren",
  ]);

  // Consulting a pair in play, then retiring it from its dialog.
  await tab(page, "en-juego").click();
  await page
    .locator(
      '[data-action="pair"][data-from="play"][data-key="orcos:forestales"]',
    )
    .click();
  await expect(page.locator("dialog h2")).toHaveText("Orcos + Forestales");
  await expect(page.locator("dialog .token-chip")).toHaveCount(0);
  await expect(page.locator("dialog .pair-meta")).toContainText("Horda");
  await expect(page.locator("dialog .decline-none")).toHaveText(
    "Sin efecto especial en Declive.",
  );
  await page
    .locator("dialog")
    .getByRole("button", { name: "Retirar de la mesa" })
    .click();
  await expect(tabCount(page, "en-juego")).toHaveText("3/4");

  // Refilling the market: art and name only; what already came out goes last,
  // folded, since a retired race can come back from the bottom of the pile.
  await tab(page, "mercado").click();
  await page.locator('main [data-action="fill-market"]').first().click();
  const seen = page.locator("dialog .picker-seen");
  await expect(seen).not.toHaveAttribute("open");
  await expect(seen.locator(".tab-count")).toHaveText("2");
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
  await expect(seen).not.toHaveAttribute("open");
  await expect(seen.locator('[data-id="forestales"]')).toBeAttached();
  await page.keyboard.press("Escape");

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
  await expect(tabCount(page, "componentes")).toHaveText("1");
  await page.locator('[data-action="add-component"]').click();
  await expect(
    page.locator('[data-action="select"][data-id="portal-oscuro"]'),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Everything survives a reload.
  await page.reload();
  await expect(tabCount(page, "en-juego")).toHaveText("3/4");
  await tab(page, "componentes").click();
  await expect(panel(page)).toContainText("Portal Oscuro");
  expect(await noHorizontalScroll(page)).toBeTruthy();
  expect(errors).toEqual([]);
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
  await page.locator('[data-action="players"][data-players="4"]').click();
  expect((await stored(page)).players).toBe(4);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("smallwow.consultations.v1"),
    ),
  ).toBe("old history stays");
});
