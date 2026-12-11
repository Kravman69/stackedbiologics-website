-- Stacked Sparring registrations and high scores.
-- Apply with: npx wrangler d1 execute stacked-arcade --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE,
  high_score INTEGER NOT NULL DEFAULT 0,
  best_fighter TEXT NOT NULL DEFAULT '',
  stages_cleared INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS players_score_idx ON players (high_score DESC, updated_at ASC);
