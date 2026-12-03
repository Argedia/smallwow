// Where each screen was left, and what stays stuck at the top while scrolling.

/**
 * `screenKey()` names the screen now shown: every section and every tab
 * inside it (Mesa tabs, encyclopedia groups) keeps its own scroll position.
 */
export function createScroll(app, screenKey) {
  const memory = new Map();

  function remember() {
    memory.set(screenKey(), window.scrollY);
  }
  /** Back to where this screen was left; `fallback` the first time. */
  function restore(fallback = () => window.scrollTo(0, 0)) {
    const saved = memory.get(screenKey());
    if (saved === undefined) fallback();
    else window.scrollTo(0, saved);
  }
  /**
   * First visit to a tab while the page is scrolled past its start: show the
   * panel from its first row, right under what stays stuck at the top (the
   * Mesa tabs, or the encyclopedia search).
   */
  function toPanelStart() {
    const panel = app.querySelector(".board-panel, #encyclopedia-body");
    const stuck = app.querySelector(".sticky-bar");
    if (!panel || !stuck) return;
    const below =
      (parseFloat(getComputedStyle(stuck).top) || 0) + stuck.offsetHeight + 4;
    const target = Math.max(
      0,
      panel.getBoundingClientRect().top + window.scrollY - below,
    );
    if (window.scrollY > target) window.scrollTo(0, target);
  }

  // On phones the encyclopedia tabs scroll sideways. Keep the strip where it
  // was (`from`) and scroll only as much as needed to show the selected tab.
  function revealBoardTab(from = 0) {
    const tab = app.querySelector('.encyclopedia-tabs [aria-pressed="true"]');
    if (!tab) return;
    const strip = tab.parentElement;
    const pad = 4;
    const left =
      tab.getBoundingClientRect().left -
      strip.getBoundingClientRect().left +
      strip.scrollLeft;
    const start = left - pad;
    const end = left + tab.offsetWidth + pad - strip.clientWidth;
    strip.scrollLeft = Math.min(Math.max(from, end), start);
  }

  // Desktop keeps the top bar stuck at the top; sticky parts sit under it.
  function measureHeader() {
    const header = app.querySelector(".header");
    document.documentElement.style.setProperty(
      "--header-h",
      `${header?.offsetHeight ?? 0}px`,
    );
  }
  window.addEventListener("resize", measureHeader);
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  return { remember, restore, toPanelStart, revealBoardTab, measureHeader };
}
