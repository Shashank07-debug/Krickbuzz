&#x20;\<div align="center">

\<img src="./assets/readme/krik-hero.svg" width="100%" alt="Krikbuzz Live — a six under floodlights" />

\<br/>

\<a href="[https://readme-typing-svg.demolab.com](https://readme-typing-svg.demolab.com)">
\<img src="[https://readme-typing-svg.demolab.com?font=Orbitron&weight=800&size=23&duration=2200&pause=700&color=D7FF3E&center=true&vCenter=true&width=850&lines=THE+GAME+NEVER+STOPS.;EVERY+BALL+TELLS+A+STORY.;REAL-TIME+CRICKET.+AI+INTELLIGENCE.;BUILT+FOR+THE+FANS](https://readme-typing-svg.demolab.com?font=Orbitron\&weight=800\&size=23\&duration=2200\&pause=700\&color=D7FF3E\&center=true\&vCenter=true\&width=850\&lines=THE+GAME+NEVER+STOPS.;EVERY+BALL+TELLS+A+STORY.;REAL-TIME+CRICKET.+AI+INTELLIGENCE.;BUILT+FOR+THE+FANS)." alt="Animated project tagline" />
\</a>

### A mobile-first, real-time cricket match centre powered by AI.

\<br/>


\


\<br/>






\


\<br/>

[**LIVE APP**](https://krickbuzz.shashank07-dev.workers.dev/) · [**API**](https://krickbuzz-sepp.onrender.com/api/health) · [**ARCHITECTURE**](#-inside-the-match-engine) · [**API REFERENCE**](#-the-api-dugout) · [**LOCAL SETUP**](#-get-the-stadium-running)

\<br/>

\<img src="./assets/readme/krik-over.svg" width="100%" alt="Animated cricket over strip" />

\</div>

> 🟡 **STADIUM NOTICE:** The backend runs on a free tier and may need a minute or two to wake up. The app displays "Warming up the stadium" while the server gets ready.

---

\<div align="center">

## ⚡ THE MATCH IS LIVE. ARE YOU?

**Not another static scoreboard. A live cricket experience.**

\</div>

### 🎮 Your two-minute stadium tour

Open the [live app](https://krickbuzz.shashank07-dev.workers.dev/) on your phone and experience the match.

| Experience         | What to try                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------ |
| 🏏 **LIVE SCORE**  | Watch the scoreboard and over strip update approximately every 2 seconds. No login needed. |
| 🧠 **ASK AI**      | Ask "Who is the top scorer?" or try the microphone where your browser supports it.         |
| 🔮 **PREDICT**     | Sign up and predict the runs in an upcoming over.                                          |
| 💬 **FAN ZONE**    | Cheer a six, send a message and test chat moderation.                                      |
| 📊 **MATCH STATS** | Explore the run worm and over-by-over charts.                                              |
| 🔄 **RECONNECT**   | Disconnect briefly and return. The replay mechanism catches up on missed balls.            |
| 📲 **INSTALL**     | Add the Progressive Web App to your home screen.                                           |

\<br/>

\<div align="center">

\<img src="./assets/readme/krik-replay.svg" width="100%" alt="KrikBuzz ball replay animation" />

**ONE MATCH. EVERY BALL. ZERO SILENT GAPS.**

\</div>

---

## 🏟️ Pick your shot

\<div align="center">

*Every delivery has a reaction. Every reaction has a story.*

\</div>

\<details>
\<summary>\<b>💥 FOUR — FIND THE GAP\</b>\</summary>

A signal-green wipe crosses the screen. The ball slams into the over strip and the score digits roll.

\</details>

\<details>
\<summary>\<b>🚀 SIX — SEND IT INTO THE STANDS\</b>\</summary>

An oversized six with an amber burst. Sound and vibration are optional and off by default.

\</details>

\<details>
\<summary>\<b>🧨 WICKET — THE STADIUM GOES SILENT\</b>\</summary>

A red slam, scoreboard shake, broken stumps and the name of the dismissed batter.

\</details>

\<details>
\<summary>\<b>↔️ WIDE / NO BALL — EXTRA DELIVERY\</b>\</summary>

The over gets an extra dashed slot. Extras add runs but do not count as legal balls.

\</details>

\<details>
\<summary>\<b>🔮 PREDICTION — CAN YOU READ THE GAME?\</b>\</summary>

Choose between:

- `0–5`
- `6–10`
- `11+`

Correct bucket: **10 points**.

Adjacent bucket: **3 points**.

One pick per fan per over. Predictions close once an over has started.

\</details>

\<details>
\<summary>\<b>🎉 CELEBRATION ENGINE — NO REPLAYED FIREWORKS\</b>\</summary>

Effects play only for live balls. Refreshing or reconnecting does not replay old celebrations. Reduced-motion settings are respected.

\</details>

---

## 🧠 Inside the match engine

\<div align="center">

**A delivery travels through a distributed backend before reaching your screen.**

\<img src="./assets/readme/krik-replay.svg" width="100%" alt="KrikBuzz match engine visual" />

\</div>

```mermaid
flowchart TD
    A["🏏 Match Simulator"] --> B["Ball Recorder"]
    B --> C[("PostgreSQL")]
    B -->|After commit| D[("Redis Pub/Sub")]
    D --> E["WebSocket Hub"]
    E --> F["📱 Fans"]
    C -->|Missed ball replay| E
    B -.->|Async| G["🤖 AI Commentary"]
    G -.-> E

    style A fill:#17251B,stroke:#D7FF3E,color:#D7FF3E
    style C fill:#17251B,stroke:#46C8FF,color:#FFFFFF
    style D fill:#17251B,stroke:#FFB347,color:#FFFFFF
    style G fill:#17251B,stroke:#C084FC,color:#FFFFFF
    style F fill:#17251B,stroke:#D7FF3E,color:#D7FF3E
```

### ⚙️ What happens when a ball is bowled?

**01 — RECORD**

The ball is persisted with the next sequence number.

**02 — PUBLISH**

After the database commit, the event is published through Redis Pub/Sub to each backend instance.

**03 — BROADCAST**

The WebSocket hub delivers the event to connected fans.

**04 — REPAIR**

Each socket tracks its last sequence sent. A gap is filled from PostgreSQL.

**05 — HEARTBEAT**

A heartbeat every 5 seconds repairs anything still missing.

\<details>
\<summary>\<b>🔬 Why this architecture?\</b>\</summary>

- PostgreSQL remains the source of truth.
- Redis distributes committed events between instances.
- WebSockets deliver live updates.
- Sequence-based replay handles reconnects.
- AI commentary runs asynchronously and does not block the match engine.

\</details>

---

## ✨ The feature scoreboard

| Zone                 | Features                                                            |
| -------------------- | ------------------------------------------------------------------- |
| 🏏 Match Centre      | Live scoreboard, over strip, ball-by-ball feed and match statistics |
| 👥 Fan Zone          | Predictions, leaderboard, chat, cheers and moderation               |
| 🤖 AI Studio         | Commentary, Ask the Match, moderation and innings summary           |
| 🔐 Identity          | Email/password, Google sign-in, FAN and ADMIN roles                 |
| 🛠️ Admin Dugout     | Start, pause and inject events at `/admin`                          |
| 📱 Mobile Experience | Installable PWA with a cached last scorecard                        |

---

## 🧑‍⚖️ Third umpire: hard questions

\<details> \<summary>\<b>🔄 How does a reconnecting fan get missed balls?\</b>\</summary>

The client reconnects to:

`/ws?matchId=demo&since=<last seq>`

The server replays every later ball from PostgreSQL in order, while live balls for that socket wait their turn.

\</details>

\<details> \<summary>\<b>🤖 How do you stop AI from inventing match statistics?\</b>\</summary>

**Ask the Match**

Java computes the answer from stored balls. The model is used only to classify questions that keyword rules miss. It does not write the answer. Unsupported questions are refused.

**Commentary**

Every ball first receives a factual line. An AI line replaces it only if it contains no digits and names no unrelated player.

**Innings Summary**

The summary is checked against statistics computed from the recorded balls.

\</details>

\<details>
\<summary>\<b>📈 What breaks first at 100,000 fans?\</b>\</summary>

Socket fan-out is the first major bottleneck. Each instance sends every ball to each of its connections, so CPU, memory and bandwidth become limiting factors.

A mass reconnect would also increase replay queries against PostgreSQL.

Potential next steps:

1. More instances behind a load balancer.
2. A recent-ball cache.
3. Shared chat rate limits.
4. Further optimisations to connection fan-out.

Redis fan-out is already in place. Chat rate limits are currently per instance.

\</details>

\<details>
\<summary>\<b>🌩️ What if every AI model goes down?\</b>\</summary>

The match continues with plain commentary.

- Keyword-based questions still work.
- Chat moderation falls back to a local word filter.
- AI-generated features become degraded, not match-blocking.

\</details>

---

## 🔌 The API dugout

**Production API**

`https://krickbuzz-sepp.onrender.com`

Protected routes require:

`Authorization: Bearer <token>`

| Method | Endpoint                              | Access        |
| ------ | ------------------------------------- | ------------- |
| GET    | `/api/health`                         | Public        |
| POST   | `/api/auth/signup`                    | Public        |
| POST   | `/api/auth/login`                     | Public        |
| POST   | `/api/auth/oauth/exchange`            | Public        |
| GET    | `/api/auth/me`                        | Authenticated |
| GET    | `/api/matches`                        | Public        |
| GET    | `/api/matches/{id}`                   | Public        |
| GET    | `/api/matches/{id}/balls?since={seq}` | Public        |
| GET    | `/api/matches/{id}/summary`           | Public        |
| GET    | `/api/matches/{id}/scorecard`         | Public        |
| GET    | `/api/matches/{id}/lineups`           | Public        |
| GET    | `/api/matches/{id}/leaderboard`       | Public        |
| GET    | `/api/matches/{id}/favourites`        | Public        |
| GET    | `/api/matches/{id}/favourite`         | Public        |
| POST   | `/api/matches/{id}/favourite`         | Authenticated |
| GET    | `/api/matches/{id}/chat`              | Public        |
| POST   | `/api/matches/{id}/chat`              | Authenticated |
| POST   | `/api/matches/{id}/predictions`       | Authenticated |
| POST   | `/api/matches/{id}/ask`               | Public        |
| POST   | `/api/matches/{id}/simulate`          | Admin         |
| GET    | `/api/players/{playerId}`             | Public        |
| GET    | `/api/push/key`                       | Public        |
| POST   | `/api/push/subscribe`                 | Public        |

### 🔴 Real-time connection

```text
Local:      ws://localhost:8087/ws
Production: wss://krickbuzz-sepp.onrender.com/ws

Query parameters:
matchId=<match-id>
since=<last-sequence-number>
```

\<details>
\<summary>\<b>📖 Explore the API documentation\</b>\</summary>

- Swagger UI: `http://localhost:8087/swagger-ui/index.html`
- OpenAPI JSON: `http://localhost:8087/v3/api-docs`

\</details>

---

## 🚀 Get the stadium running

### Prerequisites

- Java 21
- Node.js 20+
- Docker
- Git

### 1. Clone the repository

```bash
git clone https://github.com/Shashank07-debug/Krickbuzz.git
cd Krickbuzz/krikbuzz-live-backend
```

### 2. Start infrastructure

```bash
docker compose up -d
```

### 3. Configure backend

Create `krikbuzz-live-backend/.env`:

```properties
DB_PASSWORD=krikbuzzpass
JWT_SECRET=replace-with-at-least-32-random-characters
```

### 4. Start Spring Boot

```bash
./mvnw spring-boot:run

# Windows
.\mvnw.cmd spring-boot:run
```

### 5. Start the frontend

Open another terminal:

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

Start the development server:

```bash
npm run dev
```

**Frontend:** `http://localhost:5173`

\<details>
\<summary>\<b>🔑 Optional AI configuration\</b>\</summary>

Model keys are optional:

```properties
LLM1_KEY=
LLM1_MODEL=
LLM1_RPM=

LLM2_KEY=
LLM2_MODEL=
LLM2_RPM=

LLM3_KEY=
LLM3_MODEL=
LLM3_RPM=
```

The application can continue with non-AI fallback behaviour when models are unavailable.

\</details>

---

## 🧪 The test pavilion

### Backend

```bash
cd krikbuzz-live-backend
./mvnw test
```

Engine, contract and integration tests. Docker is required for the integration tests.

### Frontend

```bash
cd krikbuzz-frontend
npm test
```

Live data, effects and UI tests.

### WebSocket load test

`LoadTest.java` at the repository root opens 50 WebSocket clients and checks delivery and reconnect.

```bash
java LoadTest.java https://krickbuzz-sepp.onrender.com
```

---

## 🗂️ Inside the repository

```text
Krickbuzz/
│
├── krikbuzz-live-backend/
│   ├── Spring Boot API
│   ├── Match simulator
│   ├── WebSocket hub
│   ├── Redis event distribution
│   └── Backend README
│
├── krikbuzz-frontend/
│   ├── React application
│   ├── Live scoreboard
│   ├── Fan interaction
│   └── Frontend README
│
├── assets/
│   └── readme/
│       ├── krik-hero.svg
│       ├── krik-over.svg
│       └── krik-replay.svg
│
├── Blueprint.md
└── LoadTest.java
```

---

\<div align="center">

\<img src="./assets/readme/krik-hero.svg" width="100%" alt="KrikBuzz — from the first ball to the last over" />

\<br/>

\<a href="[https://krickbuzz.shashank07-dev.workers.dev/](https://krickbuzz.shashank07-dev.workers.dev/)">
\<img src="[https://img.shields.io/badge/🏏\_WATCH_THE_MATCH_LIVE-D7FF3E?style=for-the-badge&labelColor=07100C](https://img.shields.io/badge/🏏_WATCH_THE_MATCH_LIVE-D7FF3E?style=for-the-badge\&labelColor=07100C)" />
\</a>

\<br/>\<br/>

### FROM THE FIRST BALL TO THE LAST OVER.

**Built for the game. Engineered for the fans.**

\<br/>

`JAVA` · `SPRING BOOT` · `REACT` · `TYPESCRIPT` · `POSTGRESQL` · `REDIS`

\<br/>

[⬆ Back to the top](#-the-match-is-live-are-you)

\</div>
