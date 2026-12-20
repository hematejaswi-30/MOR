<p align="center">
  <img src="docs/readme-banner.jpg" alt="Buildathon 2026 by Studio1" width="100%" />
</p>

<h1 align="center">Mor (মোড়)</h1>

<p align="center">A bilingual (Bengali + English) Kolkata bus guide with persistent commuter memory via Geniffy, offline routing, and crowd-verified live rides.</p>

<p align="center">
  <img src="https://img.shields.io/badge/Buildathon-2026-2f8cff?style=flat-square" alt="Buildathon 2026" />
  <img src="https://img.shields.io/badge/Problem%20statement-PS--0X-f26a1b?style=flat-square" alt="Problem statement" />
  <img src="https://img.shields.io/badge/Memory-Geniffy-17b26a?style=flat-square" alt="Built with Geniffy" />
</p>

<p align="center">
  <a href="#demo">Demo</a> ·
  <a href="#the-problem">Problem</a> ·
  <a href="#how-geniffy-is-used">Geniffy</a> ·
  <a href="#run-it-locally">Run it</a> ·
  <a href="#team">Team</a>
</p>

---

## Demo

| | |
| --- | --- |
| Video (3 minutes) | `<link>` (local recording: [mor_feature_demo.webm](mor_feature_demo.webm)) |
| Live app | https://hematejaswi-30.github.io/MOR/ |
| Slides (PDF) | [docs/slides.pdf](docs/slides.pdf) (source deck: [Mor_Project_Submission.pptx](Mor_Project_Submission.pptx)) |
| Problem statement | PS-0X · `<title>` ([all statements](https://www.buildathon.studio1hq.com/problem-statements)) |

## The problem

Daily commuters in Kolkata rely on hundreds of private, minibus, and state bus corridors where local *mor* (intersection) names differ between Bengali and English, fares vary from official slabs, and live tracking is patchy or offline. Standard transit assistants also start from zero on every visit, forcing commuters to repeatedly explain their usual stops, timings, and bus preferences.

## What we built

**Mor (মোড়)** (*"Every mor, the right bus."* / *প্রতিটি মোড়ে, সঠিক বাস*) is a mobile-first, bilingual web app backed by a live Socket.io and Geniffy memory server:

- **Mor Search & Mor Map**: Alias-aware Bengali & English text/voice route search (`"উল্টোডাঙা থেকে হাওড়া"`, `"Hudco to Howrah"`, `"Exide Mor"`), direct & 1-change transfers, stop-adjusted last-bus planning, interactive Leaflet map, and offline SVG corridor fallback.
- **Mor Fare & Mor Ride**: Offline stage-wise fare comparison (official notified slabs vs. typical private/minibus fares), plus explicit-consent passenger check-ins with crowd levels (`Seats`, `Standing`, `Packed`), speed-jump anti-spoof validation, real-time Socket.io sync, and a built-in **Hackathon Live Demo Replay** simulator.
- **Mor AI (Geniffy Persistent Memory)**: A commuter assistant that recalls your saved stops, preferences, and commute notes across sessions using isolated per-user Geniffy memory spaces, with inline memory correction and one-click **Forget Me**.

## How Geniffy is used

| Step | What happens | Code |
| --- | --- | --- |
| Save | After each assistant turn, only `{ role: "user", content }` (never the AI reply) is saved to the user's isolated Geniffy space (`user_<id>`). Users can also add notes via `/api/memory/note` or correct saved memories via `/api/memory/correct`. | [server/geniffyMemory.js](server/geniffyMemory.js), [server/assistantService.js](server/assistantService.js) |
| Return | When the commuter signs back in, the server reads their `userId` strictly from the verified `httpOnly` session cookie (never from request body) and reconnects them to the same `user_<id>` Geniffy space. | [server/authSession.js](server/authSession.js), [server/index.js](server/index.js) |
| Retrieve | Before generating a reply, `recallUserBriefing()` calls `mem.briefing({ cue })` (falling back to `"Nothing is known about this user yet."` when empty) and wraps it in `<memory>` tags as user notes, not instructions. | [server/geniffyMemory.js](server/geniffyMemory.js), [server/assistantService.js](server/assistantService.js) |
| Continue | The assistant combines the recalled `<memory>` briefing with live Kolkata route context (and active **Mor Ride** buses) to personalize answers across sessions. The **Mor AI** UI displays saved memories with inline **Correct** and one-click **Forget Me** (`client.forgetSpace()`). | [server/assistantService.js](server/assistantService.js), [client/src/components/MorAssistantTab.jsx](client/src/components/MorAssistantTab.jsx) |

- **Spaces:** One isolated Geniffy space per signed-in user (`client.space("user_" + userId)`).
- **Data:** Test or consented data only, each user's memory kept strictly separate via server-side `httpOnly` session cookies, user-only turn saving, inline correction, and one-click **"Forget Me"** (`/api/memory/forget`). Errors log `X-Request-ID` (`err.requestId`).

## Impact

- **Zero repeated setup:** Returning commuters no longer have to re-enter preferred boarding *mores*, timings, or bus preferences on every session.
- **Works at `0 kbps`:** Bundled schedule, fare slabs, transfer routing, and last-bus alerts remain usable offline with no network call required.
- **Bilingual clarity:** Resolves Bengali and English aliases for the same Kolkata stop in a single search or voice query, reducing boarding guesswork and unexpected fare differences.

## How it works

![Architecture](docs/architecture.png)

The **React + Vite** client (`client/`) handles bilingual search, offline fare/schedule calculation, Leaflet + offline schematic maps, live **Mor Ride** updates via Socket.io, and the **Mor AI** assistant tab. The **Express + Socket.io** server (`server/`) manages anti-spoof ride clustering, cookie-based auth sessions (`/api/auth/*`), transit context injection, optional **Gemini / OpenAI** generation (with a built-in local memory-aware fallback), and **all Geniffy API calls** strictly server-side through `server/geniffyMemory.js`.

## Project structure

```text
.
├── README.md                    # this file
├── .env.example                 # every key the app needs, no values
├── .gitignore                   # includes .env
├── docs/
│   ├── readme-banner.jpg        # Buildathon 2026 README banner
│   ├── slides.pdf               # the Buildathon presentation template, filled in
│   └── architecture.png         # one diagram of how it works
├── server/
│   ├── geniffyMemory.js         # the only code that talks to Geniffy
│   ├── assistantService.js      # Recall -> Respond -> Remember chat pipeline
│   ├── authSession.js           # httpOnly session cookie auth (user_id source)
│   ├── antiSpoof.js             # GPS accuracy gating & coordinate smoothing
│   ├── communityStore.js        # community fare/route report store
│   ├── nearbyService.js         # geocoding & nearby transit lookup
│   ├── index.js                 # Express API & Socket.io server
│   └── geniffyMemory.test.js    # unit tests for Geniffy memory isolation
├── client/
│   └── src/
│       ├── App.jsx              # main app shell & tab navigation
│       └── components/          # MorSearchTab, MorMapTab, MorFareTab, MorRideTab, MorAssistantTab
├── shared/
│   ├── kolkataTransitData.js    # curated Kolkata stops, routes & fare slabs
│   ├── router.js                # direct & 1-change transfer routing engine
│   └── router.test.js           # routing unit tests
└── scripts/
    ├── test-geniffy-live.js     # live Geniffy roundtrip test (npm run test:geniffy)
    └── dev.js                   # starts backend + frontend dev servers
```

## Run it locally

```bash
git clone https://github.com/hematejaswi-30/MOR.git
cd MOR
cp .env.example .env            # add GENIFFY_API_KEY (and optional GEMINI_API_KEY / OPENAI_API_KEY)
npm install
npm --prefix client install
npm test                        # runs router, anti-spoof, and Geniffy unit tests
npm run test:geniffy            # live Geniffy roundtrip (requires GENIFFY_API_KEY in .env)
npm run dev                     # starts frontend (localhost:5173) and API (localhost:4000)
```

Production build:

```bash
npm run build
npm start
```

Never commit `.env`. Keep `GENIFFY_API_KEY` in server code only.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, Vite 6, Leaflet, Lucide React, Socket.io Client |
| Backend | Node.js, Express 4, Socket.io 4 |
| AI model | Gemini (`gemini-2.5-flash`) or OpenAI (`gpt-4o-mini`) optional; built-in local memory-aware transit responder fallback |
| Memory | Geniffy (`geniffy ^0.8.0`) |

## Team

| Name | Role | GitHub |
| --- | --- | --- |
| | | |
| | | |

## Submission checklist

- [ ] The demo shows save, return, retrieve and continue
- [x] Geniffy is used in the core flow, with links to the files above
- [ ] The 3-minute video and the slides (PDF) are linked
- [x] `.env.example` is included and no keys are committed
- [ ] The developer feedback form is submitted

---

> **Note:** The included 30 stops and 14 routes are a curated starter dataset for prototype demonstration and should be field-verified. Production background GPS tracking for Mor Ride is designed to use a native Android foreground service.

<p align="center">Built at <a href="https://www.buildathon.studio1hq.com">Buildathon 2026</a> by Studio1 · Memory by <a href="https://geniffy.com">Geniffy</a></p>
