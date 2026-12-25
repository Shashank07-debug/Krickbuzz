<h1 align="center">🏏 KRIKBUZZ LIVE — Frontend</h1>

<p align="center">
  <strong>Every delivery. Every boundary. Every wicket. Feel the game live.</strong>
</p>

<p align="center">
  A cricket-first, real-time match experience powered by React 19, TypeScript, GSAP 3, and WebSockets.
</p>

<p align="center">
  <a href="https://github.com/Shashank07-debug/Krickbuzz">Main Repository</a> ·
  <a href="https://github.com/iart-ai/motion-skills">iArt Motion Skills</a> ·
  <a href="https://github.com/iart-ai/web-animation-skills">Web Animation Skills</a> ·
  <a href="https://github.com/iart-ai/motion-design-skills">Motion Design Skills</a>
</p>

---

## 🏟️ About Krikbuzz

**Krikbuzz Live** is the frontend application for Krikbuzz—a real-time cricket experience designed to bring the electricity of a live floodlit stadium into a modern, interactive interface.

Rather than displaying scores as static numbers, Krikbuzz transforms every delivery into a visceral moment. From a crisp dot ball to a towering six, a shattering wicket, a nail-biting DRS review, or a dramatic Super Over, the interface uses cricket-inspired motion and visual craft to communicate what is happening on the pitch.

### Design Philosophy

- **Live First:** Scores, overs, innings, and match events remain the primary focus.
- **Cricket Everywhere:** Every component follows a cricket-inspired visual language—pitches, seams, stumps, bails, and stadium floodlights.
- **Motion With Meaning:** Animations communicate match momentum and outcomes rather than decorating the interface.
- **Fan Participation:** Live predictions, match chat, and interactive crowd reactions keep fans engaged between balls.
- **60fps Performance:** GPU-composited transitions (`transform`, `opacity`, SVG paths) without compromising live WebSocket throughput.
- **Accessibility:** Tiered `prefers-reduced-motion` support and screen-reader live announcements for every event.

---

## ✨ Features

| Feature | Description |
| :--- | :--- |
| **Live Scoreboard** | Real-time runs, wickets, overs, and run rate with rolling broadcast digits |
| **Ball-by-Ball Feed** | Delivery history with cricket-specific formatting and event badges |
| **Over Strip** | Visual ball-by-ball timeline of deliveries, boundaries, wickets, and extras |
| **Live Updates** | Sequence-aware WebSocket match updates with backfill and auto-reconnect |
| **Predictions** | Predict the next over's run bucket with animated win feedback |
| **Fan Chat** | Match-specific live chat room |
| **Ask Krikbuzz** | Ask questions about the ongoing match |
| **Statistics** | Run worm, over charts, and batting statistics |
| **Authentication** | Email/password and Google OAuth flow |
| **Admin Dashboard** | Match simulator controls for triggering live events |
| **PWA** | Installable app with offline metadata fallback and update prompt |
| **Motion Engine** | GSAP 3 + SVG event-driven cricket broadcast animations |
| **Audio & Haptics** | Optional stadium sound effects and vibration feedback |

---

## 🎬 Cricket Motion Engine

Krikbuzz uses **GSAP 3**, `@gsap/react`, SVG motion, and CSS animations to power an event-driven cricket broadcast experience. Incoming WebSocket match events are evaluated by `dispatchEffect.ts` and mapped to layered animations via `effectController.ts` and `useMotionStore.ts`.

### Three-Layer Motion Architecture

Inspired by **`motion-art-direction`** and **`animation-principles`** from [iart-ai/motion-skills](https://github.com/iart-ai/motion-skills):

1. **Hero Layer (High Drama):** Boundaries, wickets, hat-tricks, milestones, innings breaks, DRS verdicts, and match wins.
2. **Support Layer (Continuity):** Rolling score digits, ball-slot delivery indicators, batter/bowler swaps, and over summaries.
3. **Texture Layer (Atmosphere):** Subtle stadium floodlight ambience, pitch-side sheen, live indicator pulse, and loading states.

### Animation Catalog

#### 1. Deliveries & Scoring Shots

| Event | Animation | Layer | Timing |
| :--- | :--- | :--- | :--- |
| **New Delivery** | Ball-slot slam animation in the `OverStrip` | Support | `180–260ms` |
| **Score Update** | Broadcast-style rolling scoreboard digits (`ScoreDigitRoll`) | Support | `180–350ms` |
| **Dot Ball** | Subtle crisp thud, pulsing hollow dot marker, slight seam settle | Support | `180–260ms` |
| **Single (1)** | Quick horizontal nudge, single tick pulse on scoreboard | Support | `180–240ms` |
| **Double (2)** | Two-beat shuttle arc across mini pitch line + paired score bump | Support | `260–380ms` |
| **Triple (3)** | Three-step staggered sprint pulse with progressive run counter | Support | `320–450ms` |
| **FOUR** | Neon signal-colour wipe (`#D7FF3E`), SVG ball streaking along pitch-to-rope vector path, turf spark trail, and animated `FOUR` kinetic typography | Hero | `650–950ms` |
| **SIX** | Parabolic ball-arc launch, floodlight flare, amber flash (`#FFB020`), radial burst, camera-punch scale, and oversized `SIX` celebration | Hero | `800–1,100ms` |
| **Overthrow / 5 Runs** | Bonus arc ricochet with `+4` / `+1` staggered kinetic badge | Support | `400–600ms` |
| **Dead Ball** | Soft fade-out cancel sweep with muted diagonal line indicator | Support | `200–300ms` |

#### 2. Extras & Bowling Discipline

| Event | Animation | Layer | Timing |
| :--- | :--- | :--- | :--- |
| **Wide Ball (WD)** | Horizontal stretch indicator outside tramlines in Info Blue (`#46C8FF`) + `+1` slide | Support | `280–400ms` |
| **No Ball (NB)** | Overstepped popping-crease SVG line flash + amber/blue alert badge | Support | `320–450ms` |
| **Free Hit** | Glowing signal-ring halo locked onto the next delivery slot until bowled | Texture / Support | Loop |
| **Bye / Leg Bye (B / LB)** | Crisp slip-through badge flip with muted blue underline | Support | `220–320ms` |
| **Maiden Over** | Silver-chalk stamped `MAIDEN` badge + clean sweep across 6 empty/dot slots | Support | `500–750ms` |
| **Bouncer / Beamer Alert** | Steep rising seam-ball SVG trajectory arc with rapid speed-line flicker | Support | `260–360ms` |

#### 3. Dismissals & Wicket Drama

| Event | Animation | Layer | Timing |
| :--- | :--- | :--- | :--- |
| **Wicket Impact** | Breaking SVG stumps, flying bails, red impact overlay (`#FF453A`), and crisp scoreboard micro-shake | Hero | `1,000–1,400ms` |
| **Bowled** | Full SVG stump cartwheel, glowing LED bail pop, pitch-impact shockwave | Hero | `1,000–1,400ms` |
| **Caught / Caught Behind** | Snap-ring focus catch burst + crisp flash outline | Hero | `850–1,200ms` |
| **LBW** | Broadcast ball-tracking line sweep hitting the stumps outline + red `OUT` stamp | Hero | `1,000–1,350ms` |
| **Run Out** | Racing batter bar vs. thrown ball path converging on flashing stumps | Hero | `950–1,300ms` |
| **Stumped** | Ultra-fast bail lift + keeper glove flash | Hero | `800–1,100ms` |
| **Golden Duck / Duck** | Brief dimmed spotlight + minimal feathered duck badge slide on dismissal | Support | `550–750ms` |
| **Hat-Trick Ball** | Pulsing tension vignette and `HAT-TRICK BALL` ticker around scoreboard | Texture / Support | Loop |
| **Hat-Trick Achieved** | Three-stage escalating wicket cascade (`1 · 2 · 3`), floodlight strobe (reduced-motion safe) | Hero | `1,400–2,000ms` |

#### 4. Batting, Bowling & Partnership Milestones

| Event | Animation | Layer | Timing |
| :--- | :--- | :--- | :--- |
| **Fifty (50)** | Raised SVG bat silhouette, chalk/signal shimmer wipe, rolling `50` counter | Hero | `900–1,300ms` |
| **Century (100)** | Cinematic golden/amber arc, helmet-raise emblem, staggered kinetic `100` | Hero | `1,200–1,800ms` |
| **Double Century (200)** | Extended stadium burst with dual-ring halo and trophy emblem | Hero | `1,500–2,000ms` |
| **50 / 100 Partnership** | Dual-line convergence connecting both batters' mini bars | Support | `600–850ms` |
| **5-Wicket Haul (5-fer)** | Five-ball staggered slam into a fiery wicket ring badge | Hero | `1,100–1,500ms` |
| **Fastest 50 / 100 Badge** | Speed-ramp horizontal blur sweep with ball-count pill | Support | `650–900ms` |

#### 5. Match State & Broadcast Transitions

| Event | Animation | Layer | Timing |
| :--- | :--- | :--- | :--- |
| **Over End** | Animated over-summary card transition | Support | `350–550ms` |
| **New Batter / Bowler** | Broadcast lower-third card slide with subtle diagonal wipe | Support | `300–450ms` |
| **Powerplay Start / End** | Field-circle ring expansion/contraction SVG overlay + `POWERPLAY` tag | Support | `500–750ms` |
| **Strategic Timeout / Drinks** | Calm ambient floodlight dim with centered minimal progress ribbon | Texture | `400–600ms` |
| **DRS Review Pending** | Scanning radar bar sweeping across `REVIEW` indicator | Support | Loop |
| **DRS Verdict (`OUT` / `NOT OUT` / Umpire's Call)** | Crisp split-wipe stamp reveal in Wicket Red, Signal Green, or Amber | Hero | `700–1,000ms` |
| **Innings Break** | Broadcast-style vertical wipe transitioning scoreboard summary & target card | Hero | `800–1,200ms` |
| **Target Chase Pressure** | Subtle RRR gauge glow shifting smoothly toward Amber/Red as balls shrink | Texture | `300–500ms` |
| **Last Over Thriller** | Tightening pulse border on scoreboard + `6 BALLS REMAINING` micro-banner | Texture | Loop |
| **Super Over** | High-contrast diagonal clash transition resetting mini over strip | Hero | `1,000–1,500ms` |
| **Match Won / Final Ball** | Grand confetti/spark reveal, winning margin kinetic lockup, final score settle | Hero | `1,400–2,000ms` |

#### 6. Fan Engagement, Micro-Interactions & Stadium Atmosphere

| Element | Animation | Layer | Timing |
| :--- | :--- | :--- | :--- |
| **Prediction Win** | Confetti particle burst and animated points counter | Hero | `800–1,200ms` |
| **Cheer / Reaction Burst** | Interactive crowd particle celebration with floating SVG mini bats, balls, and flames | Support | `500–900ms` |
| **Floodlight Ambience** | Ultra-subtle slow-drifting SVG radial light cones behind the scoreboard | Texture | Ambient |
| **Live Dot Indicator** | Organic breathing pulse synced with active WebSocket state | Texture | Loop |
| **Loading State** | Stadium-style loading indicators | Texture | Loop |
| **Tab Switching** | Shared-element sliding underline pill with spring-like ease-out | Support | `180–260ms` |
| **Run Worm Chart Draw** | SVG stroke draw-on animation for innings curves with hover snap tooltips | Support | `500–800ms` |
| **Button Press / Tactile Feedback** | Scale `0.97` snap press + subtle rim highlight | Support | `100–160ms` |

---

### Animation Timing & Physics Guidelines

| Interaction Type | Target Duration | Easing Approach |
| :--- | :--- | :--- |
| **Button / Micro-interactions** | `100–200ms` | Crisp snap (`power2.out`) |
| **Score & Delivery Updates** | `180–350ms` | Fast settle (`power3.out`) |
| **UI & Tab Transitions** | `200–400ms` | Smooth deceleration (`expo.out`) |
| **Boundary Celebrations (4/6)** | `650–1,100ms` | Anticipation + elastic punch |
| **Wicket Celebrations** | `1,000–1,400ms` | Hard impact + gravity follow-through |
| **Milestones, Hat-tricks & Match Win** | `800–2,000ms` | Staggered multi-stage timeline |

**Rules of the Engine:**
- Animate only GPU-friendly properties (`transform`, `opacity`, SVG `strokeDashoffset`) to maintain **60/120fps**.
- Clean up all GSAP timelines and `gsap.context()` instances on unmount.
- Never replay historical boundary, wicket, or milestone animations during initial bootstrap, reconnect, or backfill.
- Never block scoreboard controls or tab navigation with celebrations.
- Degrade gracefully under `prefers-reduced-motion` (preserve color/text meaning without aggressive shaking, zooming, or strobing).

---

## 🎨 FLOODLIGHT Design System

The frontend uses a dark, night-match stadium palette.

| Token | Hex | Purpose |
| :--- | :--- | :--- |
| **Pitch** | `#07100C` | Main background |
| **Surface** | `#101C16` | Cards and panels |
| **Raised Surface** | `#16261E` | Elevated elements |
| **Chalk** | `#F4F7F2` | Primary text |
| **Muted** | `#9DB0A3` | Secondary text |
| **Signal** | `#D7FF3E` | Live state and fours |
| **Six** | `#FFB020` | Sixes and milestones |
| **Wicket** | `#FF453A` | Wickets and dismissals |
| **Info** | `#46C8FF` | Extras, DRS, and info |

### Typography

- **Big Shoulders Display** — scoreboard numerals and hero headings.
- **Archivo** — interface text and tabs.
- **JetBrains Mono** — cricket statistics, strike rates, and metadata.

---

## 🧰 Technology Stack

| Technology | Usage |
| :--- | :--- |
| **React 19** | UI framework |
| **TypeScript 5** | Type safety |
| **Vite 6** | Build tooling |
| **Tailwind CSS 4** | Utility-first styling |
| **React Router 7** | Navigation |
| **TanStack Query 5** | Server-state & query management |
| **Zustand 5** | Live match, auth, and motion state |
| **GSAP 3 + `@gsap/react`** | Cricket animation engine |
| **Phosphor Icons** | Icon library |
| **Fontsource** | Self-hosted typography |
| **vite-plugin-pwa** | Progressive Web App support |
| **Vitest & Testing Library** | Unit & component testing |

---

## 🗂️ Project Structure

```text
krikbuzz-frontend/
├── public/
├── src/
│   ├── components/
│   │   ├── dev/
│   │   │   └── EffectsDevPanel.tsx
│   │   ├── effects/
│   │   │   ├── MatchEffects.tsx
│   │   │   └── PredictionConfetti.tsx
│   │   ├── tabs/
│   │   │   ├── AskTab.tsx
│   │   │   ├── ChatTab.tsx
│   │   │   ├── PredictTab.tsx
│   │   │   └── StatsTab.tsx
│   │   ├── BallFeed.tsx
│   │   ├── BottomNav.tsx
│   │   ├── CheerButton.tsx
│   │   ├── EffectErrorBoundary.tsx
│   │   ├── OverStrip.tsx
│   │   ├── PwaUpdatePrompt.tsx
│   │   ├── Scoreboard.tsx
│   │   └── ScoreDigitRoll.tsx
│   ├── fixtures/
│   ├── hooks/
│   │   ├── useLiveMatch.ts
│   │   └── useReducedMotion.ts
│   ├── lib/
│   │   ├── api.ts
│   │   ├── audioHaptics.ts
│   │   ├── authRedirect.ts
│   │   ├── ballFormat.ts
│   │   ├── ballStoreLogic.ts
│   │   ├── dispatchEffect.ts
│   │   ├── effectController.ts
│   │   ├── liveMatchClient.ts
│   │   ├── predictionLogic.ts
│   │   ├── scorecardCache.ts
│   │   └── statsLogic.ts
│   ├── pages/
│   │   ├── AdminPage.tsx
│   │   ├── AuthCallbackPage.tsx
│   │   ├── LoginPage.tsx
│   │   ├── MatchPage.tsx
│   │   ├── PlaceholderPage.tsx
│   │   └── SignupPage.tsx
│   ├── stores/
│   │   ├── useAuthStore.ts
│   │   ├── useMatchStore.ts
│   │   └── useMotionStore.ts
│   ├── test/
│   ├── types/
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 🧭 Application Routes

| Route | Description |
| :--- | :--- |
| `/` | Redirects to the demo match |
| `/match/:id` | Live match centre |
| `/login` | User authentication |
| `/signup` | Account registration |
| `/auth/callback` | Google OAuth callback |
| `/admin` | Admin match simulator |

Match page tabs: **Feed** · **Predict** · **Chat** · **Ask** · **Stats** (selectable via the `?tab=` URL parameter).

---

## 🔄 Live Match Architecture

1. The match page loads using the match identifier.
2. Initial match state is fetched via the HTTP API.
3. The WebSocket client connects to the live backend stream.
4. Incoming deliveries are validated and processed in **sequence order**.
5. The Zustand match store (`useMatchStore`) updates the match state.
6. `Scoreboard`, `BallFeed`, and `OverStrip` react smoothly to updates.
7. `dispatchEffect.ts` filters eligible live events (ignoring historical backfill/bootstrap).
8. `useMotionStore` triggers the matching GSAP animation inside `MatchEffects`.

**Reliability guarantees:** connection state tracking, automatic reconnection, missing-delivery backfill, sequence-aware deduplication, cached match snapshots, offline indicators, and manual retry.

---

## 🔌 Environment Configuration

| Variable | Default | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `https://krickbuzz-sepp.onrender.com` | Backend HTTP URL |
| `VITE_WS_URL` | `wss://krickbuzz-sepp.onrender.com` | Backend WebSocket URL |
| `VITE_GOOGLE_ENABLED` | `false` | Enables Google OAuth button in UI |

Create a `.env` file inside `krikbuzz-frontend/` for local development:

```env
VITE_API_URL=http://localhost:8080
VITE_WS_URL=ws://localhost:8080
VITE_GOOGLE_ENABLED=false
```

> **Security:** Never place private keys, OAuth client secrets, database credentials, or backend-only secrets in Vite environment variables.

---

## 🚀 Getting Started

### Prerequisites

- Node.js 20+
- npm
- Krikbuzz backend running for live data

### Setup

```bash
# 1. Clone the repository
git clone [https://github.com/Shashank07-debug/Krickbuzz.git](https://github.com/Shashank07-debug/Krickbuzz.git)

# 2. Navigate to the frontend
cd Krickbuzz/krikbuzz-frontend

# 3. Install dependencies
npm install

# 4. Start the development server
npm run dev
```

Open `http://localhost:5173`.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite development server |
| `npm run build` | Run TypeScript checks and build for production |
| `npm run preview` | Preview the production build locally |
| `npm run typecheck` | Run TypeScript typechecking |
| `npm test` | Run Vitest test suite |
| `npm run test:watch` | Run Vitest in watch mode |

### Development Animation Stress Fixture

Preview and test animations without waiting for live deliveries:

```text
/match/demo?fixture=stress
```

Use the built-in `EffectsDevPanel` to fire and tune individual cricket events directly.

---

## 📲 Progressive Web App

Configured with `vite-plugin-pwa`:
- Standalone display mode and portrait orientation
- Custom FLOODLIGHT theme colors
- Service worker with asset precaching and update prompt (`PwaUpdatePrompt`)
- Network-first caching for read-only match metadata with offline fallback
- Authentication and push endpoints excluded from offline caching

Deploy over **HTTPS** with SPA fallback routed to `index.html`.

---

## 🧑‍🎨 iArt Motion Skills Integration

Install the open-source [iart-ai/motion-skills](https://github.com/iart-ai/motion-skills) packs into your AI coding agent (Claude Code, Cursor, Codex, etc.):

```bash
npx skills add iart-ai/motion-skills
npx skills add iart-ai/web-animation-skills
npx skills add iart-ai/motion-design-skills
```

### Recommended Skills for Krikbuzz

| Skill | Pack | How It Applies to Krikbuzz |
| :--- | :--- | :--- |
| `motion-art-direction` | `motion-design-skills` | Unified broadcast language, pacing, hierarchy, and restraint |
| `animation-principles` | `motion-design-skills` | Anticipation, arcs, impact, follow-through, and natural easing |
| `color-motion` | `motion-design-skills` | Clean FLOODLIGHT color transitions for boundaries, wickets, and extras |
| `logo-animation` | `motion-design-skills` | Splash stinger and match-load reveal animations |
| `motion-background` | `motion-design-skills` | Subtle looping stadium floodlight atmosphere |
| `gsap-web` | `web-animation-skills` | Timeline orchestration, staggers, and React cleanup |
| `svg-animation` | `web-animation-skills` | Stroke draw-on for run worms, ball paths, stumps, bails, and bats |
| `60fps-animation` | `web-animation-skills` | Keeping every celebration locked to `transform` and `opacity` |
| `accessible-animation` | `web-animation-skills` | Tiered `prefers-reduced-motion` fallbacks without losing meaning |
| `micro-interaction` | `web-animation-skills` | Tactile buttons, tabs, cheer pops, and over-strip slot feedback |

> These skills provide agent-side implementation craft—they do not add runtime bundle bloat to your production frontend.

### Recommended Agent Prompt

Use this prompt with your coding agent after installing the skills above:

```text
You are upgrading the Krikbuzz Live cricket frontend motion engine.

First, audit the existing animation architecture:
- src/lib/dispatchEffect.ts
- src/lib/effectController.ts
- src/stores/useMotionStore.ts
- src/components/effects/MatchEffects.tsx
- src/components/ScoreDigitRoll.tsx
- src/components/OverStrip.tsx

Apply these iArt Motion Skills:
- motion-art-direction
- animation-principles
- gsap-web
- svg-animation
- 60fps-animation
- accessible-animation
- micro-interaction
- color-motion

Goal: Deliver a premium live TV cricket broadcast experience without adding unnecessary animation libraries.

Requirements:
1. Ensure cricket-specific animations cover dot balls, singles, doubles, triples, wides, no-balls, byes, leg byes, and maiden overs.
2. Cover dismissal variations: bowled (cartwheeling stumps & flying bails), caught, LBW (ball-tracking sweep), run out, and stumped.
3. Cover milestone celebrations for 50s, 100s, 5-wicket hauls, hat-trick balls, and hat-tricks.
4. Cover broadcast transitions for powerplays, DRS reviews/verdicts, innings breaks, Super Overs, and match completion.
5. Include subtle SVG stadium floodlight ambience and run-worm stroke draw-on animations.
6. Use crisp SVG assets for cricket equipment (bat, stitched ball, stumps, bails, popping crease, field circle).
7. Apply realistic physics: anticipation, parabolic arcs, impact punch, gravity follow-through, and staggered reveals.
8. Strictly preserve the FLOODLIGHT design system tokens.
9. Never replay historical animations during bootstrap, reconnect, or backfill.
10. Respect prefers-reduced-motion with graceful, non-blocking fallbacks.
11. Keep audio and haptics opt-in.
12. Animate only transform, opacity, and SVG stroke properties for 60fps mobile performance.
13. Add unit tests for every event dispatch path and run typecheck, tests, and build.
```

---

## ♿ Accessibility & 🔐 Security

**Accessibility**
- Semantic HTML, keyboard-visible focus rings, and touch-friendly controls
- Screen-reader live regions for deliveries, boundaries, and wickets
- Graceful `prefers-reduced-motion` support
- Text labels paired with every color/animation cue
- Opt-in sound and vibration

**Security**
- Auth state managed through `useAuthStore`
- Admin routes and controls require an authenticated admin account (backend authorization remains authoritative)
- Post-login redirect URLs validated against open redirects
- Zero private secrets exposed in frontend configuration

---

## 🛠️ Troubleshooting

- **Live score not updating:** Verify backend availability, check `VITE_API_URL` / `VITE_WS_URL`, inspect browser DevTools Network/WS frames, and retry connection.
- **Google OAuth unavailable:** Confirm `VITE_GOOGLE_ENABLED=true`, backend OAuth credentials, and matching redirect callback URLs.
- **Port `5173` already in use:** Stop the existing Vite dev server before restarting.
- **PWA serving stale assets:** Accept the update prompt and refresh the page.

---

## 🤝 Contributing

1. Create a feature branch.
2. Follow the existing component and store architecture.
3. Preserve WebSocket sequence and non-replay semantics.
4. Add Vitest tests for new logic and animation dispatch paths.
5. Maintain `prefers-reduced-motion` and 60fps performance standards.
6. Run `npm run typecheck`, `npm test`, and `npm run build` before opening a PR.
7. Attach screenshots or short recordings for visual or animation changes.

---

## 📄 License

Refer to the repository's `LICENSE` file. If no license is present, confirm licensing terms before redistributing the source.

<p align="center">
  <strong>Built for the moments that make cricket.</strong><br />
  🏏 <strong>KRIKBUZZ LIVE</strong>
</p>