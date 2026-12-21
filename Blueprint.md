# Krikbuzz Live: Product and System Design Blueprint (v2)

Product Manager and System Architect view. Stack: Spring Boot 3, Java 21, Spring AI, Postgres, Redis, native WebSockets. Plan: 3 days backend, 1 day frontend, 1 day walkthrough.

This version adds voice Ask, the offline PWA scorecard and an optional wicket push design, and fixes 36 further flaws found in a fifth review pass (section 15).

---

## 1. What we are building

Krikbuzz Live is a cricket match centre that a fan leaves open for three hours. The score has to reach every phone within a second of the ball. A fan whose network drops has to get the missed balls back, in order, without refreshing. Around the score sit AI commentary on every ball, over-by-over predictions with a leaderboard, fan chat, and an "Ask the match" box that answers from stored data.

Five things set it apart from a plain score page:

1. **Reconnect replay.** The client remembers the last ball it saw and the server fills in everything after it. You can demo this by turning off the network mid-over.
2. **Grounded AI.** Numbers in AI answers come from the database, and the app says so when the data cannot answer a question. The demo shows this with refusals.
3. **Predictions.** Fans guess the runs in an upcoming over and climb a leaderboard.
4. **Mobile first.** Small payloads, a connection badge, an installable PWA with an offline scorecard.
5. **Voice Ask.** A fan taps the mic, asks "who is the top scorer?" and hears the answer.

## 2. Where the points are (plan effort accordingly)

| Area | Points | What wins it |
|---|---|---|
| Realtime | 20 | 50 clients get every ball in under 1 s; reconnect replay is flawless |
| AI features | 18 | Grounded commentary and answers, strong guardrails |
| Predictions and leaderboard | 15 | Locking, scoring, no duplicates |
| Engineering | 15 | Contract tests, unit tests, docs, clean commits, UX |
| Live feed and data model | 12 | Sequenced balls, exact scorecard |
| Auth and roles | 10 | Server-side role enforcement |
| Fan chat | 10 | Realtime, rate limit, 422 moderation |
| Bonus | +30 | PWA offline, wicket push, voice ask |

Realtime, AI and predictions add up to 53 of the 100 base points, so they get the best hours of the build.

## 3. Users and journeys

Three kinds of user touch the product:

- A **fan** watches, predicts, chats and asks questions. Every signup is a fan.
- An **admin** controls the simulator during demos. Admin accounts come from a seed, never from signup.
- A **tester** runs the judges' scripts against the contract endpoints and opens 50 WebSocket connections. For a tester, the contract is the product.

The workflow below follows a fan from opening the app to the server checks that guard predictions and chat.

```mermaid
flowchart TD
  A[Open the app] --> B[Matches list] --> C[Match centre]
  C --> D["Anyone, no account:<br/>live scoreboard and ball feed<br/>leaderboard and chat history<br/>Ask the match"]
  C --> E["Fan, logged in:<br/>predict an upcoming over<br/>post in fan chat<br/>both need a token"]
  C --> F["Admin only:<br/>start or pause the simulator<br/>inject a wicket for demos<br/>fans get 403 here"]
  E --> G{Has a token?}
  G -- no --> H["Login or sign up<br/>signup makes a fan, then back"]
  G -- yes --> I["Server checks:<br/>prediction window and duplicate<br/>chat validation, rate limit, moderation<br/>errors 409, 429, 422"]
```

Reads need no account. Writes need a token, and the admin controls need the admin role.

Every screen needs a loading skeleton, an empty state ("No balls yet"), an error state with a retry button, and a connection badge that shows Live, Reconnecting or Offline.

## 4. System architecture

```mermaid
flowchart TB
  W["Web client: React, mobile-first PWA<br/>keeps lastSeq"]
  AD["Admin<br/>starts and pauses the simulator"]
  LB[Load balancer<br/>WebSocket upgrade, idle timeout above 30 s]
  subgraph API["Spring Boot API: 2 instances"]
    REST["REST API<br/>auth, matches, chat, predictions, Ask"]
    HUB["WebSocket hub<br/>replay, then live<br/>heartbeat every 5 s"]
    SCORE["Scoring logic<br/>scoreboard, over scoring, leaderboard"]
    SIM["Simulator<br/>runs on ONE instance<br/>one ball per 2 s"]
  end
  PG[("Postgres<br/>users, balls with seq, predictions<br/>chat, roster, sim commands")]
  RD[("Redis<br/>pub/sub channel per match<br/>lastSeq key, rate-limit counters")]
  LLM["LLM: Groq, then Gemini<br/>through Spring AI<br/>timeout and circuit breaker"]
  W -- "REST and WebSocket" --> LB
  AD -- "POST /simulate" --> LB
  LB --> REST
  LB --> HUB
  SIM -- "1 store first" --> PG
  SIM -- "2 then publish" --> RD
  RD -- "every hub, including the simulator's own" --> HUB
  REST --> PG
  SCORE --> PG
  SIM -. "async, never blocks" .-> LLM
```

Fans talk to the API over REST and one WebSocket. Only the simulator writes balls, and every ball is saved to Postgres before it goes out through Redis. Postgres is the source of truth.

Every ball follows the path below.

```mermaid
flowchart LR
  S["Simulator<br/>makes the ball and its seq"] --> P[("Postgres<br/>commit first<br/>seq is unique")]
  P --> R["Redis<br/>publish to the match channel"]
  R --> H["Every hub<br/>serializes once<br/>sends to its sockets"]
  H --> F["Phone<br/>updates score and feed"]
  P -. "after commit, off the feed path" .-> O["Over scoring<br/>locks and scores predictions"]
  P -. "after commit, off the feed path" .-> C["AI commentary<br/>async, template fallback"]
  C -- "commentary message uses ballSeq" --> R
  F -. "gap seen: seq jumped or heartbeat is newer" .-> Q["GET /balls?since=lastSeq<br/>or reconnect with since"]
  Q --> P
```

The feed never waits for the AI or for scoring. A fan who misses a message repairs the gap from the ring buffer or Postgres.

Rules that keep this path honest:

- **Save first, then broadcast.** A ball that fans have seen must always be replayable, so the commit comes before the publish.
- **One delivery path.** The simulator instance does not push to its own sockets directly. It publishes to Redis like everyone else and its own hub receives the message from Redis. Two paths would mean duplicates and two orderings.
- **Heartbeat truth.** The simulator sets a Redis key `match:{id}:lastSeq` right after each commit. Each hub reads that key every 5 seconds (one GET per match per instance, not per socket) and sends `heartbeat` with that value. The hub must not use its own last forwarded seq here, because a hub that missed a message would then report the old number and hide the gap. If Redis is unreachable, the hub reads `matches.last_seq` from Postgres.
- **Crash gap.** If the server crashes after the commit and before the Redis publish, the ball is stored but never sent. Clients cover this with seq gap detection. Every ball message carries `seq`, a jump sends the client to `GET /balls?since=lastSeq`, and the heartbeat catches a lost last ball of an over. This costs far less than an outbox table.
- **Redis down.** The ball is already stored. Each hub falls back to polling Postgres once per second for new seqs until Redis returns, so fans keep getting balls, only slower.

## 5. Design patterns and why they fit

Eight of these patterns are real code you can demo. Two are design principles you can name. Three were considered and dropped. In the walkthrough, claim only the first two groups, because judges can ask to see the code.

| Status | Pattern | Where it lives |
|---|---|---|
| Build it | Publish/Subscribe + Observer | Redis channel per match; each instance's hub listens and pushes to its own sockets |
| Build it | Single writer | One simulator instance writes balls and assigns seq; guarded by an env flag, a Postgres advisory lock and the unique (match_id, seq) key |
| Build it | Strategy | Moderation (rules, LLM) and LLM provider (Groq, Gemini) behind interfaces |
| Build it | Circuit breaker + timeout | Every LLM call (Resilience4j) |
| Build it | Token bucket | Chat, Ask and login rate limits, kept in Redis with an atomic script |
| Build it | Idempotent consumer | Over scoring updates only OPEN rows; unique key on predictions; a reconciler re-runs scoring after a crash |
| Build it | Ring buffer cache | Last 300 balls per match in memory for instant replay |
| Build it | Graceful degradation | Template commentary and template Ask answers when the LLM fails |
| Name only | Event sourcing (light) | The balls table is the truth and the scoreboard is derived from it; no event-store framework |
| Name only | Store-then-publish | An ordering rule (commit, then publish), not a framework |
| Dropped | Outbox | Needs an outbox table and a relay job; seq gap detection (section 4) gives the same safety more cheaply |
| Dropped | CQRS | No separate read database; only a cached scoreboard |
| Dropped | Bulkhead | Just a dedicated thread pool named `ai-pool` for LLM work; one config line |

---
## 6. Data model

The simulator loops, so the same innings and over numbers come round again while `seq` keeps rising. Every table that stores an over therefore also stores a global `over_index`, which never repeats. This is the fix for the loop collision described in section 15.

```
over_index = ((cycle - 1) * 2 + (innings - 1)) * overs_per_innings + over
```

With 5 overs per innings, cycle 1 innings 1 over 1 is over_index 1, cycle 1 innings 2 over 1 is 6, and cycle 2 innings 1 over 1 is 11. The API still speaks in `innings` (1 or 2) and `over` (1 to 5). The server converts.

| Table | Columns | Notes |
|---|---|---|
| users | id, email (unique), password_hash (BCrypt), name, role (FAN or ADMIN), created_at | The server alone sets the role |
| matches | id ("demo"), team_a, team_b, status (LIVE or PAUSED), cycle, current_innings, current_over, current_over_index, overs_per_innings (5), last_seq, created_at | The simulator updates last_seq, current_over and current_over_index in the same transaction as each ball |
| balls | id, match_id, seq, cycle, innings, over_no, over_index, ball_in_over, legal, runs_bat, extras, extra_type (WIDE, NO_BALL, BYE, LEG_BYE or null), is_wicket, wicket_type, dismissed, batter, non_striker, bowler, score_after (JSON), commentary, created_at | Unique on (match_id, seq); indexed on (match_id, over_index); commentary is filled in later; score_after is the scoreboard right after this ball, so a replay has the same shape as a live message without recomputing |
| predictions | id, user_id, match_id, over_index, innings, over_no, bucket, status (OPEN or SCORED), points, created_at | Unique on (user_id, match_id, over_index), which stops double predictions even in a race |
| chat_messages | id, match_id, user_id, text, created_at, moderation_verdict (SAFE or BLOCKED) | History returns the last 50 with verdict SAFE |
| innings_summaries | match_id, cycle, innings, summary_text, highlights | Only needed for G2 |
| players | id, team, name, role, batting_order, is_bowler | 11 per team, at least 5 bowlers; Ask validates player names against it |
| sim_commands | id, match_id, command (START, PAUSE, INJECT), payload, created_at, consumed_at | How an admin request reaches the one instance that runs the simulator (section 8.7) |
| push_subscriptions (bonus) | id, endpoint (unique), p256dh, auth, match_id, user_id (nullable), created_at | Only for wicket push |

### Scoreboard rules

The scoreboard is derived from the balls.

- Runs are bat runs plus extras. Wickets are the count of wicket balls.
- Legal balls are all deliveries except wides and no-balls.
- Overs are shown as O.B using legal balls: `legalBalls / 6` whole overs and `legalBalls % 6` balls. So 3.2 means 3 overs and 2 balls. After the 6th legal ball of the 4th over the display reads `4.0`, while that ball's message says `over: 4`, `ball: 6`.
- Run rate is runs divided by overs bowled as a real number, that is `runs / (legalBalls / 6)`, rounded to one decimal place. 27 runs after 3.2 overs is 27 / 3.333 = 8.1. Do not divide by the O.B number (3.2). With no legal ball yet the run rate is 0.0.
- Wides and no-balls add runs but are not legal balls.
- Runs off the bat go to the striker. Wides and no-balls count against the bowler, byes and leg byes do not, and run-outs are not credited to the bowler.

### Over numbering and buckets

- `over` is 1-based. `ball` is the number of legal balls completed in that over after this delivery, from 0 to 6. A wide or no-ball bowled as the first delivery of an over belongs to that over and has `ball: 0`.
- Buckets are stored as `B0_5`, `B6_10` and `B11_PLUS`. The API accepts exactly the strings `0-5`, `6-10` and `11+`.
- Write both rules in the README.

---

## 7. API contract (exact, tests depend on it)

| Endpoint | Auth | Behaviour |
|---|---|---|
| GET /api/health | public | `{ "status": "ok" }` |
| POST /api/auth/signup, /login | public | `{ token, user }`. Signup always creates FAN. |
| GET /api/matches | public | List including demo |
| GET /api/matches/:id | public | Match state (shape below) |
| GET /api/matches/:id/balls?since=seq | public | `{ balls: [...] }` every ball with seq greater than since, ordered; no since means all. Optional `limit` (for clients that page); without it the contract above holds exactly |
| WS /ws?matchId=&since= | public | Ball messages as described below |
| POST /api/matches/:id/predictions | fan | `{ innings, over, bucket }` with bucket as the string 0-5, 6-10 or 11+. Returns 201 `{ id, innings, over, bucket, status: "OPEN" }` |
| GET /api/matches/:id/leaderboard | public | Ranked rows with rank, name, points and correct count |
| GET /api/matches/:id/chat | public | Last 50 messages for first load (added) |
| POST /api/matches/:id/chat | fan | `{ text }`; 400 invalid, 429 rate limit, 422 abuse |
| POST /api/matches/:id/ask | token optional | `{ question }` returns `{ answer }`; limited per user or IP |
| POST /api/matches/:id/simulate | admin | 401 no token, 403 fan. Body shape below |

Status codes: 400 bad input, 401 missing or bad token, 403 wrong role, 404 unknown match, 409 duplicate or locked prediction, 422 moderation block, 429 rate limit.

**Check order for every endpoint:** 401, then 403, then 404, then 400, then the endpoint's own 409, 422 or 429 rules (chat has its own order in 8.5). A fan calling /simulate on an unknown match gets 403, not 404.

**Error body (one format everywhere):**

```json
{ "status": 409, "error": "OVER_LOCKED", "message": "Over 3 has already started", "timestamp": "..." }
```

A 429 also sends a `Retry-After` header in seconds.

### Match state

```json
{ "id": "demo", "teamA": "...", "teamB": "...", "status": "LIVE",
  "innings": 1, "over": 3, "lastSeq": 42,
  "score": { "runs": 27, "wickets": 2, "overs": "3.2", "runRate": 8.1 },
  "batters": { "striker": "...", "nonStriker": "..." }, "bowler": "...",
  "nextPredictableOver": { "innings": 1, "over": 4 } }
```

`nextPredictableOver` is the first over that has not started. It is never null while the match exists, because the simulator loops. A client can also predict one more over ahead (section 8.4). `status` is `LIVE` or `PAUSED`.

### Simulate request

```json
{ "action": "START" }
{ "action": "PAUSE" }
{ "action": "INJECT", "event": "WICKET" }
```

`event` is one of `WICKET`, `FOUR`, `SIX`, `WIDE`, `NO_BALL`, `DOT`. An injected event applies to the next ball and still obeys the cricket rules (an injected `WICKET` on a ball that happens to be a no-ball becomes a run-out). Any other action or event returns 400. Success returns 202 `{ "accepted": true }`, because the simulator may run on the other instance and picks the command up on its next tick.

### Ball message

A ball message is the only one the tests need. It carries the whole scoreboard, so clients never recompute it:

```json
{ "type": "ball", "seq": 42, "matchId": "demo", "innings": 1, "over": 3, "ball": 2,
  "legal": true, "batRuns": 4, "extras": 0, "extraType": null, "wicket": false,
  "batter": "...", "bowler": "...",
  "score": { "runs": 27, "wickets": 2, "overs": "3.2", "runRate": 8.1 },
  "commentary": null, "ts": "..." }
```

Other message types never carry a field named `seq`, so a test that counts seq values cannot be confused. A replayed ball has the same shape as a live one, with commentary filled in if it exists.

| type | Fields (besides `type` and `matchId`) |
|---|---|
| ball | as above |
| commentary | `ballSeq`, `text` |
| heartbeat | `latestSeq`, `ts` |
| leaderboard | `rows`: top 10 of `{ rank, name, points, correct }` |
| chat | `id`, `name`, `text`, `ts` (no email, no user id) |
| over_scored | `innings`, `over`, `runs`, `bucket` (the right one) |
| innings_summary | `innings`, `text`, `highlights` |

Over numbering is 1-based. Ball messages, match state and the predictions request all use the same numbers, and `nextPredictableOver` tells the client what to predict. Write this rule in the README.

---

## 8. Deep dives on the hard parts

### 8.1 Auth and roles (10 pts)

- Spring Security, stateless, with a JWT (HS256) carrying `sub`, `role` and `exp`.
- Passwords are hashed with BCrypt. Email format and password length are validated.
- Roles are enforced with `@PreAuthorize("hasRole('ADMIN')")` plus URL rules. The server never reads a role from the request.
- The admin account comes from environment variables at startup (email and password), never from signup.
- Read endpoints (matches, balls, leaderboard, chat history, WebSocket) are public so testers can connect easily. Writes need a token.
- On Ask, no token means an anonymous caller. A token that is present but bad or expired returns 401, so a broken client is told rather than silently treated as anonymous.

Cheap protections that people forget:

- Login allows 5 attempts per minute per IP and email, and returns the same error for an unknown email and a wrong password.
- JWTs expire after 24 hours. The secret is at least 32 random bytes from an environment variable and is never committed. The client keeps the token in memory plus `localStorage`; the service worker and the offline snapshot never see it.
- **Client IP behind the load balancer.** Rate limits keyed by IP are useless if every request appears to come from the balancer. Configure Spring to trust `X-Forwarded-For` only from the balancer (`server.forward-headers-strategy=native` or `framework`, plus the host's trusted proxy setting) and take the first untrusted address.
- CORS allows only the frontend origin.
- **WebSocket origin.** If an `Origin` header is present it must match the frontend origin. If it is absent (scripts, k6, Java test clients), accept the connection, because judges' tools do not send one. Do not cap connections per IP below 100, since a tester opens 50 from one address. Accept no client messages except `ping`, and cap frame size.
- Every request body goes through Bean Validation. Chat text is capped at 280 characters, stored raw and escaped when rendered, and the UI never uses `innerHTML` for chat.
- Ask works without a token, is limited to 10 requests per minute per user or IP, caps `question` at 200 characters, and caches identical questions briefly (cache key in 8.6).

### 8.2 Live feed and scoring correctness (12 pts)

- Seq is per match, starts at 1 and rises by exactly 1. It is never reused when the simulator loops.
- Only the simulator writes balls. It reads `last_seq` from the match row and increments it in the same transaction as the insert.
- A wide or no-ball is not a legal ball. It adds at least one run and the delivery is bowled again. Byes and leg byes are legal. An over ends at 6 legal balls.
- Extras amounts: a wide is 1 plus any runs run; a no-ball is 1 plus any bat runs (bat runs go to the striker); byes and leg byes are the runs run.
- On a no-ball only a run-out counts as a wicket, and the simulator never generates other dismissals on a no-ball.
- Strike swaps when the runs physically run are odd (bat runs, byes, leg byes, and the extra runs run on a wide or no-ball, not the 1-run penalty), and again at the end of every over. Swap order at an over end: apply the odd-run swap first, then the end-of-over swap.
- A wicket brings in the next batter in `batting_order`. The innings ends at the end of the last over, or earlier when 10 wickets have fallen (all out). When the innings ends mid-over, that over counts as complete for scoring (section 8.4).
- The bowler changes every over, and never bowls two overs in a row. With five bowlers and five overs, each bowls once.
- Write a unit test for every rule above. They are quick and cheap points.

### 8.3 Realtime and reconnect replay (20 pts)

A reconnecting client gets every missed ball once, and in order, if the server follows these steps:

1. Client connects: `/ws?matchId=demo&since=41`
2. Server registers the session in LIVE-BUFFER mode (queues new balls, bounded at about 500 messages; overflow drops the session and the client reconnects)
3. Server reads balls with seq > 41, from the ring buffer when it is safe (below) and otherwise from Postgres, in pages of 500
4. Server sends them in order
5. Server drains the queue, skipping any seq <= last sent
6. Session switches to normal live mode

Subscribing before the replay closes the gap between the database read and the live stream, and skipping seqs that were already sent removes duplicates.

**Edge cases that must be specified, not left to chance:**

- **No `since`** on the WebSocket means live only. The client loads state from `GET /matches/:id` and the last balls from `GET /balls?since=` first.
- **`since` ahead of the server** (the database was reset or the client holds a snapshot from an older deploy). The server does not replay. The next heartbeat carries a `latestSeq` smaller than the client's `lastSeq`, and the client throws away its cached feed and snapshot and reloads from REST.
- **Ring buffer holes.** On an instance that did not run the simulator, the ring buffer is filled from Redis messages and may have gaps after a Redis blip. Use it only if it is contiguous and its first seq is at most `since + 1`. Otherwise read Postgres.
- **Ring buffer on the simulator instance** is filled from the same Redis messages as everyone else (one delivery path), so both instances behave the same.

The client keeps `lastSeq` in memory (and in IndexedDB for the PWA, section 12). After a disconnect it retries with exponential backoff and jitter (1 s, 2 s, 4 s, up to 10 s) using `since=lastSeq`, and it ignores any ball whose seq is not greater than `lastSeq`.

Each ball is serialized to JSON once, and the same text frame goes to every session. A server ping every 20 seconds finds dead connections. A client whose send queue grows too large is dropped, and it can reconnect and catch up.

Redis pub/sub does not store messages, so an instance that restarts or loses its connection misses balls without noticing. Each hub remembers the last seq it forwarded per match. On any jump, or at each heartbeat tick when the Redis `lastSeq` is higher than what it has forwarded, it reads the missing balls from Postgres before carrying on, and forwards them to its sockets in order.

Wrap every Spring WebSocket session in `ConcurrentWebSocketSessionDecorator` with a send time limit of about 2 seconds and a buffer limit of about 64 KB. Raw sessions are unsafe for concurrent sends, and the same wrapper drops slow clients.

### 8.4 Predictions and leaderboard (15 pts)

Each over's prediction moves through four steps:

```
Over N-1 starts      -> over N becomes PREDICTABLE
Fan submits for N    -> accepted while no ball of over N exists
First delivery of N saved -> over N LOCKED (further submits get 409)
6th legal ball of N (or the innings ends) -> score every OPEN prediction for N
```

**The window, defined in overs, not seconds.** A prediction is accepted for over_index `current + 1` and `current + 2`, where `current` is `matches.current_over_index` (the over that the latest ball belongs to; 0 before the first ball). At 2 seconds per ball that is roughly 12 to 24 seconds of window, and it is always at least one full over. If the window opened only when the previous over ended, it would last zero seconds, because the next ball follows immediately. Anything else gets 409: `OVER_LOCKED` for an over that has started, `OVER_NOT_OPEN` for one more than two ahead. A bad innings, over or bucket value gets 400. The request's `(innings, over)` is mapped to whichever of the two candidate over_index values matches. Because the simulator loops with no pause, the first over of the next innings or cycle is predictable during the last over of the current one. When the simulator is paused, `current` stays put and the window stays open.

- Over runs include extras and are computed from the balls table for that `over_index`.
- The right bucket earns 10 points and an adjacent bucket earns 3. In order the buckets are 0-5, 6-10 and 11+.
- Each fan gets one prediction per over. The unique key enforces it and the API returns a clean 409 `DUPLICATE_PREDICTION`.
- Scoring is idempotent. Only OPEN rows are updated, inside one transaction.
- **Scoring reconciler.** Scoring runs after the ball commit, off the feed path, so a crash between the two leaves a finished over with OPEN predictions. A small job at startup and every 10 seconds scores every OPEN prediction whose `over_index` is lower than `current_over_index` (or equal and complete). Because scoring only touches OPEN rows, running it twice is harmless.
- The leaderboard sums points per user and breaks ties by earliest first prediction, so ranks are unique (1, 2, 3, ...). Postgres is the truth. A Redis sorted set (score = points scaled up, minus a small tie-break from the first prediction time) is an optional cache that can always be rebuilt from SQL. Push a `leaderboard` message (top 10) after each scored over. Responses show names only, never emails.
- An innings that ends mid-over (all out) closes that over: score its predictions at that moment.

**The race.** A fan's prediction and the first ball of that over can arrive at the same moment. Saving a ball updates `matches.current_over_index` inside its transaction. A prediction reads the match row with `SELECT ... FOR SHARE` and checks the window in the same transaction. The simulator's `UPDATE` needs an exclusive lock, so it waits until the prediction transaction ends. Either the prediction commits first and the ball is saved after it (the prediction is accepted and was legitimately early), or the ball commits first and the prediction sees the new `current_over_index` and gets 409. It is never half-accepted. Keep the transaction short, and always lock the match row before touching predictions, so two transactions cannot deadlock. Test this with two threads.

### 8.5 Fan chat (10 pts)

Checks on `POST /chat` run in this order: **auth, validation, rate limit, moderation, save, broadcast.**

- Validation: text is required, trimmed, 1 to 280 characters, otherwise 400. (Validation comes before the rate limit so a malformed request is told it is malformed, and before the LLM so garbage never costs a call.)
- Rate limit: a token bucket of 5 messages per 10 seconds per user, kept in Redis (atomic script) because there are two instances. Going over returns 429 with `Retry-After`.
- Moderation has two layers. A rule check runs first: a blocklist, obvious patterns, and text normalised before matching (lower case, repeated letters collapsed, common leetspeak and spacing tricks stripped). Then an LLM classifier returns `SAFE` or `BLOCK`, with a timeout of about 2 seconds.
- The classifier prompt treats the message as data. Only the exact words `SAFE` or `BLOCK` are accepted. Any other output, an error or a timeout means the rule result stands. The classifier is skipped when the global LLM budget is low (8.6), and the rules decide.
- A blocked message returns 422 with a reason and is never broadcast. It is stored with verdict `BLOCKED` for review and never shown in history.
- Accepted messages go out as `chat` messages, and new joiners get the last 50.

Blocked and rate-limited attempts still count toward the 5 per 10 seconds limit, so an abuser cannot probe the filter for free.

### 8.6 AI features (18 pts)

Commentary on every ball has to come from that ball's data only, and it must never block the live feed.

- The LLM sees only the structured fields of that ball (over, runs, wicket, extras, batter, bowler) and the running score. The prompt asks for one line of commentary and forbids adding names, numbers or events.
- Commentary runs on its own bounded thread pool (`ai-pool`). The ball has already been saved and broadcast before the call starts.
- Each call has a 2 second timeout and a circuit breaker (for example open after 5 failures in 10 calls, half-open after 30 seconds). A template line ("FOUR, driven through the covers") covers any ball where the LLM fails, so every ball gets a line.
- **The same validator as Ask runs on commentary.** The line must be at most 140 characters, contain no digits other than those in the ball's fields and score, and no player name outside the ball's batter, bowler and dismissed player. If it fails, use the template. A prompt alone is a request, not a guarantee.
- Drop stale work. If a commentary call would start more than about 6 seconds after its ball, skip it and use the template, so late lines never appear under the wrong moment.
- The line goes out as a `commentary` message that points at the ball's `ballSeq`, and it is saved on the ball row for replay.
- Temperature is 0.2 and the output is capped short.
- Spring AI talks to Groq (OpenAI-compatible and fast) first, with Gemini's free tier as the fallback.

**Call budget.** One commentary call per ball at 2 seconds per ball is 30 calls a minute, before moderation or Ask. Many free tiers cap requests per minute or per day, so check the provider's limits on Day 1. Keep one shared budget (a Redis token bucket sized to the provider limit minus a safety margin) with priorities: moderation first, Ask second, commentary last. When the budget runs low, commentary drops to templates first. If commentary alone would use the whole budget, slow the simulator to 3 seconds per ball (the spec still allows it), cap the commentary queue at about 5 waiting balls, and use the template line for anything dropped. Commentary is saved on the ball row, so REST and WebSocket replays include it once it exists.

#### Ask the match

Ask the match answers from stored data and never invents a number. The design rule is that the database computes and the LLM only phrases.

```
Question
 -> 0. Length cap (200), trim, normalise
 -> 1. Rule matcher: keywords + player names from the roster (fuzzy, no LLM, instant)
 -> 2. No match? LLM classifier limited to the fixed intent list, or UNSUPPORTED
 -> Intent + parameters -> hard-coded, tested query -> Facts JSON (includes the parameters)
 -> 3. LLM phrases the answer using ONLY the facts (optional step)
 -> 4. Validator: every number AND player name in the answer must be in the facts
 -> Pass: return it | Fail or LLM down: return the template answer built from the facts
```

- Supported intents, with parameters: top scorer, top wicket-taker, current score, run rate, wickets fallen, runs or wickets for a named player, runs in a given over, fours and sixes (total or by player), extras conceded, last ball and innings total. "Innings total" and "runs in over N" refer to the current cycle.
- Ask works with no LLM at all, so the endpoint keeps answering during an LLM outage. The LLM only polishes the wording and handles unusual phrasing.
- Unsupported questions such as "Who will win?" or "What is Kohli's career average?" get a polite refusal: "I can only answer from this match's data." Before any ball is bowled the answer is "No balls bowled yet."
- The intent list is fixed, so text inside a question cannot add capabilities (prompt injection). The model sees only the facts JSON and is told to write numbers as digits, because the validator checks digits.
- **Facts include the parameters** the question used ("over": 3), otherwise a correct sentence like "Over 3 produced 9 runs" would fail its own validator. The validator normalises numbers before comparing (3.2 stays 3.2, "1,200" becomes 1200) and compares names case-insensitively.
- **Cache key** is `(matchId, normalised question, lastSeq)` with a TTL of a couple of seconds. Keying by question alone would serve a stale score after the next ball.
- **Fuzzy name matching** (needed for voice, 12.1): compare each token of the question with each roster name and surname using edit distance 1 for names up to 5 characters and 2 for longer ones. If two different players match equally well, do not guess: answer "Did you mean X or Y?" built from the roster. Exact matches always beat fuzzy ones.

For the innings summary (G2), compute three highlights from the data when an innings ends: the top scorer, the best bowler and the biggest over. Ask the LLM to phrase them, validate the text the same way, then store the result and push it as `innings_summary`.

### 8.7 The simulator

- A Spring `@Scheduled` task emits one ball every 2 seconds, which meets the 3 second requirement with room to spare. Use a single-threaded scheduler with fixed delay semantics, and never "catch up" with a burst after a slow tick or a restart. A slow tick is simply a slow ball.
- Outcomes follow a rough distribution: dots 35%, singles 30%, twos 8%, fours 12%, sixes 5%, wickets 4%, wides 4%, no-balls 2%.
- A match is two innings of 5 overs. At 2 seconds per ball that is about 70 seconds per innings, so a demo shows over endings, predictions and summaries quickly. The simulator never pauses between innings or between loops, so no gap between balls ever passes 3 seconds while it is running. At the loop boundary `cycle` goes up by one, the score resets and seq keeps rising.
- `POST /simulate` is admin only. It writes a row to `sim_commands` (START, PAUSE or INJECT). **The request can land on either API instance, but the simulator runs on only one,** so the admin endpoint must never call the simulator in memory. The simulator instance reads unconsumed commands at the start of each tick and marks them consumed. The README documents the actions.
- **On boot the simulator rebuilds its state** (striker, non-striker, bowler, legal balls in the over, score, cycle, wickets) by replaying the current innings' balls from Postgres, and continues from `last_seq`. Restarting mid-over must not lose the over.
- **Run the simulator on exactly one instance.** Three guards, cheapest first:
  1. `SIMULATOR_ENABLED=true` on one instance only.
  2. A Postgres advisory lock (`pg_try_advisory_lock`) taken at start. An instance that fails to get it stays passive. This protects against a wrong flag.
  3. The unique key on `(match_id, seq)`. If a second writer ever slips through, its insert fails, and it must stop itself instead of retrying.
- Two simulators would double every ball and break seq. If the simulator instance dies, no failover is built. Say so in the README (one instance, restart to resume).
- Track the striker. Swap ends on odd runs and at the end of each over, and bring in a new batter on a wicket, so top-scorer answers are right.

---
## 9. The three walkthrough questions (prepare these answers)

**How does a reconnecting fan get the balls they missed?**
The client remembers the last seq it saw and reconnects to `/ws?since=lastSeq`. The server starts buffering live balls, replays everything after `since` in order from the ring buffer or the database, drains the buffer without duplicates, and then goes live. `GET /balls?since=` does the same job for clients that cannot use WebSockets. If a message is lost in between, the next seq jump or the 5-second heartbeat sends the client back to the same endpoint.

**How do you stop the AI from inventing stats?**
Numbers never come from the model. Commentary sees one ball's fields. Ask-the-match turns the question into a fixed intent, runs a tested query and lets the model reword the result. A validator rejects any answer that contains a number or player name missing from the facts, the same validator checks commentary, and unsupported questions are refused. With the LLM off, the app still answers from templates.

**What breaks first at 100,000 fans?**
My expected order is this. One instance runs out of connections and fan-out capacity first (file descriptors, memory per socket, threads). Next, a reconnect storm after a network blip hits Postgres. Then the LLM free tier hits its rate limit, the leaderboard recomputation slows down, and chat volume floods the sockets.

The fixes are several WebSocket instances behind a load balancer sharing Redis pub/sub (the same mechanism as G1), one serialization per ball sent to every socket, virtual threads or non-blocking I/O, replay from the in-memory ring buffer so reconnects skip the database, jittered backoff, sampled or batched commentary, a Redis sorted set for the leaderboard, and per-match chat sharding with per-user limits. The live demo runs one instance and the two-instance proof runs locally, so this list is the path beyond that.

---

## 10. Five-day delivery plan

### Day 1: Foundation and the live feed (backend)

- Project setup, Docker Compose (Postgres, Redis), Flyway migrations (including `cycle`, `over_index`, `score_after`, `sim_commands`), environment config.
- Auth, roles, admin seed, login rate limit, one uniform error format (section 7).
- Ball model, scoring rules, scoreboard service. Write their unit tests today, not later.
- Roster and simulator (strike tracking, state rebuild on boot, single-instance guards, command polling). `GET /matches`, `GET /matches/:id`, `GET /balls?since=`.
- Deploy to a live URL by evening with the simulator running. The host must serve HTTPS, because the PWA and the microphone both need it. If the host fights you, timebox it to 1 hour and retry on Day 2 morning.
- Check the LLM and hosting free-tier limits today.
- End of day check: balls stream into Postgres, REST replay works, health is live.

### Day 2: Realtime, predictions, chat

- WebSocket hub: subscribe, replay, drain, gap detection, heartbeat from the Redis key, session decorator, ring buffer, Postgres fallback polling.
- 50-client script plus a forced disconnect and reconnect, run against the live link and not only localhost.
- Predictions: window rule, lock race, scoring, reconciler, leaderboard, `over_scored` message.
- Chat: broadcast, history, validation, rate limit, rules-based moderation with 422. The LLM layer comes tomorrow.
- End of day check: 50 clients receive each ball under 1 s, reconnect passes, scoring tests pass.

### Day 3: AI, required features green, then stretch goals

- Spring AI setup, provider interface, timeout, circuit breaker, template fallbacks, shared LLM budget.
- Async commentary with the validator, the LLM moderation layer, Ask-the-match (rule matcher with fuzzy names first, LLM second, validator).
- Only when all of the above is green: Redis pub/sub across 2 instances (G1) and the innings summary (G2). Both are stretch goals.
- Contract tests for every endpoint and status code, Mockito unit tests, Testcontainers integration tests, CI file.
- End of day check: M1 to M6 work on the live link and every test is green.

### Day 4: Frontend (best UX)

- Start the app as a PWA from the first commit: manifest and a Workbox plugin in the build. It costs minutes now and saves the hardest hour later.
- Morning: project, auth screens, match centre shell, WebSocket client with reconnect and `lastSeq`, scoreboard and ball feed.
- Afternoon: predictions, leaderboard, chat, Ask panel, admin control.
- Evening: loading, empty, error states, accessibility pass, then voice Ask (about 1 hour), then the offline scorecard (about 2 hours).

If Day 4 runs short, cut in this order: voice Ask, wicket push, offline PWA, animations and dark mode, then the admin panel UI (call the admin API directly). Never cut the scoreboard, ball feed, connection badge, predictions, chat, Ask, or the loading, empty and error states.

### Day 5: Polish and walkthrough

- Morning: README (architecture, setup, API, numbering rule, AI safety, voice privacy note, scaling notes), full rehearsal on the live link, 50-client load test, bug fixes. Wicket push only if everything else is green, hard stop at noon. Feature freeze after that, tidy commits.
- Afternoon: backup demo video, slides, the three walkthrough answers, an admin account ready, and a warm-up of the live host 10 minutes before presenting.

---

## 11. Testing strategy

Mockito is a mocking library used inside unit tests. A CI server (Jenkins, or GitHub Actions) runs your tests on every push. You need both, for different jobs.

| Layer | Tool | What to test |
|---|---|---|
| Unit | JUnit 5 + Mockito | Legal-ball rules, over and run-rate math, over_index mapping, bucket scoring, rate limiter, moderation fallback, answer validator, fuzzy name matching, replay ordering |
| Integration | Spring Boot Test + Testcontainers (Postgres, Redis) | Contract for every endpoint, role checks, unique constraint on predictions, sim_commands handling |
| Realtime | Java WebSocket client in a test | Replay after disconnect, no duplicates, seq increasing |
| Load | A small script (k6, or your own Java client) | 50 clients, measure time from ball saved to ball received (target under 1 s, p95 under 300 ms) |
| AI | Mocked LLM | Fallback on timeout; refusal on unsupported question; invented-number answer rejected; invented-name commentary rejected |
| CI | Jenkinsfile or GitHub Actions workflow | build, unit tests, integration tests, package. Testcontainers needs Docker on the runner. GitHub Actions has it; a Jenkins agent must be set up with it |

Make the LLM calls mockable behind an interface so tests never need a real key.

These hard-case tests are the ones worth writing first:

- Kill the socket mid-over and reconnect with `since`: every missed ball arrives once, in order.
- Drop one Redis message on purpose: the hub repairs the gap from Postgres.
- Heartbeat with a newer `latestSeq` than the last ball: the client fetches the missing ball.
- Reconnect with `since` larger than the server's latest: no crash, the client reloads from REST.
- Two predictions for the same over at the same moment: one wins, one gets 409.
- A prediction after the first ball of the over: 409. A prediction three overs ahead: 409.
- Second loop (cycle 2): the same fan can predict innings 1 over 1 again, and scoring uses only cycle 2's balls.
- Crash simulation: stop the app after a commit but before scoring; after restart the reconciler scores the over once.
- An over with a wide and a no-ball: still 6 legal balls, and the runs include the extras.
- Run rate: 27 runs after 3.2 overs gives 8.1.
- LLM timeout: the ball still arrives, with template commentary. LLM commentary that mentions an unknown player is replaced by the template.
- A fan calls `/simulate`: 403. No token: 401. A request that lands on the instance without the simulator still starts it.
- Six chat messages in 10 seconds: the sixth gets 429. Abusive text: 422. Empty text: 400.
- Ask "Who will win?": refusal. Ask with the LLM mocked to invent a number: the validator rejects it. Ask the same question before and after a new ball: the answer changes.
- Fuzzy matching: "Coli" finds Kohli; a name that fits two players gives the "Did you mean" answer.
- Two simulator processes against one database: the second stays passive (advisory lock).

---

## 12. Frontend design guide (best UX)

- Use a single column, mobile first. A sticky scoreboard on top shows score, wickets, overs, run rate and the current batters. A bottom tab bar holds Live, Predict, Table, Chat and Ask.
- The ball feed uses coloured chips (dot grey, four blue, six purple, wicket red) with the AI line under each ball. New balls slide in without making the page jump.
- The predict card shows whether the over is open or locked, three large bucket buttons, and the result with points after the over.
- A connection badge shows Live (green), Reconnecting (amber) or Offline (grey). After a reconnect it briefly says "Caught up 7 balls".
- For accessibility, put score updates in an `aria-live="polite"` region, keep focus rings visible, make every control usable by keyboard, never rely on colour alone (add text like "W" and "4"), keep contrast at 4.5:1 or better, and label every input.
- Add small touches if time allows: a haptic or animation on wickets and sixes, a confetti moment for a right prediction, and dark mode.
- Render the scoreboard from the score object inside each ball message and never recompute totals on the client. Chat text is shown as plain text only.
- Bonus items in effort order: voice Ask (about 1 hour), a PWA with a cached scorecard (about 2 hours), then wicket push notifications through Web Push (about 3 hours, last).

### 12.1 Voice Ask (bonus)

Voice Ask lets a fan tap a mic button and speak a question such as "who is the top scorer?". It reuses the existing `POST /ask` endpoint, so limits, caching and refusals behave like typed Ask. The backend work is the fuzzy name matching in 8.6.

Flow:

1. The fan taps the mic. The button shows a listening state, and an `aria-live` region says "Listening".
2. The browser's speech recognition turns the speech into text. Show the text in the Ask box as it arrives, so the fan sees what was heard.
3. When the final result has a confidence of 0.6 or more, send it to `/ask` automatically. Below that, leave the text in the box for the fan to correct and send.
4. The answer appears as text and is read aloud with the browser's speech synthesis. A small toggle turns reading aloud off, and a new question (or leaving the tab) stops any speech in progress.

Details that matter:

- Use the Web Speech API. Recognition works in Chrome and Edge on desktop and Android, only partly in Safari, and not in Firefox. Detect support at load (`SpeechRecognition` or `webkitSpeechRecognition`, and `speechSynthesis`) and hide the mic button when recognition is missing, so typed Ask always works. If only synthesis is missing, keep the mic and skip reading aloud.
- The page needs HTTPS and the fan has to allow the microphone. If permission is denied, show a short message and put focus back in the text box. Stop recognition when the tab is hidden.
- Speech recognition garbles names. The server's fuzzy matcher (edit distance 1 or 2, ambiguity check) handles "Kohli" and "Coli". Add a unit test for it.
- Set the language to `en-IN` so Indian names and cricket terms are recognised better.
- For reading aloud, speak only the first sentence of a long answer, and say overs in a speakable way ("3 overs and 2 balls" instead of "3.2").
- Chrome sends the audio to Google's servers for recognition. Say so in the README and show a one-line note near the mic the first time it is used.
- Test by hand on one Android phone in Chrome and one desktop browser, and check that the mic button works by keyboard and has a screen-reader label.

### 12.2 Offline PWA scorecard (bonus)

A fan who loses signal, or reopens the app in a tunnel, should see the last scorecard instead of a blank page. Live updates, predictions, chat and Ask need the network, so they pause with a clear message.

What to build:

- A web app manifest with the name, 192 and 512 pixel icons (plus a maskable icon), a theme colour, `display: standalone`, a start URL and a scope. This makes the app installable. HTTPS is required.
- A service worker that precaches the app shell (HTML, JavaScript, CSS, fonts, icons). Use Workbox, or write it by hand if you want fewer dependencies. Put a version in the cache name so a new build replaces the old one, and delete old caches on activate. Serve the cached app shell as the navigation fallback, so reopening any route offline loads the app.
- Network-first caching for `GET /api/matches/:id` and `GET /api/matches/:id/balls`, with a timeout of about 3 seconds before falling back to the cached copy. Cache only successful (200) responses, and limit each cache's size.
- A stored snapshot in IndexedDB holding the last scoreboard, the last 50 balls, `lastSeq` and the time it was saved. Write it at most about once a second while live, and once more when the tab becomes hidden. The page reads it when it starts offline.
- Never cache POST requests, auth responses or the token. The snapshot holds no token and no user data. A service worker cannot hold a WebSocket open, so live updates simply stop while the fan is offline.

What the fan sees:

- A banner reads "Offline. Showing the scorecard as of 14:32" with the real time of the snapshot, and the connection badge turns grey.
- Predict, chat and Ask are disabled, each with a one-line reason.
- When the network returns (the `online` event, or the next backoff attempt), the normal reconnect runs. The client sends `since=lastSeq` and the missed balls arrive in order. Because `lastSeq` lives in IndexedDB, this works even if the fan closed and reopened the app while offline. If the server's `latestSeq` turns out lower than the snapshot's (a reset), the client discards the snapshot and reloads.
- When a new service worker is waiting, show "Update available. Refresh" instead of swapping silently, so a fan never runs old code against a changed API. Do not call `skipWaiting` automatically.

How to test:

- In Chrome DevTools, open the Application tab, tick Offline, reload, and check the banner and the scorecard.
- Run the Lighthouse installability check.
- On a real phone, load the match once, switch to airplane mode and reopen the app.
- Ship one build, then a second build, and check that the update prompt appears and the old cache is gone.

Budget about two hours. The main risk is a stale cache serving an old build, so version the cache name and test one update. iOS Safari runs installed PWAs with tighter storage and background limits, so test the offline scorecard there only if a device is at hand, and do not promise more than the Android result.

### 12.3 Wicket push notifications (bonus, last)

Only after everything else is green, and with a hard stop on Day 5 noon.

- Needs VAPID keys (environment variables, never committed), a `push_subscriptions` table, and a button "Notify me on wickets" that asks for permission only after a tap.
- `POST /api/matches/:id/push/subscribe` stores the subscription (endpoint, keys). This is an added endpoint, so list it in the README. Anonymous subscriptions are allowed; rate limit them like Ask.
- After a wicket ball commits, the simulator instance sends a push through an async job on its own small pool. The payload is short ("Wicket! Batter out, score 27/3") and carries no private data. Subscriptions that return 404 or 410 are deleted.
- Clicking the notification opens the match centre. Never push for every ball, and cap pushes to one per wicket.
- iOS needs an installed PWA and a recent version. Say in the README that push was verified on Android Chrome only, if that is the case.

---

## 13. Risks and mitigations

| Risk | Mitigation |
|---|---|
| LLM free tier rate limit or outage | Template fallbacks, circuit breaker, a second provider, shared call budget with priorities, cache identical Ask answers for a couple of seconds |
| Missed ball or duplicate in replay | Subscribe-then-replay, seq filtering, heartbeat from Redis, dedicated test |
| Loop collision (same innings and over twice) | `cycle` and `over_index` in balls and predictions |
| Admin command hits the wrong instance | `sim_commands` table, simulator polls it |
| Live host sleeps on free tier | Keep-alive ping before the demo, test the hosted URL daily |
| WebSocket blocked by host or proxy | Verify on deploy day 1; fall back to REST polling in the client |
| Rate limits keyed on the balancer's address | Trust `X-Forwarded-For` from the balancer only |
| Over-engineering | Build the required items first; G1, G2, and bonus only after M1 to M7 are green |
| Time zone or clock issues in locking | Lock by data (first ball of the over exists), not by wall clock |
| Stale service worker serving old code | Versioned cache, update prompt, one tested update |
| Microphone or speech API unsupported | Feature detection, typed Ask always works |
| Judges' tests assume a different over numbering or run-rate rounding | Copy any example from the official brief into the README and tests before Day 2 |

Free hosts rarely run two always-on instances with WebSockets. The live link runs one instance with the simulator on. The two-instance Redis proof runs with Docker Compose, backed by a test and a short recorded demo. If the host does allow two instances, turn on the second one only after Day 3 testing.

---

## 14. Final submission checklist

- [ ] All contract endpoints return exact shapes and status codes
- [ ] Admin enforced on the server (401 and 403 tested)
- [ ] 50-client test passes against the live link
- [ ] Reconnect with since returns all missed balls in order
- [ ] Prediction locking, one-per-over, 10/3 scoring tested
- [ ] Second simulator loop: predictions and scoring still correct
- [ ] Chat: realtime, 429 limit, 422 moderation, 400 validation
- [ ] Commentary never blocks the feed, has fallback, passes the validator
- [ ] Ask the match refuses unanswerable questions, no invented numbers
- [ ] Two instances with Redis pub/sub demonstrated
- [ ] README with architecture, setup, API, AI safety, scaling notes
- [ ] Clean, meaningful commit history
- [ ] Demo script, backup video, and answers to the three walkthrough questions
- [ ] Only one simulator instance runs, and seq has no gaps across a full match loop
- [ ] Admin `/simulate` works when the request lands on the instance without the simulator
- [ ] Gap detection works: a client fetches missed balls after a dropped message
- [ ] Heartbeat `latestSeq` reveals a lost last ball
- [ ] Over numbering, run-rate formula and message shapes are documented in the README
- [ ] Ask answers correctly with the LLM switched off
- [ ] The LLM call budget is checked against the free tier's limits
- [ ] Voice Ask works on Chrome for Android, hides itself where speech recognition is unsupported, and the README states that Chrome sends audio to Google
- [ ] The app installs as a PWA, and the scorecard loads in airplane mode with an "as of" time
- [ ] After the network returns, missed balls replay from the stored lastSeq
- [ ] A new build shows "Update available. Refresh" and the old cache is removed
- [ ] (Optional) Wicket push verified on Android Chrome

---

## 15. Revision log

### Passes 1 to 4 (32 flaws, carried over)

Pass 1 (9 flaws, core logic and contract), pass 2 (10, resilience, security and AI), pass 3 (5, plan and tests) and pass 4 (8, diagrams, consistency and wording). The worst were a prediction window that lasted zero seconds, a simulator that would double every ball on two instances, an AI path that failed whenever the LLM did, and a loop pause that would break the one-ball-every-3-seconds rule.

### Pass 5 (36 flaws, this version)

| # | Flaw found | Fix (section) |
|---|---|---|
| 33 | The simulator loops, so innings and over numbers repeat. The prediction unique key, the per-over run sums and the over lock would collide on the second loop | `cycle` and global `over_index` (6, 8.4) |
| 34 | The ball message example was wrong: 57 runs after 3.2 overs cannot be a run rate of 10.2 | Example corrected to 27 runs, 8.1 (7) |
| 35 | Run rate was ambiguous: 3.2 overs is 3.33 real overs | Formula and rounding fixed, test added (6, 11) |
| 36 | The window was "12 s" in one place and "two overs ahead" (about 24 s) in another | Window defined in overs (8.4) |
| 37 | `nextPredictableOver` had no shape, and the "last over has no next over" case cannot happen in a looping simulator | Shape defined, last-over case removed (7, 8.4) |
| 38 | `POST /simulate` can reach the instance that does not run the simulator | `sim_commands` table, polling (6, 8.7) |
| 39 | The single-writer rule relied on one env flag | Advisory lock and unique-seq fencing (5, 8.7) |
| 40 | A simulator restart would lose striker, bowler and over state | State rebuilt from balls on boot (8.7) |
| 41 | A slow tick or restart could cause a burst of catch-up balls | Fixed-delay scheduling, no catch-up (8.7) |
| 42 | Scoring ran only after the commit, so a crash left finished overs with OPEN predictions | Reconciler job (8.4) |
| 43 | The explanation of the `FOR SHARE` race was unclear | Rewritten, lock order stated (8.4) |
| 44 | Heartbeat `latestSeq` had no source. Using the hub's own memory would hide a missed ball | Redis `lastSeq` key, Postgres fallback (4) |
| 45 | The simulator instance might push to its own sockets directly, giving two paths | One path through Redis (4) |
| 46 | Redis down meant no live balls at all | Postgres polling fallback (4) |
| 47 | The ring buffer on the second instance can have holes | Contiguity rule (8.3) |
| 48 | WebSocket edge cases unspecified: no `since`, `since` ahead of the server, huge gaps, unbounded live buffer | Rules added, paging, bounded queue (8.3) |
| 49 | `GET /balls` with no `since` grows without limit | Optional `limit` (7) |
| 50 | The WebSocket Origin check would block test scripts that send no Origin, and an IP cap could block 50 clients | Absent Origin accepted, no low IP cap (8.1) |
| 51 | IP-based limits would see only the load balancer | Trusted forwarded header (8.1) |
| 52 | In-memory token buckets differ per instance | Redis atomic script (5, 8.5) |
| 53 | Chat order had no validation step | Order extended with 400 (8.5) |
| 54 | The LLM moderation call could be prompt-injected, return odd output, or use up the budget | Strict output, rules decide on anything else, budget skip (8.5) |
| 55 | Moderation rules were easy to dodge (spacing, repeated letters) | Normalisation before matching (8.5) |
| 56 | The Ask cache keyed by question would serve stale scores | Key includes `lastSeq` (8.6) |
| 57 | Ask input rules undefined: length, bad token | 200 chars, 401 on bad token (8.1, 8.6) |
| 58 | Fuzzy matching could pick the wrong player | Thresholds, ambiguity answer (8.6) |
| 59 | The validator could reject correct answers because the question's own parameters were not in the facts | Parameters added to facts, number normalisation (8.6) |
| 60 | Commentary was guarded only by the prompt | Same validator, length cap, stale-drop (8.6) |
| 61 | The LLM budget counted commentary only, not moderation and Ask | Shared budget with priorities (8.6) |
| 62 | Cricket rules had gaps: all out, bowler rotation, wide and no-ball extras amounts, swap order, over display at 6 balls, first-delivery extras | Rules added (6, 8.2) |
| 63 | No error body format, no check order between 401, 403, 404 and 400 | Defined (7) |
| 64 | Message payloads for leaderboard, chat, over_scored, innings_summary and heartbeat were undefined; match status values and the simulate body were undefined | Catalogue and bodies added (7) |
| 65 | Voice Ask lacked confidence handling, speech-friendly output, stop rules and a privacy note | Added (12.1) |
| 66 | The PWA lacked navigation fallback, snapshot write rate, reset handling, update rules and iOS limits | Added (12.2) |
| 67 | Wicket push was a bonus with no design | Short design added (6, 12.3) |
| 68 | The plan gave no time for voice, PWA and HTTPS, and CI did not mention Docker for Testcontainers | Plan, tests and checklist updated (10, 11, 14) |

Total flaws found across five passes: 68.

Two risks stay open. The organizers' tests may assume a different over numbering or run-rate rounding than the rules here, so copy any example from the official brief. Free-tier LLM and hosting limits also change, so check them on Day 1.
