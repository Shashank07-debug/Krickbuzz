# KRIKBUZZ LIVE — Frontend API & WebSocket Contract

Verified directly against `krikbuzz-live-backend` source code and live read-only GET/WS calls on **2026-12-25**. Backend code takes precedence over OpenAPI (which returned `404` on `/v3/api-docs` on Render).

- **REST Base URL:** `https://krickbuzz-sepp.onrender.com` (`VITE_API_URL`)
- **WebSocket URL:** `wss://krickbuzz-sepp.onrender.com/ws?matchId={id}&since={lastSeq}` (`VITE_WS_URL`)
- **Dev Server Origin:** `http://localhost:5173` (verified via CORS preflight `OPTIONS /api/matches/demo/ask` -> `access-control-allow-origin: http://localhost:5173`, `access-control-allow-methods: GET,POST,OPTIONS`, `access-control-allow-headers: Authorization, Content-Type`, `access-control-expose-headers: Retry-After`, `allowCredentials: false`)

---

## 1. Authentication & Authorization

- **Scheme:** Stateless Bearer JWT (`Authorization: Bearer <token>`)
- **Signing / TTL:** HS256, `ttl: 24h`, issuer `krikbuzz-live`. No refresh endpoint; on `401`, clear token and prompt login.
- **Claims:** `sub` (string user ID), `role` (`"FAN"` | `"ADMIN"`), `iss`, `iat`, `exp`.
- **Roles:** Mapped to `ROLE_FAN` / `ROLE_ADMIN`.
  - Watching matches, balls, commentary, leaderboard, chat history, summary, and `/ask` require **no login**.
  - `GET /api/auth/me`, `POST /api/matches/{id}/chat`, `POST /api/matches/{id}/predictions`, `GET /api/push/key`, `POST /api/push/subscribe` require **any authenticated user**.
  - `POST /api/matches/{id}/simulate` requires **`ROLE_ADMIN`**.
- **Google OAuth:** Controlled by backend `krikbuzz.oauth.enabled` (default `false`). When enabled, backend redirects to `{frontendUrl}/auth/callback#code=<one-time-code>` or `#error=<reason>` (`no_email`, `email_unverified`, `email_in_use`, `oauth_failed`). Codes expire in 60s and are single-use. Hidden in frontend while `VITE_GOOGLE_ENABLED=false`.

### Auth Endpoints

| Method | Path | Auth | Request Body | Success Response |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | Public | `{ email: string (<=254), password: string (8-72, <=72 UTF-8 bytes), name: string (<=80) }` | `201` `{ token: string, user: UserDto }` |
| `POST` | `/api/auth/login` | Public | `{ email: string (<=254), password: string (<=72) }` | `200` `{ token: string, user: UserDto }` |
| `POST` | `/api/auth/oauth/exchange` | Public | `{ code: string (<=100) }` | `200` `{ token: string, user: UserDto }` |
| `GET` | `/api/auth/me` | Bearer | — | `200` `UserDto` |

`UserDto`:
```ts
{ id: number; email: string; name: string; role: 'FAN' | 'ADMIN' }
```

Note: Login always returns `401 INVALID_CREDENTIALS` (`"Invalid email or password"`) for both unknown email and wrong password. Signup returns `409 EMAIL_ALREADY_REGISTERED` on duplicate email.

---

## 2. REST Endpoints

### `GET /api/health` (Public)
Verified live: `200`
```json
{ "status": "ok" }
```

### `GET /api/matches` (Public)
Verified live: `200`
```json
{
  "matches": [
    {
      "id": "demo",
      "teamA": "Bengaluru Blasters",
      "teamB": "Chennai Chargers",
      "status": "LIVE",
      "innings": 1,
      "over": 2,
      "lastSeq": 1929,
      "score": { "runs": 19, "wickets": 0, "overs": "2.0", "runRate": 9.5 },
      "batters": { "striker": "Vikram Sethi", "nonStriker": "Arjun Rao" },
      "bowler": "Sourav Das",
      "nextPredictableOver": { "innings": 1, "over": 3 }
    }
  ]
}
```

### `GET /api/matches/{id}` (Public)
Returns a single `MatchView` (not wrapped), or `404` (empty body from `ResponseEntity.of(...)`).
```ts
interface MatchView {
  id: string
  teamA: string
  teamB: string
  status: 'LIVE' | 'PAUSED'
  innings: number               // 1 or 2
  over: number                  // 1-based current over
  lastSeq: number               // monotonically increasing across simulator loops
  score: Score
  batters: { striker: string; nonStriker: string }
  bowler: string
  nextPredictableOver: { innings: number; over: number }
}

interface Score {
  runs: number
  wickets: number
  overs: string                 // e.g. "2.1" (legalBalls / 6 + "." + legalBalls % 6)
  runRate: number               // rounded to 2 decimals; 0 if legalBalls === 0
}
```

### `GET /api/matches/{id}/balls?since={seq}` (Public)
`since` defaults to `0`. Returns `{ balls: BallView[] }` ordered by `seq` ascending. **Unpaged (`Pageable.unpaged()`)!**

> **Important live finding:** Calling `since=0` on the deployed `demo` match returned **681 KB** (1,931+ balls across all past simulator cycles) in **6.9 seconds**. On initial load, the frontend should call `GET /api/matches/{id}` first, then `GET /api/matches/{id}/balls?since=${Math.max(0, lastSeq - 120)}` to load the current match loop quickly (~35 KB).

Verified live (`since=1920`): `200`
```ts
interface BallView {
  type: 'ball'
  seq: number                   // unique per match, keeps incrementing across loops
  innings: number               // 1 or 2
  over: number                  // 1-based (1..oversPerInnings; default 5)
  ballInOver: number            // legal balls completed in this over, 0..6
  legal: boolean                // false for WIDE / NO_BALL
  runsBat: number
  extras: number
  extraType: 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE' | null
  wicket: boolean
  wicketType: 'BOWLED' | 'CAUGHT' | 'LBW' | 'RUN_OUT' | 'STUMPED' | null
  dismissed: string | null
  batter: string
  nonStriker: string
  bowler: string
  commentary: string | null     // null right after commit; filled async via WS commentary event
  score: Score                  // cumulative score for the innings after this ball
}
```

### `GET /api/matches/{id}/summary` (Public)
Returns `404` (empty body) until an innings completes after the backend's last restart (stored in memory `ConcurrentHashMap`).
Verified live after innings 1 completed: `200`
```json
{
  "type": "summary",
  "innings": 1,
  "summary": "Arjun Rao was the top scorer, adding thirty‑six to a team total of fifty‑one. No bowler took a wicket, leaving the team unbeaten.",
  "highlights": [
    "Total: 51/0.",
    "Top scorer: Arjun Rao with 36 runs.",
    "No bowler took a wicket."
  ]
}
```

### `GET /api/matches/{id}/leaderboard` (Public)
Returns top 100 rows sorted by points. Note: `LeaderboardController.java` is empty; this endpoint is implemented in `PredictionController.java`.
Verified live: `200`
```json
{
  "leaderboard": [
    { "rank": 1, "name": "Fan Name", "points": 20, "correct": 2 }
  ]
}
```
Row shape: `{ rank: number; name: string; points: number; correct: number }`.

### `POST /api/matches/{id}/predictions` (Bearer)
Body:
```json
{ "innings": 1, "over": 3, "bucket": "0-5" | "6-10" | "11+" }
```
Response: `201` `{ "status": "accepted" }`.

#### Prediction Lock & Scoring Rules (from `PredictionService` & `BucketScorer`)
- `oversPerInnings` defaults to `5` (`application.yml`). Valid `innings`: `1 | 2`, valid `over`: `1..oversPerInnings`.
- Backend maps `(cycle, innings, over)` to a monotonic `overIndex`.
- If `target <= currentOverIndex`, the backend wraps `cycle++` to the **next simulator loop**!
- If `target - currentOverIndex > 2`, returns `409 PREDICTION_LOCKED` (`"This over is not open for predictions"`). So effectively only the next 1–2 overs are open.
- Duplicate pick by same user for same `overIndex` returns `409 ALREADY_PREDICTED` (`"You already predicted this over"`).
- **Scoring runs every 1s after an over finishes** (`legal && ballInOver === 6`):
  - Over runs include **extras** (`runsBat + extras`).
  - Buckets: `"0-5"` (`<= 5`), `"6-10"` (`6..10`), `"11+"` (`>= 11`).
  - **Exact bucket:** `10` points (`exact: true`).
  - **Adjacent bucket** (`0-5` <-> `6-10` or `6-10` <-> `11+`): `3` points (`exact: false`).
  - **Opposite bucket** (`0-5` <-> `11+`): `0` points.
- There is **no `GET` endpoint for a user's own predictions**. The frontend must record accepted picks locally (`localStorage` keyed by `user.id`, `matchId`, `innings`, `over`) and settle them on `over_scored` WS events.

### `GET /api/matches/{id}/chat` (Public)
Returns the last 50 `SAFE` messages in chronological order (oldest first).
Verified live: `200` `{"messages":[]}`.
Item shape (`ChatController.View`):
```ts
{ type: 'chat'; id: number; name: string; text: string; createdAt: string /* ISO-8601 */ }
```

### `POST /api/matches/{id}/chat` (Bearer)
Body (verified from `ChatController.Request` — ignores any erroneous OpenAPI schema):
```json
{ "text": "string (1-280 chars after trim)" }
```
Success: `201` with `ChatController.View` (also broadcast on WebSocket).
Errors (note: custom error body **omits `timestamp`**):
- `400 BAD_REQUEST` — `"text must be 1 to 280 characters"`
- `404 NOT_FOUND` — `"Unknown match"`
- `429 RATE_LIMITED` — `"5 messages per 10 seconds"` (per user)
- `422 MESSAGE_BLOCKED` — `"Message blocked by moderation"` (note: string is `"MESSAGE_BLOCKED"`, not enum `MODERATION_BLOCKED`)

### `POST /api/matches/{id}/ask` (Public)
No login required. Rate-limited to **10 requests/min per IP** (`Retry-After: 60`).
Body:
```json
{ "question": "string (1-200 chars)" }
```
Success: `200` `{ "answer": string }` (always plain text; `404` empty body if match unknown).
Refusal string for out-of-scope / future / player+over questions: `"I can't answer that from this match's data."`
Supported intents: `SCORE`, `RUN_RATE`, `TOP_SCORER`, `TOP_WICKETS`, `FOURS`, `SIXES`, `WICKETS`, `EXTRAS`, `LAST_BALL`, `OVER` (`over N` / `last over`), and fuzzy player lookups (runs/wickets/fours/sixes).

### `POST /api/matches/{id}/simulate` (ADMIN Bearer)
Body:
```json
{ "type": "START" | "PAUSE" | "INJECT_EVENT", "event": "WICKET" | "FOUR" | "SIX" | "WIDE" | "NO_BALL" | "DOT" }
```
`event` is required when `type === "INJECT_EVENT"`, omitted/null otherwise.
Success: `202` `{ "status": "queued" }` (`404` if match unknown, `403` if non-admin).
**Note:** Never called against the deployed backend during development without explicit user permission.

### `GET /api/push/key` & `POST /api/push/subscribe` (Bearer!)
- Verified live: `GET /api/push/key` returned **`401 UNAUTHORIZED`** because `SecurityConfig` does **not** permit it publicly.
- `GET /api/push/key` -> `{ publicKey: string }` (may be empty string if VAPID is unconfigured).
- `POST /api/push/subscribe` -> body `{ endpoint: string }` (allowlisted hosts: `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `web.push.apple.com`, `*.notify.windows.com`) -> `{ status: "subscribed" }`.
- **Push payload limitation:** `PushController.send()` sends an **empty HTTP POST body** (no encrypted JSON payload) on wicket events only. Service worker push handler must show a generic fallback notification (e.g. "Wicket fell in KRIKBUZZ LIVE") when `event.data` is empty.

---

## 3. WebSocket Protocol

Endpoint: `wss://krickbuzz-sepp.onrender.com/ws?matchId={id}&since={lastSeq}`
- Public, read-only, no auth required, any origin allowed.
- Closes with `BAD_DATA` (1007) if `matchId` missing/unknown or `since` is not a valid integer.
- Replays all balls with `seq > since` in pages of 500 before delivering live balls. **Always pass current `lastSeq`** to avoid replaying thousands of historical balls.
- Heartbeat runs every 5 seconds and triggers server-side catch-up if client missed a ball.

### All Server -> Client Frame Types

1. **`ball`** (verified live)
   Same shape as `BallView`. Newly bowled live balls arrive with `commentary: null`; replayed balls may already have `commentary`.
2. **`commentary`** (verified live)
   ```json
   { "type": "commentary", "ballSeq": 1952, "text": "Sameer Khan to Manav Shah, four." }
   ```
   Can arrive **before** the corresponding `ball` frame (race between async commentary publish and Redis fanout/catch-up) and can arrive **more than once** for the same `ballSeq` (fallback first, LLM upgrade later). Always store pending commentary by `ballSeq` and overwrite the ball's line.
3. **`heartbeat`** (verified live)
   ```json
   { "type": "heartbeat", "matchId": "demo", "latestSeq": 1953, "ts": "2026-12-25T03:46:01.602159978Z" }
   ```
   Use `latestSeq` to detect gaps (if `latestSeq > maxSeenSeq`, backfill via `/balls?since=maxSeenSeq`) and detect simulator DB resets (if `latestSeq < maxSeenSeq`, clear stale state and reload from REST).
4. **`chat`** (from `ChatController`)
   ```json
   { "type": "chat", "id": 12, "name": "Fan Name", "text": "What a shot!", "createdAt": "..." }
   ```
5. **`summary`** (from `InningsSummaryController`)
   ```json
   { "type": "summary", "innings": 1, "summary": "...", "highlights": ["...", "...", "..."] }
   ```
6. **`over_scored`** (from `PredictionService`)
   ```json
   { "type": "over_scored", "matchId": "demo", "innings": 1, "over": 3, "runs": 12, "bucket": "11+" }
   ```
7. **`leaderboard`** (from `PredictionService`, top 10 only)
   ```json
   { "type": "leaderboard", "matchId": "demo", "rows": [{ "rank": 1, "name": "...", "points": 10, "correct": 1 }] }
   ```

---

## 4. Rate Limits

| Endpoint | Limit | Scope | Headers / Body |
| --- | --- | --- | --- |
| `POST /api/auth/login` | 5 / 60s | Per IP (`remoteAddr`) | `429`, `Retry-After: 60`, `RATE_LIMITED` |
| `POST /api/matches/*/ask` | 10 / 60s | Per IP (`remoteAddr`) | `429`, `Retry-After: 60`, `RATE_LIMITED` |
| `POST /api/matches/*/chat` | 5 / 10s | Per user ID | `429`, `RATE_LIMITED` (no `Retry-After` header) |

---

## 5. Error Formats

Standard error (`GlobalExceptionHandler` / `ApiError`):
```json
{
  "status": 400,
  "error": "VALIDATION_FAILED",
  "message": "Request validation failed",
  "timestamp": "2026-12-25T03:45:02.095985961Z",
  "details": [{ "field": "password", "message": "size must be between 8 and 72" }]
}
```
- `details` is omitted when null (`NON_NULL`).
- `ChatController` errors (`400`, `404`, `422 MESSAGE_BLOCKED`, `429`) **omit `timestamp` and `details`**.
- `MatchController.get`, `InningsSummaryController.summary`, `AskController.ask`, and `SimulateController.simulate` return `404` with an **empty body**.
- Frontend error parser should safely handle empty bodies and missing `timestamp`/`details`.

### Error Codes Observed
`BAD_REQUEST`, `VALIDATION_FAILED`, `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `INVALID_CODE`, `FORBIDDEN`, `NOT_FOUND`, `METHOD_NOT_ALLOWED`, `UNSUPPORTED_MEDIA_TYPE`, `CONFLICT`, `EMAIL_ALREADY_REGISTERED`, `PREDICTION_LOCKED`, `ALREADY_PREDICTED`, `RATE_LIMITED`, `MESSAGE_BLOCKED` (from `ChatController`), `INTERNAL_ERROR`.

---

## 6. Simulator Loop & Restart Handling

- Demo match (`Bengaluru Blasters` vs `Chennai Chargers`, 22 players seeded in `V4__seed_demo_match_and_roster.sql`) runs with `oversPerInnings = 5` and `tickMs = 2000`.
- When innings 2 finishes, the simulator loops back to innings 1 over 1 with `score: 0/0`, incrementing `current_cycle` internally.
- **`BallView` does not expose `cycle` or `overIndex`**, and `seq` keeps incrementing across loops!
- **Frontend loop-boundary detection:**
  - Walk balls in ascending `seq` order: if `b.innings < prev.innings` OR (`b.innings === prev.innings && b.score.runs < prev.score.runs`) OR (`b.innings === prev.innings && b.over < prev.over`), a new loop/innings started — reset per-innings charts, over strip, and summary state accordingly.
  - **DB reset / restart detection:** If `heartbeat.latestSeq < maxSeenSeq` or `match.lastSeq < maxSeenSeq`, clear stored balls/commentary/predictions state and re-bootstrap from REST.

---

## 7. Seeded Demo Teams & Roster (from `V4` migration — no invented names)
- **Bengaluru Blasters:** Arjun Rao, Vikram Sethi, Rohan Mehta, Karthik Iyer (WK), Sameer Khan, Dev Malhotra, Nikhil Joshi, Pranav Nair, Aditya Bose, Tarun Gill, Kabir Anand.
- **Chennai Chargers:** Rahul Verma, Ishaan Kapoor, Manav Shah, Yash Pillai (WK), Harsh Vyas, Aman Dixit, Sourav Das, Neel Menon, Varun Reddy, Omkar Patil, Zaid Ahmed.

---

## 8. Phase 1 Review Corrections & Client Behavioral Rules

1. **TIMING:** `tickMs = 2000`, so an over is ~12s and a full 2-innings loop is ~2 minutes. Event effects must **never** queue up behind live play. A new delivery cuts or shortens the running effect; the score and over strip always update immediately. Keep the over-end summary non-blocking and under 2s.
2. **NEXT OVER:** `nextPredictableOver` comes only from REST. Refetch `GET /api/matches/{id}` at every over and innings change. Show which over the pick is for and how many legal balls remain before it starts. On `409 PREDICTION_LOCKED`, refetch the match and offer the new over.
3. **LOCAL PICKS:** `innings + over` repeats every loop. Store each submitted pick with the latest `seq` at submit time (`submittedAfterSeq`), settle it only against the first matching `(innings, over)` **after** that `seq`, then mark it settled. If `over_scored` was missed (offline or backgrounded), compute the result from loaded balls; if those balls are not available, show `"result unavailable"`.
4. **LEADERBOARD:** Rows have no user id and names can repeat. Label a matched row as a `"name match"`, and do not guess when multiple rows share the user's name. Points computed locally must never be presented as the server total.
5. **PAUSE:** There is no WebSocket status event. If heartbeats arrive while `latestSeq` does not change for **10 seconds**, refetch `GET /api/matches/{id}` and display `PAUSED` if that is its status.
6. **BOOTSTRAP:** After loading initial balls via REST, open the WebSocket with `since` = the highest `seq` loaded. If no balls were loaded, use `match.lastSeq`.
7. **PUSH:** Web Push is deferred to the end of Phase 7; implement only if everything else passes.

