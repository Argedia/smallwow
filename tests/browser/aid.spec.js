import { test, expect } from "@playwright/test";

const isPhone = (info) => info.project.name.startsWith("mobile");
const noHorizontalScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("turn summary and encyclopedia open aid and rulebook details", async ({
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
  // One dialog: where in the turn, the topic, the official summary's wording
  // and, folded underneath, the full rulebook text.
  await expect(page.locator("dialog .eyebrow")).toHaveText(
    "TURNO · 2. CONQUISTA REGIONES",
  );
  await expect(page.locator("dialog h2")).toHaveText("Siguientes conquistas");
  await expect(page.locator("dialog .official")).toContainText(
    "Se necesitan: 2 fichas de Raza",
  );
  await expect(page.locator("dialog .official .source-link")).toContainText(
    "Resumen oficial · p. 1",
  );
  const rulebook = page.locator("dialog .rule-fold .original-rule");
  await expect(rulebook.first()).not.toBeVisible();
  await page.locator("dialog .rule-fold summary").click();
  await expect(rulebook.first()).toBeVisible();
  await expect(page.locator("dialog .rule-fold")).toContainText(
    "El jugador activo puede repetir",
  );
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Enciclopedia" }).click();
  await expect(page.locator("h1")).toHaveText("Enciclopedia");
  await expect(page).toHaveURL(/#enciclopedia$/);
  if (isPhone(info)) {
    // Phones: one row of tabs that scrolls sideways instead of wrapping.
    const strip = await page.locator(".encyclopedia-tabs").evaluate((el) => ({
      rows: new Set([...el.children].map((tab) => tab.offsetTop)).size,
      scrolls: el.scrollWidth > el.clientWidth,
    }));
    expect(strip).toEqual({ rows: 1, scrolls: true });
  }
  // No filter at first: every group, one after another.
  await expect(
    page.locator('.encyclopedia-tabs [aria-pressed="true"]'),
  ).toHaveCount(0);
  await expect(page.locator(".encyclopedia-group-head")).toHaveText([
    "Razas",
    "Poderes",
    "Artefactos",
    "Lugares",
    "Terrenos",
    "Símbolos",
    "Reglas",
  ]);
  await expect(page.locator(".board-panel .selector-card")).toHaveCount(48);
  // A tab filters one group; tapping it again shows everything.
  const races = page.locator('[data-action="board-tab"][data-tab="razas"]');
  await races.click();
  await expect(races).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".board-panel .selector-card")).toHaveCount(16);
  await expect(page.locator(".faction-group")).toHaveCount(3);
  await races.click();
  await expect(races).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".board-panel .selector-card")).toHaveCount(48);
  await races.click();
  await page.locator('.selector-card[data-id="renegados"]').click();
  // Three levels of detail: our short answer on the card, the official
  // summary's wording in the dialog (races: page 2 of the aid sheet) and the
  // full rulebook text folded underneath.
  await expect(page.locator("dialog .eyebrow")).toHaveText("RAZA");
  await expect(page.locator("dialog h2")).toHaveText("Renegados");
  await expect(page.locator("dialog .faction-chip")).toHaveText("Horda");
  await expect(page.locator("dialog .official")).toContainText(
    "Cada vez que provoquen la pérdida de 1 ficha de Raza",
  );
  await expect(page.locator("dialog .official .source-link")).toContainText(
    "Resumen oficial · p. 2",
  );
  await expect(page.locator("dialog")).not.toContainText(
    "paga 1 moneda para reclutar",
  );
  await expect(page.locator("dialog .rule-fold")).not.toHaveAttribute("open");
  // "En Declive:" only appears when there is something in Decline.
  await expect(page.locator("dialog .decline-line")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.locator('.selector-card[data-id="elfos-noche"]').click();
  await expect(page.locator("dialog .decline-line")).toContainText(
    "En Declive:",
  );
  await page.keyboard.press("Escape");
  await page.locator('[data-action="board-tab"][data-tab="poderes"]').click();
  await expect(page.locator(".board-panel .selector-card")).toHaveCount(20);
  await page
    .locator('[data-action="board-tab"][data-tab="artefactos"]')
    .click();
  await expect(page.locator(".board-panel .selector-card")).toHaveCount(5);
  await page.locator('[data-action="board-tab"][data-tab="lugares"]').click();
  await expect(page.locator(".board-panel .selector-card")).toHaveCount(7);
  await expect(
    page.locator('[data-action="board-tab"][data-tab="lugares"]'),
  ).toHaveAttribute("aria-pressed", "true");
  // The filter is remembered when coming back from another section.
  await page.getByRole("button", { name: "Turno", exact: true }).click();
  await page.getByRole("button", { name: "Enciclopedia", exact: true }).click();
  await expect(
    page.locator('[data-action="board-tab"][data-tab="lugares"]'),
  ).toHaveAttribute("aria-pressed", "true");
  // Artifacts and places: the official summary from page 1 of the aid sheet.
  await page.locator('.selector-card[data-id="pozo-eternidad"]').click();
  await expect(page.locator("dialog .eyebrow")).toHaveText("LUGAR LEGENDARIO");
  await expect(page.locator("dialog .official .source-link")).toContainText(
    "Resumen oficial · p. 1",
  );
  await page.keyboard.press("Escape");
  // General rules have no official summary: their rulebook text shows open,
  // in short paragraphs.
  await page.locator('[data-action="board-tab"][data-tab="reglas"]').click();
  await page.locator('.board-panel [data-id="declive"]').click();
  await expect(page.locator("dialog .eyebrow")).toHaveText("REGLA");
  await expect(page.locator("dialog .official")).toHaveCount(0);
  await expect(page.locator("dialog .rule-fold")).toHaveAttribute("open");
  expect(
    await page.locator("dialog .rule-fold .original-rule").count(),
  ).toBeGreaterThan(4);
  await page.keyboard.press("Escape");
  await page.locator('[data-action="board-tab"][data-tab="reglas"]').click();
  await page.locator('[data-action="board-tab"][data-tab="lugares"]').click();
  await page.locator('[data-action="board-tab"][data-tab="terrenos"]').click();
  await expect(page.locator(".board-panel .selector-card")).toHaveCount(0);
  await expect(page.locator(".terrain-card")).toHaveCount(6);
  const forests = page.locator(".terrain-card", { hasText: "Bosques" });
  await expect(forests.locator(".mini-chip")).toContainText([
    "Elfos de la noche",
    "Forestales",
  ]);
  await page.locator('[data-action="board-tab"][data-tab="simbolos"]').click();
  // The selected tab stays whole inside the strip after the redraw.
  const shown = await page.locator(".encyclopedia-tabs").evaluate((el) => {
    const tab = el
      .querySelector('[aria-pressed="true"]')
      .getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return tab.left >= box.left && tab.right <= box.right;
  });
  expect(shown).toBeTruthy();
  const entry = page.locator(".symbol-row", { hasText: "Región de entrada" });
  await expect(entry.locator(".mini-chip")).toContainText(["Navegantes"]);
  // Rulebook topics in reading order, each opening its full text.
  await page.locator('[data-action="board-tab"][data-tab="reglas"]').click();
  await expect(page.locator(".board-panel .aid-point")).toHaveCount(18);
  await expect(
    page.locator(".board-panel .aid-point strong").first(),
  ).toHaveText("Elegir Raza y Poder");
  await page.locator('.board-panel [data-id="declive"]').click();
  await expect(page.locator("dialog h2")).toHaveText("Entrar en Declive");
  await page.keyboard.press("Escape");
  await page.locator('[data-action="board-tab"][data-tab="simbolos"]').click();
  expect(await noHorizontalScroll(page)).toBeTruthy();

  // Search across every group and the rulebook; the field keeps focus while typing.
  const search = page.locator("#encyclopedia-query");
  await search.fill("montana");
  await expect(search).toBeFocused();
  await expect(page.locator(".board-tabs")).toHaveCount(0);
  await expect(page.locator(".picker-group")).toContainText(["Reglas"]);
  await expect(page.locator('.rule-results [data-id="montana"]')).toBeVisible();
  await search.fill("zzzz");
  await expect(page.locator("#encyclopedia-body")).toContainText(
    "No hay coincidencias",
  );
  await search.fill("");
  await expect(
    page.locator('[data-action="board-tab"][data-tab="simbolos"]'),
  ).toHaveAttribute("aria-pressed", "true");

  // Back returns to the previous sections, in order.
  for (const title of [
    "Turno de juego",
    "Enciclopedia",
    "Turno de juego",
    "Mesa",
  ]) {
    await page.goBack();
    await expect(page.locator("h1")).toHaveText(title);
  }
  expect(errors).toEqual([]);
});

test("the turn summary links to the races and old board links still work", async ({
  page,
}) => {
  await page.goto("/#turno");
  await page.locator('[data-action="browse"]').click();
  await expect(page.locator("h1")).toHaveText("Enciclopedia");
  await expect(
    page.locator('[data-action="board-tab"][data-tab="razas"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await page.goto("/#tablero");
  await expect(page.locator("h1")).toHaveText("Enciclopedia");
});
