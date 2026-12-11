# Stacked Sparring arcade API

Cloudflare Worker plus D1. The static site calls `/api/arcade/*` on the same host. Public responses include names and high scores only. Email addresses are stored for the owner and are returned only by the admin route.

## Routes

| Method | Path | Who |
| --- | --- | --- |
| POST | `/api/arcade/register` | `{ name, email }` upserts a player and returns `{ ok, token, name, high_score }` |
| POST | `/api/arcade/score` | `{ token, score, fighter, stages_cleared }` raises `high_score` only when the new score is higher, and returns `{ ok, high_score, rank }` |
| GET | `/api/arcade/leaderboard` | Top 50. Rank 1 has `is_current_winner: true`. No email, no token. |
| GET | `/api/arcade/admin/players` | `Authorization: Bearer <ADMIN_TOKEN>`. Names, emails, and scores so the owner can contact the winner. |

## Deploy

```bash
cd workers/arcade-api
npx wrangler d1 create stacked-arcade
```

Paste the printed database id into `wrangler.toml`, then:

```bash
npx wrangler d1 execute stacked-arcade --remote --file=schema.sql
npx wrangler secret put ADMIN_TOKEN
```

Uncomment the `routes` block in `wrangler.toml` so `stackedbiologics.com/api/arcade/*` and `www.stackedbiologics.com/api/arcade/*` hit this Worker, then:

```bash
npx wrangler deploy
```

## Local

`node dev-server.mjs` listens on `http://127.0.0.1:8787` with an in-memory SQLite database. Open the game with `?api=http://127.0.0.1:8787/api/arcade`.

`node --test test/api.test.mjs` checks register, high-score updates, the public board, and the admin list.
