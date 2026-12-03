import { mkdir, cp, rm, readFile, writeFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
const root = process.cwd();
const output = path.resolve(root, "dist");
if (path.dirname(output) !== root || path.basename(output) !== "dist") {
  throw new Error("La distribución debe estar dentro del proyecto.");
}
// Base path for the deployed site (e.g. "/smallwow/" on GitHub Pages project sites).
// Root deployments (custom domain or user/org site) can leave this as "/".
const basePath = process.env.BASE_PATH || "/";
// Remove only this project's generated distribution, including retired screens.
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of [
  "index.html",
  "sw.js",
  "src",
  "assets",
  "sb_rules_es.pdf",
  "sb_helper_es.pdf",
])
  await cp(file, `dist/${file}`, { recursive: true });
const indexPath = path.join(output, "index.html");
const html = await readFile(indexPath, "utf-8");
await writeFile(
  indexPath,
  html.replace('<base href="/" />', `<base href="${basePath}" />`),
);
console.log(`Aplicación estática generada en dist/ (base: ${basePath})`);

// Version the service worker's image cache by the content of assets/, so a
// deploy that changes any image replaces the cached copies.
const hash = createHash("sha256");
const entries = await readdir(path.join(root, "assets"), { recursive: true });
for (const entry of entries.sort()) {
  const file = path.join(root, "assets", entry);
  try {
    hash.update(entry.replaceAll("\\", "/"));
    hash.update(await readFile(file));
  } catch (error) {
    if (error.code !== "EISDIR") throw error;
  }
}
const version = hash.digest("hex").slice(0, 12);
const swPath = path.join(output, "sw.js");
const sw = await readFile(swPath, "utf-8");
await writeFile(
  swPath,
  sw.replace('const VERSION = "dev";', `const VERSION = "${version}";`),
);
console.log(`Caché de imágenes: ${version}`);
