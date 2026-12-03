import test from "node:test";
import assert from "node:assert/strict";
import { createGlyphs } from "../src/game/glyphs.js";

const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const glyphs = createGlyphs(esc);
const icons = (html) => [...html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);

test("the anchor replaces '(ancla)' without doubling the icon", () => {
  const html = glyphs(
    "Entra por una Región de entrada (ancla) de cualquier isla.",
  );
  assert.deepEqual(icons(html), ["assets/icons/entrada.webp"]);
  assert.doesNotMatch(html, /\(ancla\)/);
  assert.match(html, /Región de entrada<\/span> de cualquier isla/);
});

test("a bare 'ancla' becomes the icon with an accessible name", () => {
  const html = glyphs("El ancla marca la entrada.");
  assert.match(html, /^El <img[^>]+alt="ancla"[^>]*> marca/);
  assert.equal(icons(html).length, 2);
});

test("terrain pairs get one icon and plain text is still escaped", () => {
  assert.deepEqual(icons(glyphs("Conquista Mares y Lagos.")), [
    "assets/terrain/mares.webp",
  ]);
  assert.equal(glyphs("2 fichas < 3 & <b>"), "2 fichas &lt; 3 &amp; &lt;b&gt;");
  // Words that merely contain a term are left alone.
  assert.deepEqual(icons(glyphs("Marca la marea del lugarteniente.")), []);
});
