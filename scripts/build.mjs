import { mkdir, cp, rm, readFile, writeFile } from "node:fs/promises";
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
