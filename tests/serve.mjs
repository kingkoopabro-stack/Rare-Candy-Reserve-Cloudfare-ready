// Local preview server for the Playwright harness (Dec 19, 2026).
// Serves the exact preview/staging branch folder (the repo root, one
// level up) on http://127.0.0.1:8788 with Cache-Control: no-store on
// every response, so the VM proxy never gets a say and no stale file
// can slip in. /api/* paths get benign local stubs — the real API is
// Cloudflare Functions + D1 and does not run here; the stubs keep the
// pages' own code paths exercised without fake 404 noise.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PORT = 8788;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64"
);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:8788");
  const base = { "Cache-Control": "no-store" };
  if (url.pathname === "/api/images") {
    res.writeHead(200, { ...base, "Content-Type": "image/png" });
    res.end(PNG_1PX);
    return;
  }
  if (url.pathname === "/api/radio-settings") {
    res.writeHead(200, { ...base, "Content-Type": "application/json" });
    res.end(JSON.stringify({ settings: { live_mode: "live" } }));
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    res.writeHead(200, { ...base, "Content-Type": "application/json" });
    res.end("{}");
    return;
  }
  let path = decodeURIComponent(url.pathname);
  if (path.endsWith("/")) path += "index.html";
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403, base);
    res.end("forbidden");
    return;
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, {
      ...base,
      "Content-Type": MIME[extname(file).toLowerCase()] || "application/octet-stream",
    });
    res.end(data);
  } catch {
    res.writeHead(404, { ...base, "Content-Type": "text/plain" });
    res.end("not found");
  }
});

server.listen(PORT, "127.0.0.1", () =>
  console.log(`preview server http://127.0.0.1:${PORT} serving ${ROOT}`)
);
