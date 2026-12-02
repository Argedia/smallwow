import { test, expect } from "@playwright/test";

const stored = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("smallwow.table.v1")));
const noHorizontalScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

const tab = (page, id) =>
  page.locator(`[data-action="mesa-tab"][data-tab="${id}"]`);
const tabCount = (page, id) => tab(page, id).locator(".tab-count");
const panel = (page) => page.locator(".mesa-panel");

/** Close the refill picker that follows taking a pair. */
async function later(page) {
  await page
    .locator("dialog")
    .getByRole("button", { name: "Más tarde" })
    .click();
  await expect(page.locator("dialog")).not.toBeVisible();
}
/** Take the first market row when no question is needed. */
async function takeFirst(page) {
  await page.locator('main [data-action="take"][data-index="0"]').click();
  await later(page);
}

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

  // Marking row 2 as chosen moves it into play, shifts the rows below up and
  // offers to refill the market, which can wait.
  await expect(
    page.locator('main [data-action="take"][data-index="1"]'),
  ).toHaveText("Elegida");
  await page.locator('main [data-action="take"][data-index="1"]').click();
  await expect(page.locator("dialog h2")).toHaveText("Reponer el mercado");
  await expect(page.locator("dialog .eyebrow")).toHaveText(
    "MERCADO · 4 MONEDAS",
  );
  await later(page);
  let table = await stored(page);
  expect(table.inPlay).toEqual([
    { raceId: "elfos-noche", powerId: "acuartelados", declined: false },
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

  // First round: one pair per player, no questions.
  await takeFirst(page);
  await takeFirst(page);
  // After that, the player taking a pair puts their active race into Decline.
  await page.locator('main [data-action="take"][data-index="0"]').click();
  await expect(page.locator("dialog h2")).toHaveText(
    "¿Qué raza entra en Declive?",
  );
  await expect(page.locator('dialog [data-action="take-decline"]')).toHaveCount(
    2,
  );
  await page
    .locator('[data-action="take-decline"][data-key="orcos:forestales"]')
    .click();
  await later(page);
  await page.locator('main [data-action="take"][data-index="0"]').click();
  await page
    .locator(
      '[data-action="take-decline"][data-key="elfos-noche:acuartelados"]',
    )
    .click();
  await later(page);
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

  // A full table also asks which race in Decline leaves the map.
  await page.locator('main [data-action="take"][data-index="0"]').click();
  await page
    .locator('[data-action="take-decline"][data-key="enanos:montaraces"]')
    .click();
  await expect(page.locator("dialog h2")).toHaveText(
    "¿Qué raza en Declive sale?",
  );
  await expect(page.locator('dialog [data-action="take-retire"]')).toHaveCount(
    2,
  );
  await page
    .locator('[data-action="take-retire"][data-key="elfos-noche:acuartelados"]')
    .click();
  await later(page);
  table = await stored(page);
  expect(table.inPlay.map((pair) => [pair.raceId, pair.declined])).toEqual([
    ["orcos", true],
    ["enanos", true],
    ["tauren", false],
    ["pandaren", false],
  ]);

  // Consulting a pair in Decline, then retiring it from its dialog.
  await tab(page, "en-juego").click();
  await page
    .locator(
      '[data-action="pair"][data-from="play"][data-key="orcos:forestales"]',
    )
    .click();
  await expect(page.locator("dialog h2")).toHaveText("Orcos + Forestales");
  await expect(page.locator("dialog .eyebrow")).toHaveText(
    "EN JUEGO · EN DECLIVE",
  );
  await expect(page.locator("dialog .token-chip")).toHaveCount(0);
  await expect(page.locator("dialog .pair-meta")).toContainText("Horda");
  // Nothing in Decline: no Decline line at all.
  await expect(page.locator("dialog .pair-half-decline")).toHaveCount(0);
  await page
    .locator("dialog")
    .getByRole("button", { name: "Retirar de la mesa" })
    .click();
  await expect(tabCount(page, "en-juego")).toHaveText("3/4");
  // An active pair can go into Decline before its player takes a new one.
  await page
    .locator(
      '[data-action="pair"][data-from="play"][data-key="tauren:herreros"]',
    )
    .click();
  await page
    .locator("dialog")
    .getByRole("button", { name: "Entrar en Declive", exact: true })
    .click();
  await expect(panel(page).locator(".mesa-row.declined")).toHaveCount(2);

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
  await expect(panel(page).locator(".mesa-row.declined")).toHaveCount(2);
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

test("a shared link opens the table it carries, asking before replacing one", async ({
  page,
  context,
}, info) => {
  const link =
    "/?v=2&p=2&m=orcos.forestales*_*_*_*_*_&a=enanos.montaraces&d=tauren.herreros&c=portal-oscuro&x=";
  // Empty table here: the shared one opens directly, and the address is cleaned.
  await page.goto(link);
  await expect(page.locator("#toast")).toContainText("Mesa compartida abierta");
  await expect(page).toHaveURL(/\/#mesa$/);
  await expect(tabCount(page, "mercado")).toHaveText("1/6");
  await expect(tabCount(page, "en-juego")).toHaveText("2/4");
  await expect(tabCount(page, "componentes")).toHaveText("1/2");
  await tab(page, "en-juego").click();
  await expect(panel(page).locator(".mesa-row.declined")).toContainText(
    "Tauren",
  );

  // With a table already here, it asks first; keeping it changes nothing.
  await page.goto(link.replace("orcos.forestales", "gnomos.navegantes"));
  await expect(page.locator("dialog h2")).toHaveText(
    "Abrir la mesa compartida",
  );
  await page.getByRole("button", { name: "Mantener la mía" }).click();
  expect((await stored(page)).market[0].raceId).toBe("orcos");
  await page.goto(link.replace("orcos.forestales", "gnomos.navegantes"));
  await page.getByRole("button", { name: "Abrir la mesa compartida" }).click();
  expect((await stored(page)).market[0].raceId).toBe("gnomos");

  // A broken link is reported and leaves the table alone.
  await page.goto("/?v=2&p=2&m=nada");
  await expect(page.locator("#toast")).toContainText("no es válido");
  expect((await stored(page)).market[0].raceId).toBe("gnomos");

  // The share button copies a link that rebuilds this table (desktop: clipboard).
  if (info.project.name !== "desktop") return;
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // Sharing lives in the "⋯" sheet, with players and starting over.
  await page.locator(".mesa-more").click();
  await expect(page.locator("dialog h2")).toHaveText("Partida");
  await page.locator('dialog [data-action="share"]').click();
  await expect(page.locator("#toast")).toContainText("Enlace copiado");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^http:\/\/127\.0\.0\.1:5173\/\?v=2&.*#mesa$/);
  const before = await stored(page);
  await page.evaluate(() => localStorage.clear());
  await page.goto(copied);
  await expect(page.locator("#toast")).toContainText("Mesa compartida abierta");
  expect(await stored(page)).toEqual(before);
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
