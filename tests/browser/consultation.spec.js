import { test, expect } from "@playwright/test";

const isPhone = (info) => info.project.name.startsWith("mobile");
const noHorizontalScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

// A table with one market pair, so its consultation can be opened.
async function seed(page, market) {
  await page.goto("/");
  await page.evaluate((rows) => {
    localStorage.setItem(
      "smallwow.table.v1",
      JSON.stringify({
        version: 1,
        players: 3,
        market: [...rows, ...Array(6 - rows.length).fill(null)],
        inPlay: [],
        components: [],
      }),
    );
  }, market);
  await page.reload();
}

test("a market pair's consultation shows effects, rules and Decline", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await seed(page, [
    { raceId: "orcos", powerId: "forestales" },
    { raceId: "elfos-noche", powerId: "acuartelados" },
  ]);
  await page
    .locator('[data-action="pair"][data-from="market"][data-index="1"]')
    .click();
  await expect(page.locator("dialog h2")).toHaveText(
    "Elfos de la noche + Acuartelados",
  );
  await expect(page.locator("dialog .pair-half")).toHaveCount(2);
  const fontSize = await page
    .locator("dialog .pair-half p")
    .first()
    .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);
  // Summaries carry game symbols (the forest tile next to "Bosques").
  await expect(
    page.locator('dialog .pair-half img.glyph[src$="bosques.webp"]'),
  ).toHaveCount(1);
  await page.getByText("¿Qué pasa en Declive?", { exact: true }).click();
  await expect(page.locator(".decline-info")).toContainText(
    "Muros de fuegos fatuos",
  );
  await expect(page.locator(".decline-info")).toContainText(
    "Fuertes existentes",
  );

  // Full rule text from the rulebook.
  await page
    .locator("dialog .pair-half")
    .first()
    .getByRole("button", { name: "Regla completa" })
    .click();
  await expect(page.locator("dialog h2")).toHaveText("Elfos de la noche");
  expect(
    await page.locator(".source-link").evaluate((link) => link.href),
  ).toMatch(/\/sb_rules_es\.pdf#page=6$/);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).not.toBeVisible();

  const choose = await page
    .locator('[data-action="take"][data-index="0"]')
    .boundingBox();
  expect(choose.height).toBeGreaterThanOrEqual(40);
  expect(await noHorizontalScroll(page)).toBeTruthy();
  if (isPhone(info)) {
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await noHorizontalScroll(page)).toBeTruthy();
  }
  expect(errors).toEqual([]);
});

test("the picker is a bottom sheet on phones and keeps its search in view", async ({
  page,
}, info) => {
  await seed(page, []);
  await page.locator('[data-action="fill-market"][data-index="0"]').click();
  const search = page.locator("#selector-query");
  await expect(search).toHaveAttribute("type", "search");
  if (isPhone(info)) {
    // Opening the picker must not pop up the keyboard over the list.
    await expect(search).not.toBeFocused();
    const sheet = await page.locator("dialog").boundingBox();
    const viewport = page.viewportSize();
    expect(Math.round(sheet.y + sheet.height)).toBe(viewport.height);
    expect(Math.round(sheet.width)).toBe(viewport.width);
    await page.locator("dialog").evaluate((dialog) => (dialog.scrollTop = 800));
    await expect(search).toBeInViewport();
  } else {
    await expect(search).toBeFocused();
  }
  // Search matches Spanish and English names and effects.
  await search.fill("Orcs");
  await expect(page.locator(".selector-card")).toHaveCount(1);
  await search.fill("");
  const kobolds = page.locator('.selector-card[data-id="kobolds"]');
  await expect(kobolds.locator('img.glyph[src$="cavernas.webp"]')).toHaveCount(
    1,
  );
});
