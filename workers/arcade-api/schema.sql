-- Stacked Sparring registrations, runs, and high scores.
-- Fresh database: npx wrangler d1 execute stacked-arcade --remote --file=schema.sql
-- Existing database from the first arcade schema: use migrate.sql instead.

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  email_key TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE,
  high_score INTEGER NOT NULL DEFAULT 0,
  best_fighter TEXT NOT NULL DEFAULT '',
  stages_cleared INTEGER NOT NULL DEFAULT 0,
  play_count INTEGER NOT NULL DEFAULT 0,
  last_fighter TEXT NOT NULL DEFAULT '',
  last_stages INTEGER NOT NULL DEFAULT 0,
  last_score INTEGER NOT NULL DEFAULT 0,
  last_played_at TEXT,
  marketing_opt_in INTEGER NOT NULL DEFAULT 0,
  marketing_opt_in_at TEXT,
  ip_hash TEXT NOT NULL DEFAULT '',
  flags TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS players_score_idx ON players (high_score DESC, updated_at ASC);
CREATE INDEX IF NOT EXISTS players_ip_idx ON players (ip_hash);

-- One server-issued story run. used = 1 after a score is accepted or rejected.
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  started_ms INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS runs_player_idx ON runs (player_id, started_ms);

-- Accepted and rejected score attempts, for the owner audit.
CREATE TABLE IF NOT EXISTS score_log (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  fighter TEXT NOT NULL DEFAULT '',
  stages_cleared INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT NOT NULL DEFAULT '',
  flags TEXT NOT NULL DEFAULT '',
  accepted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS score_log_player_idx ON score_log (player_id, created_at);

CREATE TABLE IF NOT EXISTS rate_buckets (
  bucket_key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_key, window_start)
);
