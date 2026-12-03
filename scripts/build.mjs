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
  "manifest.webmanifest",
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

// Content hash of some files of dist/, by their paths relative to it.
async function contentHash(files) {
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update(await readFile(path.join(output, file)));
  }
  return hash.digest("hex").slice(0, 12);
}
const filesIn = async (folder) =>
  (
    await readdir(path.join(output, folder), {
      recursive: true,
      withFileTypes: true,
    })
  )
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path
        .relative(output, path.join(entry.parentPath, entry.name))
        .replaceAll("\\", "/"),
    )
    .sort();

// The service worker stores the app (page, code, styles, data) when it
// installs, versioned by their content: a deploy that changes any of them
// installs the new version. Images (the .webp the app shows) get their own
// cache, versioned by assets/, so it survives deploys that change no image.
const appFiles = [
  "index.html",
  "manifest.webmanifest",
  ...(await filesIn("src")),
];
const appVersion = await contentHash(appFiles);
const imageFiles = (await filesIn("assets")).filter((file) =>
  file.endsWith(".webp"),
);
const version = await contentHash(await filesIn("assets"));
const swPath = path.join(output, "sw.js");
let sw = await readFile(swPath, "utf-8");
for (const [placeholder, value] of [
  ['const VERSION = "dev";', `const VERSION = "${version}";`],
  ['const APP_VERSION = "dev";', `const APP_VERSION = "${appVersion}";`],
  ["const APP_FILES = [];", `const APP_FILES = ${JSON.stringify(appFiles)};`],
  [
    "const IMAGE_FILES = [];",
    `const IMAGE_FILES = ${JSON.stringify(imageFiles)};`,
  ],
]) {
  if (!sw.includes(placeholder)) throw new Error(`sw.js: falta ${placeholder}`);
  sw = sw.replace(placeholder, value);
}
await writeFile(swPath, sw);
console.log(
  `Service worker: ${appFiles.length} archivos de la app (${appVersion}), ${imageFiles.length} imágenes (${version})`,
);
