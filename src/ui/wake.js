// Keeps the screen on while there is a game on the table: the phone sits there
// between turns and should not lock. The browser lets go of it whenever the
// page is hidden, so it is asked for again when the page comes back.
let wanted = false;
let lock = null;
let asking = false;

async function ask() {
  if (!wanted || lock || asking || document.visibilityState !== "visible")
    return;
  if (!("wakeLock" in navigator)) return;
  asking = true;
  try {
    lock = await navigator.wakeLock.request("screen");
    lock.addEventListener("release", () => (lock = null));
    // Not wanted any more while it was being granted.
    if (!wanted) release();
  } catch {
    // Refused (battery saver, permissions): the screen behaves as usual.
  } finally {
    asking = false;
  }
}

function release() {
  const held = lock;
  lock = null;
  held?.release().catch(() => {});
}

/** Keep the screen on (`true`) or let it turn off as usual (`false`). */
export function keepAwake(on) {
  wanted = on;
  if (on) ask();
  else release();
}

document.addEventListener("visibilitychange", ask);
