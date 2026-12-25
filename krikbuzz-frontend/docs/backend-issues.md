# Backend Issues & Quirks Observed (Read-Only)

`krikbuzz-live-backend/` is read-only and was not modified. This file documents gaps and quirks found during Phase 1 so the frontend handles them honestly.

1. **`GET /api/matches/{id}/balls?since=0` is unpaged (`Pageable.unpaged()`).**
   - Live test on 2026-12-25 returned **681 KB** (1,931+ balls across all past simulator loops) in **6.9 s**. This grows forever as the simulator runs.
   - **Frontend workaround:** Load `GET /api/matches/{id}` first, then fetch `/balls?since=${Math.max(0, lastSeq - 120)}` and connect WS with `since=lastSeq`.

2. **No endpoint to fetch the logged-in user's own predictions.**
   - Only `POST /api/matches/{id}/predictions` and `GET /api/matches/{id}/leaderboard` exist.
   - **Frontend workaround:** Persist submitted picks in `localStorage` (scoped to `user.id`, `matchId`, `innings`, `over`) and settle them live using `over_scored` WS events. Note clearly in UI if a fan switches devices.

3. **`BallView` omits `cycle` and `overIndex`.**
   - `seq` keeps rising across simulator loops; innings wrap silently from `2` back to `1` with `0/0`.
   - **Frontend workaround:** Infer innings/loop boundaries by checking when `innings` decreases, `over` decreases, or `score.runs` decreases.

4. **`GET /api/push/key` requires Bearer auth (`401` when unauthenticated).**
   - `SecurityConfig` omits `/api/push/key` from `permitAll()`.
   - **Frontend workaround:** Only query `/api/push/key` after login (and only offer push opt-in to signed-in fans if `publicKey` is non-empty).

5. **Web Push sends an empty POST body.**
   - `PushController.send()` sends `HttpRequest.BodyPublishers.noBody()` on wicket events only (no JSON payload, no match/batter details).
   - **Frontend workaround:** Service worker displays a concise generic notification ("Wicket fell — tap to watch live") when push arrives without payload.

6. **`GET /api/matches/{id}/summary` is stored only in memory (`ConcurrentHashMap`).**
   - Returns `404` with an empty body until an innings completes after a server restart.
   - **Frontend workaround:** Treat `404` gracefully as "Summary available at the end of the innings" and update live on `summary` WS events.

7. **Inconsistent error JSON shapes.**
   - `ChatController` omits `timestamp` and returns `"MESSAGE_BLOCKED"` on `422` (whereas `ErrorCode` enum defines `MODERATION_BLOCKED`).
   - `MatchController.get`, `InningsSummaryController.summary`, `AskController.ask`, and `SimulateController.simulate` return `404` with an empty body.
   - **Frontend workaround:** Defensive API error parser handles empty bodies and missing optional fields.

8. **`/v3/api-docs` returns `404` on deployed Render instance.**
   - OpenAPI spec is unavailable in production; contract is verified directly from Java source and live endpoints.

9. **`POST /api/matches/{id}/chat` `429` omits `Retry-After` header.**
   - Unlike `RateLimitConfig` (`login` and `ask`), chat's in-controller limiter returns `429` without `Retry-After`.
   - **Frontend workaround:** Show a clear 10-second cooldown message ("5 messages per 10 seconds — wait a moment").

10. **No `match_state` or `status` WebSocket event for `START`/`PAUSE`.**
    - Toggling match status via `/simulate` does not broadcast a WS event; viewers only see the updated status on REST refetch (or notice balls stop arriving).
    - **Frontend workaround:** Poll `/api/matches/{id}` lightly only when needed (e.g. tab refocus / manual refresh / admin action) or infer activity from ball timestamps.

11. **No `/api/matches/{id}/balls` or WS field for live batter/bowler career or per-player stats.**
    - **Frontend workaround:** Compute current-innings batter, bowler, partnership, run worm, and over-by-over bars strictly from the real balls in the current innings (and label clearly that figures reflect balls captured in the current innings).
