<div align="center">

<img src="./assets/readme/krik-hero.svg" width="100%" alt="Krikbuzz Live: a six under floodlights" />

### A mobile-first, real-time cricket match centre with AI

[![Play now](https://img.shields.io/badge/▶_OPEN_THE_LIVE_APP-D7FF3E?style=for-the-badge&labelColor=07100C)](https://krickbuzz.shashank07-dev.workers.dev/)
[![API health](https://img.shields.io/badge/API-HEALTH-46C8FF?style=for-the-badge&labelColor=07100C)](https://krickbuzz-sepp.onrender.com/api/health)

![Java](https://img.shields.io/badge/Java-21-101C16) ![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.1-101C16) ![React](https://img.shields.io/badge/React-19-101C16) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-101C16) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-101C16) ![Redis](https://img.shields.io/badge/Redis-Pub%2FSub-101C16)

[Two-minute tour](#-the-two-minute-tour) · [Pick your shot](#-pick-your-shot) · [How it works](#-how-a-ball-reaches-you) · [Third umpire](#-third-umpire-hard-questions) · [Run it](#-run-it-locally)

</div>

> The backend runs on a free tier and may need a minute or two to wake. The app shows "Warming up the stadium" while it does.

## 🏏 The two-minute tour

Open the [live app](https://krickbuzz.shashank07-dev.workers.dev/) on your phone and tick these off:

- [ ] **Watch** the score and over strip move about every 2 seconds, with no login.
- [ ] **Ask** "Who is the top scorer?" or tap the mic where your browser supports it.
- [ ] **Sign up**, then **predict** the runs in an upcoming over.
- [ ] **Chat**: cheer a six, then try something abusive and see it blocked.
- [ ] **Open Stats** for the run worm and over-by-over bars.
- [ ] **Go offline** for a few seconds, come back, and check that no ball is missing.
- [ ] **Install** it to your home screen.

<div align="center">
<img src="./assets/readme/krik-over.svg" width="100%" alt="Animated over strip" />
</div>

## 🎯 Pick your shot

Tap a delivery to see what the app does with it.

<details>
<summary><b>4️⃣ FOUR</b></summary>

A signal-green wipe crosses the screen, the ball slams into the over strip and the score digits roll.
</details>

<details>
<summary><b>6️⃣ SIX</b></summary>

An oversized six with an amber burst. Sound and vibration are optional and off by default.
</details>

<details>
<summary><b>☝️ WICKET</b></summary>

A red slam, a scoreboard shake, broken stumps, and the name of the dismissed batter.
</details>

<details>
<summary><b>↔️ WIDE or NO BALL</b></summary>

The over gets an extra dashed slot. Extras add runs but do not count as legal balls.
</details>

<details>
<summary><b>🔮 Your prediction comes in</b></summary>

Buckets are `0-5`, `6-10` and `11+`. The right bucket earns **10 points**, the next one **3**. One pick per fan per over, and an over that has started cannot be picked.
</details>

Effects play only for live balls, so a refresh or reconnect never replays old celebrations. Reduced-motion settings are respected.

## 📡 How a ball reaches you

<div align="center">
<img src="./assets/readme/krik-replay.svg" width="100%" alt="Reconnect replays missed balls in order" />
</div>

```mermaid
flowchart LR
    S["Simulator<br/>one active instance"] --> R["Ball recorder"]
    R --> DB[("PostgreSQL<br/>source of truth")]
    R -->|after commit| P[("Redis Pub/Sub")]
    P --> W["WebSocket hub"]
    W --> F["Fans"]
    DB -->|missed balls| W
    R -.->|async| AI["LLM commentary"]
    AI -.-> W
```

1. The ball is saved with the next sequence number.
2. After the commit, it is published through Redis to each instance.
3. Each socket tracks the last sequence sent. A gap is filled from the database.
4. A heartbeat every 5 seconds repairs anything still missing.

## ✨ What's inside

| Area | What you get |
|---|---|
| Live match | Scoreboard, over strip, ball-by-ball feed, stats |
| Fans | Predictions, leaderboard, chat (5 messages per 10 s), cheers |
| AI | Commentary, "Ask the match", moderation, innings summary |
| Access | Email and password, Google sign-in, `FAN` and `ADMIN` roles |
| Admin | Start, pause and inject events at `/admin` |
| App | Installable PWA with a cached last scorecard |

## 🧑‍⚖️ Third umpire: hard questions

<details>
<summary><b>How does a reconnecting fan get missed balls?</b></summary>

The client reconnects to `/ws?matchId=demo&since=<last seq>`. The server replays every later ball from PostgreSQL, in order, while live balls for that socket wait their turn.
</details>

<details>
<summary><b>How do you stop the AI from inventing stats?</b></summary>

- **Ask the match:** Java computes the answer from stored balls. The model is only used to classify a question the keyword rules miss, and it never writes the answer. Unsupported questions are refused.
- **Commentary:** every ball first gets a plain factual line. An AI line replaces it only if it has no digits and names no unrelated player.
- **Innings summary:** check it against the stats, which are computed from the balls.
</details>

<details>
<summary><b>What breaks first at 100,000 fans?</b></summary>

Socket fan-out: each instance sends every ball to each of its connections, so CPU, memory and bandwidth run out first. A mass reconnect would then hit the database with replay queries. Next steps are more instances behind a load balancer (Redis fan-out is already in place), a recent-ball cache, and shared chat rate limits, which are per instance today.
</details>

<details>
<summary><b>What if every AI model is down?</b></summary>

The match carries on with plain commentary. Keyword questions still work. Chat moderation falls back to a local word filter, which catches far less than the model.
</details>

## 🔌 API

Base URL: `https://krickbuzz-sepp.onrender.com`. Send `Authorization: Bearer <token>` on protected routes.

| Method | Path | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/signup`, `/api/auth/login` | Public |
| GET | `/api/matches`, `/api/matches/{id}` | Public |
| GET | `/api/matches/{id}/balls?since={seq}` | Public |
| GET | `/api/matches/{id}/leaderboard`, `/chat`, `/summary` | Public |
| POST | `/api/matches/{id}/ask` | Public |
| POST | `/api/matches/{id}/predictions`, `/chat` | Logged in |
| POST | `/api/matches/{id}/simulate` | Admin |
| WS | `/ws?matchId={id}&since={seq}` | Public |

## 🚀 Run it locally

You need Java 21, Node.js 20+ and Docker.

```bash
git clone https://github.com/Shashank07-debug/Krickbuzz.git
cd Krickbuzz/krikbuzz-live-backend
docker compose up -d
```

Create `krikbuzz-live-backend/.env`:

```properties
DB_PASSWORD=krikbuzzpass
JWT_SECRET=replace-with-at-least-32-random-characters
```

```bash
./mvnw spring-boot:run        # Windows: .\mvnw.cmd spring-boot:run
```

In a second terminal, from the repo root:

```bash
cd krikbuzz-frontend
npm install
```

Create `krikbuzz-frontend/.env`:

```properties
VITE_API_URL=http://localhost:8087
VITE_WS_URL=ws://localhost:8087
VITE_GOOGLE_ENABLED=false
```

```bash
npm run dev                   # http://localhost:5173
```

Model keys (`LLM1_KEY`, `LLM1_MODEL`, `LLM1_RPM`, and the same for 2 and 3) are optional.

## 🧪 Tests

```bash
cd krikbuzz-live-backend && ./mvnw test     # engine, contract and integration tests (Docker needed)
cd krikbuzz-frontend && npm test            # live data, effects and UI tests
```

`LoadTest.java` at the root opens 50 WebSocket clients and checks delivery and reconnect:

```bash
java LoadTest.java https://krickbuzz-sepp.onrender.com
```

## 🗂️ Repository

```text
Krickbuzz/
├── krikbuzz-live-backend/   Spring Boot API, simulator, WebSocket hub  (README inside)
├── krikbuzz-frontend/       React app                                  (README inside)
├── assets/readme/           README animations
├── Blueprint.md             Product and system design
└── LoadTest.java
```

<div align="center">

**From the first ball to the last over. 🏏**

[Open the app](https://krickbuzz.shashank07-dev.workers.dev/) · [Back to the top](#-the-two-minute-tour)

</div>
