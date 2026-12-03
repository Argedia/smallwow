// The one dialog of the app (#modal): consultations, pickers and Mesa sheets.
// It draws the top bar (section, "‹ Volver", "×"), keeps the dialogs it was
// opened from to go back to, keeps a sheet's head fixed while its content
// scrolls, and closes with a swipe down on phones or a tap outside.

const modal = document.querySelector("#modal");
export const dialogElement = modal;

// What the dialog shows now, and the dialogs it was opened from.
let shown = null; // { body, variant, eyebrow, onReopen }
let stack = [];
const closeListeners = new Set();

/** Run `listener` whenever the dialog closes (to drop half-finished work). */
export const onDialogClose = (listener) => closeListeners.add(listener);

export function closeDialog() {
  stack = [];
  modal.close();
}

/**
 * Show `body` in the dialog. `variant`: "detail-drawer" (side panel on
 * desktop) or "selector-sheet" (centered on desktop); both are bottom sheets
 * on phones. `onReopen` runs when "Volver" brings this dialog back (a picker
 * redraws its results).
 */
export function openDialog(
  body,
  variant = "",
  eyebrow = "CONSULTA DE REGLAS",
  { onReopen } = {},
) {
  shown = { body, variant, eyebrow, onReopen };
  modal.className = variant;
  modal.style.transform = "";
  const back = stack.length
    ? '<button class="icon-button dialog-back" data-action="dialog-back" aria-label="Volver" title="Volver">‹</button>'
    : "";
  modal.innerHTML = `<div class="dialog-top">${back}<span class="eyebrow">${eyebrow}</span><button class="icon-button" data-action="close" aria-label="Cerrar">×</button></div>${body}`;
  // A dialog with a `.dialog-head` (title and what defines it) keeps it fixed
  // under the top bar; only what follows scrolls. A line marks the cut once
  // the content has moved.
  const head = modal.querySelector(":scope > .dialog-head");
  if (head) {
    const scroll = document.createElement("div");
    scroll.className = "dialog-scroll";
    while (head.nextSibling) scroll.append(head.nextSibling);
    modal.append(scroll);
    modal.classList.add("has-head");
    scroll.addEventListener(
      "scroll",
      () => head.classList.toggle("scrolled", scroll.scrollTop > 0),
      { passive: true },
    );
  }
  modal.scrollTop = 0;
  if (!modal.open) modal.showModal();
}

/** What scrolls in the open dialog: its content area, or the whole dialog. */
export const dialogScroller = () =>
  modal.querySelector(":scope > .dialog-scroll") ?? modal;

/** Keep the current dialog to come back to before opening another over it. */
export function pushDialog() {
  if (modal.open && shown)
    stack.push({ ...shown, scroll: dialogScroller().scrollTop });
}

function backDialog() {
  const previous = stack.pop();
  if (!previous) return;
  openDialog(previous.body, previous.variant, previous.eyebrow, previous);
  previous.onReopen?.();
  dialogScroller().scrollTop = previous.scroll;
}

/**
 * Run `open`, which opens a dialog over the current one: the current one is
 * kept for "Volver". If nothing new opened (unknown id, error), there is no
 * step to go back to.
 */
export function openOver(open) {
  const before = shown;
  pushDialog();
  try {
    return open();
  } finally {
    if (shown === before) stack.pop();
  }
}

export const dialogActions = {
  close: closeDialog,
  "dialog-back": backDialog,
};

// Closing abandons anything half-finished. The event is asynchronous: skip it
// if another dialog was opened in the meantime.
modal.addEventListener("close", () => {
  if (modal.open) return;
  shown = null;
  stack = [];
  modal.replaceChildren(); // no hidden copies of buttons left behind
  for (const listener of closeListeners) listener();
});

// A tap on the backdrop closes it.
modal.addEventListener("click", (event) => {
  if (event.target !== modal) return;
  const bounds = modal.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    closeDialog();
});

// Swipe down on a bottom sheet to close it, only from the top of what scrolls
// (the content under a fixed head).
const sheetQuery = matchMedia("(max-width: 760px)");
let swipe;
modal.addEventListener(
  "touchstart",
  (event) => {
    swipe =
      sheetQuery.matches &&
      dialogScroller().scrollTop <= 0 &&
      event.touches.length === 1
        ? { startY: event.touches[0].clientY, distance: 0 }
        : undefined;
  },
  { passive: true },
);
modal.addEventListener(
  "touchmove",
  (event) => {
    if (!swipe) return;
    swipe.distance = event.touches[0].clientY - swipe.startY;
    if (swipe.distance < 0 || dialogScroller().scrollTop > 0) {
      swipe = undefined;
      modal.style.transform = "";
      return;
    }
    modal.style.transform = `translateY(${swipe.distance}px)`;
  },
  { passive: true },
);
modal.addEventListener("touchend", () => {
  if (!swipe) return;
  const shouldClose = swipe.distance > 90;
  swipe = undefined;
  modal.style.transform = "";
  if (shouldClose) closeDialog();
});
modal.addEventListener("touchcancel", () => {
  swipe = undefined;
  modal.style.transform = "";
});
