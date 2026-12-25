<div align="center">

# 🏏 KrikBuzz — Backend

### The match engine behind a live, interactive cricket experience.

A Spring Boot backend for ball-by-ball match updates, live fan interaction, predictions, AI-assisted match insights, and push notifications.

<br/>

[![Live API](https://img.shields.io/badge/API-Live-16a34a?style=for-the-badge&logo=render&logoColor=white)](https://krickbuzz-sepp.onrender.com)
[![Java](https://img.shields.io/badge/Java-21-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)](https://www.oracle.com/java/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-4.1.1-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)

<br/>

**[Live API](https://krickbuzz-sepp.onrender.com) · [Health Check](https://krickbuzz-sepp.onrender.com/api/health) · [Repository](https://github.com/Shashank07-debug/Krickbuzz/tree/main/krikbuzz-live-backend)**

</div>

---

## Table of Contents

- [What is KrikBuzz?](#-what-is-krikbuzz)
- [What the backend handles](#-what-the-backend-handles)
- [How a live update travels](#-how-a-live-update-travels)
- [Technology stack](#-technology-stack)
- [Architecture](#-architecture)
- [Getting started](#-getting-started)
- [Configuration](#-configuration)
- [API reference](#-api-reference)
- [Live WebSocket feed](#-live-websocket-feed)
- [Authentication and authorization](#-authentication-and-authorization)
- [AI features](#-ai-features)
- [Database and data model](#-database-and-data-model)
- [Running with Docker](#-running-with-docker)
- [Deployment](#-deployment)
- [Testing](#-testing)
- [Project structure](#-project-structure)
- [Troubleshooting](#-troubleshooting)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🏏 What is KrikBuzz?

KrikBuzz is a live cricket experience built around a continuously updating match feed. This repository contains its **backend service**: the part responsible for maintaining match state, recording every delivery, calculating scores, coordinating real-time updates, and powering fan-facing features.

The backend is designed around one important rule: **a live update should not be lost just because a client reconnects or a server instance changes.**

Every recorded delivery receives a monotonically increasing sequence number. Clients can request missed deliveries using that sequence, while the WebSocket layer uses the database as the source for replay and recovery.

The service is currently deployed at:

- **Base URL:** `https://krickbuzz-sepp.onrender.com`
- **Health endpoint:** `GET /api/health`
- **WebSocket endpoint:** `/ws`

> The health endpoint was checked while preparing this README and returned HTTP `200` with `{"status":"ok"}`. This confirms the health route was responding at that time; it is not a guarantee of uninterrupted availability.

## ✨ What the backend handles

| Capability | What it does |
|---|---|
| Match centre | Lists matches and exposes the current innings, score, batting pair, bowler, and match status. |
| Ball-by-ball history | Stores deliveries with sequence numbers, extras, wickets, players, commentary, and score snapshots. |
| Live match feed | Streams committed ball events to connected clients over WebSockets. |
| Reconnection recovery | Replays missed deliveries from a client's last received sequence number. |
| Match simulation | Generates deliveries and supports administrator-controlled start, pause, and event injection. |
| Fan accounts | Supports email/password signup and login, JWT authentication, and an optional Google OAuth flow. |
| Fan chat | Stores match chat, applies rate limits and moderation, and broadcasts accepted messages. |
| Predictions | Accepts over-run bucket predictions, scores completed overs, and maintains a leaderboard. |
| Ask the match | Answers supported questions using the current innings' recorded ball data. |
| AI commentary and summaries | Uses configurable LLM providers for commentary, chat moderation, question classification, and innings summaries. |
| Push notifications | Stores supported browser push endpoints and sends a notification when a wicket is recorded, when VAPID is configured. |

---

## 🔄 How a live update travels

The live feed is not just a timer pushing a changing score. A delivery is first recorded as application data; only then is it published to connected clients.

```mermaid
flowchart TD
    A["Simulator / Match event"] --> B["Scoring engine"]
    B --> C["BallRecorder"]
    C --> D[("PostgreSQL")]
    C --> E["BallSaved event after commit"]
    E --> F["BallSocketHandler"]
    F --> G[("Redis Pub/Sub")]
    G --> H["Connected WebSocket clients"]
    H --> I["Live score, timeline and match UI"]
    J["Client reconnects with last sequence"] --> F
    F --> D
    D --> K["Replay missing deliveries"]
    K --> H
```

### The sequence-based recovery model

1. The simulator creates a valid delivery and the scoring engine calculates the next state.
2. `BallRecorder` locks and updates the match record, assigns the next sequence number, and persists the delivery in PostgreSQL.
3. A `BallSaved` event is published from the transaction.
4. The WebSocket handler publishes the event through Redis Pub/Sub so connected application instances can fan it out.
5. Each client tracks the last sequence number it received.
6. If a sequence gap is detected, the handler reads the missing deliveries from PostgreSQL and catches the client up.
7. A periodic heartbeat checks the latest sequence and repairs missed events when necessary.

**Why this matters:** Redis helps distribute events between instances, while PostgreSQL remains the durable record used to recover the feed. Redis Pub/Sub itself is not treated as permanent message storage.

---

## 🧰 Technology stack

| Area | Technology | Responsibility |
|---|---|---|
| Language | Java 21 | Backend implementation |
| Application framework | Spring Boot 4.1.1 | Dependency injection, application lifecycle and web layer |
| HTTP API | Spring MVC | REST endpoints |
| Persistence | Spring Data JPA / Hibernate | Entity mapping and database access |
| Database | PostgreSQL | Durable match, delivery, user, chat and prediction data |
| Schema management | Flyway | Versioned database migrations |
| Real-time communication | Spring WebSocket | Live match and chat events |
| Cross-instance messaging | Redis Pub/Sub | Event fan-out between backend instances |
| Authentication | Spring Security + JWT | Stateless authentication and role-based access |
| Social login | Spring Security OAuth2 Client | Optional Google sign-in flow |
| AI integration | OpenAI-compatible chat-completions APIs | Configurable LLM providers |
| Validation | Jakarta Bean Validation | Request validation |
| Health and monitoring | Spring Boot Actuator | Health probes |
| Containerization | Docker | Reproducible build and runtime |
| Testing | JUnit, Spring Boot Test, Testcontainers | Unit, integration and contract testing |

---

## 🏗️ Architecture

The codebase is organised by responsibility rather than putting all application logic inside controllers.

```text
HTTP / WebSocket clients
          │
          ▼
┌───────────────────────────────┐
│        Controllers            │
│ Auth · Match · Chat · Ask     │
│ Prediction · Push · Simulate  │
└───────────────┬───────────────┘
                │
                ▼
┌───────────────────────────────┐
│        Application logic      │
│ Auth · Scoring · Simulation   │
│ Prediction · Match position  │
│ AI client · Ball recording    │
└───────────────┬───────────────┘
                │
       ┌────────┴─────────┐
       ▼                  ▼
┌──────────────┐   ┌──────────────┐
│ Repositories │   │ WebSocket    │
│ Spring Data  │   │ event fanout │
└──────┬───────┘   └──────┬───────┘
       │                  │
       ▼                  ▼
┌──────────────┐   ┌──────────────┐
│ PostgreSQL   │   │ Redis        │
│ durable data │   │ Pub/Sub      │
└──────────────┘   └──────────────┘
```

### Important design choices

- **Database-backed event recovery:** sequence numbers and persisted deliveries make reconnect recovery possible.
- **Transaction-aware broadcasting:** ball events are delivered after the database transaction commits, avoiding publication of an uncommitted delivery.
- **Stateless API authentication:** JWTs carry the user's role and are checked by Spring Security.
- **Role-protected simulation controls:** match simulation commands require the `ADMIN` role.
- **Virtual threads for selected background work:** Java 21 virtual-thread executors are used by parts of the WebSocket, summary, and push workflows.
- **LLM provider fallback:** the LLM client can try configured providers in order, subject to provider keys, request limits, timeouts, and temporary backoff.
- **Database migrations:** Flyway owns schema evolution; Hibernate validates the schema rather than creating it automatically.

---

## 🚀 Getting started

### Prerequisites

Install:

- Java 21
- Docker and Docker Compose
- Git
- Maven (optional — the repository includes the Maven Wrapper)

PostgreSQL and Redis are required for the full local application.

### 1. Clone the repository

```bash
git clone https://github.com/Shashank07-debug/Krickbuzz.git
cd Krickbuzz/krikbuzz-live-backend
```

### 2. Start PostgreSQL and Redis

The development Compose file starts the required infrastructure:

```bash
docker compose up -d
```

Default local service configuration:

| Service | Host | Port | Database / credentials |
|---|---|---:|---|
| PostgreSQL | `localhost` | `15433` | Database: `krikbuzz`, user: `krikbuzz`, password: `krikbuzzpass` |
| Redis | `localhost` | `6379` | No password configured by the development Compose file |

These values are for local development only. Do not reuse development credentials in a public deployment.

### 3. Configure environment variables

Create a `.env` file in `krikbuzz-live-backend/`. At minimum, provide a database password and a strong JWT secret.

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

Optional integrations are documented in the [Configuration](#-configuration) section. Keep real credentials out of Git.

### 4. Run the backend

On macOS / Linux:

```bash
./mvnw spring-boot:run
```

On Windows:

```powershell
.\mvnw.cmd spring-boot:run
```

The application is configured to listen on port `8087`.

Flyway applies the SQL migrations during application startup. Hibernate is configured with `ddl-auto: validate`, so the database schema must match the entity mappings.

### 5. Verify that it is running

```bash
curl http://localhost:8087/api/health
```

Expected response:

```json
{
  "status": "ok"
}
```

The seeded demo match is identified as `demo` in the application configuration and migrations.

---

## ⚙️ Configuration

Configuration is read from `application.yml` and environment variables. The `.env` file is imported locally when present; production deployments should set environment variables through their hosting provider's secret/configuration settings.

### Core application settings

| Variable | Required | Default / example | Purpose |
|---|---:|---|---|
| `DB_URL` | Yes for a custom DB | `jdbc:postgresql://localhost:15433/krikbuzz` | JDBC connection URL |
| `DB_USER` | Yes for a custom DB | `krikbuzz` | Database username |
| `DB_PASSWORD` | Yes | — | Database password |
| `REDIS_HOST` | No | `localhost` | Redis hostname |
| `REDIS_PORT` | No | `6379` | Redis port |
| `JWT_SECRET` | Yes | — | Secret used to sign application JWTs |
| `FRONTEND_URL` | No | `http://localhost:5173` | Frontend URL used by authentication flows |
| `CORS_ALLOWED_ORIGINS` | No | `http://localhost:5173` | Allowed browser origins |
| `ADMIN_EMAIL` | Optional | — | Email for configured admin seeding |
| `ADMIN_PASSWORD` | Optional | — | Password for configured admin seeding |
| `SIMULATOR_ENABLED` | No | `true` | Enables the match simulator |
| `TRUSTED_PROXY_REGEX` | No | Private-network defaults | Trusted reverse-proxy address pattern |

### Simulator settings

These are application properties under `krikbuzz.simulator`:

| Property / variable | Default | Purpose |
|---|---:|---|
| `SIMULATOR_ENABLED` | `true` | Enables the scheduled simulator service |
| `krikbuzz.simulator.autostart` | `true` | Starts the configured match automatically when the simulator becomes active |
| `krikbuzz.simulator.match-id` | `demo` | Match controlled by the simulator |
| `krikbuzz.simulator.overs-per-innings` | `5` | Overs in each simulated innings |
| `krikbuzz.simulator.tick-ms` | `2000` | Delay between simulator ticks |

The simulator uses a database-backed command queue for start, pause, and injected events. A simulator guard coordinates which instance is active.

### Optional Google OAuth

| Variable | Purpose |
|---|---|
| `OAUTH_ENABLED` | Enables the configured OAuth flow |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |

The frontend exchanges the one-time OAuth code through `POST /api/auth/oauth/exchange`.

### Optional LLM providers

The backend uses an OpenAI-compatible chat-completions interface. Providers are configured in `application.yml`; each provider has a URL, API key, model name, and optional requests-per-minute limit.

| Variable | Purpose |
|---|---|
| `LLM1_KEY`, `LLM1_MODEL`, `LLM1_RPM` | First provider credentials, model and request limit |
| `LLM2_KEY`, `LLM2_MODEL`, `LLM2_RPM` | Second provider credentials, model and request limit |
| `LLM3_KEY`, `LLM3_MODEL`, `LLM3_RPM` | Third provider credentials, model and request limit |

The configured provider URLs are Groq, Google's OpenAI-compatible Gemini endpoint, and OpenLLM. Leave a provider unconfigured if it should not be used. Do not commit API keys.

### Optional browser push notifications

| Variable | Purpose |
|---|---|
| `VAPID_PUBLIC_KEY` | Public VAPID key exposed to the browser |
| `VAPID_PRIVATE_KEY` | Private key used to sign push authorization |
| `VAPID_SUBJECT` | Contact URI or subject used in VAPID claims |

Push delivery is activated when the public and private keys are configured. The private key must remain secret.

---

## 🔌 API reference

The API contract below is based on the project's supplied **OpenAPI 3.1.0** document. It documents the routes, methods, request schemas, response models, enums, and validation constraints exposed by that contract. Runtime authorization and optional integrations are described separately where the OpenAPI document does not express them.

### Environments

| Environment | Base URL |
|---|---|
| Local | `http://localhost:8087` |
| Deployed | `https://krickbuzz-sepp.onrender.com` |

For authenticated operations, send the application JWT in the standard header:

```http
Authorization: Bearer <JWT>
```

### Endpoint map

| Area | Method | Endpoint | Contract response |
|---|---|---|---|
| Health | `GET` | `/api/health` | `HealthResponse` |
| Authentication | `POST` | `/api/auth/signup` | `AuthResponse` |
| Authentication | `POST` | `/api/auth/login` | `AuthResponse` |
| Authentication | `POST` | `/api/auth/oauth/exchange` | `AuthResponse` |
| Authentication | `GET` | `/api/auth/me` | `UserDto` |
| Matches | `GET` | `/api/matches` | Array of `MatchView` |
| Matches | `GET` | `/api/matches/{id}` | `MatchView` |
| Ball history | `GET` | `/api/matches/{id}/balls?since={sequence}` | Array of `BallView` |
| Innings summary | `GET` | `/api/matches/{id}/summary` | `Summary` |
| Match Q&A | `POST` | `/api/matches/{id}/ask` | Object containing string properties |
| Match chat | `GET` | `/api/matches/{id}/chat` | Array of `View` |
| Match chat | `POST` | `/api/matches/{id}/chat` | Object (response shape not specified) |
| Predictions | `POST` | `/api/matches/{id}/predictions` | `201 Created`; object containing string properties |
| Leaderboard | `GET` | `/api/matches/{id}/leaderboard` | Object (value schema not specified) |
| Simulation | `POST` | `/api/matches/{id}/simulate` | Object containing string properties |
| Push notifications | `GET` | `/api/push/key` | Object containing string properties |
| Push notifications | `POST` | `/api/push/subscribe` | Object containing string properties |

`{id}` is the match identifier. The `since` query parameter is an optional 64-bit integer and defaults to `0` in the OpenAPI contract.

### Health

```http
GET /api/health
```

Response model:

```json
{
  "status": "ok"
}
```

The response model defines a string `status` property. The value above is an illustrative healthy response.

### Authentication

#### Create an account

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

Contract constraints:

| Field | Type | Constraints |
|---|---|---|
| `email` | string | Email format; maximum 254 characters |
| `password` | string | 8–72 characters |
| `name` | string | Maximum 80 characters |

All three fields are required by the OpenAPI schema.

#### Log in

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

Both `email` and `password` are required. The email has a maximum length of 254 characters; the password has a maximum length of 72 characters.

#### Exchange an OAuth code

```http
POST /api/auth/oauth/exchange
Content-Type: application/json
```

```json
{
  "code": "one-time-oauth-code"
}
```

The `code` field is required and has a maximum length of 100 characters.

#### Read the current user

```http
GET /api/auth/me
Authorization: Bearer <JWT>
```

The response follows `UserDto`:

```json
{
  "id": 42,
  "email": "fan@example.com",
  "name": "Cricket Fan",
  "role": "FAN"
}
```

`role` is one of `FAN` or `ADMIN`.

#### Authentication response

Signup, login, and OAuth exchange return an `AuthResponse`:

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

Use the returned token as a Bearer token when calling protected endpoints.

### Matches and score

#### List matches

```http
GET /api/matches
```

Returns an array of `MatchView` objects.

#### Get a match snapshot

```http
GET /api/matches/{id}
```

The `MatchView` model contains:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Match identifier |
| `teamA`, `teamB` | string | Competing teams |
| `status` | string | `LIVE` or `PAUSED` |
| `innings`, `over` | integer | Current innings and over |
| `lastSeq` | int64 | Latest recorded delivery sequence |
| `score` | `Score` | Current score snapshot |
| `batters` | `Batters` | Striker and non-striker |
| `bowler` | string | Current bowler |
| `nextPredictableOver` | `OverRef` | Next prediction target, with innings and over |

The `Score` object contains `runs`, `wickets`, `overs` (string), and `runRate` (number). `Batters` contains `striker` and `nonStriker`.

Example response shape:

```json
{
  "id": "demo",
  "teamA": "Team A",
  "teamB": "Team B",
  "status": "LIVE",
  "innings": 1,
  "over": 3,
  "lastSeq": 18,
  "score": {
    "runs": 27,
    "wickets": 1,
    "overs": "3.0",
    "runRate": 9.0
  },
  "batters": {
    "striker": "Batter One",
    "nonStriker": "Batter Two"
  },
  "bowler": "Bowler One",
  "nextPredictableOver": {
    "innings": 1,
    "over": 4
  }
}
```

Values above are illustrative and are not live match data.

#### Fetch ball history

```http
GET /api/matches/{id}/balls?since=0
```

`since` is optional, uses an `int64`, and defaults to `0`. The response is an array of `BallView` objects. The model describes:

- Delivery identity and position: `type`, `seq`, `innings`, `over`, `ballInOver`.
- Delivery accounting: `legal`, `runsBat`, `extras`, and `extraType`.
- Wicket information: `wicket`, `wicketType`, and `dismissed`.
- Participants: `batter`, `nonStriker`, and `bowler`.
- Presentation: `commentary` and a `score` snapshot.

`extraType` can be `WIDE`, `NO_BALL`, `BYE`, or `LEG_BYE`. `wicketType` can be `BOWLED`, `CAUGHT`, `LBW`, `RUN_OUT`, or `STUMPED`.

```bash
curl "http://localhost:8087/api/matches/demo/balls?since=0"
```

Pass the last sequence already processed by the client as `since` when requesting later deliveries.

### Innings summary and match Q&A

#### Get an innings summary

```http
GET /api/matches/{id}/summary
```

The response follows `Summary`:

```json
{
  "type": "INNINGS_SUMMARY",
  "innings": 1,
  "summary": "A concise overview of the innings.",
  "highlights": [
    "A strong powerplay",
    "A key middle-over wicket"
  ]
}
```

The schema defines `type`, `innings`, `summary`, and a string array named `highlights`.

#### Ask a question about the match

```http
POST /api/matches/{id}/ask
Content-Type: application/json
```

```json
{
  "question": "Who is the top scorer?"
}
```

The request uses the `Question` schema, which contains a string `question` property. The response is an object with string-valued properties; the OpenAPI document does not define their names.

### Match chat

#### Read chat history

```http
GET /api/matches/{id}/chat
```

The response is an array of `View` objects. Each view has:

| Field | Type |
|---|---|
| `type` | string |
| `id` | int64 |
| `name` | string |
| `text` | string |
| `createdAt` | date-time string |

#### Send a chat message — contract needs clarification

```http
POST /api/matches/{id}/chat
```

**Important OpenAPI discrepancy:** the supplied specification points this operation to a schema named `Request`, whose declared properties are `innings`, `over`, and `bucket`—the same shape used by the prediction operation. It does not declare a chat-message field such as `text`. The backend's chat request model should be checked and the OpenAPI document regenerated with a distinct schema (for example, `ChatRequest`) before publishing a definitive request example. The response is currently described only as a generic object.

The implementation notes elsewhere in this README describe chat limits and moderation observed in the backend; those runtime behaviours do not resolve this schema mismatch.

### Predictions and leaderboard

#### Submit a prediction

```http
POST /api/matches/{id}/predictions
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

The request schema defines these properties:

| Field | Type | Meaning |
|---|---|---|
| `innings` | integer (int32) | Target innings |
| `over` | integer (int32) | Target over |
| `bucket` | string | Predicted run range |

The documented success response is **`201 Created`**. The schema does not enumerate allowed bucket values; the implementation currently uses `0-5`, `6-10`, and `11+`.

#### Read the leaderboard

```http
GET /api/matches/{id}/leaderboard
```

Returns an object. The OpenAPI document leaves its value schema unspecified, so this reference does not assume a leaderboard entry structure.

### Simulation controls

```http
POST /api/matches/{id}/simulate
Authorization: Bearer <ADMIN_JWT>
Content-Type: application/json
```

Pause a match:

```json
{
  "type": "PAUSE"
}
```

Start a match:

```json
{
  "type": "START"
}
```

Inject a match event:

```json
{
  "type": "INJECT_EVENT",
  "event": "WICKET"
}
```

The `Command` schema defines:

- `type`: `START`, `PAUSE`, or `INJECT_EVENT`.
- `event`: `WICKET`, `FOUR`, `SIX`, `WIDE`, `NO_BALL`, or `DOT`.

`event` is relevant when `type` is `INJECT_EVENT`. The documented success response is `200 OK`; its body is a string-valued object. Simulation access is restricted to administrators by the backend's authorization rules.

### Browser push notifications

#### Get the VAPID public key

```http
GET /api/push/key
```

Returns an object with string-valued properties. The OpenAPI schema does not specify the property name.

#### Register a push subscription

```http
POST /api/push/subscribe
Content-Type: application/json
```

```json
{
  "endpoint": "https://push-service.example/subscription-endpoint"
}
```

The `Subscription` schema declares a string `endpoint` property. The success response is `200 OK` and is described as an object with string-valued properties. The OpenAPI document does not list additional subscription fields.

### Response and schema notes

- The OpenAPI document reports `200 OK` for health, authentication, match reads, summary, chat, ask, simulation, and push operations; prediction creation reports `201 Created`.
- Several responses are represented as generic objects with string-valued properties. Their exact property names are not part of the supplied contract.
- The specification does not define a reusable security scheme or per-operation security declarations. Authentication requirements above reflect the backend's observed security configuration, not OpenAPI security metadata.
- The `Request` schema is reused by both predictions and chat. Its fields match prediction input, not a typical chat message. Regenerate/fix the OpenAPI schema to remove this ambiguity.
- Optional integrations (OAuth, LLM providers, and push delivery) still depend on deployment configuration.

> Treat the OpenAPI document as the contract snapshot supplied for this README. If controller DTOs change, regenerate the specification and update this section alongside the code.

---

## 📡 Live WebSocket feed

The backend exposes a WebSocket endpoint at:

```text
ws://localhost:8087/ws
```

For the deployed service, use:

```text
wss://krickbuzz-sepp.onrender.com/ws
```

### Connect to a match

The connection requires a match ID. The optional `since` parameter tells the server the last ball sequence already received by the client.

```text
wss://krickbuzz-sepp.onrender.com/ws?matchId=demo&since=0
```

### Ball event

A ball event is sent as JSON. Its fields represent the delivery, sequence, batter/bowler information, extras, wicket information, commentary, and score snapshot.

A simplified example of the event shape:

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

The values above are illustrative; the actual event is generated from the persisted delivery.

### Other event types

Depending on the match activity, clients may also receive:

- `heartbeat` — latest known sequence and server timestamp.
- `summary` — generated innings summary and highlights.
- `over_scored` — completed-over prediction scoring information.
- `leaderboard` — updated leaderboard rows.
- `chat` — an accepted chat message.

### Reconnection strategy

1. Keep the highest `seq` received for the match.
2. Reconnect with `matchId` and `since` set to that sequence.
3. The server replays later deliveries from PostgreSQL.
4. Continue processing new events and heartbeat messages.

This makes the client resilient to temporary network interruptions without relying on Redis Pub/Sub as a message archive.

---

## 🔐 Authentication and authorization

The API uses stateless JWT authentication through Spring Security.

### Roles

| Role | Typical access |
|---|---|
| `FAN` | Authenticated fan actions such as chat and predictions |
| `ADMIN` | Fan permissions plus protected simulator controls and admin routes |

The JWT role claim is mapped to Spring Security authorities using the `ROLE_` prefix.

### Security details

- Passwords are encoded with BCrypt; the configured strength is 12.
- JWTs are configured with a 24-hour time-to-live.
- The API uses stateless sessions.
- Protected requests use the `Authorization: Bearer` header.
- CORS origins are configurable.
- Login and Ask endpoints have request rate limits.
- Chat has an additional per-user message rate limit.
- Simulator controls require the `ADMIN` role.
- OAuth is optional and controlled through configuration.

Do not put JWT secrets, OAuth secrets, LLM keys, VAPID private keys, or production database credentials in source control.

---

## 🤖 AI features

AI is used as a supporting capability, not as the source of truth for the score.

### Configurable provider client

`LlmClient` calls OpenAI-compatible `/chat/completions` endpoints. It can try multiple configured providers, skips providers without credentials/model configuration, applies timeouts, tracks request limits, and temporarily backs off after provider failures.

The client distinguishes between higher-priority requests and lower-priority background work.

### Where AI is used

| Feature | AI's role |
|---|---|
| Chat moderation | Helps classify potentially abusive or unsafe chat messages |
| Ask the match | Helps classify supported natural-language cricket questions when deterministic intent matching is insufficient |
| Commentary | Generates contextual commentary from match events |
| Innings summary | Turns calculated innings highlights into a short natural-language summary |

### Grounding and fallback

- Scores, runs, wickets, and innings statistics are calculated from stored ball data.
- The Ask feature rejects unsupported or future-looking questions rather than treating an LLM response as match truth.
- The innings summary is built from computed highlights.
- If an LLM provider is unavailable, the client can fall back to another configured provider or return no generated answer; relevant calling code has deterministic fallback behaviour.

---

## 🗄️ Database and data model

PostgreSQL stores the durable application state. Flyway migrations are located in:

```text
src/main/resources/db/migration/
```

| Migration | Responsibility |
|---|---|
| `V1__users_matches_players.sql` | Users, matches, and player roster |
| `V2__balls_predictions.sql` | Ball records and prediction data |
| `V3__chat_sim_commands_oauth.sql` | Chat, simulator commands, and OAuth exchange data |
| `V4__seed_demo_match_and_roster.sql` | Demo match and roster seed data |

### Main domain entities

| Entity | Purpose |
|---|---|
| `User` | Fan/admin account and role |
| `Match` | Match identity, teams, status, current position, and last sequence |
| `Player` | Team roster and player role |
| `Ball` | Immutable delivery history and score snapshot |
| `ScoreSnapshot` | Score state after a delivery |
| `Prediction` | User's run-bucket prediction and scoring state |
| `ChatMessage` | Match chat message and moderation verdict |
| `SimCommand` | Queued simulator command |
| `OAuthLoginCode` | One-time OAuth exchange code |

### Why both PostgreSQL and Redis?

- **PostgreSQL** is the durable source for match history, accounts, chat, and predictions.
- **Redis** supports cross-instance WebSocket event fan-out, viewer presence, and push-subscription storage.

A Redis outage does not turn Redis Pub/Sub into a durable queue. The WebSocket handler has a local-delivery fallback, and database-backed sequence recovery remains the mechanism for catching up on missed balls.

---

## 🐳 Running with Docker

### Development infrastructure only

```bash
docker compose up -d
```

This starts PostgreSQL and Redis. Run the Spring Boot application separately with the Maven Wrapper.

### Full production-style Compose stack

The repository also includes `docker-compose.prod.yml`, which defines:

- PostgreSQL
- Redis
- The backend container built from the `Dockerfile`
- An optional Cloudflare Tunnel profile

Create a production `.env` file with the required secrets, including `DB_PASSWORD` and `JWT_SECRET`, then run:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

To include the optional tunnel service:

```bash
docker compose -f docker-compose.prod.yml --profile tunnel up -d --build
```

The Dockerfile uses a multi-stage build: Maven and JDK 21 compile the application, while the final image uses a Java 21 runtime and runs as a non-root user.

---

## ☁️ Deployment

The backend is deployed at:

**https://krickbuzz-sepp.onrender.com**

Useful deployed URLs:

| Purpose | URL |
|---|---|
| API base | `https://krickbuzz-sepp.onrender.com` |
| Health | `https://krickbuzz-sepp.onrender.com/api/health` |
| Actuator health | `https://krickbuzz-sepp.onrender.com/actuator/health` |
| WebSocket | `wss://krickbuzz-sepp.onrender.com/ws` |

### Deployment configuration checklist

When deploying another instance, configure:

1. A PostgreSQL database and the matching `DB_URL`, `DB_USER`, and `DB_PASSWORD`.
2. A Redis service and its host/port.
3. A strong `JWT_SECRET`.
4. The production frontend origin in `CORS_ALLOWED_ORIGINS`.
5. `FRONTEND_URL` for authentication redirects.
6. `SPRING_PROFILES_ACTIVE=prod` for production-safe error responses and structured console logging.
7. Optional OAuth, LLM, and VAPID credentials only when those integrations are required.
8. A health check against `/api/health`.

The application configuration uses port `8087` by default. Ensure the hosting platform's service port and the application's listening port are aligned.

---

## 🧪 Testing

The project includes unit, contract, and integration-test infrastructure.

Test sources are under:

```text
src/test/java/com/krikbuzz/krikbuzz_live_backend/
```

Run the test suite:

macOS / Linux:

```bash
./mvnw test
```

Windows:

```powershell
.\mvnw.cmd test
```

The repository includes tests for:

- Scoring buckets and prediction scoring.
- Delivery and over-index calculations.
- Simulator delivery generation and state transitions.
- API contract behaviour.
- WebSocket load-test support.
- PostgreSQL integration through Testcontainers.

### Postman collection

A Postman collection is included at:

```text
krikbuzz.postman_collection.json
```

Import it into Postman and set its `baseUrl` variable to:

```text
https://krickbuzz-sepp.onrender.com
```

For local testing, use `http://localhost:8087`.

**Security note before sharing the collection:** review its variables and request bodies, remove any embedded account credentials, and use environment variables or locally generated test accounts. Never publish real passwords or tokens in a collection.

---

## 📁 Project structure

```text
krikbuzz-live-backend/
├── src/
│   ├── main/
│   │   ├── java/com/krikbuzz/krikbuzz_live_backend/
│   │   │   ├── ai/             # LLM client, provider properties, commentary
│   │   │   ├── config/         # Application, Redis, CORS, rate-limit configuration
│   │   │   ├── controller/     # REST API controllers
│   │   │   ├── dto/            # Request and response models
│   │   │   ├── entity/         # JPA domain entities
│   │   │   ├── enums/          # Match, scoring, prediction and command enums
│   │   │   ├── error/          # API exceptions and error handling
│   │   │   ├── repository/     # Spring Data repositories
│   │   │   ├── security/       # JWT, OAuth, roles and security handlers
│   │   │   ├── service/        # Application and scoring services
│   │   │   ├── simulator/      # Match simulator and delivery engine
│   │   │   └── websocket/      # WebSocket handler, events and configuration
│   │   └── resources/
│   │       ├── application.yml
│   │       └── db/migration/   # Flyway SQL migrations
│   └── test/
│       └── java/               # Unit, contract, integration and load tests
├── .mvn/                       # Maven Wrapper configuration
├── Dockerfile
├── docker-compose.yml
├── docker-compose.prod.yml
├── krikbuzz.postman_collection.json
├── mvnw
├── mvnw.cmd
└── pom.xml
```

---

## 🛠️ Troubleshooting

| Problem | What to check |
|---|---|
| Application cannot connect to PostgreSQL | Confirm the database is running and `DB_URL`, `DB_USER`, and `DB_PASSWORD` match the local Compose configuration. |
| Application cannot connect to Redis | Check `REDIS_HOST` and `REDIS_PORT`; make sure Redis is running. |
| Flyway migration fails | Inspect the migration error and confirm the database is reachable and has not been manually altered in a conflicting way. |
| Hibernate reports schema validation errors | The schema is managed by Flyway. Do not rely on Hibernate to create or update tables. |
| `401 Unauthorized` | Check that the JWT is present, valid, unexpired, and sent as a Bearer token. |
| `403 Forbidden` on simulator controls | The endpoint requires an authenticated user with the `ADMIN` role. |
| Browser request blocked by CORS | Add the exact frontend origin to `CORS_ALLOWED_ORIGINS`. |
| WebSocket closes during connection | Check the `matchId`, the `since` value, the deployed WebSocket URL, and whether the match exists. |
| No AI-generated output | Check provider keys, model names, provider limits, and provider availability. The application has fallback paths for unavailable providers. |
| Push notifications are not sent | Check all three VAPID variables and confirm that the browser subscription endpoint is supported. |
| Demo match is not advancing | Confirm `SIMULATOR_ENABLED=true`, the configured match ID exists, and the simulator instance holds the active guard. |

---

## 🤝 Contributing

Contributions and thoughtful feedback are welcome.

1. Fork the repository.
2. Create a focused branch for your change.
3. Keep business logic in the relevant service rather than expanding controller responsibilities.
4. Add or update tests for behaviour changes.
5. Run the test suite before opening a pull request.
6. Describe the change, the reason for it, and how it was verified.

For API changes, update the relevant endpoint documentation and Postman examples as part of the same change.

---

## 📄 License

No license file was identified in the backend repository at the time this README was prepared. Unless a license is added by the repository owner, the code should not be assumed to be available for reuse, redistribution, or modification under an open-source license.

---

<div align="center">

**Built to keep every delivery in the conversation. 🏏**

[Live Backend](https://krickbuzz-sepp.onrender.com) · [Source Code](https://github.com/Shashank07-debug/Krickbuzz/tree/main/krikbuzz-live-backend)

</div>
