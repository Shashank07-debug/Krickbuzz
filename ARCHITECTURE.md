# KrickBuzz --- System Architecture

> **Document type:** Technical architecture\
> **Project:** KrickBuzz Live Cricket Match Centre\
> **Architecture style:** Layered backend with event-driven real-time
> delivery\
> **Primary stack:** Java 21, Spring Boot, React, TypeScript,
> PostgreSQL, Redis, WebSockets\
> **Status:** Describes the repository's documented architecture. Verify
> deployment-specific configuration against the active environment
> before production changes.

------------------------------------------------------------------------

## 1. Overview

KrickBuzz is a mobile-first, real-time cricket match platform. It
combines a live scoreboard and ball-by-ball feed with fan interactions,
over predictions, leaderboards, match statistics, and AI-assisted
experiences.

The system is designed around five core requirements:

1.  **Low-latency delivery:** new deliveries should reach connected
    clients quickly.
2.  **Reliable recovery:** clients must be able to recover missed
    deliveries after disconnecting.
3.  **Consistent scoring:** persisted delivery records are the canonical
    source for match state.
4.  **Safe fan interactions:** authentication, role checks, prediction
    constraints, rate limits, and moderation are enforced by the
    backend.
5.  **Graceful AI degradation:** match delivery and scoring must
    continue if an external AI provider is unavailable.

### Architectural principles

-   PostgreSQL is the source of truth.
-   Persist a delivery before publishing it.
-   Redis Pub/Sub distributes committed events between backend
    instances.
-   WebSockets provide the live client feed.
-   Sequence numbers make replay, gap detection, and ordering explicit.
-   AI work is asynchronous and must not block the delivery path.
-   The backend, not the browser, owns scoring and authorization
    decisions.

------------------------------------------------------------------------

## 2. System Context

``` mermaid
flowchart TB
    FAN["Fan / Browser / PWA"]
    ADMIN["Administrator"]
    FRONTEND["React + TypeScript Client"]
    LB["Hosting / Reverse Proxy"]
    API["Spring Boot REST API"]
    WS["WebSocket Hub"]
    DB[("PostgreSQL")]
    REDIS[("Redis Pub/Sub")]
    SIM["Match Simulator"]
    AI["AI Provider Layer"]
    LLM["External LLM Providers"]

    FAN --> FRONTEND
    ADMIN --> FRONTEND
    FRONTEND -->|"HTTPS REST"| LB
    FRONTEND <-->|"WSS live feed"| LB
    LB --> API
    LB --> WS
    API --> DB
    API --> REDIS
    SIM --> DB
    SIM --> REDIS
    REDIS --> WS
    WS --> FRONTEND
    SIM -.-> AI
    API -.-> AI
    AI --> LLM
```

### Main actors

  -----------------------------------------------------------------------
  Actor                               Responsibilities
  ----------------------------------- -----------------------------------
  Fan                                 View matches, follow deliveries,
                                      ask questions, chat, predict, and
                                      view leaderboards

  Administrator                       Start or pause the simulator and
                                      inject supported demo events

  React client                        Render match state, manage
                                      connection state, and submit user
                                      actions

  Spring Boot backend                 Expose APIs, enforce rules, persist
                                      data, and coordinate services

  Match simulator                     Generate deliveries and assign
                                      monotonically increasing sequence
                                      numbers

  PostgreSQL                          Persist users, matches, deliveries,
                                      predictions, chat, and related
                                      state

  Redis                               Distribute events across backend
                                      instances and support shared
                                      coordination/rate-limit data

  AI provider layer                   Generate optional commentary,
                                      question classification/assistance,
                                      moderation, and summaries
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 3. High-Level Component Architecture

``` mermaid
flowchart TB
    subgraph CLIENT["Presentation Layer"]
        UI["React Application"]
        STATE["Client State and Match View"]
        PWA["PWA / Offline Scorecard"]
        UI --> STATE
        UI --> PWA
    end

    subgraph SERVER["Application Layer — Spring Boot"]
        AUTH["Authentication and Authorization"]
        MATCH["Match and Scorecard API"]
        PRED["Prediction and Leaderboard"]
        CHAT["Fan Chat and Moderation"]
        ASK["Ask the Match"]
        ADMIN["Admin Controls"]
        SIM["Match Simulator"]
        ENGINE["Scoring / Match Engine"]
        HUB["WebSocket Hub and Replay"]
    end

    subgraph INFRA["Infrastructure Layer"]
        PG[("PostgreSQL")]
        R[("Redis")]
        AI["AI Provider Adapters"]
    end

    CLIENT -->|"REST / HTTPS"| AUTH
    CLIENT -->|"REST / HTTPS"| MATCH
    CLIENT -->|"REST / HTTPS"| PRED
    CLIENT -->|"REST / HTTPS"| CHAT
    CLIENT -->|"REST / HTTPS"| ASK
    CLIENT -->|"REST / HTTPS"| ADMIN
    CLIENT <-->|"WebSocket"| HUB

    MATCH --> PG
    AUTH --> PG
    PRED --> PG
    CHAT --> PG
    SIM --> ENGINE
    ENGINE --> PG
    SIM --> R
    R --> HUB
    HUB --> PG
    ASK -.-> AI
    CHAT -.-> AI
    SIM -.-> AI
```

The diagram represents logical responsibilities. It does not imply that
every box is a separately deployed microservice. The backend is a Spring
Boot application organized around application capabilities.

------------------------------------------------------------------------

## 4. Technology Stack

  -----------------------------------------------------------------------
  Layer                   Technology              Responsibility
  ----------------------- ----------------------- -----------------------
  Frontend                React                   Component-based user
                                                  interface

  Frontend language       TypeScript              Typed client-side
                                                  application code

  Backend                 Java 21                 Server-side application
                                                  logic

  Backend framework       Spring Boot             REST APIs, dependency
                                                  injection,
                                                  configuration, and
                                                  application services

  Security                Spring Security, JWT    Stateless
                                                  authentication and
                                                  role-based
                                                  authorization

  Relational database     PostgreSQL              Durable application and
                                                  match data

  Event distribution      Redis Pub/Sub           Cross-instance event
                                                  delivery

  Live transport          WebSockets              Bidirectional
                                                  connection used for
                                                  real-time server
                                                  updates

  AI integration          Spring AI / provider    Optional model-assisted
                          adapters                capabilities

  API documentation       OpenAPI / Swagger UI    API discovery and
                                                  testing

  Frontend hosting        Cloudflare Workers      Frontend delivery

  Backend hosting         Render                  Backend hosting

  Local infrastructure    Docker Compose          Local dependency setup

  Application format      PWA                     Installable
                                                  mobile-first web
                                                  experience
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 5. Frontend Architecture

The frontend is located in `krikbuzz-frontend/`.

### Responsibilities

-   Render match lists and match-centre screens.
-   Display the scoreboard, current over, ball strip, and ball-by-ball
    feed.
-   Establish and maintain the WebSocket connection.
-   Track the latest processed delivery sequence (`lastSeq`).
-   Recover missed deliveries through replay after reconnecting.
-   Display connection states such as Live, Reconnecting, and Offline.
-   Support predictions, chat, leaderboards, match statistics, and Ask
    the Match.
-   Provide installable PWA behaviour and a cached last scorecard.

### Frontend communication

  -----------------------------------------------------------------------
  Communication                       Purpose
  ----------------------------------- -----------------------------------
  HTTPS REST                          Initial data, match details,
                                      scorecards, authentication,
                                      predictions, chat, and other
                                      request/response operations

  WebSocket                           Live deliveries and server-pushed
                                      match updates

  Service worker / PWA cache          Offline application experience and
                                      cached scorecard
  -----------------------------------------------------------------------

### Client state and delivery handling

The client should treat the server's delivery sequence as the ordering
authority.

1.  Load initial match state through REST.
2.  Establish the live connection with the last known sequence when
    replay is required.
3.  Process deliveries in sequence order.
4.  Ignore already-processed duplicate sequence numbers.
5.  Detect a sequence gap and request the missing records.
6.  Update the visible match state from the server-provided score
    snapshot.

The frontend must not independently become the authority for official
match scoring.

------------------------------------------------------------------------

## 6. Backend Architecture

The backend is located in `krikbuzz-live-backend/` and is built with
Java 21 and Spring Boot.

### Logical modules

  -----------------------------------------------------------------------
  Module / responsibility             Main duties
  ----------------------------------- -----------------------------------
  Authentication                      Signup, login, OAuth exchange,
                                      current-user lookup, token
                                      validation

  Authorization                       Enforce FAN and ADMIN permissions
                                      on protected operations

  Match API                           Match list, match details,
                                      scorecard, lineups, summary, and
                                      ball history

  Match engine                        Apply delivery rules and calculate
                                      score state

  Simulator                           Generate deliveries and process
                                      administrator commands

  Prediction service                  Accept predictions, enforce the
                                      prediction window, and score
                                      results

  Leaderboard                         Return ranked prediction results

  Chat service                        Validate messages, moderate
                                      content, apply rate limits, and
                                      provide history

  Ask service                         Answer match-related questions
                                      using stored match facts and
                                      optional AI assistance

  WebSocket hub                       Manage client sessions, replay,
                                      live delivery, and heartbeats

  AI integration                      Invoke configured model providers
                                      with timeouts and fallback
                                      behaviour
  -----------------------------------------------------------------------

These are logical responsibilities, not a claim that each is an
independent deployable service.

### Request lifecycle

For a typical REST request:

1.  The client sends an HTTP request.
2.  Spring Security applies authentication and authorization rules where
    required.
3.  Request validation checks input constraints.
4.  The relevant application service applies business rules.
5.  Repositories read or write PostgreSQL data.
6.  The backend returns a structured response.

------------------------------------------------------------------------

## 7. Real-Time Event Architecture

Real-time delivery is the central architectural workflow in KrickBuzz.

### Delivery event pipeline

``` mermaid
sequenceDiagram
    autonumber
    participant SIM as Match Simulator
    participant DB as PostgreSQL
    participant REDIS as Redis Pub/Sub
    participant HUB as WebSocket Hub(s)
    participant FAN as Connected Fan

    SIM->>DB: Create delivery with next sequence
    DB-->>SIM: Transaction committed
    SIM->>REDIS: Publish committed delivery
    REDIS-->>HUB: Deliver event to subscribed hubs
    HUB-->>FAN: Send ordered WebSocket message
    FAN->>FAN: Update feed and scoreboard
```

### Required ordering rule

**Persist first, publish second.**

A delivery must be committed to PostgreSQL before it is published
through Redis. This ensures that a delivery already observed by a client
can be recovered from durable storage.

### Why Redis Pub/Sub?

A backend instance only owns its own connected WebSocket sessions. When
multiple backend instances are running, Redis Pub/Sub distributes a
committed match event to every subscribed instance. Each instance then
forwards the event to its own connected clients.

``` mermaid
flowchart LR
    SIM["Simulator"] --> DB[("PostgreSQL")]
    SIM --> REDIS[("Redis channel: match events")]
    REDIS --> H1["WebSocket Hub A"]
    REDIS --> H2["WebSocket Hub B"]
    REDIS --> H3["WebSocket Hub C"]
    H1 --> F1["Clients on A"]
    H2 --> F2["Clients on B"]
    H3 --> F3["Clients on C"]
```

Redis Pub/Sub is a distribution mechanism, not the durable event store.
PostgreSQL remains the recovery source.

### Sequence numbers

Each match has a monotonically increasing delivery sequence:

-   A new delivery receives the next sequence number.
-   The sequence is unique within a match.
-   A reconnecting client supplies its last processed sequence.
-   The backend returns later deliveries in ascending order.
-   Duplicate or already-processed messages can be discarded by
    sequence.

The database enforces uniqueness for `(match_id, seq)`.

------------------------------------------------------------------------

## 8. Reconnection and Replay Architecture

Network interruptions must not silently cause a fan to miss deliveries.

### Reconnection flow

``` mermaid
flowchart TD
    A["Client loses connection"] --> B["Keep lastSeq locally"]
    B --> C["Reconnect with matchId and since=lastSeq"]
    C --> D["Register session and buffer new live events"]
    D --> E["Read persisted deliveries where seq > lastSeq"]
    E --> F["Send replay in ascending sequence order"]
    F --> G["Drain buffered live events"]
    G --> H["Skip duplicates and preserve order"]
    H --> I["Switch session to normal live mode"]
    I --> J["Continue heartbeat and gap detection"]
```

### Replay guarantees

The documented replay design follows these rules:

1.  Register the new session before reading replay data.
2.  Buffer live events while historical records are being replayed.
3.  Read all persisted deliveries after the client's last sequence.
4.  Send replay records in ascending sequence order.
5.  Drain buffered live messages, skipping records already sent.
6.  Switch to normal live delivery only after replay catches up.

This closes the race between reading historical records and receiving
new live events.

### Recovery mechanisms

  -----------------------------------------------------------------------
  Condition                           Recovery behaviour
  ----------------------------------- -----------------------------------
  Client reconnects                   Replay deliveries after `lastSeq`

  Sequence gap detected               Fetch missing deliveries through
                                      the REST balls endpoint

  Last delivery may have been missed  Heartbeat reports the latest
                                      committed sequence

  Redis temporarily unavailable       Backend can use the documented
                                      PostgreSQL polling fallback

  Duplicate delivery received         Client/server sequence checks
                                      prevent duplicate processing
  -----------------------------------------------------------------------

### Heartbeat

The documented design uses a heartbeat approximately every five seconds.
It reports the latest committed sequence, rather than merely the last
sequence a particular hub forwarded. This allows clients to detect a
missing final event even when no later delivery arrives to expose a
sequence gap.

------------------------------------------------------------------------

## 9. Match Engine and Scoring

The match engine owns cricket scoring rules. The persisted delivery
history is the canonical record from which match state and statistics
are derived.

### Delivery processing

A delivery contains information such as:

-   Match and sequence identifiers
-   Innings, over, and ball position
-   Batter and bowler
-   Bat runs and extras
-   Extra type
-   Legal-delivery flag
-   Wicket information
-   Score snapshot after the delivery
-   Commentary, when available
-   Creation timestamp

### Core scoring rules

-   Runs include bat runs and extras.
-   Wides and no-balls are not legal deliveries.
-   Byes and leg byes are legal deliveries.
-   An over completes after six legal deliveries.
-   Wickets are counted from recorded wicket events.
-   Run rate is calculated using legal balls bowled, not the displayed
    decimal over notation.
-   Strike rotation and bowler changes follow the match engine's cricket
    rules.

The backend includes the authoritative score snapshot in delivery
messages so the frontend does not have to independently reconstruct
official match state.

### Simulator ownership

The simulator is designed as a single-writer component. A single active
simulator assigns delivery sequence numbers and writes deliveries. The
blueprint documents coordination through an environment guard, a
PostgreSQL advisory lock, and a unique database constraint.

Administrator actions such as START, PAUSE, and INJECT are processed by
the simulator rather than allowing arbitrary clients to write
deliveries.

------------------------------------------------------------------------

## 10. Database Architecture

PostgreSQL is the durable source of truth for application and match
data.

### Main entities

  -----------------------------------------------------------------------
  Entity / table                      Purpose
  ----------------------------------- -----------------------------------
  `users`                             User identity, password hash, and
                                      role

  `matches`                           Match metadata, status,
                                      innings/over state, and latest
                                      sequence

  `balls`                             Persisted delivery history and
                                      score snapshots

  `predictions`                       User predictions, status, and
                                      awarded points

  `chat_messages`                     Fan chat history and moderation
                                      verdict

  `players`                           Team roster and player information

  `innings_summaries`                 Stored innings summaries and
                                      highlights

  `sim_commands`                      Commands consumed by the simulator

  `push_subscriptions`                Optional web push subscription data
  -----------------------------------------------------------------------

### Important constraints and indexes

-   Unique user email.
-   Unique `(match_id, seq)` for delivery ordering.
-   Unique `(user_id, match_id, over_index)` to prevent duplicate
    predictions for an over.
-   Index delivery history by match and sequence/over access patterns.
-   Keep a globally increasing `over_index` where simulator cycles can
    repeat visible innings and over numbers.

### Simplified entity relationship diagram

``` mermaid
erDiagram
    USERS ||--o{ PREDICTIONS : submits
    USERS ||--o{ CHAT_MESSAGES : writes
    MATCHES ||--o{ BALLS : contains
    MATCHES ||--o{ PREDICTIONS : receives
    MATCHES ||--o{ CHAT_MESSAGES : contains
    MATCHES ||--o{ INNINGS_SUMMARIES : has
    MATCHES ||--o{ SIM_COMMANDS : receives
    PLAYERS }o--o{ MATCHES : participates_in

    USERS {
        bigint id PK
        string email UK
        string password_hash
        string role
    }
    MATCHES {
        string id PK
        string status
        bigint last_seq
        int current_innings
        int current_over
    }
    BALLS {
        bigint id PK
        string match_id FK
        bigint seq
        int innings
        int over_no
        int runs_bat
        int extras
        boolean is_wicket
    }
    PREDICTIONS {
        bigint id PK
        bigint user_id FK
        string match_id FK
        bigint over_index
        string bucket
        string status
        int points
    }
    CHAT_MESSAGES {
        bigint id PK
        string match_id FK
        bigint user_id FK
        string text
        string moderation_verdict
    }
```

The diagram is a conceptual view of the documented data model; exact SQL
types, foreign-key names, and optional columns should be checked against
the current migrations/entities.

------------------------------------------------------------------------

## 11. Redis Architecture

Redis complements PostgreSQL; it does not replace it.

### Documented responsibilities

-   Pub/Sub channels distribute match events to backend instances.
-   Match sequence keys expose the latest committed sequence to hubs.
-   Shared rate-limit counters support controls across instances.
-   Additional short-lived coordination or cache data may be held in
    Redis.

### Event distribution

A logical channel is associated with a match. A simulator publishes
after the database transaction commits. All subscribed WebSocket hubs
receive the event and forward it to their local sessions.

### Failure behaviour

If Redis is unavailable, persisted deliveries remain safe in PostgreSQL.
The documented fallback is for hubs to poll PostgreSQL for new sequence
values until Redis becomes available again. Live delivery may become
slower during this degraded period.

------------------------------------------------------------------------

## 12. Authentication and Authorization

KrickBuzz uses stateless authentication with JWTs and Spring Security.

### Roles

  -----------------------------------------------------------------------
  Role                                Access
  ----------------------------------- -----------------------------------
  FAN                                 Authenticated fan actions such as
                                      predictions and chat

  ADMIN                               Administrative simulator controls
                                      in addition to permitted fan
                                      capabilities
  -----------------------------------------------------------------------

### Authentication flow

``` mermaid
sequenceDiagram
    participant C as Client
    participant API as Spring Boot API
    participant DB as PostgreSQL

    C->>API: Signup or login
    API->>DB: Find/create user
    DB-->>API: User record
    API->>API: Verify password / create JWT
    API-->>C: Token and user details
    C->>API: Protected request + Bearer token
    API->>API: Validate token and role
    API-->>C: Authorized response or security error
```

### Security rules

-   Passwords are stored as BCrypt hashes.
-   Signup creates a FAN account; clients cannot choose ADMIN.
-   Administrative identity is provisioned through server-side
    configuration/seed behaviour.
-   Protected requests use `Authorization: Bearer <token>`.
-   Authorization is enforced by the backend, not by hiding frontend
    controls.
-   JWT secrets must be supplied through environment configuration and
    must not be committed.
-   CORS and WebSocket origin policies should be restricted to trusted
    frontend origins.
-   Input validation, chat length limits, output escaping, and rate
    limiting reduce abuse risk.

------------------------------------------------------------------------

## 13. Predictions and Leaderboard

Predictions are associated with a user, match, and globally unique over
index.

### Prediction lifecycle

``` mermaid
flowchart TD
    A["Fan selects a prediction bucket"] --> B["Backend validates JWT and role"]
    B --> C["Check target over and prediction window"]
    C --> D{"Prediction allowed?"}
    D -- No --> E["Return validation / conflict error"]
    D -- Yes --> F["Persist unique prediction"]
    F --> G["Over completes"]
    G --> H["Calculate actual runs"]
    H --> I["Score eligible predictions"]
    I --> J["Update leaderboard"]
```

### Prediction buckets

  Bucket   Meaning
  -------- ---------------------
  `0-5`    Zero to five runs
  `6-10`   Six to ten runs
  `11+`    Eleven or more runs

The documented scoring awards 10 points for the correct bucket and 3
points for an adjacent bucket.

### Integrity controls

-   One prediction per fan per match over.
-   Predictions close when the target over starts.
-   A database uniqueness constraint prevents duplicate submissions
    under concurrent requests.
-   Scoring is idempotent and only processes eligible open predictions.
-   A reconciliation path can re-run scoring after an interrupted
    operation.

------------------------------------------------------------------------

## 14. Fan Chat and Moderation

The chat feature supports match-specific fan interaction.

### Processing path

1.  Client submits a message using an authenticated request.
2.  Backend validates the request and message length.
3.  Rate limits are checked.
4.  Moderation evaluates the message using the configured strategy.
5.  Blocked content is rejected; accepted content is persisted.
6.  The message is made available to clients through the supported
    delivery mechanism.

### Safety and abuse controls

-   Authentication required for posting.
-   Message length is bounded.
-   Rate limiting is applied.
-   Moderation can use model-assisted checks with a local fallback.
-   User-generated text must be escaped when rendered.
-   Public chat responses should not expose email addresses or internal
    user identifiers.

------------------------------------------------------------------------

## 15. AI Integration Architecture

AI is an enhancement layer, not a dependency of the core match engine.

### AI-assisted capabilities

-   Ball-by-ball commentary.
-   Ask the Match question assistance.
-   Chat moderation assistance.
-   Innings summaries and highlights.

### Grounded Ask the Match

Match statistics must be computed from stored match data by application
logic. A model may help classify or interpret a question, but it must
not be treated as the authority for numerical match facts.

``` mermaid
flowchart TD
    Q["User question"] --> C["Question classification"]
    C --> D["Retrieve / calculate match facts from PostgreSQL"]
    D --> E{"Can the application answer?"}
    E -- No --> F["Return a safe unsupported-question response"]
    E -- Yes --> G["Construct grounded answer"]
    G --> H["Return answer to client"]
    C -. "Optional model assistance" .-> AI["AI provider adapter"]
```

### Provider resilience

The documented design supports multiple provider configurations and
fallback behaviour.

-   Calls should have timeouts.
-   Circuit breakers should prevent repeated calls to an unavailable
    provider.
-   AI tasks should execute asynchronously or on a dedicated worker
    pool.
-   Template commentary and deterministic answers should remain
    available when models fail.
-   AI-generated numerical claims should be checked against
    application-computed facts.

**Critical invariant:** a model outage must not stop delivery
persistence, scoring, or live match updates.

------------------------------------------------------------------------

## 16. API and Communication Architecture

The backend exposes REST endpoints and a WebSocket endpoint.

### REST API groups

  -------------------------------------------------------------------------------------------
  Group                   Example endpoints                           Purpose
  ----------------------- ------------------------------------------- -----------------------
  Health                  `GET /api/health`                           Service health

  Authentication          `/api/auth/signup`, `/login`, `/me`         Identity and session
                                                                      operations

  Matches                 `GET /api/matches`, `GET /api/matches/{id}` Match discovery and
                                                                      state

  Deliveries              `GET /api/matches/{id}/balls?since={seq}`   Delivery history and
                                                                      replay

  Match data              `/summary`, `/scorecard`, `/lineups`        Match information

  Predictions             `POST /api/matches/{id}/predictions`        Submit a prediction

  Leaderboard             `GET /api/matches/{id}/leaderboard`         Prediction rankings

  Chat                    `GET` and `POST /api/matches/{id}/chat`     Fan conversation

  Ask                     `POST /api/matches/{id}/ask`                Match-related questions

  Admin                   `POST /api/matches/{id}/simulate`           Simulator controls

  Players                 `GET /api/players/{playerId}`               Player details

  Push                    `/api/push/*`                               Push subscription
                                                                      operations
  -------------------------------------------------------------------------------------------

Refer to the application's OpenAPI document for the authoritative
request and response schemas.

### WebSocket endpoint

``` text
Local:      ws://localhost:8087/ws
Production: wss://krickbuzz-sepp.onrender.com/ws
```

Query parameters:

``` text
matchId=<match-id>
since=<last-sequence-number>
```

### Message types

  Type                Purpose
  ------------------- ------------------------------------------------
  `ball`              Delivery event and score snapshot
  `commentary`        Commentary associated with a delivery sequence
  `heartbeat`         Latest committed sequence
  `leaderboard`       Updated leaderboard rows
  `chat`              New accepted chat message
  `over_scored`       Result of an over prediction round
  `innings_summary`   Summary and highlights

------------------------------------------------------------------------

## 17. Deployment Architecture

The repository documents the following hosted arrangement:

-   Frontend: Cloudflare Workers.
-   Backend: Render.
-   Database: PostgreSQL.
-   Event distribution: Redis.
-   Local development dependencies: Docker Compose.

``` mermaid
flowchart TB
    USER["Browser / Mobile PWA"]
    CF["Cloudflare Workers<br/>React frontend"]
    RENDER["Render<br/>Spring Boot backend"]
    PG[("PostgreSQL")]
    REDIS[("Redis")]
    AI["Configured AI Providers"]

    USER --> CF
    USER <-->|"HTTPS / WSS"| RENDER
    RENDER --> PG
    RENDER <--> REDIS
    RENDER -.-> AI
```

### Local development

Prerequisites:

-   Java 21
-   Node.js 20+
-   Docker
-   Git

Start infrastructure:

``` bash
docker compose up -d
```

Backend:

``` bash
cd krikbuzz-live-backend
./mvnw spring-boot:run
```

Frontend:

``` bash
cd krikbuzz-frontend
npm install
npm run dev
```

The repository README documents the local frontend at
`http://localhost:5173` and backend at `http://localhost:8087`.

### Configuration

Keep credentials and provider keys in environment variables or an
appropriate secrets manager.

Examples of documented configuration names:

``` dotenv
DB_PASSWORD=<strong-database-password>
JWT_SECRET=<strong-random-secret>

VITE_API_URL=http://localhost:8087
VITE_WS_URL=ws://localhost:8087
VITE_GOOGLE_ENABLED=false
```

Optional AI provider configuration is documented through
provider-specific key, model, and rate-limit variables. Never commit
actual secrets.

------------------------------------------------------------------------

## 18. Reliability, Scalability, and Failure Handling

### Reliability strategies

  -----------------------------------------------------------------------
  Failure / risk                      Architectural response
  ----------------------------------- -----------------------------------
  Browser disconnect                  Reconnect using last processed
                                      sequence

  Missed WebSocket event              Sequence-gap detection and REST
                                      replay

  Lost final event                    Heartbeat compares client state
                                      with latest committed sequence

  Redis outage                        PostgreSQL polling fallback

  AI provider outage                  Deterministic/template fallback

  Duplicate prediction                Database uniqueness constraint

  Interrupted prediction scoring      Idempotent scoring and
                                      reconciliation

  Multiple simulator instances        Single-writer coordination and
                                      database lock

  Slow external AI call               Timeout, circuit breaker, and
                                      separate execution capacity
  -----------------------------------------------------------------------

### Scaling considerations

The first major high-fan-out bottleneck is WebSocket delivery: each
backend instance must send events to its own connected clients.

Potential improvements as traffic grows:

1.  Add backend instances behind a load balancer configured for
    WebSocket upgrades.
2.  Measure socket fan-out CPU, memory, network bandwidth, and message
    latency.
3.  Introduce a recent-delivery cache where it reduces replay database
    load.
4.  Tune replay pagination and database indexes.
5.  Move rate-limit state to shared Redis-backed controls.
6.  Monitor reconnect storms and apply bounded replay/concurrency
    controls.
7.  Add observability for event lag, sequence gaps, and per-instance
    connection counts.

These are scaling directions, not claims that the application currently
supports a particular fan count or service-level objective.

------------------------------------------------------------------------

## 19. Testing Strategy

### Backend

``` bash
cd krikbuzz-live-backend
./mvnw test
```

Test areas:

-   Match engine and cricket scoring rules.
-   Delivery sequence uniqueness and ordering.
-   Prediction validation and idempotent scoring.
-   Authentication and authorization.
-   Chat validation and moderation behaviour.
-   REST contract and integration behaviour.
-   Replay and reconnect edge cases.

Docker is required for the documented integration tests.

### Frontend

``` bash
cd krikbuzz-frontend
npm test
```

Test areas:

-   Live match data rendering.
-   WebSocket connection states.
-   Reconnect and duplicate handling.
-   Match interactions and UI states.
-   Live effects and reduced-motion behaviour.

### WebSocket load test

The repository includes `LoadTest.java`, documented as opening 50
WebSocket clients and checking delivery and reconnect behaviour.

``` bash
java LoadTest.java https://krickbuzz-sepp.onrender.com
```

A load-test result should be reported with its environment, duration,
connection count, and measured latency; a test script alone is not a
performance guarantee.

------------------------------------------------------------------------

## 20. Repository Structure

``` text
Krickbuzz/
│
├── krikbuzz-frontend/
│   ├── React application
│   ├── TypeScript UI
│   ├── Live match centre
│   ├── Fan interaction features
│   └── PWA experience
│
├── krikbuzz-live-backend/
│   ├── Spring Boot application
│   ├── REST API
│   ├── Match engine and simulator
│   ├── WebSocket hub
│   ├── Redis event distribution
│   └── Backend tests and configuration
│
├── assets/
│   └── readme/
│
├── Blueprint.md
├── LoadTest.java
├── README.md
└── ARCHITECTURE.md
```

This is a responsibility-level repository map. Consult the actual source
tree for exact package and file names.

------------------------------------------------------------------------

## 21. Key Architecture Decisions

  -----------------------------------------------------------------------
  Decision                            Reason
  ----------------------------------- -----------------------------------
  PostgreSQL as source of truth       Durable, queryable match history
                                      and recovery

  Store before publish                Prevent clients seeing events that
                                      cannot be replayed

  Redis Pub/Sub                       Distribute events across backend
                                      instances

  WebSockets for live updates         Low-latency server-to-client
                                      delivery

  Sequence-based replay               Detect gaps, recover missed
                                      deliveries, and preserve order

  Single-writer simulator             Avoid conflicting delivery
                                      generation and sequence assignment

  Server-authoritative scoring        Keep cricket rules consistent and
                                      tamper-resistant

  JWT and server-side roles           Stateless authentication and
                                      protected administrative operations

  AI as an optional layer             Keep core match operations
                                      available during model failures

  PWA support                         Improve mobile access and provide a
                                      limited offline experience
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 22. Future Architecture Improvements

The following are possible evolution paths and should not be interpreted
as already implemented:

-   Transactional outbox if stronger database-to-event-broker delivery
    guarantees become necessary.
-   A durable streaming platform if event retention, consumer offsets,
    or replay across independent consumers becomes a requirement.
-   Dedicated read models if match analytics and leaderboard queries
    outgrow the primary database workload.
-   Distributed tracing and centralized metrics for end-to-end event
    latency.
-   Automated deployment pipelines with migration and rollback controls.
-   Horizontal WebSocket capacity testing at progressively larger
    connection counts.
-   More formal threat modelling and periodic dependency/security
    scanning.

------------------------------------------------------------------------

## 23. Architecture Summary

KrickBuzz uses a layered Spring Boot backend and a React/TypeScript
client, with PostgreSQL providing durable state and Redis Pub/Sub
distributing committed match events across backend instances. WebSockets
deliver live updates, while sequence-based replay and heartbeats allow
clients to recover from network interruptions. Match scoring and
authorization remain server-controlled. AI-assisted capabilities are
deliberately separated from the core delivery path so that model
failures degrade optional features rather than interrupting the match.

**Core flow:**

``` text
Simulator
   │
   ▼
PostgreSQL  ── commit delivery
   │
   ▼
Redis Pub/Sub
   │
   ▼
WebSocket Hubs
   │
   ▼
React / PWA Clients

Reconnect ──► REST replay from PostgreSQL using lastSeq
```

------------------------------------------------------------------------

*For implementation-level truth, keep this document aligned with the
current source code, database migrations, environment configuration, and
OpenAPI specification.*
