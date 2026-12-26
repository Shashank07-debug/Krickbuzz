<div align="center">

<img src="./assets/readme/krik-hero.gif" width="100%" alt="Animated KrickBuzz match-centre UI preview" />

<a href="https://readme-typing-svg.demolab.com?font=Orbitron&weight=800&size=22&duration=2400&pause=650&color=D7FF3E&center=true&vCenter=true&width=850&lines=THE+GAME+NEVER+STOPS.;EVERY+BALL+TELLS+A+STORY.;REAL-TIME+CRICKET.+AI+INTELLIGENCE.;BUILT+FOR+THE+FANS.">
  <img src="https://readme-typing-svg.demolab.com?font=Orbitron&weight=800&size=22&duration=2400&pause=650&color=D7FF3E&center=true&vCenter=true&width=850&lines=THE+GAME+NEVER+STOPS.;EVERY+BALL+TELLS+A+STORY.;REAL-TIME+CRICKET.+AI+INTELLIGENCE.;BUILT+FOR+THE+FANS." alt="Animated KrickBuzz tagline" />
</a>

### A mobile-first, real-time cricket match centre powered by AI.

[**LIVE APP**](https://krickbuzz.shashank07-dev.workers.dev/) · [**API HEALTH**](https://krickbuzz-sepp.onrender.com/api/health) · [**ARCHITECTURE**](#-inside-the-match-engine) · [**API REFERENCE**](#-the-api-dugout) · [**LOCAL SETUP**](#-get-the-stadium-running)

<br/>

<img src="./assets/readme/krik-over.svg" width="100%" alt="KrickBuzz cricket over strip showing ball-by-ball outcomes" />

<br/>

<img src="https://img.shields.io/badge/Java-21-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white" />
<img src="https://img.shields.io/badge/Spring_Boot-Backend-6DB33F?style=for-the-badge&logo=springboot&logoColor=white" />
<img src="https://img.shields.io/badge/React-Frontend-61DAFB?style=for-the-badge&logo=react&logoColor=black" />
<img src="https://img.shields.io/badge/PostgreSQL-Database-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" />
<img src="https://img.shields.io/badge/Redis-Event_Bus-DC382D?style=for-the-badge&logo=redis&logoColor=white" />
<img src="https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white" />

</div>

> [!NOTE]
> The scoreboard values inside the hero are illustrative UI content, not a live match feed.
>
> **Stadium notice:** The backend is hosted on a free tier and may need a minute or two to wake up. The app may display **“Warming up the stadium”** while the server starts.

---

## 🏏 The match is live. Are you?

**KrickBuzz is a real-time cricket experience — not just another static scoreboard.**

Follow match events, explore statistics, interact with other fans, make over predictions and ask match-related questions through an AI-assisted interface.

<div align="center">

| 🏟️ Match Centre | 🧠 Ask AI | 🔮 Predict |
|:---:|:---:|:---:|
| Live score and ball feed | Ask questions about match data | Predict runs in the next over |
| 💬 Fan Zone | 📊 Match Insights | 📲 Installable |
| Chat, cheers and moderation | Run worm and over statistics | Progressive Web App |

</div>

### Your two-minute stadium tour

Open the [live app](https://krickbuzz.shashank07-dev.workers.dev/) on desktop or mobile.

| Experience | What to try |
|---|---|
| 🏏 **LIVE SCORE** | Watch the scoreboard and over strip update approximately every 2 seconds. No login needed. |
| 🧠 **ASK AI** | Ask “Who is the top scorer?” or try the microphone where your browser supports it. |
| 🔮 **PREDICT** | Sign up and predict the runs in an upcoming over. |
| 💬 **FAN ZONE** | Cheer a six, send a message and test chat moderation. |
| 📊 **MATCH STATS** | Explore the run worm and over-by-over charts. |
| 🔄 **RECONNECT** | Disconnect briefly and return. The replay mechanism catches up on missed balls. |
| 📲 **INSTALL** | Add the Progressive Web App to your home screen. |

<div align="center">

<img src="./assets/readme/krik-replay.svg" width="100%" alt="KrickBuzz event lifecycle from recording a delivery to broadcasting and replaying it for fans" />

**ONE MATCH. EVERY BALL. ZERO SILENT GAPS.**

</div>

---

## 🎮 Every delivery has a reaction

<details>
<summary><b>💥 FOUR — FIND THE GAP</b></summary>

A signal-green wipe crosses the screen. The ball lands in the over strip and the score digits roll.

</details>

<details>
<summary><b>🚀 SIX — SEND IT INTO THE STANDS</b></summary>

An oversized six with an amber burst. Sound and vibration are optional and off by default.

</details>

<details>
<summary><b>🧨 WICKET — THE STADIUM GOES SILENT</b></summary>

A red slam, scoreboard shake, broken stumps and the name of the dismissed batter.

</details>

<details>
<summary><b>↔️ WIDE / NO BALL — EXTRA DELIVERY</b></summary>

The over gets an extra dashed slot. Extras add runs but do not count as legal balls.

</details>

<details>
<summary><b>🔮 PREDICTION — CAN YOU READ THE GAME?</b></summary>

Choose a prediction bucket:

- `0–5`
- `6–10`
- `11+`

Correct bucket: **10 points**. Adjacent bucket: **3 points**.

One pick per fan per over. Predictions close once an over has started.

</details>

<details>
<summary><b>🎉 CELEBRATION ENGINE — NO REPLAYED FIREWORKS</b></summary>

Effects play only for live balls. Refreshing or reconnecting does not replay old celebrations. Reduced-motion settings are respected.

</details>

---

## ✨ The feature scoreboard

| Zone | What it delivers |
|---|---|
| 🏏 **Match Centre** | Live scoreboard, over strip, ball-by-ball feed and match statistics |
| 👥 **Fan Zone** | Predictions, leaderboard, chat, cheers and moderation |
| 🤖 **AI Studio** | Commentary, Ask the Match, moderation and innings summary |
| 🔐 **Identity** | Email/password, Google sign-in, FAN and ADMIN roles |
| 🛠️ **Admin Dugout** | Start, pause and inject events at `/admin` |
| 📱 **Mobile Experience** | Installable PWA with a cached last scorecard |

---

## 🧠 Inside the match engine

A delivery travels through the backend before reaching a fan's screen.

```mermaid
flowchart TD
    A["🏏 Match Simulator"] --> B["Ball Recorder"]
    B --> C[("PostgreSQL")]
    B -->|After commit| D[("Redis Pub/Sub")]
    D --> E["WebSocket Hub"]
    E --> F["📱 Fans"]
    C -->|Missed-ball replay| E
    B -.->|Async| G["🤖 AI Commentary"]
    G -.-> E

    style A fill:#17251B,stroke:#D7FF3E,color:#D7FF3E
    style C fill:#17251B,stroke:#46C8FF,color:#FFFFFF
    style D fill:#17251B,stroke:#FFB347,color:#FFFFFF
    style G fill:#17251B,stroke:#C084FC,color:#FFFFFF
    style F fill:#17251B,stroke:#D7FF3E,color:#D7FF3E
```

### What happens when a ball is bowled?

1. **RECORD** — The ball is persisted with the next sequence number.
2. **PUBLISH** — After the database commit, the event is published through Redis Pub/Sub to each backend instance.
3. **BROADCAST** — The WebSocket hub delivers the event to connected fans.
4. **REPAIR** — Each socket tracks its last sequence sent. A gap is filled from PostgreSQL.
5. **HEARTBEAT** — A heartbeat every 5 seconds repairs anything still missing.

<details>
<summary><b>🔬 Why this architecture?</b></summary>

- PostgreSQL remains the source of truth.
- Redis distributes committed events between instances.
- WebSockets deliver live updates.
- Sequence-based replay handles reconnects.
- AI commentary runs asynchronously and does not block the match engine.

</details>

---

## 🧑‍⚖️ Third umpire: engineering decisions

<details>
<summary><b>🔄 How does a reconnecting fan get missed balls?</b></summary>

The client reconnects to:

```text
/ws?matchId=demo&since=<last-sequence-number>
```

The server replays every later ball from PostgreSQL in order, while live balls for that socket wait their turn.

</details>

<details>
<summary><b>🤖 How do you stop AI from inventing match statistics?</b></summary>

**Ask the Match**

Java computes the answer from stored balls. The model is used only to classify questions that keyword rules miss. It does not write the answer. Unsupported questions are refused.

**Commentary**

Every ball first receives a factual line. An AI line replaces it only if it contains no digits and names no unrelated player.

**Innings Summary**

The summary is checked against statistics computed from the recorded balls.

</details>

<details>
<summary><b>📈 What breaks first at 100,000 fans?</b></summary>

Socket fan-out is the first major bottleneck. Each instance sends every ball to each of its connections, so CPU, memory and bandwidth become limiting factors.

A mass reconnect would also increase replay queries against PostgreSQL.

Potential next steps:

1. More instances behind a load balancer.
2. A recent-ball cache.
3. Shared chat rate limits.
4. Further optimisations to connection fan-out.

Redis fan-out is already in place. Chat rate limits are currently per instance.

</details>

<details>
<summary><b>🌩️ What if every AI model goes down?</b></summary>

The match continues with plain commentary.

- Keyword-based questions still work.
- Chat moderation falls back to a local word filter.
- AI-generated features become degraded, not match-blocking.

</details>

---

## 🧰 Technology dugout

<div align="center">

<img src="https://skillicons.dev/icons?i=java,spring,react,ts,postgres,redis,docker,cloudflare,maven,git,github&perline=6" alt="KrickBuzz technology stack icons" />

</div>

| Layer | Technology |
|---|---|
| Backend | Java 21, Spring Boot |
| Frontend | React, TypeScript |
| Database | PostgreSQL |
| Event distribution | Redis Pub/Sub |
| Real-time communication | WebSockets |
| Authentication | JWT, Google sign-in |
| AI capabilities | AI-assisted commentary, match Q&A and moderation |
| Deployment | Cloudflare Workers frontend, Render backend |
| Application experience | Progressive Web App |

---

## 🔌 The API dugout

**Production API:** [`https://krickbuzz-sepp.onrender.com`](https://krickbuzz-sepp.onrender.com)

Protected routes require:

```http
Authorization: Bearer <token>
```

### REST endpoints

| Method | Endpoint | Access |
|---|---|---|
| `GET` | `/api/health` | Public |
| `POST` | `/api/auth/signup` | Public |
| `POST` | `/api/auth/login` | Public |
| `POST` | `/api/auth/oauth/exchange` | Public |
| `GET` | `/api/auth/me` | Authenticated |
| `GET` | `/api/matches` | Public |
| `GET` | `/api/matches/{id}` | Public |
| `GET` | `/api/matches/{id}/balls?since={seq}` | Public |
| `GET` | `/api/matches/{id}/summary` | Public |
| `GET` | `/api/matches/{id}/scorecard` | Public |
| `GET` | `/api/matches/{id}/lineups` | Public |
| `GET` | `/api/matches/{id}/leaderboard` | Public |
| `GET` | `/api/matches/{id}/favourites` | Public |
| `GET` | `/api/matches/{id}/favourite` | Public |
| `POST` | `/api/matches/{id}/favourite` | Authenticated |
| `GET` | `/api/matches/{id}/chat` | Public |
| `POST` | `/api/matches/{id}/chat` | Authenticated |
| `POST` | `/api/matches/{id}/predictions` | Authenticated |
| `POST` | `/api/matches/{id}/ask` | Public |
| `POST` | `/api/matches/{id}/simulate` | Admin |
| `GET` | `/api/players/{playerId}` | Public |
| `GET` | `/api/push/key` | Public |
| `POST` | `/api/push/subscribe` | Public |

### Real-time WebSocket connection

```text
Local:      ws://localhost:8087/ws
Production: wss://krickbuzz-sepp.onrender.com/ws

Query parameters:
matchId=<match-id>
since=<last-sequence-number>
```

<details>
<summary><b>📖 Explore API documentation locally</b></summary>

- Swagger UI: `http://localhost:8087/swagger-ui/index.html`
- OpenAPI JSON: `http://localhost:8087/v3/api-docs`

</details>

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
cd Krickbuzz
```

### 2. Start infrastructure

```bash
docker compose up -d
```

### 3. Configure the backend

Create `krikbuzz-live-backend/.env`:

```properties
DB_PASSWORD=krikbuzzpass
JWT_SECRET=replace-with-at-least-32-random-characters
```

Use a strong, private JWT secret for your own deployment. Do not commit `.env` files or real credentials.

### 4. Start Spring Boot

```bash
cd krikbuzz-live-backend
./mvnw spring-boot:run
```

**Windows:**

```powershell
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

<details>
<summary><b>🔑 Optional AI configuration</b></summary>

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

</details>

---

## 🧪 The test pavilion

### Backend tests

```bash
cd krikbuzz-live-backend
./mvnw test
```

Engine, contract and integration tests. Docker is required for the integration tests.

### Frontend tests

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

## 🗂️ Repository map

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
│       ├── krik-hero.gif
│       ├── krik-hero.svg
│       ├── krik-over.svg
│       └── krik-replay.svg
│
├── Blueprint.md
└── LoadTest.java
```

---

## 🏟️ Follow the match

<div align="center">

<a href="https://krickbuzz.shashank07-dev.workers.dev/">
  <img src="https://img.shields.io/badge/🏏_WATCH_THE_MATCH_LIVE-D7FF3E?style=for-the-badge&labelColor=07100C" alt="Watch KrickBuzz live" />
</a>
<a href="https://krickbuzz-sepp.onrender.com/api/health">
  <img src="https://img.shields.io/badge/API-HEALTH_CHECK-46C8FF?style=for-the-badge&labelColor=07100C" alt="Check API health" />
</a>

<br/><br/>

<img src="./assets/readme/krik-hero.svg" width="100%" alt="KrickBuzz — match-centre visual preview" />

### FROM THE FIRST BALL TO THE LAST OVER.

**Built for the game. Engineered for the fans.**

`JAVA` · `SPRING BOOT` · `REACT` · `TYPESCRIPT` · `POSTGRESQL` · `REDIS`

<br/>

[⬆ Back to the top](#-the-match-is-live-are-you)

</div>

---

<div align="center">

<sub>Made with passion for cricket and engineering. Keep the scoreboard moving. 🏏</sub>

</div>
