/** Accent-free, lower-case text for searching and matching. */
export const normalize = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
