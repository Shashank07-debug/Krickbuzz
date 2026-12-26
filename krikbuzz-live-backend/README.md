:: {align="center"}
`<img src="https://capsule-render.vercel.app/api?type=waving&color=0:07111F,45:123B5D,100:00C2A8&height=220&section=header&text=KrikBuzz&fontSize=68&fontColor=FFFFFF&fontAlignY=38&desc=Every%20delivery.%20Every%20moment.%20Live.&descAlignY=59&descSize=18&animation=fadeIn" width="100%" alt="KrikBuzz animated header" />`{=html}

`<a href="https://krickbuzz-sepp.onrender.com">`{=html}
`<img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=600&size=18&duration=2800&pause=900&color=00C2A8&center=true&vCenter=true&width=720&lines=Live+cricket%2C+powered+by+real-time+events;Ball-by-ball+updates+with+reconnect+recovery;Fan+chat+%7C+Predictions+%7C+AI+match+insights" alt="Animated project tagline" />`{=html}
`</a>`{=html}

`<br/>`{=html}

`<img src="./assets/cricket-delivery.gif" width="100%" alt="Animated cricket delivery travelling from bowler to batter" />`{=html}

`<br/>`{=html}

`<img src="./assets/live-scoreboard.gif" width="100%" alt="Animated KrikBuzz live cricket scoreboard showing changing match events" />`{=html}

`<br/>`{=html}

[![Live
API](https://img.shields.io/badge/LIVE-API-00C2A8?style=for-the-badge&logo=render&logoColor=white)](https://krickbuzz-sepp.onrender.com)
[![Java](https://img.shields.io/badge/Java-21-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)](https://www.oracle.com/java/)
[![Spring
Boot](https://img.shields.io/badge/Spring_Boot-4.1.1-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-Pub%2FSub-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)

`<br/>`{=html}

**[Live API](https://krickbuzz-sepp.onrender.com) · [Health
Check](https://krickbuzz-sepp.onrender.com/api/health) · [Local Swagger
UI](http://localhost:8087/swagger-ui/index.html) · [Source
Code](https://github.com/Shashank07-debug/Krickbuzz)**
:::The engine behind every delivery
KrikBuzz is a live cricket experience. This repository contains the
backend that keeps the match moving: it records deliveries, calculates
score state, distributes live events, and powers the fan features around
a match.

The central design idea is simple:
PostgreSQL remembers every delivery. WebSockets keep every connected
fan in sync.

Each ball receives an increasing sequence number. When a client
reconnects, it can tell the server which sequence it last received and
recover the missing events instead of starting from scratch.
::: {align="center"}
  -----------------------------------------------------------------------
       ⚡ Real-time        🧠 Match intelligence     🏏 Fan experience
  ----------------------- ----------------------- -----------------------
  WebSocket event stream      AI commentary &       Chat & predictions
                                 summaries        

    Redis event fan-out          Match Q&A              Leaderboard

   Sequence-based replay  Data-grounded insights    Push notifications
  -----------------------------------------------------------------------
:::🏟️ Inside the live match
::: {align="center"}
  -----------------------------------------------------------------------
      🏏 The delivery        📡 The broadcast          🧠 The dugout
  ----------------------- ----------------------- -----------------------
  Every ball is recorded   Every event is fanned     Every insight has
                                    out                   context

  Score state + sequence     WebSocket + Redis        AI + match data
  -----------------------------------------------------------------------
:::The backend follows the rhythm of a cricket match, but treats each
delivery as a durable event rather than a disposable screen update.
- The ball: a delivery is calculated and recorded with its
  innings, over position, extras, wicket information, commentary, and
  score snapshot.
- The scoreboard: match snapshots expose the current innings
  state, score, run rate, batters, bowler, and latest sequence.
- The stadium screen: WebSocket clients receive live events while
  Redis Pub/Sub distributes them across backend instances.
- The replay: a reconnecting client can request deliveries after
  its last known sequence and rebuild the missed part of the feed.
At a glance
  Runtime                         Java 21 · Spring Boot 4.1.1

  Persistence                     PostgreSQL · Spring Data JPA · Flyway

  Real-time                       Spring WebSocket · Redis Pub/Sub

  Security                        Spring Security · JWT · optional Google OAuth

  AI                              Configurable OpenAI-compatible LLM providers

  Operations                      Docker · Actuator · JUnit · Testcontainers

  Local port                      8087

  WebSocket                       /ws

  Live service                    krickbuzz-sepp.onrender.com
What powers the experience
<details open>
<summary>
<strong>{=html}🏏 Match centre & ball-by-ball engine`</strong>`{=html}
</summary>
- Match snapshots with innings, score, run rate, batters, bowler, and
  status.
- Persisted delivery history with extras, wickets, commentary, and
  score snapshots.
- Sequence numbers that let clients resume from their last processed
  ball.
- A simulator with administrator-controlled start, pause, and event
  injection.
</details>
<details>
<summary>
<strong>{=html}📡 Live event delivery`</strong>`{=html}
</summary>
- WebSocket endpoint at /ws.
- Redis Pub/Sub distributes events across backend instances.
- PostgreSQL remains the durable source for replay and recovery.
- Heartbeats and sequence checks help repair missed updates.
</details>
<details>
<summary>
<strong>{=html}💬 Fan interaction`</strong>`{=html}
</summary>
- Email/password signup and login with JWT authentication.
- Optional Google OAuth code exchange.
- Match chat with moderation and per-user rate limiting.
- Over-run predictions and a match leaderboard.
- Browser push notifications for wicket events when VAPID is
  configured.
</details>
<details>
<summary>
<strong>{=html}🤖 AI-assisted match insights`</strong>`{=html}
</summary>
- Contextual commentary generated from match events.
- Innings summaries based on calculated highlights.
- Natural-language questions about recorded match data.
- Configurable LLM providers with timeouts, request limits, fallback,
  and backoff.
The score is not generated by AI. Runs, wickets, and match
statistics come from the persisted delivery data.
</details>
How a ball reaches the screen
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
Event lifecycle
1. The scoring engine calculates the next delivery and match state.
2. BallRecorder assigns the next sequence and persists the delivery.
3. An event is published after the database transaction commits.
4. Redis Pub/Sub distributes the event to connected application
   instances.
5. WebSocket clients receive the update.
6. On reconnect, the client supplies its last sequence; the backend
   replays later deliveries from PostgreSQL.
Redis is the delivery/fan-out layer, not the event archive. The database
is the recovery source.
Why the sequence number matters
A live match feed has to handle more than a perfect connection. A fan
can refresh the page, move between networks, or briefly lose
connectivity while a match continues.

The sequence number gives the stream a stable position:
  Moment                              Backend/client behaviour
  First connection                    Client connects with its match ID
and last processed sequence

  New delivery                        Server sends the next persisted
event

  Temporary disconnect                Client retains the highest sequence
it successfully processed

  Reconnect                           Client supplies that sequence using
since

  Catch-up                            Backend returns later deliveries
from PostgreSQL
Live again                          Client continues with newly
published events
This makes replay deterministic: the client asks for events after a
known point instead of guessing what it missed.
The delivery-to-screen lifecycle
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
Architecture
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
The codebase separates controllers, application services, persistence,
security, simulation, AI integration, and WebSocket delivery.
Backend responsibilities
  Area                                Responsibility
  Match APIs                          Expose match lists, match
snapshots, innings summaries, and
ball history

  Scoring & recording                 Turn simulated/recorded deliveries
into persisted match state

  Event publishing                    Publish delivery updates after the
database transaction commits

  WebSocket layer                     Maintain the live match channel and
send events to connected clients

  Redis integration                   Fan events out across backend
instances

  Authentication                      Issue and validate JWTs; support
optional Google OAuth exchange

  Fan features                        Handle chat, predictions,
leaderboard, and push subscription
flows

  AI integration                      Build contextual commentary,
summaries, and match Q&A from match
information
Simulator                           Drive a demo match and expose
administrator-only controls
Design decisions that protect the live feed
The system separates the truth of the match from the transport of
the match:
- PostgreSQL stores the delivery history and the state needed to
  reconstruct the match.
- Redis helps distribute events; it is not treated as permanent
  storage.
- WebSockets make updates feel immediate, while the history endpoint
  gives clients a recovery path.
- The sequence value lets consumers detect where they are in the
  delivery stream.
- AI features enrich the experience; they do not calculate the
  official score.
A few important implementation choices:
- Persist before publish: clients are not sent a ball that has not
  committed to the database.
- Replay by sequence: reconnect recovery is based on durable ball
  history.
- Stateless authentication: JWTs carry the user's role and are
  validated by Spring Security.
- Protected controls: simulator operations require the ADMIN
  role.
- Versioned schema: Flyway owns schema changes; Hibernate
  validates mappings.
- Provider fallback: LLM requests can move across configured
  providers when one is unavailable.
Technology
::: {align="center"}
[![Java](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)](https://www.oracle.com/java/)
[![Spring](https://img.shields.io/badge/Spring_Boot-4.1.1-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-Pub%2FSub-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io/)
[![Docker](https://img.shields.io/badge/Docker-Containers-2496ED?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com/)
[![Maven](https://img.shields.io/badge/Maven-Build-C71A36?style=flat-square&logo=apachemaven&logoColor=white)](https://maven.apache.org/)
:::  Layer                Tools
  Language & runtime   Java 21
Application          Spring Boot 4.1.1, Spring MVC
Data                 Spring Data JPA, Hibernate, PostgreSQL
Migrations           Flyway
Real-time            Spring WebSocket, Redis Pub/Sub
Security             Spring Security, JWT, OAuth2 Client
AI integration       OpenAI-compatible chat-completions APIs
Monitoring           Spring Boot Actuator
Testing              JUnit, Spring Boot Test, Testcontainers
Packaging            Maven Wrapper, Docker
Quick start
Requirements
- Java 21
- Docker with Docker Compose
- Git
The repository includes the Maven Wrapper, so a separate Maven
installation is optional.
1. Clone
git clone https://github.com/Shashank07-debug/Krickbuzz.git
cd Krickbuzz/krikbuzz-live-backend
2. Start PostgreSQL and Redis
docker compose up -d
The development Compose configuration exposes:

  Service      Address            Port Development database
  PostgreSQL   localhost     15433 krikbuzz
Redis        localhost      6379 ---

Local PostgreSQL defaults: user krikbuzz, password krikbuzzpass.
These are development values only.
3. Configure the environment
Create .env in krikbuzz-live-backend/:
DB_URL=jdbc:postgresql://localhost:15433/krikbuzz
DB_USER=krikbuzz
DB_PASSWORD=krikbuzzpass

REDIS_HOST=localhost
REDIS_PORT=6379

JWT_SECRET=replace-with-a-long-random-secret
FRONTEND_URL=http://localhost:5173
CORS_ALLOWED_ORIGINS=http://localhost:5173

SIMULATOR_ENABLED=true
Keep real credentials and API keys out of Git.
4. Run
Windows
.\mvnw.cmd spring-boot:run
macOS / Linux
./mvnw spring-boot:run
The API starts on port 8087. Flyway applies migrations at startup.
5. Verify
curl http://localhost:8087/api/health
Expected response:
{"status":"ok"}
Configuration
The application reads configuration from application.yml and
environment variables. Set production values through your hosting
provider's secret/configuration manager.
  Variable                            Purpose
  DB_URL                            PostgreSQL JDBC URL

  DB_USER / DB_PASSWORD           Database credentials

  REDIS_HOST / REDIS_PORT         Redis connection

  JWT_SECRET                        JWT signing secret

  FRONTEND_URL                      Frontend URL used in auth flows

  CORS_ALLOWED_ORIGINS              Allowed browser origins

  ADMIN_EMAIL / ADMIN_PASSWORD    Optional admin seeding

  SIMULATOR_ENABLED                 Enables the simulator

  TRUSTED_PROXY_REGEX               Trusted reverse-proxy address
pattern

  OAUTH_ENABLED                     Enables optional OAuth

  GOOGLE_CLIENT_ID /                Google OAuth credentials
GOOGLE_CLIENT_SECRET              

  LLM1_KEY, LLM1_MODEL,           First LLM provider settings
LLM1_RPM                          

  LLM2_KEY, LLM2_MODEL,           Second LLM provider settings
LLM2_RPM                          

  LLM3_KEY, LLM3_MODEL,           Third LLM provider settings
LLM3_RPM                          

  VAPID_PUBLIC_KEY                  Browser push public key

  VAPID_PRIVATE_KEY                 Browser push private key
VAPID_SUBJECT                     VAPID contact/subject
Simulator properties
  Property                                                      Default Meaning
  krikbuzz.simulator.autostart                                 true Automatically starts
the configured match

  krikbuzz.simulator.match-id                                  demo Match controlled by
the simulator

  krikbuzz.simulator.overs-per-innings                            5 Overs per innings
krikbuzz.simulator.tick-ms                                   2000 Delay between
simulator ticks
🏏 Match-day feature map
<details open>
<summary>
<strong>{=html}Live match centre`</strong>`{=html}
</summary>
- Match listing and individual match snapshots.
- Innings-aware score state, over position, run rate, batter and
  bowler context.
- Ball history with a since cursor for replay.
- Innings summaries and key highlights.
</details>
<details>
<summary>
<strong>{=html}Fan zone`</strong>`{=html}
</summary>
- Authenticated fan accounts.
- Match chat with moderation and rate limiting.
- Over-run bucket predictions.
- Leaderboard updates after completed overs.
- Browser push subscriptions for wicket alerts when VAPID is
  configured.
</details>
<details>
<summary>
<strong>{=html}AI commentary box`</strong>`{=html}
</summary>
- Contextual match commentary.
- Innings summaries.
- Natural-language match questions.
- Configurable provider/model settings with limits and fallback
  behaviour.
</details>
<details>
<summary>
<strong>{=html}Administrator's pavilion`</strong>`{=html}
</summary>
- Start or pause the demo simulator.
- Inject supported match events for testing.
- Keep simulator controls protected behind the administrator role.
</details>
API reference
Base URLs
- Local: http://localhost:8087
- Live: https://krickbuzz-sepp.onrender.com
Interactive API documentation
- Swagger UI --- local
- OpenAPI JSON --- local
- Live health check
Start the backend locally, then open Swagger UI to inspect request
schemas, response contracts, and try endpoints from the browser.

For protected routes, send:
Authorization: Bearer <JWT>
Endpoint map
The following routes are taken from the current OpenAPI specification.
  Feature            Method            Endpoint                                     Request
  Health check       GET             /api/health                                ---

  Sign up            POST            /api/auth/signup                           SignupRequest

  Log in             POST            /api/auth/login                            LoginRequest

  Google OAuth       POST            /api/auth/oauth/exchange                   OAuthExchangeRequest
exchange                                                                          

  Current            GET             /api/auth/me                               Bearer JWT
authenticated user                                                                

  List matches       GET             /api/matches                               ---

  Match snapshot     GET             /api/matches/{id}                          ---

  Ball-by-ball       GET             /api/matches/{id}/balls?since={sequence}   Optional since cursor
history                                                                           

  Innings summary    GET             /api/matches/{id}/summary                  ---

  Full scorecard     GET             /api/matches/{id}/scorecard                ---

  Team lineups       GET             /api/matches/{id}/lineups                  ---

  Player details     GET             /api/players/{playerId}                    Numeric player ID

  Ask a match        POST            /api/matches/{id}/ask                      Question
question                                                                          

  Read match chat    GET             /api/matches/{id}/chat                     ---

  Send a chat        POST            /api/matches/{id}/chat                     OpenAPI currently
message                                                                           references Request;
see contract note below

  Submit an over     POST            /api/matches/{id}/predictions              Request
prediction                                                                        

  Prediction         GET             /api/matches/{id}/leaderboard              ---
leaderboard                                                                       

  Get my favourite   GET             /api/matches/{id}/favourite                ---
vote                                                                              

  Vote for a         POST            /api/matches/{id}/favourite                Vote
favourite player                                                                  

  Favourite-player   GET             /api/matches/{id}/favourites               ---
leaderboard                                                                       

  Simulator control  POST            /api/matches/{id}/simulate                 Command

  Get Web Push       GET             /api/push/key                              ---
public key                                                                        
Register Web Push  POST            /api/push/subscribe                        Subscription
subscription
{id} is the match identifier. {playerId} is a 64-bit numeric player
identifier. The optional since query parameter is a 64-bit sequence
number and defaults to 0.
Authentication
Protected endpoints should be called with the JWT returned by signup,
login, or OAuth exchange:
Authorization: Bearer <JWT>
The authentication response is described by AuthResponse:
{
  "token": "<JWT>",
  "user": {
    "id": 42,
    "email": "fan@example.com",
    "name": "Cricket Fan",
    "role": "FAN"
  }
}
The documented user roles are FAN and ADMIN.

Sign up
POST /api/auth/signup
Content-Type: application/json
{
  "email": "fan@example.com",
  "password": "choose-a-strong-password",
  "name": "Cricket Fan"
}
The OpenAPI schema specifies an email, a name, and a password of at
least 8 characters (maximum 72 characters).

Log in
POST /api/auth/login
Content-Type: application/json
{
  "email": "fan@example.com",
  "password": "your-password"
}
Google OAuth code exchange
POST /api/auth/oauth/exchange
Content-Type: application/json
{
  "code": "<authorization-code>"
}
Match data and scorecard
GET /api/matches
GET /api/matches/demo
GET /api/matches/demo/summary
GET /api/matches/demo/scorecard
GET /api/matches/demo/lineups
The match snapshot exposes the match ID, teams, status, innings, over,
latest sequence, score, batters, bowler, and next predictable over. The
scorecard endpoint returns innings data; lineups returns team and player
information.
Ball history and reconnect recovery
GET /api/matches/demo/balls?since=18
The since value tells the backend which sequence the client has
already processed. The response contains later ball records. The
documented BallView fields include sequence, innings, over, ball in
over, legal-ball status, batter runs, extras, wicket information,
batter/non-striker/bowler, commentary, and score snapshot.
Player details
GET /api/players/101
Replace 101 with a real player ID. The documented PlayerCard
includes player identity, team, team code, role, playing-XI status,
stats source, batting statistics, bowling statistics, and favourite vote
count.
Ask the match analyst
POST /api/matches/demo/ask
Content-Type: application/json
{
  "question": "Who is the top scorer?"
}
The request follows the Question schema. Answers are based on the
match context supported by the backend.
Predictions
POST /api/matches/demo/predictions
Authorization: Bearer <JWT>
Content-Type: application/json
{
  "innings": 1,
  "over": 2,
  "bucket": "6-10"
}
The OpenAPI Request schema defines innings and over as integers
and bucket as a string. The schema does not enumerate allowed bucket
values; use the values accepted by the running backend.
Favourite-player voting
Read the current user's favourite selection:
GET /api/matches/demo/favourite
Authorization: Bearer <JWT>
Submit or update a vote:
POST /api/matches/demo/favourite
Authorization: Bearer <JWT>
Content-Type: application/json
{
  "playerId": 101
}
Get the match's favourite-player leaderboard:
GET /api/matches/demo/favourites
The documented leaderboard row contains rank, playerId, name,
team, and votes.
Match chat
Read chat history:
GET /api/matches/demo/chat
The OpenAPI response uses View items with type, id, name,
text, and createdAt.

Important contract note: the current OpenAPI document points the
chat POST request body to the same Request schema used by
predictions (innings, over, bucket). That does not describe a
conventional chat message payload. This README intentionally does not
invent a chat-send JSON example. Confirm the current chat request
DTO/controller before integrating the send-message operation.
Simulator controls
Simulator control is intended for administrators:
POST /api/matches/demo/simulate
Authorization: Bearer <ADMIN_JWT>
Content-Type: application/json
Start the simulator:
{
  "type": "START"
}
Pause the simulator:
{
  "type": "PAUSE"
}
Inject a match event:
{
  "type": "INJECT_EVENT",
  "event": "WICKET"
}
The OpenAPI enum lists command types START, PAUSE, and
INJECT_EVENT. Supported injected events are WICKET, FOUR, SIX,
WIDE, NO_BALL, and DOT.
Web Push notifications
Fetch the public VAPID key:
GET /api/push/key
Register a browser subscription:
POST /api/push/subscribe
Content-Type: application/json
The published OpenAPI Subscription schema currently documents an
endpoint string. If the browser implementation sends additional
subscription fields, follow the actual DTO and controller contract.
OpenAPI contract notes
- The OpenAPI document currently reports generic object responses for
  several endpoints; it does not fully describe every response
  property.
- The chat POST request schema appears inconsistent with the purpose
  of the endpoint, as noted above.
- The Subscription schema only exposes endpoint in the published
  document.
- This reference reflects the uploaded OpenAPI snapshot. The running
  Swagger UI is the best place to inspect the contract exposed by the
  currently running backend.
API match-day route map
/api/health                         ── Ground status
/api/auth/*                         ── Fan entry & identity
/api/matches                        ── Match fixtures
/api/matches/{id}                   ── Live scoreboard snapshot
/api/matches/{id}/balls             ── Ball-by-ball archive & replay
/api/matches/{id}/summary           ── Innings summary
/api/matches/{id}/scorecard         ── Full scorecard
/api/matches/{id}/lineups           ── Team lineups
/api/players/{playerId}             ── Player card and statistics
/api/matches/{id}/ask               ── Ask the analyst
/api/matches/{id}/chat              ── Fan conversation
/api/matches/{id}/predictions       ── Over-run predictions
/api/matches/{id}/leaderboard       ── Prediction standings
/api/matches/{id}/favourite         ── Current vote / cast vote
/api/matches/{id}/favourites        ── Favourite-player standings
/api/matches/{id}/simulate          ── Admin match controls
/api/push/*                         ── Browser push notifications
Live WebSocket feed
Local: ws://localhost:8087/ws
Live: wss://krickbuzz-sepp.onrender.com/ws

Connect with a match ID and the last sequence already processed:
wss://krickbuzz-sepp.onrender.com/ws?matchId=demo&since=0
A simplified ball event:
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
Other event types include:

  Event           Purpose
  heartbeat     Latest known sequence and server timestamp
summary       Innings summary and highlights
over_scored   Completed-over prediction scoring
leaderboard   Updated leaderboard
chat          Accepted chat message

Client recovery pattern
1. Store the highest seq received for the match.
2. Reconnect with matchId and since=<last-seq>.
3. Process replayed deliveries.
4. Continue consuming new events.
Security model
  Control              Implementation
  Authentication       Stateless JWT
Password storage     BCrypt, strength 12
Token lifetime       24 hours
Authorization        FAN and ADMIN roles
Simulator controls   ADMIN only
Browser access       Configurable CORS
Request protection   Rate limits on login and Ask
Chat protection      Per-user message rate limit and moderation

Never commit JWT secrets, OAuth credentials, LLM API keys, VAPID private
keys, production database passwords, or real user tokens.
Data model
Flyway migrations live in src/main/resources/db/migration/.
  Migration                              Creates / updates
  V1__users_matches_players.sql        Users, matches, player roster

  V2__balls_predictions.sql            Ball records and predictions

  V3__chat_sim_commands_oauth.sql      Chat, simulator commands, OAuth
exchange data
V4__seed_demo_match_and_roster.sql   Demo match and roster seed data
Core entities include User, Match, Player, Ball,
ScoreSnapshot, Prediction, ChatMessage, SimCommand, and
OAuthLoginCode.

PostgreSQL stores durable application state. Redis supports
event fan-out, viewer presence, and push-subscription storage.
Run with Docker
Start local infrastructure:
docker compose up -d
The production Compose file also defines the backend container:
docker compose -f docker-compose.prod.yml up -d --build
Optional Cloudflare Tunnel profile:
docker compose -f docker-compose.prod.yml --profile tunnel up -d --build
The Dockerfile uses a multi-stage Java 21 build and runs the final image
as a non-root user. Provide production secrets through the environment;
do not reuse local Compose credentials.
Deployment
The deployed service is hosted at https://krickbuzz-sepp.onrender.com.
  Purpose                             URL
  API                                 https://krickbuzz-sepp.onrender.com

  Health                              /api/health

  Actuator                            /actuator/health

  WebSocket                           wss://krickbuzz-sepp.onrender.com/ws

  Swagger UI (local)                  http://localhost:8087/swagger-ui/index.html
OpenAPI JSON (local)                http://localhost:8087/v3/api-docs
For a new deployment, configure PostgreSQL, Redis, JWT secret, frontend
CORS origin, frontend redirect URL, and the service port (8087). Add
OAuth, LLM, and VAPID settings only when those features are enabled.
🚦 Match-day operational checklist
Before exposing a match environment, verify the pieces that keep the
feed reliable:
- [ ] PostgreSQL is reachable and Flyway migrations have completed.
- [ ] Redis is reachable from every backend instance.
- [ ] JWT_SECRET is a strong, private value.
- [ ] The frontend origin is included in the CORS configuration.
- [ ] WebSocket connections reach /ws through the hosting proxy.
- [ ] Clients reconnect with their last processed sequence.
- [ ] Optional OAuth, LLM, and VAPID settings are configured only when
  those features are enabled.
- [ ] Simulator controls are available only to administrators.
Tests
Run the test suite:

Windows
.\mvnw.cmd test
macOS / Linux
./mvnw test
Test coverage includes scoring and prediction logic, delivery/over
calculations, simulator behaviour, API contract behaviour, WebSocket
load-test support, and PostgreSQL integration through Testcontainers.

A Postman collection is included as krikbuzz.postman_collection.json.
Set its baseUrl to http://localhost:8087 for local testing or the
live API URL for deployed testing. Remove embedded credentials and use
local environment variables before sharing the collection.
Project layout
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
Troubleshooting
  Issue                               Check
  PostgreSQL connection fails         Database status and DB_URL,
DB_USER, DB_PASSWORD

  Redis connection fails              Redis status, REDIS_HOST, and
REDIS_PORT

  Flyway migration fails              Database connectivity and migration
history

  Hibernate schema validation fails   Ensure Flyway schema matches entity
mappings

  401 Unauthorized                  JWT presence, validity, expiry, and
Bearer format

  403 Forbidden                     Confirm the account has the
required role

  CORS error                          Add the exact frontend origin to
CORS_ALLOWED_ORIGINS

  WebSocket does not connect          Check URL, matchId, and since

  AI output is unavailable            Check provider keys, model names,
limits, and provider status

  Push is not delivered               Check VAPID configuration and
browser subscription
Demo match does not advance         Check simulator settings, match ID,
and simulator guard
Contributing
1. Fork the repository.
2. Create a focused branch.
3. Keep business logic in the appropriate service.
4. Add or update tests for behaviour changes.
5. Run ./mvnw test (or .\mvnw.cmd test on Windows).
6. Open a pull request with the change, motivation, and verification
   steps.
For API changes, update the API documentation and Postman collection
alongside the implementation.
License
The project license is available in the repository root:
LICENSE.
::: {align="center"}
`<img src="https://capsule-render.vercel.app/api?type=waving&color=0:00C2A8,50:123B5D,100:07111F&height=120&section=footer&animation=fadeIn" width="100%" alt="Decorative footer" />`{=html}

**From the first ball to the final over --- every moment stays in play.
🏏**

[Live API](https://krickbuzz-sepp.onrender.com) ·
[Repository](https://github.com/Shashank07-debug/Krickbuzz)
:::