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
    raw: db,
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

function env(extra) {
  const db = memoryDb();
  return { DB: db, raw: db.raw, ADMIN_TOKEN: "owner-secret", ...(extra || {}) };
}

async function call(box, method, path, body, headers) {
  const request = new Request("https://stackedbiologics.com" + path, {
    method,
    headers: { origin: "http://127.0.0.1:8765", "content-type": "application/json", ...(headers || {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const response = await worker.fetch(request, box);
  const type = response.headers.get("content-type") || "";
  if (type.includes("text/csv")) {
    const text = await response.text();
    return { status: response.status, text, data: null, cors: response.headers.get("access-control-allow-origin") };
  }
  const data = await response.json();
  return { status: response.status, data, text: "", cors: response.headers.get("access-control-allow-origin") };
}

function backdate(box, runId, ageMs) {
  box.raw.prepare("UPDATE runs SET started_ms = ? WHERE id = ?").run(Date.now() - ageMs, runId);
}

async function armedRun(box, token, ageMs) {
  const start = await call(box, "POST", "/api/arcade/run/start", { token });
  assert.equal(start.status, 200);
  assert.ok(start.data.run_id);
  backdate(box, start.data.run_id, ageMs);
  return start.data.run_id;
}

test("register, score, public board, and admin list", async () => {
  const e = env();
  const a = await call(e, "POST", "/api/arcade/register", { name: "Ada", email: "Ada@Example.com", marketing_opt_in: true });
  assert.equal(a.status, 200);
  assert.equal(a.data.ok, true);
  assert.equal(a.data.name, "Ada");
  assert.equal(a.data.high_score, 0);
  assert.equal(a.data.marketing_opt_in, true);
  assert.equal(a.data.returning, false);
  assert.ok(a.data.token);
  assert.equal(a.cors, "http://127.0.0.1:8765");
  assert.equal(a.data.email, undefined);

  const needs = await call(e, "POST", "/api/arcade/register", { email: "new@example.com" });
  assert.equal(needs.status, 400);
  assert.equal(needs.data.needs_username, true);

  const again = await call(e, "POST", "/api/arcade/register", { email: "ada@example.com" });
  assert.equal(again.data.token, a.data.token);
  assert.equal(again.data.name, "Ada");
  assert.equal(again.data.returning, true);
  assert.equal(again.data.marketing_opt_in, true);

  const renamed = await call(e, "POST", "/api/arcade/register", { name: "Ada Stack", email: "ada@example.com" });
  assert.equal(renamed.data.token, a.data.token);
  assert.equal(renamed.data.name, "Ada Stack");

  const b = await call(e, "POST", "/api/arcade/register", { username: "Bea", email: "bea@example.com" });
  const quiet = await call(e, "POST", "/api/arcade/register", { name: "Quiet", email: "quiet@example.com" });
  assert.equal(quiet.data.high_score, 0);

  const lowRun = await armedRun(e, b.data.token, 20000);
  const low = await call(e, "POST", "/api/arcade/score", { token: b.data.token, run_id: lowRun, score: 1200, fighter: "ENCLO", stages_cleared: 2 });
  assert.equal(low.data.high_score, 1200);
  assert.equal(low.data.improved, true);

  const highRun = await armedRun(e, a.data.token, 200000);
  const high = await call(e, "POST", "/api/arcade/score", { token: a.data.token, run_id: highRun, score: 9000, fighter: "NAD+ MAX", stages_cleared: 14 });
  assert.equal(high.data.rank, 1);

  const replay = await call(e, "POST", "/api/arcade/score", { token: a.data.token, run_id: highRun, score: 9000, fighter: "NAD+ MAX", stages_cleared: 14 });
  assert.equal(replay.status, 409);

  const lowerRun = await armedRun(e, a.data.token, 20000);
  const notHigher = await call(e, "POST", "/api/arcade/score", { token: a.data.token, run_id: lowerRun, score: 100, fighter: "RETA SHREDDA", stages_cleared: 0 });
  assert.equal(notHigher.data.high_score, 9000);
  assert.equal(notHigher.data.improved, false);

  const board = await call(e, "GET", "/api/arcade/leaderboard?limit=10");
  assert.equal(board.data.players.length, 2);
  assert.equal(board.data.players[0].name, "Ada Stack");
  assert.equal(board.data.players[0].is_current_winner, true);
  assert.equal(board.data.players[1].name, "Bea");
  assert.equal(board.data.players[1].is_current_winner, false);
  assert.equal(JSON.stringify(board.data).includes("example.com"), false);
  assert.equal(JSON.stringify(board.data).includes(a.data.token), false);
  assert.equal(JSON.stringify(board.data).includes("Quiet"), false);

  const denied = await call(e, "GET", "/api/arcade/admin/players");
  assert.equal(denied.status, 401);
  const admin = await call(e, "GET", "/api/arcade/admin/players", null, { authorization: "Bearer owner-secret" });
  assert.equal(admin.status, 200);
  const ada = admin.data.players.find((row) => row.email === "ada@example.com");
  assert.equal(ada.high_score, 9000);
  assert.equal(ada.plays, 2);
  assert.equal(ada.marketing_opt_in, true);
  assert.ok(ada.marketing_opt_in_at);
  assert.equal(ada.last_fighter, "RETA SHREDDA");
  assert.equal(ada.best_fighter, "NAD+ MAX");

  const csv = await call(e, "GET", "/api/arcade/admin/players.csv", null, { authorization: "Bearer owner-secret" });
  assert.equal(csv.status, 200);
  const sheet = csv.text.replace(/^\uFEFF/, "");
  assert.equal(sheet.split("\n")[0], "email,username,marketing_opt_in,high_score,plays,flagged,created_at");
  assert.match(sheet, /ada@example.com/);
  assert.match(sheet, /"yes"/);
  assert.doesNotMatch(sheet, /owner-secret/);

  const bad = await call(e, "POST", "/api/arcade/register", { name: "", email: "nope" });
  assert.equal(bad.status, 400);
});

test("gmail aliases are one player and a new device can check in with email only", async () => {
  const e = env();
  const first = await call(e, "POST", "/api/arcade/register", { name: "Ada", email: "A.da+Tour@Gmail.com" });
  const second = await call(e, "POST", "/api/arcade/register", { email: "ada@googlemail.com" });
  assert.equal(second.status, 200);
  assert.equal(second.data.token, first.data.token);
  assert.equal(second.data.name, "Ada");
  assert.equal(second.data.returning, true);
});

test("opt-in is kept when a later check-in omits the checkbox", async () => {
  const e = env();
  await call(e, "POST", "/api/arcade/register", { name: "Ada", email: "ada@example.com", marketing_opt_in: true });
  const kept = await call(e, "POST", "/api/arcade/register", { email: "ada@example.com" });
  assert.equal(kept.data.marketing_opt_in, true);
  const off = await call(e, "POST", "/api/arcade/register", { email: "ada@example.com", marketing_opt_in: false });
  assert.equal(off.data.marketing_opt_in, false);
  const admin = await call(e, "GET", "/api/arcade/admin/players?format=csv", null, { authorization: "Bearer owner-secret" });
  assert.match(admin.text, /ada@example.com","Ada","no"/);
});

test("implausible, instant, and non-integer scores are rejected once", async () => {
  const e = env();
  const player = await call(e, "POST", "/api/arcade/register", { name: "Ada", email: "ada@example.com" });
  const fast = await call(e, "POST", "/api/arcade/run/start", { token: player.data.token });
  const tooFast = await call(e, "POST", "/api/arcade/score", {
    token: player.data.token, run_id: fast.data.run_id, score: 1000, fighter: "ENCLO", stages_cleared: 1,
  });
  assert.equal(tooFast.status, 400);
  const again = await call(e, "POST", "/api/arcade/score", {
    token: player.data.token, run_id: fast.data.run_id, score: 1000, fighter: "ENCLO", stages_cleared: 1,
  });
  assert.equal(again.status, 409);

  const wild = await armedRun(e, player.data.token, 120000);
  const rejected = await call(e, "POST", "/api/arcade/score", {
    token: player.data.token, run_id: wild, score: 500000, fighter: "ENCLO", stages_cleared: 1,
  });
  assert.equal(rejected.status, 400);

  const fraction = await armedRun(e, player.data.token, 20000);
  const badType = await call(e, "POST", "/api/arcade/score", {
    token: player.data.token, run_id: fraction, score: 10.5, fighter: "ENCLO", stages_cleared: 1,
  });
  assert.equal(badType.status, 400);
  const missing = await call(e, "POST", "/api/arcade/score", { token: player.data.token, score: 10, fighter: "ENCLO", stages_cleared: 1 });
  assert.equal(missing.status, 400);

  const pace = await armedRun(e, player.data.token, 10000);
  const flagged = await call(e, "POST", "/api/arcade/score", {
    token: player.data.token, run_id: pace, score: 100000, fighter: "ENCLO", stages_cleared: 1,
  });
  assert.equal(flagged.status, 200);
  const admin = await call(e, "GET", "/api/arcade/admin/scores", null, { authorization: "Bearer owner-secret" });
  assert.equal(admin.data.scores.some((row) => row.flags.includes("too-fast") && row.accepted === false), true);
  assert.equal(admin.data.scores.some((row) => row.flags.includes("implausible-score")), true);
  assert.equal(admin.data.scores.some((row) => row.flags.includes("high-pace") && row.accepted === true), true);
});

test("shared ip and disposable email are flagged for the owner", async () => {
  const e = env();
  const headers = { "cf-connecting-ip": "203.0.113.10" };
  await call(e, "POST", "/api/arcade/register", { name: "Ada", email: "ada@example.com" }, headers);
  await call(e, "POST", "/api/arcade/register", { name: "Bea", email: "bea@mailinator.com" }, headers);
  const admin = await call(e, "GET", "/api/arcade/admin/players", null, { authorization: "Bearer owner-secret" });
  const ada = admin.data.players.find((row) => row.email === "ada@example.com");
  const bea = admin.data.players.find((row) => row.email === "bea@mailinator.com");
  assert.match(ada.flags, /shared-ip/);
  assert.match(bea.flags, /shared-ip/);
  assert.match(bea.flags, /disposable-email/);
  assert.equal(bea.flagged, true);
  const csv = await call(e, "GET", "/api/arcade/admin/players.csv", null, { authorization: "Bearer owner-secret" });
  assert.match(csv.text, /bea@mailinator.com","Bea","no","0","0","yes"/);
});

test("registration is rate limited per ip", async () => {
  const e = env({ RATE_REGISTER_IP: 2 });
  const headers = { "cf-connecting-ip": "203.0.113.20" };
  assert.equal((await call(e, "POST", "/api/arcade/register", { name: "One", email: "one@example.com" }, headers)).status, 200);
  assert.equal((await call(e, "POST", "/api/arcade/register", { name: "Two", email: "two@example.com" }, headers)).status, 200);
  const blocked = await call(e, "POST", "/api/arcade/register", { name: "Three", email: "three@example.com" }, headers);
  assert.equal(blocked.status, 429);
});

test("server mail is skipped when the browser already notified", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  };
  try {
    const e = env({ WEB3FORMS_ACCESS_KEY: "test-key" });
    await call(e, "POST", "/api/arcade/register", { name: "Ada", email: "ada@example.com", client_notified: true });
    assert.equal(calls, 0);
    await call(e, "POST", "/api/arcade/register", { name: "Bea", email: "bea@example.com", marketing_opt_in: true });
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = original;
  }
});

const BLOCKED_ERROR = "That username isn't allowed. Pick a different one.";

let blockedIp = 1;
async function expectBlocked(box, body) {
  blockedIp += 1;
  const res = await call(box, "POST", "/api/arcade/register", body, { "x-forwarded-for": "198.51.100." + blockedIp });
  assert.equal(res.status, 400);
  assert.equal(res.data.ok, false);
  assert.equal(res.data.needs_username, true);
  assert.equal(res.data.error, BLOCKED_ERROR);
  return res;
}

test("username filter blocks slurs, dodges, and staff impersonation", async () => {
  const e = env();
  await expectBlocked(e, { name: "FuckFace", email: "block1@example.com" });
  await expectBlocked(e, { name: "f u c k", email: "block2@example.com" });
  await expectBlocked(e, { name: "sh1t", email: "block3@example.com" });
  await expectBlocked(e, { name: "fück", email: "block4@example.com" });
  await expectBlocked(e, { name: "fuuuck", email: "block5@example.com" });
  await expectBlocked(e, { name: "nazi", email: "block6@example.com" });
  await expectBlocked(e, { name: "admin", email: "block7@example.com" });
  await expectBlocked(e, { name: "Official Stacked Biologics", email: "block8@example.com" });
  await expectBlocked(e, { name: "kys", email: "block9@example.com" });
  const zeroWidth = "f\u200buck";
  await expectBlocked(e, { name: zeroWidth, email: "block10@example.com" });
  const missed = [
    "fvck", "phuck", "fuk u", "1488", "swastika", "kill all jews", "gas the jews",
    "kill all muslims", "gas the gays", "dyke", "paki", "jizz",
    "Mr Stacked", "Mr. Stacked", "MrStacked", "Grape Fuck",
    "\u0441un\u0442", "\u0441unt", "cun\u0442",
    "sh!thead", "cocksucker", "p0rnhub", "iamnazi", "wetback", "towelhead",
    "boobs", "blowjob", "penis69", "therapist cunt",
    "dick69", "xXcockXx", "cum4u", "admin1", "twat", "wanker", "moderators",
  ];
  for (const [i, name] of missed.entries()) {
    await expectBlocked(e, { name, email: "miss" + i + "@example.com" });
  }
  const stored = e.raw.prepare("SELECT COUNT(*) AS n FROM players").get();
  assert.equal(stored.n, 0);
});

test("username filter allows ordinary names, fighter names, and Decapaking69", async () => {
  const e = env();
  const allowed = [
    "Scunthorpe", "Cassandra", "Dickson", "Hancock", "Essex", "Nigeria",
    "Analyst", "Assassin", "Classic", "Shitake", "Decapaking69",
    "RETA SHREDDA", "TESSA PRESSA", "CAPTAIN STACKED", "DEADPOOL", "GHK-CU",
    "Grape", "GrapeApe", "Drape", "Peacock", "Cocktail King", "Therapist",
    "Matsushita", "Niger River", "Spice Girl", "Rapper", "Skyscraper", "Mishit",
    "Pussycat Doll", "Pussywillow", "Penistone", "Van Dyke", "Pakistan",
    "Stacked Squad", "Big Stacks",
    "grapefruit", "drapes", "trapeze", "scrape", "parapet", "Babcock", "woodcock",
    "shuttlecock", "cockpit", "cockatoo", "spicy", "auspicious", "despicable",
    "raccoon", "tycoon", "cocoon", "document", "cucumber", "circumference",
    "title", "constitution", "grasshopper", "assemble", "bass", "pass",
    "embassy", "sussex", "therapy", "Canal St", "Raccoon", "Tycoon",
    "Cucumber", "Document", "Peter the Therapist",
  ];
  for (const [i, name] of allowed.entries()) {
    const res = await call(e, "POST", "/api/arcade/register", { name, email: "allow" + i + "@example.com" }, { "x-forwarded-for": "203.0.113." + (i + 1) });
    assert.equal(res.status, 200, name);
    assert.equal(res.data.name, name);
  }
});

test("returning player can check in without a new name, and a blocked rename is rejected", async () => {
  const e = env();
  const first = await call(e, "POST", "/api/arcade/register", { name: "Ada", email: "ada-filter@example.com" });
  assert.equal(first.status, 200);
  const back = await call(e, "POST", "/api/arcade/register", { email: "ada-filter@example.com" });
  assert.equal(back.status, 200);
  assert.equal(back.data.returning, true);
  assert.equal(back.data.name, "Ada");
  assert.equal(back.data.token, first.data.token);

  await expectBlocked(e, { name: "b!tch", email: "ada-filter@example.com" });
  const still = await call(e, "POST", "/api/arcade/register", { email: "ada-filter@example.com" });
  assert.equal(still.data.name, "Ada");

  e.raw.prepare("UPDATE players SET name = ? WHERE email = ?").run("nazi", "ada-filter@example.com");
  const oldName = await call(e, "POST", "/api/arcade/register", { email: "ada-filter@example.com" });
  assert.equal(oldName.status, 200);
  assert.equal(oldName.data.name, "nazi");
});

test("public leaderboard shows Player for a name that would fail the filter", async () => {
  const e = env();
  const player = await call(e, "POST", "/api/arcade/register", { name: "Ada", email: "board-filter@example.com" });
  const run = await armedRun(e, player.data.token, 20000);
  const scored = await call(e, "POST", "/api/arcade/score", { token: player.data.token, run_id: run, score: 1200, fighter: "ENCLO", stages_cleared: 2 });
  assert.equal(scored.status, 200);
  e.raw.prepare("UPDATE players SET name = ? WHERE email = ?").run("f.u.c.k", "board-filter@example.com");
  const board = await call(e, "GET", "/api/arcade/leaderboard?limit=10");
  assert.equal(board.data.players.length, 1);
  assert.equal(board.data.players[0].name, "Player");
  const admin = await call(e, "GET", "/api/arcade/admin/players", null, { authorization: "Bearer owner-secret" });
  assert.equal(admin.data.players[0].name, "f.u.c.k");
});

test("csv cells that look like formulas are quoted", async () => {
  const e = env();
  await call(e, "POST", "/api/arcade/register", { name: "=cmd", email: "formula@example.com" });
  const csv = await call(e, "GET", "/api/arcade/admin/players.csv", null, { authorization: "Bearer owner-secret" });
  assert.match(csv.text, /"'=cmd"/);
});
