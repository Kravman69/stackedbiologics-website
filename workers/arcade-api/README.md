# Stacked Sparring arcade API

Cloudflare Worker plus D1. The static site calls `/api/arcade/*` on the same host. Public responses include usernames and high scores only. Email addresses, promotional opt-in, and audit flags are stored for the owner and returned only by the admin routes.

The arcade pages already email the owner through Web3Forms as soon as someone checks in, including while this Worker is not deployed yet. Leave `WEB3FORMS_ACCESS_KEY` unset so those signups are not emailed a second time. Set it only if you also want the Worker to email registrations that did not come from the website (`client_notified` is omitted).

## Routes

| Method | Path | Who |
| --- | --- | --- |
| POST | `/api/arcade/register` | `{ email, name?, marketing_opt_in? }` checks a player in. A new email needs a username. A known email can omit the username and gets the saved one back. Returns `{ ok, token, name, high_score, marketing_opt_in, returning }`. No email in the response. |
| POST | `/api/arcade/run/start` | `{ token }` opens a one-time story run. Returns `{ ok, run_id, started_at }`. |
| POST | `/api/arcade/score` | `{ token, run_id, score, fighter, stages_cleared }` saves a score once. The run cannot be replayed. A lower score never replaces a higher one. `updated_at` moves only when the high score improves, so a tie goes to whoever posted that score first. |
| GET | `/api/arcade/leaderboard?limit=10` | Top scores above zero, up to 50. Rank 1 has `is_current_winner: true`. No email, no token. |
| GET | `/api/arcade/admin/players` | `Authorization: Bearer <ADMIN_TOKEN>`. JSON for every player: username, email, points, plays, fighters, stages, opt-in, timestamps, IP hash, flags. |
| GET | `/api/arcade/admin/players.csv` | Same auth. Also `GET /admin/players?format=csv`. Mailing-list columns: `email,username,marketing_opt_in,high_score,plays,flagged,created_at`. |
| GET | `/api/arcade/admin/scores` | Same auth. Recent accepted and rejected score attempts, with duration and flags. |
| GET | `/api/arcade/admin/scores.csv` | Same rows as CSV. |

`flagged` is `yes` when the row has an audit flag: `shared-ip` (more than one email on the same hashed IP), `disposable-email`, `too-fast`, `implausible-score`, or `high-pace`.

## Fair play

- Each story run gets a server `run_id` and a server start time. `POST /score` requires that id, and the id works once.
- Scores have to be integers from 0 to 2,000,000. More than 120,000 points per stage cleared (plus the 10,000 championship bonus at 13 or more stages) is rejected. A run with no stages cleared is capped at 120,000.
- Wall-clock time is the server clock. A cleared stage has to last at least 6 seconds. Any submitted run has to last at least 4 seconds. Instant script posts are rejected and the run is spent.
- Gmail addresses are folded (lowercase, dots removed, `+alias` removed, `googlemail.com` treated as `gmail.com`) so aliases do not create a second account. The stored email stays the address they last typed, so the mailing list can still reach that inbox.
- Check-ins and scores are rate limited per IP hash and per player. Defaults per hour: 10 registrations per IP, 8 per email, 40 run starts per IP, 30 per player, 30 scores per IP, 20 per player.
- Raw IPs are not stored. The hash uses `IP_HASH_SALT` when that secret is set.

Rejected scores stay in the score log. They do not change the high score or the play count.

## Deploy

```bash
cd workers/arcade-api
npx wrangler d1 create stacked-arcade
```

Paste the printed database id into `wrangler.toml`.

Fresh database:

```bash
npx wrangler d1 execute stacked-arcade --remote --file=schema.sql
```

Database that already has the original `players` table:

```bash
npx wrangler d1 execute stacked-arcade --remote --file=migrate.sql
```

Secrets:

```bash
npx wrangler secret put ADMIN_TOKEN
npx wrangler secret put IP_HASH_SALT
```

`WEB3FORMS_ACCESS_KEY` is optional. Skip it while the website sends the same registration notice.

Uncomment the `routes` block in `wrangler.toml` so `stackedbiologics.com/api/arcade/*` and `www.stackedbiologics.com/api/arcade/*` hit this Worker, then:

```bash
npx wrangler deploy
```

Export the mailing list and the score audit:

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" \
  https://www.stackedbiologics.com/api/arcade/admin/players.csv -o players.csv
curl -H "Authorization: Bearer $ADMIN_TOKEN" \
  https://www.stackedbiologics.com/api/arcade/admin/scores.csv -o scores.csv
```

Giveaway dates and the claim window live in `arcade.html` (`#rules`, the `giveaway-config` JSON). Change that block when the contest period is set. The public board already breaks score ties by earliest `updated_at`, which matches the rules.

## Local

`node dev-server.mjs` listens on `http://127.0.0.1:8787` with an in-memory SQLite database. Open the game with `?api=http://127.0.0.1:8787/api/arcade`.

`node --test test/api.test.mjs` checks check-in, Gmail folding, opt-in, run ids, rejected scores, the public board, and both exports.
