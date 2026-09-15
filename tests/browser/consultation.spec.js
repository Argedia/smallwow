import { test, expect } from "@playwright/test";

const history = (page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("smallwow.consultations.v1")),
  );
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

test("one-screen consultation saves, recalls and removes pairs across reloads and tabs", async ({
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
  await expect(
    page.locator(
      '[data-action="setup"], [data-action="take"], [data-action="manage"], .sidebar',
    ),
  ).toHaveCount(0);
  await choose(page, "race", "orcos", "Orcs");
  await choose(page, "power", "forestales", "forest");
  await page.getByRole("button", { name: "Ver efectos" }).click();
  await expect(page.locator(".combo-total")).toContainText("6 + 4 = 10");
  await expect(page.locator(".effects")).toContainText(
    "cada región de la Alianza",
  );
  await expect(page.locator(".history-row")).toHaveCount(1);
  expect(await history(page)).toEqual({
    version: 1,
    pairs: [{ raceId: "orcos", powerId: "forestales" }],
  });
  await page.screenshot({
    path: info.outputPath("consultation.png"),
    fullPage: true,
  });
  await page.reload();
  await expect(page.locator(".combo-total")).toContainText("10");
  await consult(page, "elfos-noche", "acuartelados");
  await page.getByText("¿Qué pasa en Declive?", { exact: true }).click();
  await expect(page.locator(".decline-info")).toContainText(
    "Muros de fuegos fatuos",
  );
  await expect(page.locator(".decline-info")).toContainText(
    "Fuertes existentes",
  );
  await page
    .locator('[data-action="recall"][data-key="orcos:forestales"]')
    .click();
  await expect(page.locator(".effect-card").first()).toContainText("Orcos");
  await expect(page.locator(".history-row")).toHaveCount(2);
  expect((await history(page)).pairs[0]).toEqual({
    raceId: "orcos",
    powerId: "forestales",
  });
  await page
    .locator('[data-action="forget"][data-key="elfos-noche:acuartelados"]')
    .click();
  await expect(page.locator(".history-row")).toHaveCount(1);
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/");
  await expect(reopened.locator(".history-row")).toHaveCount(1);
  await expect(reopened.locator(".effect-card").first()).toContainText("Orcos");
  expect(errors).toEqual([]);
});

test("readable mobile controls, original rule drawer and responsive layout", async ({
  page,
}, info) => {
  await page.goto("/");
  await consult(page, "enanos", "montaraces");
  await page
    .locator(".effect-card")
    .first()
    .getByRole("button", { name: "Regla completa" })
    .click();
  await expect(page.locator("dialog h2")).toHaveText("Enanos");
  await expect(page.locator(".original-rule")).toContainText("2 fichas menos");
  await expect(page.locator(".original-rule")).toBeVisible();
  await expect(page.locator('dialog details')).toHaveCount(0);
  await expect(page.locator('.detail-summary')).toHaveCount(0);
  await expect(page.locator(".source-link")).toHaveAttribute(
    "href",
    "/sb_rules_es.pdf#page=6",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).not.toBeVisible();
  await page.locator('.effect-card p').first().click();
  await expect(page.locator('.original-rule')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  const buttonBox = await page
    .getByRole("button", { name: "Ver efectos" })
    .boundingBox();
  expect(buttonBox.height).toBeGreaterThanOrEqual(44);
  const fontSize = await page
    .locator(".effect-card p")
    .first()
    .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);
  if (info.project.name === "mobile") {
    await page.setViewportSize({ width: 320, height: 740 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await page.getByRole("button", { name: "Nueva consulta" }).click();
  await expect(page.locator(".effects")).toHaveCount(0);
  await expect(page.locator(".history-row")).toHaveCount(1);
});

test("old game data remains untouched and corrupt consultation history is recoverable", async ({
  page,
}) => {
  await page.addInitScript(() => {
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
