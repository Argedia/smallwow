import http from "node:http";
import { readFile } from "node:fs/promises";
import { watch } from "node:fs";
import path from "node:path";
const root = process.cwd();
const dev = process.env.NODE_ENV !== "production";
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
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
  for (const dir of ["src", "assets", "."]) {
    watch(path.resolve(root, dir), { recursive: true }, () => {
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
        !/^(index\.html|src\/[^.][\w/.-]+|assets\/[\w/.-]+|sb_(rules|helper)_es\.pdf)$/.test(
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
        res.end(body.toString("utf-8").replace("</body>", LIVERELOAD_SCRIPT + "</body>"));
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
