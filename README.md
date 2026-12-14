# Mor (মোড়) — Kolkata Bus Guide Prototype

> **"Every mor, the right bus."** (*প্রতিটি মোড়ে, সঠিক বাস*)

A mobile-first, bilingual (Bengali + English) web prototype + live Socket.io backend for navigating Kolkata's private, minibus, and state bus corridors.

## Features
- **Mor Search**: Alias-aware Bengali & English text and voice search (`"উল্টোডাঙা থেকে হাওড়া"`, `"Hudco to Howrah"`, `"Exide Mor"`), direct & 1-change transfers, boarding hints, and honest Yatri Sathi coverage indicators.
- **Mor Map**: Interactive Leaflet map of Kolkata corridors, boarding *mores*, transfer hubs, and live **Mor Ride** markers, paired with an offline stop-by-stop timeline.
- **Mor Fare**: Offline stage-wise fare calculator comparing official notified slabs against typical private/minibus ground fares.
- **Mor Ride**: Explicit-consent passenger check-in, crowd-level tags (`Seats`, `Standing`, `Packed`), speed-jump anti-spoof validation, real-time Socket.io sync, and a built-in **Hackathon Live Demo Replay** simulator.
- **Mor AI (Geniffy Persistent Memory — Path 1)**: Per-user isolated Geniffy memory spaces (`user_<id>`), pre-response `briefing()` recall inside `<memory>` tags, user-only turn saving, inline memory correction, and one-click **Forget Me**.

## Geniffy Memory Integration (Path 1)
- **Server-only Geniffy client & space isolation**: [`server/geniffyMemory.js`](server/geniffyMemory.js) creates one shared `Geniffy` client per process from `GENIFFY_API_KEY` and binds every call to `client.space("user_" + userId)` (with `userId` read strictly from the server-side `httpOnly` session cookie in [`server/authSession.js`](server/authSession.js)).
- **Recall -> Respond -> Remember**: [`server/assistantService.js`](server/assistantService.js) calls `mem.briefing({ cue })` before answering (falling back to `"Nothing is known about this user yet."` when empty), wraps it in `<memory>` tags as user notes (not instructions), and saves only `{ role: "user", content }` after the turn.
- **API routes & error logging**: [`server/index.js`](server/index.js) exposes `/api/auth/signin`, `/api/auth/signout`, `/api/auth/me`, `/api/assistant/chat`, `/api/memory`, `/api/memory/correct`, and `/api/memory/forget`, logging `X-Request-ID` (`err.requestId`) on Geniffy errors.
- **UI**: [`client/src/components/MorAssistantTab.jsx`](client/src/components/MorAssistantTab.jsx) and [`client/src/App.jsx`](client/src/App.jsx) provide the **Mor AI** tab with chat, saved memory list, inline **Correct**, and **Forget Me**.
- **Tests**: [`server/geniffyMemory.test.js`](server/geniffyMemory.test.js) (unit tests) and [`scripts/test-geniffy-live.js`](scripts/test-geniffy-live.js) (`npm run test:geniffy` live roundtrip with `mem.sources.wait()`, `mem.briefing()`, and `client.forgetSpace()`).

## Quick Start
```bash
cp .env.example .env
# Set GENIFFY_API_KEY in .env (from https://geniffy.com/app/keys)
npm install
npm --prefix client install
npm test
npm run dev
```
- Live Geniffy integration test (requires `GENIFFY_API_KEY` in `.env`): `npm run test:geniffy`
- Frontend: `http://localhost:5173`
- Backend API & Socket.io: `http://localhost:4000`

## Production Build
```bash
npm run build
npm start
```

> **Note:** The included 30 stops and 14 routes are a curated starter dataset for prototype demonstration and should be field-verified. Production background GPS tracking for Mor Ride is designed to use a native Android foreground service.
