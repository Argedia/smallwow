import { test, expect } from "@playwright/test";

const isPhone = (info) => info.project.name.startsWith("mobile");
const noHorizontalScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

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
  await expect(page.locator("h1")).toHaveText("Mesa");
  expect(errors).toEqual([]);
});
