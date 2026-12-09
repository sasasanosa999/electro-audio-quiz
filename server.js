const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 8765;
const ROOT = __dirname;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png"
};

function buildQuizPayload() {
  const categoriesRaw = fs.readFileSync(path.join(ROOT, "data", "categories.json"), "utf8");
  const catalog = JSON.parse(categoriesRaw);
  const setsDir = path.join(ROOT, "data", "sets");
  const setFiles = fs
    .readdirSync(setsDir)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const sets = [];
  for (const file of setFiles) {
    try {
      const raw = fs.readFileSync(path.join(setsDir, file), "utf8");
      sets.push(JSON.parse(raw));
    } catch (err) {
      console.error(`Failed to parse ${file}:`, err.message);
    }
  }
  return { modes: catalog.modes, sets };
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];

  if (urlPath === "/api/quizzes") {
    try {
      const payload = buildQuizPayload();
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      });
      res.end(JSON.stringify(payload));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  const relPath = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const filePath = path.resolve(ROOT, relPath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(data);
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Electro & Audio Quest running at http://127.0.0.1:${PORT}`);
});
