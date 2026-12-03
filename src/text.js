/** Accent-free, lower-case text for searching and matching. */
export const normalize = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** "1 cambio", "3 cambios": a count with its noun (`many` when not just +s). */
export const plural = (count, one, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;
