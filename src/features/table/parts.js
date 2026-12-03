// Small pieces shared by the Mesa screen and its sheets.
import { seatName } from "./model/table.js";
import { esc } from "../../lib/html.js";
import { plural } from "../../lib/text.js";

/** What a market row costs: the top one is free, then one coin per row. */
export const cost = (index) =>
  index === 0 ? "Gratis" : plural(index, "moneda");

/** The player's name, on the right of their row. */
export const seatTag = (state, seat) =>
  `<span class="seat-tag">${esc(seatName(state, seat))}</span>`;
