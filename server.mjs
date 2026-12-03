import http from "node:http";
import { readFile } from "node:fs/promises";
import { readdirSync, statSync, watch } from "node:fs";
import path from "node:path";
const root = process.cwd();
const dev = process.env.NODE_ENV !== "production";
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".pdf": "application/pdf",
};

const reloadClients = new Set();
const LIVERELOAD_SCRIPT = `<script>new EventSource("/__livereload").onmessage=()=>location.reload();</script>`;

function broadcastReload() {
  for (const res of reloadClients) res.write("data: reload\n\n");
}

if (dev) {
  let timer = null;
  // On Windows, fs.watch also reports reads (last-access updates), so serving an
  // image would reload every open page. Reload only when a file's mtime changes.
  const seen = new Map();
  const changed = (file) => {
    let stamp;
    try {
      stamp = statSync(file).mtimeMs;
    } catch {
      stamp = "deleted";
    }
    if (seen.get(file) === stamp) return false;
    seen.set(file, stamp);
    return true;
  };
  const prime = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) prime(file);
      else changed(file);
    }
  };
  // Watch only served files; watching "." would also walk node_modules and test-results.
  for (const target of ["src", "assets", "index.html"]) {
    const base = path.resolve(root, target);
    const isFile = target === "index.html";
    if (isFile) changed(base);
    else prime(base);
    watch(base, { recursive: !isFile }, (_event, name) => {
      const file = isFile || !name ? base : path.join(base, name);
      if (name && !changed(file)) return;
      clearTimeout(timer);
      timer = setTimeout(broadcastReload, 100);
    });
  }
}

http
  .createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      if (dev && pathname === "/__livereload") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        res.write("\n");
        reloadClients.add(res);
        req.on("close", () => reloadClients.delete(res));
        return;
      }
      const relative = pathname === "/" ? "index.html" : pathname.slice(1);
      if (relative.split(/[\\/]/).includes("..")) throw Error();
      if (
        !/^(index\.html|sw\.js|manifest\.webmanifest|src\/[^.][\w/.-]+|assets\/[\w/.-]+|sb_(rules|helper)_es\.pdf)$/.test(
          relative,
        )
      )
        throw Error();
      const file = path.resolve(root, relative);
      if (!file.startsWith(root + path.sep)) throw Error();
      const body = await readFile(file);
      const ext = path.extname(file);
      const isHtml = ext === ".html";
      res.writeHead(200, {
        "Content-Type": types[ext] || "application/octet-stream",
      });
      if (dev && isHtml) {
        res.end(
          body
            .toString("utf-8")
            .replace("</body>", LIVERELOAD_SCRIPT + "</body>"),
        );
      } else {
        res.end(body);
      }
    } catch {
      res.writeHead(404);
      res.end("No encontrado");
    }
  })
  .listen(Number(process.env.PORT || 5173), "127.0.0.1", () =>
    console.log("SmallWoW: http://localhost:" + (process.env.PORT || 5173)),
  );
