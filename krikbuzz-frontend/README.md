# KRIKBUZZ LIVE — Frontend

Mobile-first live cricket match centre for Indian fans, built with React 19, strict TypeScript, Tailwind CSS v4, GSAP 3, Zustand, TanStack Query, and `vite-plugin-pwa`.

The UI follows the **FLOODLIGHT** design system: night-match contrast, broadcast display typography, tabular numerals, and the signature **OVER STRIP** under the scoreboard.

---

## Features

| Feature | What exists in the code |
| :--- | :--- |
| **Five-Match Hub (`/`)** | Displays all matches returned by `GET /api/matches` with `demo` featured, 3/4-letter team codes with calibrated accents, live/paused/cached status badges, visible-tab polling (8s), and offline snapshot fallback. |
| **Quick Match Switcher** | Horizontal scrollable switcher inside `/match/:id`. Switching matches closes the old WebSocket and resets balls, chat, effects, summary, favourites, and prediction views per match id. |
| **Live Scoreboard & Over Strip** | Flow scoreboard + fixed `IntersectionObserver` compact overlay on the Feed tab (zero layout-height shifts on scroll). Rolling digits (`ScoreDigitRoll`), striker/non-striker/bowler tap-throughs, team colour accents + codes, and ball slots that expand for wides and no-balls. |
| **Ball-by-Ball Feed** | Newest-first, grouped by over, capped at the latest 150 balls with CSS `content-visibility: auto`. Freezes the visible list and commentary while scrolled away and displays a `"N new balls"` pill. |
| **Reliable Live Data Layer** | REST bootstrap (`GET /balls?since=max(0,lastSeq-120)` — never `since=0`), sequence-keyed deduplication, gap backfill (including from heartbeat `latestSeq`), early/repeated commentary handling, jittered reconnect (1/2/4/8/max 15s), simulator loop-reset detection, 10-second `PAUSED` detection, `"Warming up the stadium"` slow-wake state, and 15-second request timeouts with retry. |
| **Event Motion Engine** | Lazy-loaded GSAP overlays (`MatchEffects.tsx`) for `FOUR` (700ms signal wipe), `SIX` (1100ms overshoot + amber burst), `WICKET` (1400ms red slam + breaking SVG stumps + scoreboard shake), non-blocking over-end summary (<2s), `PredictionConfetti`, and hold-to-cheer burst (labelled local only). Only live deliveries trigger effects; priority is `wicket > six > four`; reduced motion falls back to simple fades; sound (WebAudio) and vibration are opt-in and off by default. |
| **Predictions** | Next-over run-bucket picks (`0-5`, `6-10`, `11+`), lock countdown, local per-user pick settlement against `over_scored` (or loaded balls if missed), and match leaderboard with honest name-match labelling. |
| **Fan Chat** | Match-scoped chat history and live WebSocket messages with optimistic send, rollback on failure, echo deduplication, and plain messages for `429` (5 per 10s) and `422 MESSAGE_BLOCKED`. |
| **Ask Krikbuzz (with Voice)** | Question form with suggestion chips matching backend intents (score, run rate, top scorer, fours, sixes, wickets, extras, last ball, last over). Includes optional `en-IN` tap-to-talk speech recognition (hidden when unsupported) with interim text, privacy notice, and opt-in read-aloud. |
| **Stats Tab (Lazy-Loaded)** | Four sub-views: **Scorecard** (innings tabs, batting with `howOut`, bowling, extras, total, yet to bat, 6s throttled refresh), **Lineups** (both playing XIs in batting order with roles and team codes), **Charts** (hand-built SVG run worm and runs-per-over bars, partnership, last wicket, innings summary, and honest complete/partial slice label), and **Favourites** (this match's live fan-favourite ranking synced over WebSocket). |
| **Player Cards & Fan Favourites** | Tapping a player in the scoreboard, feed, scorecard, or lineups opens a lazy-loaded bottom sheet (`GET /api/players/{id}`) explicitly labelled **Simulated match stats** (all stored simulated balls). Supports focus trap, Escape/backdrop/swipe-down dismiss, focus return, changeable XI voting synced over WebSocket `favourites`, and a **See ranking** shortcut that opens `Stats → Favourites`. |
| **Auth & Sign-Out** | Email/password sign-up and login plus optional Google OAuth (`VITE_GOOGLE_ENABLED=true`, `/auth/callback` clears `#code` immediately and exchanges once). Watching needs no login; sign-out prompts an accessible confirmation dialog (`SignOutDialog`) while automatic 401 expiry logs out immediately. |
| **Admin Simulator (`/admin`)** | Lazy-loaded, `ADMIN`-role-gated control screen with a match selector to send `START`, `PAUSE`, or `INJECT_EVENT` (`WICKET`, `FOUR`, `SIX`, `WIDE`, `NO_BALL`, `DOT`). |
| **PWA & Offline Support** | Installable manifest, custom icons, service worker (`registerType: 'prompt'`) with `PwaUpdatePrompt`, app-shell precaching, `NetworkFirst` caching for read-only match metadata (auth, push, and personal `/favourite` endpoints excluded as `NetworkOnly`), and explicit `Cached` / `Offline` badges with last-updated timestamps. Dev mode disables the service worker and cleans up stale localhost workers. |

---

## Routes

| Route | Description |
| :--- | :--- |
| `/` | Five-match live hub |
| `/match/:id` | Live match centre (`?tab=feed\|predict\|chat\|ask\|stats`, `?view=scorecard\|lineups\|charts\|favourites`, `?player=<id>`) |
| `/login` | Password sign-in and optional Google sign-in |
| `/signup` | Account creation and optional Google sign-in |
| `/auth/callback` | Single-use OAuth fragment exchange |
| `/admin` | Admin simulator control panel (`?match=<id>`) |

---

## Design System: FLOODLIGHT

| Token | Hex | Role |
| :--- | :--- | :--- |
| `pitch` | `#07100C` | Primary background |
| `surface` | `#101C16` | Cards and panels |
| `surface-raised` | `#16261E` | Elevated slots and skeletons |
| `line` / `line-strong` | `#23362B` / `#324D3E` | Hairlines and borders |
| `chalk` | `#F4F7F2` | Primary text |
| `muted` | `#9DB0A3` | Secondary text |
| `signal` | `#D7FF3E` | Primary action, live state, fours |
| `six` | `#FFB020` | Sixes and paused/partial states |
| `wicket` | `#FF453A` | Wickets, errors, offline |
| `info` | `#46C8FF` | Extras and connecting state |

Self-hosted fonts via `@fontsource`: **Big Shoulders Display** (scores/events), **Archivo** (UI), **JetBrains Mono** (ball data and tabular figures).

Team accents (`src/lib/teamColors.ts`) are calibrated for `>= 5.9:1` contrast on `#101C16` and `#07100C` and are always paired with text team codes (`CSK`, `DC`, `GT`, `KKR`, `LSG`, `MI`, `PBKS`, `RR`, `RCB`, `SRH`). No official team logos, mascots, or player photos are used.

---

## Tech Stack

- **React 19**, **TypeScript 5** (strict), **Vite 6**
- **Tailwind CSS v4** (`@tailwindcss/vite`, custom styles in `@layer components`)
- **React Router 7**, **TanStack Query 5**, **Zustand 5**
- **GSAP 3** + **`@gsap/react`** (sole animation library)
- **Phosphor Icons**, **Fontsource**, **vite-plugin-pwa**
- **Vitest** + **Testing Library** (jsdom)

---

## Project Structure

```text
krikbuzz-frontend/
├── public/
├── src/
│   ├── components/
│   │   ├── dev/EffectsDevPanel.tsx
│   │   ├── effects/
│   │   │   ├── MatchEffects.tsx
│   │   │   └── PredictionConfetti.tsx
│   │   ├── stats/
│   │   │   ├── LineupsPanel.tsx
│   │   │   └── ScorecardPanel.tsx
│   │   ├── tabs/
│   │   │   ├── AskTab.tsx
│   │   │   ├── ChatTab.tsx
│   │   │   ├── PredictTab.tsx
│   │   │   └── StatsTab.tsx
│   │   ├── BallFeed.tsx
│   │   ├── BottomNav.tsx
│   │   ├── CheerButton.tsx
│   │   ├── EffectErrorBoundary.tsx
│   │   ├── FanFavouriteSection.tsx
│   │   ├── MatchSwitcher.tsx
│   │   ├── OverStrip.tsx
│   │   ├── PlayerCardSheet.tsx
│   │   ├── PwaUpdatePrompt.tsx
│   │   ├── Scoreboard.tsx
│   │   ├── ScoreDigitRoll.tsx
│   │   └── SignOutDialog.tsx
│   ├── fixtures/demoMatch.ts      # Dev-only stress fixture (?fixture=stress)
│   ├── hooks/
│   │   ├── useLiveMatch.ts
│   │   ├── useMatchesHub.ts
│   │   ├── useMatchFavourites.ts
│   │   ├── useMatchScorecard.ts
│   │   └── useReducedMotion.ts
│   ├── lib/
│   │   ├── api.ts
│   │   ├── audioHaptics.ts
│   │   ├── authRedirect.ts
│   │   ├── ballFormat.ts
│   │   ├── ballStoreLogic.ts
│   │   ├── dispatchEffect.ts
│   │   ├── effectController.ts
│   │   ├── env.ts
│   │   ├── liveMatchClient.ts
│   │   ├── playerLookup.ts
│   │   ├── predictionLogic.ts
│   │   ├── scorecardCache.ts
│   │   ├── statsLogic.ts
│   │   └── teamColors.ts
│   ├── pages/
│   │   ├── AdminPage.tsx
│   │   ├── AuthCallbackPage.tsx
│   │   ├── HubPage.tsx
│   │   ├── LoginPage.tsx
│   │   ├── MatchPage.tsx
│   │   └── SignupPage.tsx
│   ├── stores/
│   │   ├── useAuthStore.ts
│   │   ├── useChatStore.ts
│   │   ├── useFavouriteStore.ts
│   │   ├── useMatchStore.ts
│   │   ├── useMotionStore.ts
│   │   └── usePredictionStore.ts
│   ├── types/
│   │   ├── live.ts
│   │   └── match.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Environment Configuration

| Variable | Default (`.env.example`) | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `https://krickbuzz-sepp.onrender.com` | Backend HTTP base URL |
| `VITE_WS_URL` | `wss://krickbuzz-sepp.onrender.com` | Backend WebSocket base URL |
| `VITE_GOOGLE_ENABLED` | `false` | Enables the `"Continue with Google"` button on `/login` and `/signup` |

For a local backend running on port **8087**, create `krikbuzz-frontend/.env`:

```env
VITE_API_URL=http://localhost:8087
VITE_WS_URL=ws://localhost:8087
VITE_GOOGLE_ENABLED=false
```

Never place secrets, private keys, or OAuth client secrets in Vite environment variables.

---

## Getting Started

```bash
git clone https://github.com/Shashank07-debug/Krickbuzz.git
cd Krickbuzz/krikbuzz-frontend
npm install
npm run dev
```

Open `http://localhost:5173`. (The backend allows `http://localhost:5173` for local CORS.)

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port `5173` (`strictPort`) |
| `npm run typecheck` | Run TypeScript checks (`tsc -b --noEmit`) |
| `npm test` | Run Vitest unit & component tests |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run build` | Typecheck and build production bundle to `dist/` |
| `npm run preview` | Preview production build (use `npx vite preview --port 5173 --strictPort` for backend CORS) |

### Dev-Only Fixtures & Effects Panel

In development (`import.meta.env.DEV`), append `?fixture=stress` to `/match/demo` to load the edge-case fixture (wide, no-ball, wicket, six, and long player names) and use the built-in `EffectsDevPanel` to trigger overlays without calling the backend. Both are stripped from production builds.

---

## Accessibility & Performance

- `44px` minimum touch targets, `dvh` sizing, `safe-area-inset-*` padding, `16px` input floor, `overflow-x: clip`
- Polite `aria-live` announcements for live fours, sixes, wickets, and prediction wins (never during backfill/reconnect)
- Visible `:focus-visible` outlines, focus traps and return-focus on `PlayerCardSheet` and `SignOutDialog`, `prefers-reduced-motion` support
- All user-generated chat text, AI answers, and commentary are rendered as plain text
- Lazy-loaded chunks for `StatsTab`, `ScorecardPanel`, `LineupsPanel`, `PlayerCardSheet`, `AdminPage`, and `MatchEffects`

---

## Troubleshooting

- **Slow first load ("Warming up the stadium"):** The deployed Render free-tier backend may be waking from sleep. Wait or tap **Retry**.
- **Google button not showing:** Ensure `VITE_GOOGLE_ENABLED=true` is set before building/starting Vite, and that no stale service worker is serving an older cached build.
- **Port `5173` already in use:** Stop the existing process on `5173` before starting `npm run dev` or `npx vite preview --port 5173 --strictPort`.
