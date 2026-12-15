import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PORT = 5173;
const PUBLIC_DIR = path.resolve("public");
const HTML_FILE = path.join(PUBLIC_DIR, "dev-server-offline.html");
const CSS_FILE = path.join(PUBLIC_DIR, "dev-server-offline.css");

const server = http.createServer((req, res) => {
  const urlPath = req.url ?? "/";

  if (urlPath.endsWith("dev-server-offline.css")) {
    fs.readFile(CSS_FILE, "utf8", (err, content) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("CSS introuvable");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/css; charset=utf-8" });
      res.end(content);
    });
    return;
  }

  fs.readFile(HTML_FILE, "utf8", (err, content) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Le serveur de développement (npm run dev) n'est pas lancé.");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(
    `Serveur de secours actif sur http://localhost:${PORT} (npm run dev arrêté)`,
  );
});
