-- Upgrade a D1 database created from the original players-only schema.
-- Run once: npx wrangler d1 execute stacked-arcade --remote --file=migrate.sql
-- Gmail dot/+alias folding is applied the next time that player checks in.

ALTER TABLE players ADD COLUMN email_key TEXT;
ALTER TABLE players ADD COLUMN play_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN last_fighter TEXT NOT NULL DEFAULT '';
ALTER TABLE players ADD COLUMN last_stages INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN last_score INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN last_played_at TEXT;
ALTER TABLE players ADD COLUMN marketing_opt_in INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN marketing_opt_in_at TEXT;
ALTER TABLE players ADD COLUMN ip_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE players ADD COLUMN flags TEXT NOT NULL DEFAULT '';

UPDATE players SET email_key = email WHERE email_key IS NULL OR email_key = '';

CREATE UNIQUE INDEX IF NOT EXISTS players_email_key_idx ON players (email_key);
CREATE INDEX IF NOT EXISTS players_ip_idx ON players (ip_hash);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  started_ms INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS runs_player_idx ON runs (player_id, started_ms);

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
