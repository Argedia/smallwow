import { test, expect } from "@playwright/test";

const isPhone = (info) => info.project.name.startsWith("mobile");
const history = (page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("smallwow.consultations.v1")),
  );
const noHorizontalScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

async function choose(page, kind, id, search) {
  await page.locator(`[data-action="choose"][data-kind="${kind}"]`).click();
  if (search) await page.locator("#selector-query").fill(search);
  await page.locator(`[data-action="select"][data-id="${id}"]`).click();
}
async function consult(page, race, power) {
  await choose(page, "race", race);
  await choose(page, "power", power);
  await page.getByRole("button", { name: "Ver efectos" }).click();
}
async function openHistory(page) {
  await page.locator(".history-shortcut").click();
  await expect(page.locator("dialog h2")).toHaveText("Consultas anteriores");
}

test("consultation saves, recalls and removes pairs across reloads and tabs", async ({
  page,
  context,
}, info) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("¿Qué hace esta combinación?");
  await expect(
    page.getByRole("button", { name: "Ver efectos" }),
  ).toBeDisabled();
  await choose(page, "race", "orcos", "Orcs");
  await choose(page, "power", "forestales", "forest");
  await page.getByRole("button", { name: "Ver efectos" }).click();
  await expect(page.locator(".total-badge")).toContainText("10");
  await expect(page.locator(".total-badge")).toHaveAttribute(
    "title",
    /6 \+ 4 = 10/,
  );
  await expect(page.locator(".choice-effect").first()).toContainText(
    "cada región de la Alianza",
  );
  await expect(page.locator(".history-shortcut .count")).toHaveText("1");
  expect(await history(page)).toEqual({
    version: 1,
    pairs: [{ raceId: "orcos", powerId: "forestales" }],
  });
  await page.screenshot({
    path: info.outputPath("consultation.png"),
    fullPage: true,
  });

  await page.reload();
  await expect(page.locator(".total-badge")).toContainText("10");
  await page.getByRole("button", { name: "Nueva consulta" }).click();
  await consult(page, "elfos-noche", "acuartelados");
  await page.getByText("¿Qué pasa en Declive?", { exact: true }).click();
  await expect(page.locator(".decline-info")).toContainText(
    "Muros de fuegos fatuos",
  );
  await expect(page.locator(".decline-info")).toContainText(
    "Fuertes existentes",
  );

  await openHistory(page);
  await expect(page.locator(".history-row")).toHaveCount(2);
  await page
    .locator('[data-action="recall"][data-key="orcos:forestales"]')
    .click();
  await expect(page.locator("dialog")).not.toBeVisible();
  await expect(page.locator(".choice-card").first()).toContainText("Orcos");
  expect((await history(page)).pairs[0]).toEqual({
    raceId: "orcos",
    powerId: "forestales",
  });

  await openHistory(page);
  await page
    .locator('[data-action="forget"][data-key="elfos-noche:acuartelados"]')
    .click();
  await expect(page.locator(".history-row")).toHaveCount(1);
  await page.close();

  const reopened = await context.newPage();
  await reopened.goto("/");
  await expect(reopened.locator(".choice-card").first()).toContainText("Orcos");
  await expect(reopened.locator(".history-shortcut .count")).toHaveText("1");
  expect(errors).toEqual([]);
});

test("readable controls, original rule drawer and responsive layout", async ({
  page,
}, info) => {
  await page.goto("/");
  const consultBox = await page
    .getByRole("button", { name: "Ver efectos" })
    .boundingBox();
  expect(consultBox.height).toBeGreaterThanOrEqual(44);
  // The main action is reachable without scrolling.
  expect(consultBox.y + consultBox.height).toBeLessThanOrEqual(
    page.viewportSize().height,
  );

  await consult(page, "enanos", "montaraces");
  await page
    .locator(".choice-effect")
    .first()
    .getByRole("button", { name: "Regla completa" })
    .click();
  await expect(page.locator("dialog h2")).toHaveText("Enanos");
  await expect(page.locator(".original-rule")).toContainText("2 fichas menos");
  await expect(page.locator(".original-rule")).toBeVisible();
  expect(
    await page.locator(".source-link").evaluate((link) => link.href),
  ).toMatch(/\/sb_rules_es\.pdf#page=6$/);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).not.toBeVisible();

  expect(await noHorizontalScroll(page)).toBeTruthy();
  const fontSize = await page
    .locator(".choice-effect p")
    .first()
    .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);
  const newBox = await page
    .getByRole("button", { name: "Nueva consulta" })
    .boundingBox();
  expect(newBox.height).toBeGreaterThanOrEqual(44);

  if (isPhone(info)) {
    // Race and power stack into one column instead of two cramped ones.
    const [race, power] = await page.locator(".choice-card").all();
    const raceBox = await race.boundingBox();
    const powerBox = await power.boundingBox();
    expect(powerBox.y).toBeGreaterThan(raceBox.y + raceBox.height);
    expect(raceBox.width).toBeGreaterThan(page.viewportSize().width * 0.7);
  }
  await page.screenshot({
    path: info.outputPath("result.png"),
    fullPage: true,
  });

  await page.getByRole("button", { name: "Nueva consulta" }).click();
  await expect(page.locator(".effects")).toHaveCount(0);
  await expect(page.locator(".history-shortcut .count")).toHaveText("1");
});

test("selector and history sheets fit small screens", async ({
  page,
}, info) => {
  await page.goto("/");
  await consult(page, "elfos-noche", "acuartelados");
  await page.getByRole("button", { name: "Nueva consulta" }).click();
  await consult(page, "orcos", "forestales");

  await openHistory(page);
  for (const row of await page.locator(".history-row").all()) {
    expect(
      await row.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBeTruthy();
  }
  expect(await noHorizontalScroll(page)).toBeTruthy();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Nueva consulta" }).click();
  await page.locator('[data-action="choose"][data-kind="race"]').click();
  const search = page.locator("#selector-query");
  await expect(search).toHaveAttribute("type", "search");
  if (isPhone(info)) {
    // Opening the picker must not pop up the keyboard over the list.
    await expect(search).not.toBeFocused();
    const sheet = await page.locator("dialog").boundingBox();
    const viewport = page.viewportSize();
    expect(Math.round(sheet.y + sheet.height)).toBe(viewport.height);
    expect(Math.round(sheet.width)).toBe(viewport.width);
    // The search stays visible after scrolling the list.
    await page.locator("dialog").evaluate((dialog) => (dialog.scrollTop = 800));
    await expect(search).toBeInViewport();
  } else {
    await expect(search).toBeFocused();
  }
  await search.fill("orcos");
  await expect(page.locator(".selector-card")).toHaveCount(1);
});

test("old game data remains untouched and corrupt consultation history is recoverable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("smallwow.game.v1", "old game remains untouched");
    localStorage.setItem("smallwow.consultations.v1", "{broken");
  });
  await page.goto("/");
  await expect(page.locator('[role="alert"]')).toContainText(
    "No se pudo recuperar",
  );
  expect(
    await page.evaluate(() =>
      localStorage.getItem("smallwow.consultations.v1"),
    ),
  ).toBe("{broken");
  await consult(page, "orcos", "forestales");
  expect((await history(page)).pairs).toHaveLength(1);
  expect(
    await page.evaluate(() => localStorage.getItem("smallwow.game.v1")),
  ).toBe("old game remains untouched");
});

test("turn summary and board pages open aid and rulebook details", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const tabs = page.locator(".sections");
  if (isPhone(info)) {
    // Bottom tab bar on phones.
    const bar = await tabs.boundingBox();
    expect(Math.round(bar.y + bar.height)).toBe(page.viewportSize().height);
  }

  await page.getByRole("button", { name: "Turno" }).click();
  await expect(page.locator("h1")).toHaveText("Turno de juego");
  await expect(page).toHaveURL(/#turno$/);
  await expect(page.locator(".turn-step")).toHaveCount(3);
  await expect(page.locator(".turn-option")).toHaveCount(2);
  // Game symbols replace words in summaries: the anchor stands for "(ancla)".
  const firstEntry = page.locator(
    '[data-action="aid"][data-id="primera-conquista"]',
  );
  await expect(
    firstEntry.locator('img.glyph[src$="entrada.webp"]'),
  ).toHaveCount(1);
  await expect(firstEntry).not.toContainText("(ancla)");
  await page.locator('[data-action="aid"][data-id="siguientes"]').click();
  await expect(page.locator("dialog h2")).toHaveText("Siguientes conquistas");
  await expect(page.locator("dialog .original-rule")).toContainText(
    "Se necesitan: 2 fichas de Raza",
  );
  await page.locator('dialog [data-action="detail"]').click();
  await expect(page.locator("dialog h2")).toHaveText("Siguientes conquistas");
  await expect(page.locator("dialog .eyebrow").nth(1)).toHaveText("Regla");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Tablero" }).click();
  await expect(page.locator("h1")).toHaveText("Tablero");
  // One group at a time: artifacts first.
  await expect(page.locator(".component-card")).toHaveCount(5);
  await page.locator('[data-action="board-tab"][data-tab="lugares"]').click();
  await expect(page.locator(".component-card")).toHaveCount(7);
  await expect(
    page.locator('[data-action="board-tab"][data-tab="lugares"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await page.locator('.component-card[data-id="pozo-eternidad"]').click();
  await expect(page.locator("dialog .original-heading")).toHaveText([
    "Hoja de ayuda",
    "Reglamento",
  ]);
  await page.keyboard.press("Escape");
  await page.locator('[data-action="board-tab"][data-tab="terrenos"]').click();
  await expect(page.locator(".component-card")).toHaveCount(0);
  await expect(page.locator(".terrain-card")).toHaveCount(6);
  const forests = page.locator(".terrain-card", { hasText: "Bosques" });
  await expect(forests.locator(".mini-chip")).toContainText([
    "Elfos de la noche",
    "Forestales",
  ]);
  await page.locator('[data-action="board-tab"][data-tab="simbolos"]').click();
  const entry = page.locator(".symbol-row", { hasText: "Región de entrada" });
  await expect(entry.locator(".mini-chip")).toContainText(["Navegantes"]);
  await page.keyboard.press("Escape");
  expect(await noHorizontalScroll(page)).toBeTruthy();

  // Back returns to the previous section.
  await page.goBack();
  await expect(page.locator("h1")).toHaveText("Turno de juego");
  await page.goBack();
  await expect(page.locator("h1")).toHaveText("¿Qué hace esta combinación?");
  expect(errors).toEqual([]);
});
