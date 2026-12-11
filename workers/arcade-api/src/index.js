/**
 * Stacked Sparring arcade API.
 * Public routes never return email or token.
 * Admin route returns both, and only with the ADMIN_TOKEN secret.
 */

const MAX_NAME = 40;
const MAX_SCORE = 10000000;

function corsOrigin(origin) {
  if (!origin) return "";
  if (origin === "https://www.stackedbiologics.com" || origin === "https://stackedbiologics.com") return origin;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return "";
}

function json(data, status, origin) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  };
  const allow = corsOrigin(origin);
  if (allow) {
    headers["access-control-allow-origin"] = allow;
    headers["vary"] = "Origin";
  }
  return new Response(JSON.stringify(data), { status, headers });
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

async function register(env, body) {
  const name = cleanName(body && body.name);
  const email = cleanEmail(body && body.email);
  if (!name || !email) return { status: 400, body: { ok: false, error: "Enter your name and a real email address." } };
  const existing = await env.DB.prepare(
    "SELECT id, token, name, high_score FROM players WHERE email = ?"
  ).bind(email).first();
  const now = nowIso();
  if (existing) {
    await env.DB.prepare(
      "UPDATE players SET name = ?, updated_at = ? WHERE id = ?"
    ).bind(name, now, existing.id).run();
    return { status: 200, body: { ok: true, token: existing.token, name, high_score: existing.high_score } };
  }
  const id = crypto.randomUUID();
  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  await env.DB.prepare(
    "INSERT INTO players (id, name, email, token, high_score, best_fighter, stages_cleared, created_at, updated_at) VALUES (?, ?, ?, ?, 0, '', 0, ?, ?)"
  ).bind(id, name, email, token, now, now).run();
  return { status: 200, body: { ok: true, token, name, high_score: 0 } };
}

async function rankOf(env, score, updatedAt) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM players WHERE high_score > ? OR (high_score = ? AND updated_at < ?)"
  ).bind(score, score, updatedAt).first();
  return Number(row && row.n ? row.n : 0) + 1;
}

async function submitScore(env, body) {
  const token = String(body && body.token || "");
  const score = Number(body && body.score);
  const fighter = cleanName(body && body.fighter).slice(0, 40);
  const stages = Math.max(0, Math.min(99, Math.floor(Number(body && body.stages_cleared) || 0)));
  if (!token || token.length < 16) return { status: 401, body: { ok: false, error: "Sign in before saving a score." } };
  if (!Number.isFinite(score) || score < 0 || score > MAX_SCORE) return { status: 400, body: { ok: false, error: "That score cannot be saved." } };
  const player = await env.DB.prepare(
    "SELECT id, high_score, updated_at FROM players WHERE token = ?"
  ).bind(token).first();
  if (!player) return { status: 401, body: { ok: false, error: "That player token is not on the board." } };
  const next = Math.floor(score);
  const better = next > Number(player.high_score);
  const updatedAt = better ? nowIso() : player.updated_at;
  if (better) {
    await env.DB.prepare(
      "UPDATE players SET high_score = ?, best_fighter = ?, stages_cleared = ?, updated_at = ? WHERE id = ?"
    ).bind(next, fighter, stages, updatedAt, player.id).run();
  }
  const high = better ? next : Number(player.high_score);
  const rank = await rankOf(env, high, better ? updatedAt : player.updated_at);
  return { status: 200, body: { ok: true, high_score: high, rank, improved: better } };
}

async function leaderboard(env) {
  const listed = await env.DB.prepare(
    "SELECT name, high_score, best_fighter, stages_cleared FROM players ORDER BY high_score DESC, updated_at ASC LIMIT 50"
  ).all();
  const rows = (listed && listed.results) || [];
  const players = rows.map((row, i) => ({
    rank: i + 1,
    name: row.name,
    high_score: Number(row.high_score) || 0,
    best_fighter: row.best_fighter || "",
    stages_cleared: Number(row.stages_cleared) || 0,
    is_current_winner: i === 0,
  }));
  return { status: 200, body: { ok: true, players } };
}

async function adminPlayers(env, request) {
  const header = request.headers.get("Authorization") || "";
  const presented = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!env.ADMIN_TOKEN || !safeEqual(presented, env.ADMIN_TOKEN)) {
    return { status: 401, body: { ok: false, error: "Admin token required." } };
  }
  const listed = await env.DB.prepare(
    "SELECT name, email, high_score, best_fighter, stages_cleared, created_at, updated_at FROM players ORDER BY high_score DESC, updated_at ASC"
  ).all();
  const players = ((listed && listed.results) || []).map((row) => ({
    name: row.name,
    email: row.email,
    high_score: Number(row.high_score) || 0,
    best_fighter: row.best_fighter || "",
    stages_cleared: Number(row.stages_cleared) || 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
  return { status: 200, body: { ok: true, players } };
}

export default {
  async fetch(request, env) {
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
      let result;
      if (request.method === "POST" && path === "/register") result = await register(env, await readJson(request));
      else if (request.method === "POST" && path === "/score") result = await submitScore(env, await readJson(request));
      else if (request.method === "GET" && path === "/leaderboard") result = await leaderboard(env);
      else if (request.method === "GET" && path === "/admin/players") result = await adminPlayers(env, request);
      else result = { status: 404, body: { ok: false, error: "Unknown arcade route." } };
      return json(result.body, result.status, origin);
    } catch (err) {
      console.log(JSON.stringify({ level: "error", msg: "arcade api failed", error: String(err && err.message || err) }));
      return json({ ok: false, error: "The arcade board hit a snag. Try again in a moment." }, 500, origin);
    }
  },
};
