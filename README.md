# Mor (মোড়) — Kolkata Bus Guide Prototype

> **"Every mor, the right bus."** (*প্রতিটি মোড়ে, সঠিক বাস*)

A mobile-first, bilingual (Bengali + English) web prototype + live Socket.io backend for navigating Kolkata's private, minibus, and state bus corridors.

## Features
- **Mor Search**: Alias-aware Bengali & English text and voice search (`"উল্টোডাঙা থেকে হাওড়া"`, `"Hudco to Howrah"`, `"Exide Mor"`), direct & 1-change transfers, boarding hints, and honest Yatri Sathi coverage indicators.
- **Mor Map**: Interactive Leaflet map of Kolkata corridors, boarding *mores*, transfer hubs, and live **Mor Ride** markers, paired with an offline stop-by-stop timeline.
- **Mor Fare**: Offline stage-wise fare calculator comparing official notified slabs against typical private/minibus ground fares.
- **Mor Ride**: Explicit-consent passenger check-in, crowd-level tags (`Seats`, `Standing`, `Packed`), speed-jump anti-spoof validation, real-time Socket.io sync, and a built-in **Hackathon Live Demo Replay** simulator.

## Quick Start
```bash
npm install
npm --prefix client install
npm test
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API & Socket.io: `http://localhost:4000`

## Production Build
```bash
npm run build
npm start
```

> **Note:** The included 30 stops and 14 routes are a curated starter dataset for prototype demonstration and should be field-verified. Production background GPS tracking for Mor Ride is designed to use a native Android foreground service.
