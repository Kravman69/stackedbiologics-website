import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "./src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const db = new DatabaseSync(":memory:");
db.exec(readFileSync(join(here, "schema.sql"), "utf8"));

function d1(database) {
  return {
    prepare(sql) {
      const exec = (args) => {
        const stmt = database.prepare(sql);
        return {
          async first() { return stmt.get(...args) ?? null; },
          async run() { stmt.run(...args); return { success: true }; },
          async all() { return { results: stmt.all(...args) }; },
        };
      };
      return { bind(...args) { return exec(args); }, ...exec([]) };
    },
  };
}

const env = {
  DB: d1(db),
  ADMIN_TOKEN: process.env.ADMIN_TOKEN || "local-admin-token",
};

const port = Number(process.env.PORT || 8787);
const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  const request = new Request("http://127.0.0.1:" + port + req.url, {
    method: req.method,
    headers: req.headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
  });
  const response = await worker.fetch(request, env);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
});

server.listen(port, "127.0.0.1", () => {
  console.log("arcade api on http://127.0.0.1:" + port);
});
