import { usernameBlocked, publicUsername, USERNAME_BLOCKED_ERROR } from "./username-filter.js";

/**
 * Stacked Sparring arcade API.
 * Public routes never return email, token, or marketing choice.
 * Admin routes return both, and only with the ADMIN_TOKEN secret.
 *
 * Scores require a one-time server run id from POST /run/start.
 * A lower score never replaces a higher one. updated_at moves only when the
 * high score improves, so the earliest player to post a tied score stays ahead.
 */

const MAX_NAME = 40;
const MAX_SCORE = 2000000;
const MAX_STAGES = 16;
const MAX_POINTS_PER_STAGE = 120000;
const LOST_RUN_CAP = 120000;
const CHAMPIONSHIP_BONUS = 10000;
const FULL_CLEAR_STAGES = 13;
const MIN_MS_PER_STAGE = 6000;
const MIN_MS_ANY_RUN = 4000;
const HIGH_PACE = 3000;
const RATE_WINDOW_SEC = 3600;

const LIMITS = {
  registerIp: 10,
  registerEmail: 8,
  runIp: 40,
  runPlayer: 30,
  scoreIp: 30,
  scorePlayer: 20,
};

const DISPOSABLE = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "guerrillamail.biz", "guerrillamail.de",
  "sharklasers.com", "grr.la", "yopmail.com", "yopmail.fr", "10minutemail.com", "10minutemail.net",
  "tempmail.com", "temp-mail.org", "tempmailo.com", "trashmail.com", "trash-mail.com", "dispostable.com",
  "getnada.com", "maildrop.cc", "throwawaymail.com", "fakeinbox.com", "mohmal.com", "emailondeck.com",
  "mintemail.com", "mailnesia.com", "spamgourmet.com", "mytemp.email", "tempinbox.com", "burnermail.io",
  "inboxkitten.com", "mailcatch.com", "tempr.email", "discard.email", "mailnull.com", "spambox.us",
  "tmpmail.net", "tmpmail.org", "pokemail.net", "spam4.me",
]);

function corsOrigin(origin) {
  if (!origin) return "";
  if (origin === "https://www.stackedbiologics.com" || origin === "https://stackedbiologics.com") return origin;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return "";
}

function json(data, status, origin) {
  return respond(JSON.stringify(data), status, origin, "application/json; charset=utf-8");
}

function respond(body, status, origin, contentType, extra) {
  const headers = {
    "content-type": contentType,
    "cache-control": "no-store",
    ...(extra || {}),
  };
  const allow = corsOrigin(origin);
  if (allow) {
    headers["access-control-allow-origin"] = allow;
    headers["vary"] = "Origin";
  }
  return new Response(body, { status, headers });
}

function safeEqual(a, b) {
  const enc = new TextEncoder();
  const left = enc.encode(String(a ?? ""));
  const right = enc.encode(String(b ?? ""));
  const len = Math.max(left.length, right.length, 1);
  let diff = left.length ^ right.length;
  for (let i = 0; i < len; i++) diff |= (left[i] || 0) ^ (right[i] || 0);
  return diff === 0 && left.length === right.length;
}

function cleanName(value) {
  const name = String(value ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, MAX_NAME);
  if (name.length < 1) return "";
  return name;
}

function cleanEmail(value) {
  const email = String(value ?? "").trim().toLowerCase();
  if (email.length < 6 || email.length > 120) return "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "";
  return email;
}

function canonicalizeEmail(email) {
  const clean = cleanEmail(email);
  if (!clean) return "";
  const at = clean.lastIndexOf("@");
  let local = clean.slice(0, at);
  let domain = clean.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") {
    domain = "gmail.com";
    local = local.split("+")[0].replace(/\./g, "");
  }
  if (!local) return "";
  return local + "@" + domain;
}

function emailDomain(email) {
  const at = String(email || "").lastIndexOf("@");
  return at >= 0 ? email.slice(at + 1) : "";
}

function nowIso() {
  return new Date().toISOString();
}

function routePath(url) {
  let path = url.pathname.replace(/\/+$/, "") || "/";
  if (path.startsWith("/api/arcade")) path = path.slice("/api/arcade".length) || "/";
  return path;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch (e) {
    return null;
  }
}

function cap(env, key, fallback) {
  const n = Number(env && env[key]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

async function hashIp(request, env) {
  const forwarded = request.headers.get("cf-connecting-ip")
    || String(request.headers.get("x-forwarded-for") || "").split(",")[0];
  const ip = String(forwarded || "").trim();
  if (!ip) return "";
  const salt = env.IP_HASH_SALT || "stacked-arcade";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + ip));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

function mergeFlags(existing, add) {
  const set = new Set(String(existing || "").split(",").map((s) => s.trim()).filter(Boolean));
  for (const flag of add) if (flag) set.add(flag);
  return [...set].sort().join(",");
}

function readOptIn(body) {
  if (!body || !Object.prototype.hasOwnProperty.call(body, "marketing_opt_in")) return undefined;
  const value = body.marketing_opt_in;
  return value === true || value === 1 || value === "true" || value === "yes";
}

function maxForStages(stages) {
  if (stages <= 0) return LOST_RUN_CAP;
  const bonus = stages >= FULL_CLEAR_STAGES ? CHAMPIONSHIP_BONUS : 0;
  return stages * MAX_POINTS_PER_STAGE + bonus;
}

function cleanScore(value) {
  if (typeof value === "boolean" || value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 0 || n > MAX_SCORE) return null;
  return n;
}

function cleanStages(value) {
  if (typeof value === "boolean" || value == null || value === "") return 0;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 0 || n > MAX_STAGES) return null;
  return n;
}

async function limited(env, bucketKey, limit) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % RATE_WINDOW_SEC);
  const row = await env.DB.prepare(
    "SELECT hits FROM rate_buckets WHERE bucket_key = ? AND window_start = ?"
  ).bind(bucketKey, windowStart).first();
  const hits = Number(row && row.hits || 0) + 1;
  if (row) {
    await env.DB.prepare(
      "UPDATE rate_buckets SET hits = ? WHERE bucket_key = ? AND window_start = ?"
    ).bind(hits, bucketKey, windowStart).run();
  } else {
    await env.DB.prepare(
      "INSERT INTO rate_buckets (bucket_key, window_start, hits) VALUES (?, ?, ?)"
    ).bind(bucketKey, windowStart, hits).run();
  }
  if (Math.random() < 0.02) {
    await env.DB.prepare("DELETE FROM rate_buckets WHERE window_start < ?").bind(now - RATE_WINDOW_SEC * 2).run();
  }
  return hits > limit;
}

async function tooMany(env, pairs) {
  for (const pair of pairs) {
    if (await limited(env, pair.key, pair.limit)) return true;
  }
  return false;
}

function rateLimited() {
  return { status: 429, body: { ok: false, error: "Too many attempts from this network. Wait a bit and try again." } };
}

async function findPlayer(env, email, emailKey) {
  return env.DB.prepare(
    "SELECT id, token, name, email, email_key, high_score, flags, marketing_opt_in, marketing_opt_in_at, ip_hash FROM players WHERE email_key = ? OR email = ?"
  ).bind(emailKey, email).first();
}

async function refreshSharedIp(env, ipHash) {
  if (!ipHash) return;
  const row = await env.DB.prepare(
    "SELECT COUNT(DISTINCT email_key) AS n FROM players WHERE ip_hash = ?"
  ).bind(ipHash).first();
  const shared = Number(row && row.n) >= 2;
  const listed = await env.DB.prepare(
    "SELECT id, flags FROM players WHERE ip_hash = ?"
  ).bind(ipHash).all();
  for (const player of (listed && listed.results) || []) {
    const has = String(player.flags || "").split(",").includes("shared-ip");
    let flags = player.flags || "";
    if (shared && !has) flags = mergeFlags(flags, ["shared-ip"]);
    if (!shared && has) flags = String(flags).split(",").filter((flag) => flag && flag !== "shared-ip").join(",");
    if (flags !== (player.flags || "")) {
      await env.DB.prepare("UPDATE players SET flags = ? WHERE id = ?").bind(flags, player.id).run();
    }
  }
}

function registrationFlags(email) {
  return DISPOSABLE.has(emailDomain(email)) ? ["disposable-email"] : [];
}

async function register(env, body, ipHash) {
  const email = cleanEmail(body && body.email);
  const emailKey = canonicalizeEmail(email);
  if (!email || !emailKey) return { status: 400, body: { ok: false, error: "Enter a real email address." } };
  const requested = cleanName(body && (body.name || body.username));
  const optIn = readOptIn(body);
  if (await tooMany(env, [
    { key: "register:ip:" + (ipHash || "none"), limit: cap(env, "RATE_REGISTER_IP", LIMITS.registerIp) },
    { key: "register:email:" + emailKey, limit: cap(env, "RATE_REGISTER_EMAIL", LIMITS.registerEmail) },
  ])) return rateLimited();

  const existing = await findPlayer(env, email, emailKey);
  const now = nowIso();
  if (requested && usernameBlocked(requested)) {
    return { status: 400, body: { ok: false, needs_username: true, error: USERNAME_BLOCKED_ERROR } };
  }

  if (existing) {
    const name = requested || existing.name;
    const flags = mergeFlags(existing.flags, registrationFlags(email));
    const nextOpt = optIn === undefined ? Number(existing.marketing_opt_in) || 0 : (optIn ? 1 : 0);
    const optAt = optIn === undefined ? existing.marketing_opt_in_at : now;
    await env.DB.prepare(
      "UPDATE players SET name = ?, email = ?, email_key = ?, marketing_opt_in = ?, marketing_opt_in_at = ?, ip_hash = ?, flags = ? WHERE id = ?"
    ).bind(name, email, emailKey, nextOpt, optAt, ipHash || existing.ip_hash || "", flags, existing.id).run();
    await refreshSharedIp(env, ipHash || existing.ip_hash || "");
    return {
      status: 200,
      body: { ok: true, token: existing.token, name, high_score: existing.high_score, marketing_opt_in: nextOpt === 1, returning: true },
      notify: null,
    };
  }

  if (!requested) {
    return { status: 400, body: { ok: false, needs_username: true, error: "Pick a username for the leaderboard." } };
  }
  if (usernameBlocked(requested)) {
    return { status: 400, body: { ok: false, needs_username: true, error: USERNAME_BLOCKED_ERROR } };
  }

  const id = crypto.randomUUID();
  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  const flags = mergeFlags("", registrationFlags(email));
  const nextOpt = optIn ? 1 : 0;
  const optAt = now;
  try {
    await env.DB.prepare(
      "INSERT INTO players (id, name, email, email_key, token, high_score, best_fighter, stages_cleared, play_count, last_fighter, last_stages, last_score, marketing_opt_in, marketing_opt_in_at, ip_hash, flags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, '', 0, 0, '', 0, 0, ?, ?, ?, ?, ?, ?)"
    ).bind(id, requested, email, emailKey, token, nextOpt, optAt, ipHash || "", flags, now, now).run();
  } catch (err) {
    const again = await findPlayer(env, email, emailKey);
    if (!again) throw err;
    return {
      status: 200,
      body: { ok: true, token: again.token, name: again.name, high_score: again.high_score, marketing_opt_in: Number(again.marketing_opt_in) === 1, returning: true },
      notify: null,
    };
  }
  await refreshSharedIp(env, ipHash);
  const clientNotified = body && (body.client_notified === true || body.client_notified === 1 || body.client_notified === "true");
  return {
    status: 200,
    body: { ok: true, token, name: requested, high_score: 0, marketing_opt_in: nextOpt === 1, returning: false },
    notify: clientNotified ? null : { name: requested, email, marketing_opt_in: nextOpt === 1, created_at: now },
  };
}

async function startRun(env, body, ipHash) {
  const token = String(body && body.token || "");
  if (!token || token.length < 16) return { status: 401, body: { ok: false, error: "Check in with your email before playing." } };
  const player = await env.DB.prepare(
    "SELECT id, email_key FROM players WHERE token = ?"
  ).bind(token).first();
  if (!player) return { status: 401, body: { ok: false, error: "Check in with your email before playing." } };
  if (await tooMany(env, [
    { key: "run:ip:" + (ipHash || "none"), limit: cap(env, "RATE_RUN_IP", LIMITS.runIp) },
    { key: "run:player:" + player.id, limit: cap(env, "RATE_RUN_PLAYER", LIMITS.runPlayer) },
  ])) return rateLimited();
  const id = crypto.randomUUID();
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  await env.DB.prepare(
    "INSERT INTO runs (id, player_id, started_at, started_ms, used, ip_hash) VALUES (?, ?, ?, ?, 0, ?)"
  ).bind(id, player.id, startedAt, startedMs, ipHash || "").run();
  return { status: 200, body: { ok: true, run_id: id, started_at: startedAt } };
}

async function rankOf(env, score, updatedAt) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM players WHERE high_score > 0 AND (high_score > ? OR (high_score = ? AND updated_at < ?))"
  ).bind(score, score, updatedAt).first();
  return Number(row && row.n ? row.n : 0) + 1;
}

async function logScore(env, playerId, runId, score, fighter, stages, durationMs, ipHash, flags, accepted) {
  await env.DB.prepare(
    "INSERT INTO score_log (id, player_id, run_id, score, fighter, stages_cleared, duration_ms, ip_hash, flags, accepted, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(crypto.randomUUID(), playerId, runId, score, fighter, stages, durationMs, ipHash || "", flags, accepted ? 1 : 0, nowIso()).run();
}

async function consumeRun(env, runId) {
  await env.DB.prepare("UPDATE runs SET used = 1 WHERE id = ?").bind(runId).run();
}

async function submitScore(env, body, ipHash) {
  const token = String(body && body.token || "");
  const runId = String(body && body.run_id || "");
  const score = cleanScore(body && body.score);
  const stages = cleanStages(body && body.stages_cleared);
  const fighter = cleanName(body && body.fighter).slice(0, 40);
  if (!token || token.length < 16) return { status: 401, body: { ok: false, error: "Check in with your email before saving a score." } };
  if (!runId) return { status: 400, body: { ok: false, error: "Start a story run before saving a score." } };
  if (score == null || stages == null) return { status: 400, body: { ok: false, error: "That score cannot be saved." } };

  const player = await env.DB.prepare(
    "SELECT id, high_score, updated_at, flags, email FROM players WHERE token = ?"
  ).bind(token).first();
  if (!player) return { status: 401, body: { ok: false, error: "Check in with your email before saving a score." } };
  if (await tooMany(env, [
    { key: "score:ip:" + (ipHash || "none"), limit: cap(env, "RATE_SCORE_IP", LIMITS.scoreIp) },
    { key: "score:player:" + player.id, limit: cap(env, "RATE_SCORE_PLAYER", LIMITS.scorePlayer) },
  ])) return rateLimited();

  const run = await env.DB.prepare(
    "SELECT id, player_id, started_ms, used FROM runs WHERE id = ?"
  ).bind(runId).first();
  if (!run || run.player_id !== player.id) return { status: 400, body: { ok: false, error: "That run does not match this player." } };
  if (Number(run.used) === 1) return { status: 409, body: { ok: false, error: "That run was already submitted." } };

  const durationMs = Math.max(0, Date.now() - Number(run.started_ms || 0));
  const minMs = stages > 0 ? stages * MIN_MS_PER_STAGE : MIN_MS_ANY_RUN;
  const flags = [];
  if (DISPOSABLE.has(emailDomain(player.email))) flags.push("disposable-email");
  if (String(player.flags || "").split(",").includes("shared-ip")) flags.push("shared-ip");
  let reject = "";
  if (durationMs < minMs) {
    flags.push("too-fast");
    reject = "too-fast";
  } else if (score > maxForStages(stages)) {
    flags.push("implausible-score");
    reject = "implausible-score";
  } else if (durationMs > 0 && score / (durationMs / 1000) > HIGH_PACE) {
    flags.push("high-pace");
  }
  const flagText = mergeFlags("", flags);

  if (reject) {
    await consumeRun(env, run.id);
    await logScore(env, player.id, run.id, score, fighter, stages, durationMs, ipHash, flagText, false);
    await env.DB.prepare("UPDATE players SET flags = ? WHERE id = ?").bind(mergeFlags(player.flags, flags), player.id).run();
    return { status: 400, body: { ok: false, error: "That score could not be saved." } };
  }

  const better = score > Number(player.high_score);
  const updatedAt = better ? nowIso() : player.updated_at;
  const playedAt = nowIso();
  if (better) {
    await env.DB.prepare(
      "UPDATE players SET high_score = ?, best_fighter = ?, stages_cleared = ?, updated_at = ?, play_count = play_count + 1, last_fighter = ?, last_stages = ?, last_score = ?, last_played_at = ?, flags = ? WHERE id = ?"
    ).bind(score, fighter, stages, updatedAt, fighter, stages, score, playedAt, mergeFlags(player.flags, flags), player.id).run();
  } else {
    await env.DB.prepare(
      "UPDATE players SET play_count = play_count + 1, last_fighter = ?, last_stages = ?, last_score = ?, last_played_at = ?, flags = ? WHERE id = ?"
    ).bind(fighter, stages, score, playedAt, mergeFlags(player.flags, flags), player.id).run();
  }
  await consumeRun(env, run.id);
  await logScore(env, player.id, run.id, score, fighter, stages, durationMs, ipHash, flagText, true);
  const high = better ? score : Number(player.high_score);
  const rank = high > 0 ? await rankOf(env, high, better ? updatedAt : player.updated_at) : null;
  return { status: 200, body: { ok: true, high_score: high, rank, improved: better } };
}

async function leaderboard(env, url) {
  const requested = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(requested) && requested > 0 ? Math.max(1, Math.min(50, Math.floor(requested))) : 50;
  const listed = await env.DB.prepare(
    "SELECT name, high_score, best_fighter, stages_cleared FROM players WHERE high_score > 0 ORDER BY high_score DESC, updated_at ASC LIMIT ?"
  ).bind(limit).all();
  const rows = (listed && listed.results) || [];
  const players = rows.map((row, i) => ({
    rank: i + 1,
    name: publicUsername(row.name),
    high_score: Number(row.high_score) || 0,
    best_fighter: row.best_fighter || "",
    stages_cleared: Number(row.stages_cleared) || 0,
    is_current_winner: i === 0,
  }));
  return { status: 200, body: { ok: true, players } };
}

function authorized(env, request) {
  const header = request.headers.get("Authorization") || "";
  const presented = header.startsWith("Bearer ") ? header.slice(7) : "";
  return !!(env.ADMIN_TOKEN && safeEqual(presented, env.ADMIN_TOKEN));
}

function playerView(row) {
  const flags = row.flags || "";
  return {
    name: row.name,
    username: row.name,
    email: row.email,
    high_score: Number(row.high_score) || 0,
    play_count: Number(row.play_count) || 0,
    plays: Number(row.play_count) || 0,
    best_fighter: row.best_fighter || "",
    stages_cleared: Number(row.stages_cleared) || 0,
    last_fighter: row.last_fighter || "",
    last_stages: Number(row.last_stages) || 0,
    last_score: Number(row.last_score) || 0,
    last_played_at: row.last_played_at || "",
    marketing_opt_in: Number(row.marketing_opt_in) === 1,
    marketing_opt_in_at: row.marketing_opt_in_at || "",
    created_at: row.created_at,
    updated_at: row.updated_at,
    ip_hash: row.ip_hash || "",
    flags,
    flagged: flags.trim() ? true : false,
  };
}

async function loadPlayers(env) {
  const listed = await env.DB.prepare(
    "SELECT name, email, high_score, best_fighter, stages_cleared, play_count, last_fighter, last_stages, last_score, last_played_at, marketing_opt_in, marketing_opt_in_at, ip_hash, flags, created_at, updated_at FROM players ORDER BY high_score DESC, updated_at ASC"
  ).all();
  return ((listed && listed.results) || []).map(playerView);
}

function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function playersCsv(players) {
  const header = "email,username,marketing_opt_in,high_score,plays,flagged,created_at";
  const lines = players.map((player) => [
    player.email,
    player.username,
    player.marketing_opt_in ? "yes" : "no",
    player.high_score,
    player.plays,
    player.flagged ? "yes" : "no",
    player.created_at,
  ].map(csvCell).join(","));
  return "\uFEFF" + header + "\n" + lines.join("\n") + (lines.length ? "\n" : "");
}

async function adminPlayers(env, request, url) {
  if (!authorized(env, request)) return { status: 401, body: { ok: false, error: "Admin token required." }, csv: false };
  const players = await loadPlayers(env);
  const wantCsv = url.searchParams.get("format") === "csv";
  if (wantCsv) return { status: 200, csv: playersCsv(players), filename: "players.csv" };
  return { status: 200, body: { ok: true, players } };
}

async function adminScores(env, request) {
  if (!authorized(env, request)) return { status: 401, body: { ok: false, error: "Admin token required." } };
  const listed = await env.DB.prepare(
    "SELECT s.score, s.fighter, s.stages_cleared, s.duration_ms, s.ip_hash, s.flags, s.accepted, s.created_at, p.name, p.email FROM score_log s JOIN players p ON p.id = s.player_id ORDER BY s.created_at DESC LIMIT 500"
  ).all();
  const scores = ((listed && listed.results) || []).map((row) => ({
    created_at: row.created_at,
    username: row.name,
    email: row.email,
    score: Number(row.score) || 0,
    fighter: row.fighter || "",
    stages_cleared: Number(row.stages_cleared) || 0,
    duration_ms: Number(row.duration_ms) || 0,
    accepted: Number(row.accepted) === 1,
    flags: row.flags || "",
    ip_hash: row.ip_hash || "",
  }));
  return { status: 200, body: { ok: true, scores } };
}

function scoresCsv(scores) {
  const header = "created_at,username,email,score,fighter,stages_cleared,duration_ms,accepted,flags,ip_hash";
  const lines = scores.map((row) => [
    row.created_at, row.username, row.email, row.score, row.fighter, row.stages_cleared,
    row.duration_ms, row.accepted ? "yes" : "no", row.flags, row.ip_hash,
  ].map(csvCell).join(","));
  return "\uFEFF" + header + "\n" + lines.join("\n") + (lines.length ? "\n" : "");
}

async function notifyOwner(env, info) {
  const key = env.WEB3FORMS_ACCESS_KEY;
  if (!key || !info) return;
  const opt = info.marketing_opt_in ? "yes" : "no";
  const payload = {
    access_key: key,
    subject: "New Stacked Sparring Registration: " + info.name,
    from_name: "Stacked Sparring",
    replyto: info.email,
    name: info.name,
    username: info.name,
    email: info.email,
    marketing_opt_in: opt,
    registered_at: info.created_at,
    message: [
      "New Stacked Sparring registration (server)",
      "Username: " + info.name,
      "Email: " + info.email,
      "Promotional email opt-in: " + opt,
      "Time: " + info.created_at,
    ].join("\n"),
  };
  try {
    const res = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.log(JSON.stringify({ level: "error", msg: "arcade notify failed", status: res.status }));
    }
  } catch (err) {
    console.log(JSON.stringify({ level: "error", msg: "arcade notify failed", error: String(err && err.message || err) }));
  }
}

function settle(ctx, promise) {
  if (!promise) return null;
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(promise);
    return null;
  }
  return promise;
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      const allow = corsOrigin(origin);
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": allow || "https://www.stackedbiologics.com",
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "Content-Type, Authorization",
          "access-control-max-age": "86400",
          vary: "Origin",
        },
      });
    }
    if (!env || !env.DB) return json({ ok: false, error: "Arcade storage is not configured." }, 503, origin);
    const url = new URL(request.url);
    const path = routePath(url);
    try {
      const ipHash = await hashIp(request, env);
      let result;
      if (request.method === "POST" && path === "/register") result = await register(env, await readJson(request), ipHash);
      else if (request.method === "POST" && path === "/run/start") result = await startRun(env, await readJson(request), ipHash);
      else if (request.method === "POST" && path === "/score") result = await submitScore(env, await readJson(request), ipHash);
      else if (request.method === "GET" && path === "/leaderboard") result = await leaderboard(env, url);
      else if (request.method === "GET" && (path === "/admin/players" || path === "/admin/players.csv")) {
        if (path === "/admin/players.csv") url.searchParams.set("format", "csv");
        result = await adminPlayers(env, request, url);
      } else if (request.method === "GET" && path === "/admin/scores") result = await adminScores(env, request);
      else if (request.method === "GET" && path === "/admin/scores.csv") {
        result = await adminScores(env, request);
        if (result.body && result.body.ok) result = { status: 200, csv: scoresCsv(result.body.scores), filename: "scores.csv" };
      } else result = { status: 404, body: { ok: false, error: "Unknown arcade route." } };

      const pending = settle(ctx, result && result.notify ? notifyOwner(env, result.notify) : null);
      if (pending) await pending;
      if (result && result.csv) {
        return respond(result.csv, result.status, origin, "text/csv; charset=utf-8", {
          "content-disposition": 'attachment; filename="' + (result.filename || "players.csv") + '"',
        });
      }
      return json(result.body, result.status, origin);
    } catch (err) {
      console.log(JSON.stringify({ level: "error", msg: "arcade api failed", error: String(err && err.message || err) }));
      return json({ ok: false, error: "The arcade board hit a snag. Try again in a moment." }, 500, origin);
    }
  },
};
