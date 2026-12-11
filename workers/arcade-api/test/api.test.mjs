import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../src/index.js";

const here = dirname(fileURLToPath(import.meta.url));

function memoryDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(join(here, "../schema.sql"), "utf8"));
  return {
    prepare(sql) {
      const exec = (args) => {
        const stmt = db.prepare(sql);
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

function env() {
  return { DB: memoryDb(), ADMIN_TOKEN: "owner-secret" };
}

async function call(env, method, path, body, headers) {
  const request = new Request("https://stackedbiologics.com" + path, {
    method,
    headers: { origin: "http://127.0.0.1:8765", "content-type": "application/json", ...(headers || {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const response = await worker.fetch(request, env);
  const data = await response.json();
  return { status: response.status, data, cors: response.headers.get("access-control-allow-origin") };
}

test("register, score, public board, and admin list", async () => {
  const e = env();
  const a = await call(e, "POST", "/api/arcade/register", { name: "Ada", email: "Ada@Example.com" });
  assert.equal(a.status, 200);
  assert.equal(a.data.ok, true);
  assert.equal(a.data.name, "Ada");
  assert.equal(a.data.high_score, 0);
  assert.ok(a.data.token);
  assert.equal(a.cors, "http://127.0.0.1:8765");
  assert.equal(a.data.email, undefined);

  const again = await call(e, "POST", "/api/arcade/register", { name: "Ada Stack", email: "ada@example.com" });
  assert.equal(again.data.token, a.data.token);
  assert.equal(again.data.name, "Ada Stack");

  const b = await call(e, "POST", "/api/arcade/register", { name: "Bea", email: "bea@example.com" });
  const low = await call(e, "POST", "/api/arcade/score", { token: b.data.token, score: 1200, fighter: "ENCLO", stages_cleared: 2 });
  assert.equal(low.data.high_score, 1200);
  const high = await call(e, "POST", "/api/arcade/score", { token: a.data.token, score: 9000, fighter: "NAD+ MAX", stages_cleared: 14 });
  assert.equal(high.data.rank, 1);
  const notHigher = await call(e, "POST", "/api/arcade/score", { token: a.data.token, score: 100, fighter: "RETA SHREDDA", stages_cleared: 0 });
  assert.equal(notHigher.data.high_score, 9000);
  assert.equal(notHigher.data.improved, false);

  const board = await call(e, "GET", "/api/arcade/leaderboard");
  assert.equal(board.data.players[0].name, "Ada Stack");
  assert.equal(board.data.players[0].is_current_winner, true);
  assert.equal(board.data.players[1].name, "Bea");
  assert.equal(board.data.players[1].is_current_winner, false);
  assert.equal(JSON.stringify(board.data).includes("example.com"), false);
  assert.equal(JSON.stringify(board.data).includes(a.data.token), false);

  const denied = await call(e, "GET", "/api/arcade/admin/players");
  assert.equal(denied.status, 401);
  const admin = await call(e, "GET", "/api/arcade/admin/players", null, { authorization: "Bearer owner-secret" });
  assert.equal(admin.status, 200);
  assert.equal(admin.data.players[0].email, "ada@example.com");
  assert.equal(admin.data.players[0].high_score, 9000);

  const bad = await call(e, "POST", "/api/arcade/register", { name: "", email: "nope" });
  assert.equal(bad.status, 400);
});
