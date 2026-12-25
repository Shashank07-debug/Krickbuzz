<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:07111F,45:123B5D,100:00C2A8&height=220&section=header&text=KrikBuzz&fontSize=68&fontColor=FFFFFF&fontAlignY=38&desc=Every%20delivery.%20Every%20moment.%20Live.&descAlignY=59&descSize=18&animation=fadeIn" width="100%" alt="KrikBuzz animated header" />

<a href="https://krickbuzz-sepp.onrender.com">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=600&size=18&duration=2800&pause=900&color=00C2A8&center=true&vCenter=true&width=720&lines=Live+cricket%2C+powered+by+real-time+events;Ball-by-ball+updates+with+reconnect+recovery;Fan+chat+%7C+Predictions+%7C+AI+match+insights" alt="Animated project tagline" />
</a>

<br/>

<img src="./assets/cricket-delivery.gif" width="100%" alt="Animated cricket delivery travelling from bowler to batter" />

<br/>

<img src="./assets/live-scoreboard.gif" width="100%" alt="Animated KrikBuzz live cricket scoreboard showing changing match events" />

<br/>

[![Live API](https://img.shields.io/badge/LIVE-API-00C2A8?style=for-the-badge&logo=render&logoColor=white)](https://krickbuzz-sepp.onrender.com)
[![Java](https://img.shields.io/badge/Java-21-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)](https://www.oracle.com/java/)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.1.1-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-Pub%2FSub-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)

<br/>

**[Live API](https://krickbuzz-sepp.onrender.com) · [Health Check](https://krickbuzz-sepp.onrender.com/api/health) · [Source Code](https://github.com/Shashank07-debug/Krickbuzz)**

</div>

---

## The engine behind every delivery

KrikBuzz is a live cricket experience. This repository contains the backend that keeps the match moving: it records deliveries, calculates score state, distributes live events, and powers the fan features around a match.

The central design idea is simple:

> **PostgreSQL remembers every delivery. WebSockets keep every connected fan in sync.**

Each ball receives an increasing sequence number. When a client reconnects, it can tell the server which sequence it last received and recover the missing events instead of starting from scratch.

<div align="center">

| ⚡ Real-time | 🧠 Match intelligence | 🏏 Fan experience |
|:---:|:---:|:---:|
| WebSocket event stream | AI commentary & summaries | Chat & predictions |
| Redis event fan-out | Match Q&A | Leaderboard |
| Sequence-based replay | Data-grounded insights | Push notifications |

</div>

## 🏟️ Inside the live match

<div align="center">

| 🏏 The delivery | 📡 The broadcast | 🧠 The dugout |
|:---:|:---:|:---:|
| Every ball is recorded | Every event is fanned out | Every insight has context |
| Score state + sequence | WebSocket + Redis | AI + match data |

</div>

The backend follows the rhythm of a cricket match, but treats each delivery as a durable event rather than a disposable screen update.

- **The ball:** a delivery is calculated and recorded with its innings, over position, extras, wicket information, commentary, and score snapshot.
- **The scoreboard:** match snapshots expose the current innings state, score, run rate, batters, bowler, and latest sequence.
- **The stadium screen:** WebSocket clients receive live events while Redis Pub/Sub distributes them across backend instances.
- **The replay:** a reconnecting client can request deliveries after its last known sequence and rebuild the missed part of the feed.

## At a glance

| | |
|---|---|
| **Runtime** | Java 21 · Spring Boot 4.1.1 |
| **Persistence** | PostgreSQL · Spring Data JPA · Flyway |
| **Real-time** | Spring WebSocket · Redis Pub/Sub |
| **Security** | Spring Security · JWT · optional Google OAuth |
| **AI** | Configurable OpenAI-compatible LLM providers |
| **Operations** | Docker · Actuator · JUnit · Testcontainers |
| **Local port** | `8087` |
| **WebSocket** | `/ws` |
| **Live service** | [krickbuzz-sepp.onrender.com](https://krickbuzz-sepp.onrender.com) |

## What powers the experience

<details open>
<summary><strong>🏏 Match centre & ball-by-ball engine</strong></summary>

- Match snapshots with innings, score, run rate, batters, bowler, and status.
- Persisted delivery history with extras, wickets, commentary, and score snapshots.
- Sequence numbers that let clients resume from their last processed ball.
- A simulator with administrator-controlled start, pause, and event injection.

</details>

<details>
<summary><strong>📡 Live event delivery</strong></summary>

- WebSocket endpoint at `/ws`.
- Redis Pub/Sub distributes events across backend instances.
- PostgreSQL remains the durable source for replay and recovery.
- Heartbeats and sequence checks help repair missed updates.

</details>

<details>
<summary><strong>💬 Fan interaction</strong></summary>

- Email/password signup and login with JWT authentication.
- Optional Google OAuth code exchange.
- Match chat with moderation and per-user rate limiting.
- Over-run predictions and a match leaderboard.
- Browser push notifications for wicket events when VAPID is configured.

</details>

<details>
<summary><strong>🤖 AI-assisted match insights</strong></summary>

- Contextual commentary generated from match events.
- Innings summaries based on calculated highlights.
- Natural-language questions about recorded match data.
- Configurable LLM providers with timeouts, request limits, fallback, and backoff.

**The score is not generated by AI.** Runs, wickets, and match statistics come from the persisted delivery data.

</details>

## How a ball reaches the screen

```mermaid
flowchart LR
    A["Match simulator"] --> B["Scoring engine"]
    B --> C["BallRecorder"]
    C --> D[("PostgreSQL")]
    C --> E["After-commit event"]
    E --> F["WebSocket handler"]
    F <--> G[("Redis Pub/Sub")]
    G --> H["Connected clients"]
    H --> I["Live match UI"]

    J["Reconnect with last seq"] --> F
    F --> D
    D --> K["Replay missing balls"]
    K --> H
```

**Event lifecycle**

1. The scoring engine calculates the next delivery and match state.
2. `BallRecorder` assigns the next sequence and persists the delivery.
3. An event is published after the database transaction commits.
4. Redis Pub/Sub distributes the event to connected application instances.
5. WebSocket clients receive the update.
6. On reconnect, the client supplies its last sequence; the backend replays later deliveries from PostgreSQL.

Redis is the delivery/fan-out layer, not the event archive. The database is the recovery source.

### Why the sequence number matters

A live match feed has to handle more than a perfect connection. A fan can refresh the page, move between networks, or briefly lose connectivity while a match continues.

The sequence number gives the stream a stable position:

| Moment | Backend/client behaviour |
|---|---|
| First connection | Client connects with its match ID and last processed sequence |
| New delivery | Server sends the next persisted event |
| Temporary disconnect | Client retains the highest sequence it successfully processed |
| Reconnect | Client supplies that sequence using `since` |
| Catch-up | Backend returns later deliveries from PostgreSQL |
| Live again | Client continues with newly published events |

This makes replay deterministic: the client asks for events after a known point instead of guessing what it missed.

### The delivery-to-screen lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant Engine as Scoring Engine
    participant DB as PostgreSQL
    participant Pub as Event Publisher
    participant Redis as Redis Pub/Sub
    participant WS as WebSocket
    participant Fan as Cricket Fan

    Engine->>DB: Persist delivery + score snapshot
    DB-->>Engine: Transaction committed
    Engine->>Pub: Publish committed delivery event
    Pub->>Redis: Broadcast event
    Redis-->>WS: Deliver to connected instance
    WS-->>Fan: Push ball event + sequence

    Note over Fan,DB: If the fan reconnects...
    Fan->>WS: Connect with matchId + since=lastSeq
    WS->>DB: Fetch deliveries after lastSeq
    DB-->>WS: Ordered delivery history
    WS-->>Fan: Replay missed events
```

## Architecture

```text
Clients
  │
  ├── REST ───────────────► Controllers
  │                           │
  └── WebSocket ──────────► WebSocket handler
                              │
                       Application services
                              │
             ┌────────────────┼─────────────────┐
             ▼                ▼                 ▼
        Repositories     Redis Pub/Sub       AI client
             │                │                 │
             ▼                ▼                 ▼
         PostgreSQL       Live clients      LLM providers
```

The codebase separates controllers, application services, persistence, security, simulation, AI integration, and WebSocket delivery.

### Backend responsibilities

| Area | Responsibility |
|---|---|
| Match APIs | Expose match lists, match snapshots, innings summaries, and ball history |
| Scoring & recording | Turn simulated/recorded deliveries into persisted match state |
| Event publishing | Publish delivery updates after the database transaction commits |
| WebSocket layer | Maintain the live match channel and send events to connected clients |
| Redis integration | Fan events out across backend instances |
| Authentication | Issue and validate JWTs; support optional Google OAuth exchange |
| Fan features | Handle chat, predictions, leaderboard, and push subscription flows |
| AI integration | Build contextual commentary, summaries, and match Q&A from match information |
| Simulator | Drive a demo match and expose administrator-only controls |

### Design decisions that protect the live feed

The system separates the **truth of the match** from the **transport of the match**:

- PostgreSQL stores the delivery history and the state needed to reconstruct the match.
- Redis helps distribute events; it is not treated as permanent storage.
- WebSockets make updates feel immediate, while the history endpoint gives clients a recovery path.
- The sequence value lets consumers detect where they are in the delivery stream.
- AI features enrich the experience; they do not calculate the official score.

A few important implementation choices:

- **Persist before publish:** clients are not sent a ball that has not committed to the database.
- **Replay by sequence:** reconnect recovery is based on durable ball history.
- **Stateless authentication:** JWTs carry the user's role and are validated by Spring Security.
- **Protected controls:** simulator operations require the `ADMIN` role.
- **Versioned schema:** Flyway owns schema changes; Hibernate validates mappings.
- **Provider fallback:** LLM requests can move across configured providers when one is unavailable.

## Technology

<div align="center">

[![Java](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)](https://www.oracle.com/java/)
[![Spring](https://img.shields.io/badge/Spring_Boot-4.1.1-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-Pub%2FSub-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io/)
[![Docker](https://img.shields.io/badge/Docker-Containers-2496ED?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com/)
[![Maven](https://img.shields.io/badge/Maven-Build-C71A36?style=flat-square&logo=apachemaven&logoColor=white)](https://maven.apache.org/)

</div>

| Layer | Tools |
|---|---|
| Language & runtime | Java 21 |
| Application | Spring Boot 4.1.1, Spring MVC |
| Data | Spring Data JPA, Hibernate, PostgreSQL |
| Migrations | Flyway |
| Real-time | Spring WebSocket, Redis Pub/Sub |
| Security | Spring Security, JWT, OAuth2 Client |
| AI integration | OpenAI-compatible chat-completions APIs |
| Monitoring | Spring Boot Actuator |
| Testing | JUnit, Spring Boot Test, Testcontainers |
| Packaging | Maven Wrapper, Docker |

---

## Quick start

### Requirements

- Java 21
- Docker with Docker Compose
- Git

The repository includes the Maven Wrapper, so a separate Maven installation is optional.

### 1. Clone

```bash
git clone https://github.com/Shashank07-debug/Krickbuzz.git
cd Krickbuzz/krikbuzz-live-backend
```

### 2. Start PostgreSQL and Redis

```bash
docker compose up -d
```

The development Compose configuration exposes:

| Service | Address | Port | Development database |
|---|---|---:|---|
| PostgreSQL | `localhost` | `15433` | `krikbuzz` |
| Redis | `localhost` | `6379` | — |

Local PostgreSQL defaults: user `krikbuzz`, password `krikbuzzpass`. These are development values only.

### 3. Configure the environment

Create `.env` in `krikbuzz-live-backend/`:

```properties
DB_URL=jdbc:postgresql://localhost:15433/krikbuzz
DB_USER=krikbuzz
DB_PASSWORD=krikbuzzpass

REDIS_HOST=localhost
REDIS_PORT=6379

JWT_SECRET=replace-with-a-long-random-secret
FRONTEND_URL=http://localhost:5173
CORS_ALLOWED_ORIGINS=http://localhost:5173

SIMULATOR_ENABLED=true
```

Keep real credentials and API keys out of Git.

### 4. Run

**Windows**

```powershell
.\mvnw.cmd spring-boot:run
```

**macOS / Linux**

```bash
./mvnw spring-boot:run
```

The API starts on port `8087`. Flyway applies migrations at startup.

### 5. Verify

```bash
curl http://localhost:8087/api/health
```

Expected response:

```json
{"status":"ok"}
```

---

## Configuration

The application reads configuration from `application.yml` and environment variables. Set production values through your hosting provider's secret/configuration manager.

| Variable | Purpose |
|---|---|
| `DB_URL` | PostgreSQL JDBC URL |
| `DB_USER` / `DB_PASSWORD` | Database credentials |
| `REDIS_HOST` / `REDIS_PORT` | Redis connection |
| `JWT_SECRET` | JWT signing secret |
| `FRONTEND_URL` | Frontend URL used in auth flows |
| `CORS_ALLOWED_ORIGINS` | Allowed browser origins |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Optional admin seeding |
| `SIMULATOR_ENABLED` | Enables the simulator |
| `TRUSTED_PROXY_REGEX` | Trusted reverse-proxy address pattern |
| `OAUTH_ENABLED` | Enables optional OAuth |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth credentials |
| `LLM1_KEY`, `LLM1_MODEL`, `LLM1_RPM` | First LLM provider settings |
| `LLM2_KEY`, `LLM2_MODEL`, `LLM2_RPM` | Second LLM provider settings |
| `LLM3_KEY`, `LLM3_MODEL`, `LLM3_RPM` | Third LLM provider settings |
| `VAPID_PUBLIC_KEY` | Browser push public key |
| `VAPID_PRIVATE_KEY` | Browser push private key |
| `VAPID_SUBJECT` | VAPID contact/subject |

### Simulator properties

| Property | Default | Meaning |
|---|---:|---|
| `krikbuzz.simulator.autostart` | `true` | Automatically starts the configured match |
| `krikbuzz.simulator.match-id` | `demo` | Match controlled by the simulator |
| `krikbuzz.simulator.overs-per-innings` | `5` | Overs per innings |
| `krikbuzz.simulator.tick-ms` | `2000` | Delay between simulator ticks |

---

## 🏏 Match-day feature map

<details open>
<summary><strong>Live match centre</strong></summary>

- Match listing and individual match snapshots.
- Innings-aware score state, over position, run rate, batter and bowler context.
- Ball history with a `since` cursor for replay.
- Innings summaries and key highlights.

</details>

<details>
<summary><strong>Fan zone</strong></summary>

- Authenticated fan accounts.
- Match chat with moderation and rate limiting.
- Over-run bucket predictions.
- Leaderboard updates after completed overs.
- Browser push subscriptions for wicket alerts when VAPID is configured.

</details>

<details>
<summary><strong>AI commentary box</strong></summary>

- Contextual match commentary.
- Innings summaries.
- Natural-language match questions.
- Configurable provider/model settings with limits and fallback behaviour.

</details>

<details>
<summary><strong>Administrator's pavilion</strong></summary>

- Start or pause the demo simulator.
- Inject supported match events for testing.
- Keep simulator controls protected behind the administrator role.

</details>

## API reference

**Base URLs**

- Local: `http://localhost:8087`
- Live: `https://krickbuzz-sepp.onrender.com`

For protected routes, send:

```http
Authorization: Bearer <JWT>
```

### Endpoint map

| Feature | Method | Endpoint |
|---|---|---|
| Health | `GET` | `/api/health` |
| Signup | `POST` | `/api/auth/signup` |
| Login | `POST` | `/api/auth/login` |
| OAuth exchange | `POST` | `/api/auth/oauth/exchange` |
| Current user | `GET` | `/api/auth/me` |
| List matches | `GET` | `/api/matches` |
| Match snapshot | `GET` | `/api/matches/{id}` |
| Ball history | `GET` | `/api/matches/{id}/balls?since={sequence}` |
| Innings summary | `GET` | `/api/matches/{id}/summary` |
| Ask about match | `POST` | `/api/matches/{id}/ask` |
| Read chat | `GET` | `/api/matches/{id}/chat` |
| Send chat | `POST` | `/api/matches/{id}/chat` |
| Submit prediction | `POST` | `/api/matches/{id}/predictions` |
| Leaderboard | `GET` | `/api/matches/{id}/leaderboard` |
| Simulation control | `POST` | `/api/matches/{id}/simulate` |
| Push public key | `GET` | `/api/push/key` |
| Register push | `POST` | `/api/push/subscribe` |

`{id}` is the match identifier. The `since` query parameter is an optional 64-bit sequence number and defaults to `0`.

### Authentication examples

**Sign up**

```http
POST /api/auth/signup
Content-Type: application/json
```

```json
{
  "email": "fan@example.com",
  "password": "choose-a-strong-password",
  "name": "Cricket Fan"
}
```

**Log in**

```http
POST /api/auth/login
Content-Type: application/json
```

```json
{
  "email": "fan@example.com",
  "password": "your-password"
}
```

**Successful authentication response**

```json
{
  "token": "<JWT>",
  "user": {
    "id": 42,
    "email": "fan@example.com",
    "name": "Cricket Fan",
    "role": "FAN"
  }
}
```

Roles are `FAN` and `ADMIN`.

### Match snapshot

```http
GET /api/matches/demo
```

The `MatchView` response includes match ID, teams, status, innings, over, latest sequence, score, batters, bowler, and the next predictable over.

### Ball history and recovery

```http
GET /api/matches/demo/balls?since=18
```

Returns deliveries after the supplied sequence. Ball records include delivery position, legal-ball status, batter runs, extras, wicket details, participants, commentary, and score snapshot.

### Match Q&A

```http
POST /api/matches/demo/ask
Content-Type: application/json
```

```json
{
  "question": "Who is the top scorer?"
}
```

Questions are answered from supported, recorded match context.

### Predictions

```http
POST /api/matches/demo/predictions
Authorization: Bearer <JWT>
Content-Type: application/json
```

```json
{
  "innings": 1,
  "over": 2,
  "bucket": "6-10"
}
```

The current implementation uses the buckets `0-5`, `6-10`, and `11+`. Successful creation returns `201 Created`.

### Simulation controls

Simulation is restricted to administrators.

```json
{"type":"PAUSE"}
```

```json
{"type":"START"}
```

```json
{"type":"INJECT_EVENT","event":"WICKET"}
```

Supported injected events: `WICKET`, `FOUR`, `SIX`, `WIDE`, `NO_BALL`, and `DOT`.

> **Contract note:** The supplied OpenAPI snapshot reuses a prediction-shaped `Request` schema for chat and does not clearly define the chat message payload. Check the current chat DTO/controller before relying on a request-body example. Some OpenAPI responses are also generic objects whose exact property names are not specified.

---

### API match-day route map

```text
/api/health                         ── Ground status
/api/auth/*                         ── Fan entry & identity
/api/matches                        ── Fixtures
/api/matches/{id}                   ── Live scoreboard snapshot
/api/matches/{id}/balls             ── Ball-by-ball archive & replay
/api/matches/{id}/summary           ── Innings scorecard
/api/matches/{id}/ask               ── Ask the analyst
/api/matches/{id}/chat              ── Fan conversation
/api/matches/{id}/predictions       ── Over-run predictions
/api/matches/{id}/leaderboard       ── Fan standings
/api/matches/{id}/simulate          ── Admin match controls
/api/push/*                         ── Match alerts
```

## Live WebSocket feed

**Local:** `ws://localhost:8087/ws`  
**Live:** `wss://krickbuzz-sepp.onrender.com/ws`

Connect with a match ID and the last sequence already processed:

```text
wss://krickbuzz-sepp.onrender.com/ws?matchId=demo&since=0
```

A simplified ball event:

```json
{
  "type": "ball",
  "seq": 42,
  "innings": 1,
  "over": 2,
  "ballInOver": 3,
  "legal": true,
  "runsBat": 4,
  "extras": 0,
  "wicket": false,
  "batter": "Batter Name",
  "nonStriker": "Partner Name",
  "bowler": "Bowler Name",
  "commentary": "A boundary through the gap.",
  "score": {
    "runs": 28,
    "wickets": 1,
    "overs": "2.3",
    "runRate": 11.2
  }
}
```

Other event types include:

| Event | Purpose |
|---|---|
| `heartbeat` | Latest known sequence and server timestamp |
| `summary` | Innings summary and highlights |
| `over_scored` | Completed-over prediction scoring |
| `leaderboard` | Updated leaderboard |
| `chat` | Accepted chat message |

**Client recovery pattern**

1. Store the highest `seq` received for the match.
2. Reconnect with `matchId` and `since=<last-seq>`.
3. Process replayed deliveries.
4. Continue consuming new events.

---

## Security model

| Control | Implementation |
|---|---|
| Authentication | Stateless JWT |
| Password storage | BCrypt, strength 12 |
| Token lifetime | 24 hours |
| Authorization | `FAN` and `ADMIN` roles |
| Simulator controls | `ADMIN` only |
| Browser access | Configurable CORS |
| Request protection | Rate limits on login and Ask |
| Chat protection | Per-user message rate limit and moderation |

Never commit JWT secrets, OAuth credentials, LLM API keys, VAPID private keys, production database passwords, or real user tokens.

## Data model

Flyway migrations live in `src/main/resources/db/migration/`.

| Migration | Creates / updates |
|---|---|
| `V1__users_matches_players.sql` | Users, matches, player roster |
| `V2__balls_predictions.sql` | Ball records and predictions |
| `V3__chat_sim_commands_oauth.sql` | Chat, simulator commands, OAuth exchange data |
| `V4__seed_demo_match_and_roster.sql` | Demo match and roster seed data |

Core entities include `User`, `Match`, `Player`, `Ball`, `ScoreSnapshot`, `Prediction`, `ChatMessage`, `SimCommand`, and `OAuthLoginCode`.

**PostgreSQL** stores durable application state. **Redis** supports event fan-out, viewer presence, and push-subscription storage.

## Run with Docker

Start local infrastructure:

```bash
docker compose up -d
```

The production Compose file also defines the backend container:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Optional Cloudflare Tunnel profile:

```bash
docker compose -f docker-compose.prod.yml --profile tunnel up -d --build
```

The Dockerfile uses a multi-stage Java 21 build and runs the final image as a non-root user. Provide production secrets through the environment; do not reuse local Compose credentials.

## Deployment

The deployed service is hosted at [https://krickbuzz-sepp.onrender.com](https://krickbuzz-sepp.onrender.com).

| Purpose | URL |
|---|---|
| API | `https://krickbuzz-sepp.onrender.com` |
| Health | [`/api/health`](https://krickbuzz-sepp.onrender.com/api/health) |
| Actuator | [`/actuator/health`](https://krickbuzz-sepp.onrender.com/actuator/health) |
| WebSocket | `wss://krickbuzz-sepp.onrender.com/ws` |

For a new deployment, configure PostgreSQL, Redis, JWT secret, frontend CORS origin, frontend redirect URL, and the service port (`8087`). Add OAuth, LLM, and VAPID settings only when those features are enabled.

## 🚦 Match-day operational checklist

Before exposing a match environment, verify the pieces that keep the feed reliable:

- [ ] PostgreSQL is reachable and Flyway migrations have completed.
- [ ] Redis is reachable from every backend instance.
- [ ] `JWT_SECRET` is a strong, private value.
- [ ] The frontend origin is included in the CORS configuration.
- [ ] WebSocket connections reach `/ws` through the hosting proxy.
- [ ] Clients reconnect with their last processed sequence.
- [ ] Optional OAuth, LLM, and VAPID settings are configured only when those features are enabled.
- [ ] Simulator controls are available only to administrators.

## Tests

Run the test suite:

**Windows**

```powershell
.\mvnw.cmd test
```

**macOS / Linux**

```bash
./mvnw test
```

Test coverage includes scoring and prediction logic, delivery/over calculations, simulator behaviour, API contract behaviour, WebSocket load-test support, and PostgreSQL integration through Testcontainers.

A Postman collection is included as `krikbuzz.postman_collection.json`. Set its `baseUrl` to `http://localhost:8087` for local testing or the live API URL for deployed testing. Remove embedded credentials and use local environment variables before sharing the collection.

## Project layout

```text
krikbuzz-live-backend/
├── src/
│   ├── main/
│   │   ├── java/com/krikbuzz/krikbuzz_live_backend/
│   │   │   ├── ai/             # LLM client and AI features
│   │   │   ├── config/         # App, Redis, CORS and rate limits
│   │   │   ├── controller/     # REST controllers
│   │   │   ├── dto/            # Request and response models
│   │   │   ├── entity/         # JPA entities
│   │   │   ├── enums/          # Domain enums
│   │   │   ├── error/          # Exception handling
│   │   │   ├── repository/     # Spring Data repositories
│   │   │   ├── security/       # JWT, OAuth and authorization
│   │   │   ├── service/        # Business logic
│   │   │   ├── simulator/      # Match simulation
│   │   │   └── websocket/      # WebSocket events and handlers
│   │   └── resources/
│   │       ├── application.yml
│   │       └── db/migration/  # Flyway migrations
│   └── test/                  # Unit and integration tests
├── Dockerfile
├── docker-compose.yml
├── docker-compose.prod.yml
├── mvnw
├── mvnw.cmd
└── pom.xml
```

## Troubleshooting

| Issue | Check |
|---|---|
| PostgreSQL connection fails | Database status and `DB_URL`, `DB_USER`, `DB_PASSWORD` |
| Redis connection fails | Redis status, `REDIS_HOST`, and `REDIS_PORT` |
| Flyway migration fails | Database connectivity and migration history |
| Hibernate schema validation fails | Ensure Flyway schema matches entity mappings |
| `401 Unauthorized` | JWT presence, validity, expiry, and Bearer format |
| `403 Forbidden` | Confirm the account has the required role |
| CORS error | Add the exact frontend origin to `CORS_ALLOWED_ORIGINS` |
| WebSocket does not connect | Check URL, `matchId`, and `since` |
| AI output is unavailable | Check provider keys, model names, limits, and provider status |
| Push is not delivered | Check VAPID configuration and browser subscription |
| Demo match does not advance | Check simulator settings, match ID, and simulator guard |

## Contributing

1. Fork the repository.
2. Create a focused branch.
3. Keep business logic in the appropriate service.
4. Add or update tests for behaviour changes.
5. Run `./mvnw test` (or `.\mvnw.cmd test` on Windows).
6. Open a pull request with the change, motivation, and verification steps.

For API changes, update the API documentation and Postman collection alongside the implementation.

## License

The project license is available in the **repository root**: [`LICENSE`](../LICENSE).

---

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:00C2A8,50:123B5D,100:07111F&height=120&section=footer&animation=fadeIn" width="100%" alt="Decorative footer" />

**From the first ball to the final over — every moment stays in play. 🏏**

[Live API](https://krickbuzz-sepp.onrender.com) · [Repository](https://github.com/Shashank07-debug/Krickbuzz)

</div>
