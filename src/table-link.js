// Shared links: the setup in readable parameters and the history packed in
// bits, so one QR carries a whole game; and how a shared table relates to
// the one on this device.
import {
  VERSION,
  FIELDS,
  TYPES,
  CODECS,
  checkSetup,
  checkAction,
  actionKey,
  derive,
} from "./table.js";
import { decodeSnapshotLink } from "./table-legacy.js";

// Version 3: the setup in readable parameters and the history packed in
// bits, then Base64URL without padding. History: 12 bits with the number of
// changes, then per change 3 bits for its kind and its fields
// (slot 3, seat 3, race 5, power 5, artifact or place 4, Decline 1).

const COUNT_BITS = 12;
const TYPE_BITS = 3;

function bitWriter() {
  const bytes = [];
  let length = 0;
  return {
    bytes,
    put(value, width) {
      for (let bit = width - 1; bit >= 0; bit--) {
        if (length % 8 === 0) bytes.push(0);
        if ((value >>> bit) & 1)
          bytes[bytes.length - 1] |= 0x80 >>> (length % 8);
        length++;
      }
    },
  };
}
function bitReader(bytes) {
  let position = 0;
  return {
    get(width) {
      let value = 0;
      for (let i = 0; i < width; i++) {
        if (position >= bytes.length * 8)
          throw new Error("El historial está incompleto.");
        value =
          (value << 1) | ((bytes[position >> 3] >>> (7 - (position & 7))) & 1);
        position++;
      }
      return value;
    },
    rest: () => bytes.length * 8 - position,
  };
}

const toBase64Url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
function fromBase64Url(text) {
  if (!/^[A-Za-z0-9_-]*$/.test(text))
    throw new Error("El historial no es válido.");
  const binary = atob(
    text.replace(/-/g, "+").replace(/_/g, "/") +
      "===".slice((text.length + 3) % 4),
  );
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function encodeHistory(history) {
  if (history.length >= 2 ** COUNT_BITS)
    throw new Error("El historial es demasiado largo para un enlace.");
  const out = bitWriter();
  out.put(history.length, COUNT_BITS);
  for (const action of history) {
    out.put(TYPES.indexOf(action.type), TYPE_BITS);
    for (const field of FIELDS[action.type])
      out.put(CODECS[field].encode(action[field]), CODECS[field].width);
  }
  return toBase64Url(out.bytes);
}

export function decodeHistory(text) {
  const bits = bitReader(fromBase64Url(text));
  const count = bits.get(COUNT_BITS);
  const history = [];
  for (let n = 0; n < count; n++) {
    const type = TYPES[bits.get(TYPE_BITS)];
    if (!type) throw new Error("El historial no es válido.");
    const action = { type };
    for (const field of FIELDS[type])
      action[field] = CODECS[field].decode(bits.get(CODECS[field].width));
    history.push(checkAction(action));
  }
  // Only the zeros that complete the last byte may remain.
  if (bits.rest() >= 8 || (bits.rest() && bits.get(bits.rest())))
    throw new Error("El historial no es válido.");
  return history;
}

export function encodeShare(table) {
  const { id, players, mode, names, seed } = table.setup;
  const params = new URLSearchParams({
    v: String(VERSION),
    id,
    j: String(players),
    m: mode,
  });
  if (seed !== null) params.set("s", seed.toString(36));
  if (names) params.set("n", names.join(","));
  params.set("h", encodeHistory(table.history));
  return params.toString();
}

/**
 * The table in a shared link's parameters (from the address fragment, or
 * the query of version-2 links), or null when there is none. Throws if it is
 * broken or the history breaks the rules.
 */
export function decodeShare(search) {
  const params = new URLSearchParams(search);
  const version = params.get("v");
  if (version === "2") return decodeSnapshotLink(params);
  if (version !== String(VERSION)) return null;
  const seed = params.has("s") ? parseInt(params.get("s"), 36) : null;
  const table = {
    version: VERSION,
    setup: checkSetup({
      id: params.get("id"),
      players: Number(params.get("j")),
      mode: params.get("m"),
      names: params.has("n") ? params.get("n").split(",") : null,
      seed,
    }),
    history: decodeHistory(params.get("h") ?? ""),
  };
  derive(table);
  return table;
}

/**
 * How a shared table relates to the one on this device:
 * - empty: nothing to lose here (no setup or no changes yet).
 * - other: a different table (another id).
 * - setup: same table, different players, names or market (`reasons`).
 * - same: identical history.
 * - behind: the link is older (`ahead`: changes only here).
 * - ahead: the link has `pending` changes after this device's history.
 * - diverged: both have changes after the first `common` ones.
 */
export function compare(local, shared) {
  if (!local.setup || !local.history.length) return { kind: "empty" };
  if (local.setup.id !== shared.setup.id) return { kind: "other" };
  const reasons = setupDifferences(local.setup, shared.setup);
  if (reasons.length) return { kind: "setup", reasons };
  const mine = local.history.map(actionKey);
  const theirs = shared.history.map(actionKey);
  let common = 0;
  while (
    common < mine.length &&
    common < theirs.length &&
    mine[common] === theirs[common]
  )
    common++;
  if (common === mine.length && common === theirs.length)
    return { kind: "same" };
  if (common === theirs.length)
    return { kind: "behind", ahead: mine.length - common };
  if (common === mine.length)
    return { kind: "ahead", pending: theirs.length - common };
  return {
    kind: "diverged",
    common,
    local: mine.length,
    shared: theirs.length,
  };
}

function setupDifferences(local, shared) {
  const reasons = [];
  if (local.players !== shared.players)
    reasons.push(
      `jugadores: ${local.players} aquí, ${shared.players} en el enlace`,
    );
  if (local.mode !== shared.mode || local.seed !== shared.seed)
    reasons.push("el mercado se reparte de otra forma");
  else if ((local.names ?? []).join(",") !== (shared.names ?? []).join(","))
    reasons.push("los nombres no coinciden");
  return reasons;
}
