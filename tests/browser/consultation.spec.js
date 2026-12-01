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
  // Tokens and faction once, for the pair; names only in the title and rows.
  await expect(page.locator("dialog .pair-meta .token-chip")).toHaveText(
    "7 fichas",
  );
  await expect(page.locator("dialog .pair-meta .faction-chip")).toHaveText(
    "Alianza",
  );
  await expect(page.locator("dialog .pair-half")).toHaveCount(2);
  const halves = page.locator("dialog .pair-half");
  const fontSize = await halves
    .locator(".pair-half-effect")
    .first()
    .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);
  // Summaries carry game symbols (the forest tile next to "Bosques").
  await expect(halves.locator('img.glyph[src$="bosques.webp"]')).toHaveCount(1);
  // Decline, visible under the half it belongs to.
  await expect(halves.nth(0).locator(".pair-half-decline")).toContainText(
    "Muros de fuegos fatuos",
  );
  await expect(halves.nth(1).locator(".pair-half-decline")).toContainText(
    "Fuertes existentes",
  );
  await expect(page.locator("dialog .decline-none")).toHaveCount(0);
  // Removing is a correction: a text button, not a second big button.
  await expect(page.locator('dialog [data-action="unmarket"]')).toHaveClass(
    /text-button/,
  );

  // Each row opens the full rule text from the rulebook.
  await halves.first().click();
  await expect(page.locator("dialog h2")).toHaveText("Elfos de la noche");
  expect(
    await page.locator(".source-link").evaluate((link) => link.href),
  ).toMatch(/\/sb_rules_es\.pdf#page=6$/);
  // A related rule opens on top; "Volver" walks back one step at a time.
  const back = page.locator('dialog [data-action="dialog-back"]');
  await page.locator('dialog .related [data-action="detail"]').first().click();
  await back.click();
  await expect(page.locator("dialog h2")).toHaveText("Elfos de la noche");
  await back.click();
  await expect(page.locator("dialog h2")).toHaveText(
    "Elfos de la noche + Acuartelados",
  );
  await expect(back).toHaveCount(0);
  await halves.first().click();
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
  // From the power step, "Volver" returns to the races.
  await page.locator('dialog [data-id="orcos"]').click();
  await expect(page.locator("dialog h2")).toHaveText("Poder para Orcos");
  await page.locator('dialog [data-action="dialog-back"]').click();
  await expect(page.locator("dialog h2")).toHaveText("Elegir raza");
  await expect(page.locator("dialog .pick-tile")).toHaveCount(16);
  // Search matches Spanish and English names; tiles are art and name only.
  await search.fill("Orcs");
  await expect(page.locator("dialog .pick-tile")).toHaveText(["Orcos"]);
  await search.fill("");
  await expect(page.locator("dialog .pick-tile")).toHaveCount(16);
  expect(await noHorizontalScroll(page)).toBeTruthy();
});
