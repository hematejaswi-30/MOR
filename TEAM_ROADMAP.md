# Project MOR (মোড়) — Hackathon Finals & Research Paper Roadmap

> **Live Prototype:** https://hematejaswi-30.github.io/MOR/  
> **Repository:** https://github.com/hematejaswi-30/MOR

This document captures our mentor's feedback and the core roadmap for the **Hackathon Finals** and our upcoming **Research Paper**. Any teammate can pick up tasks from the checklists below and push updates directly to `main`.

---

## 1. Departure Time Planner + "Last Bus" Alert *(Top Priority)*

**Goal:** Right now, MOR shows buses arriving *now*. Commuters also need to plan ahead for a specific time (for example, *"I am free at 8:00 PM — how many buses are left, and when is the last bus so I don't miss it?"*).

### Planned Features
- **"Free At / Leave At" Time Picker (`Mor Search`):** Let the user pick any planned departure time (e.g., `8:00 PM`).
- **Stop-Adjusted Last Bus Time:** Compute when the **last bus actually passes the user's boarding stop** (terminal `lastBus` + estimated travel offset to that stop), not just terminal departure time.
- **Remaining Bus Count:** Display how many buses remain on that route after the chosen time (e.g., `6 buses remaining after 8:00 PM • Every ~15 min`).
- **Leave-By Buffer & Late Fallback:** Highlight the final bus clearly (`"Board before 9:40 PM"`). If no direct bus remains after the chosen time, automatically suggest the latest **1-Change Transfer** option.

---

## 2. True Offline-First Experience *(Core Research Novelty)*

**Goal:** Our primary thesis is that daily commuters can rely on MOR even with **zero mobile internet (`0 kbps`)**.

### Planned Features
- **100% Offline Schedule & Last-Bus Engine:** Keep route stop lists, `firstBus`, `lastBus`, `frequencyMins`, and fare slabs bundled locally so route search, fare comparison, and the time/last-bus planner work with zero network calls.
- **Offline Map Fallback (`Mor Map`):** Render a lightweight offline SVG/Canvas route schematic automatically whenever OpenStreetMap tiles are unreachable (plus Service Worker corridor tile caching in `client/public/sw.js`).
- **Offline Sync Queue (IndexedDB):** Queue community fare reports and local **Mor Ride** updates while offline and auto-sync when connectivity returns.

---

## 3. Exact GPS & Map-Matched Tracking

**Goal:** Make live location and distance-to-stop accurate without sudden jumps.

### Root Cause Observed
- On laptops/desktops without GPS hardware, browsers fall back to ISP/Wi-Fi IP geolocation (which can drift by 20+ km). On smartphones over HTTPS, hardware **GNSS** works accurately even without mobile data.

### Planned Improvements
- **Accuracy Gating & Smoothing:** Reject/flag coarse GPS fixes (`accuracy > 100 m` for live ride pings) and smooth noisy coordinates to stop sudden distance jumps.
- **Map-Matching (Snap-to-Route):** Snap live bus coordinates onto the route's stop-to-stop polyline and compute **distance along the route** instead of straight-line `haversine` distance.
- **Smartphone Field Testing & Native Roadmap:** Test live check-in and map tracking across two phones on real corridors, and document a lightweight Android Foreground Service wrapper (Capacitor/native) for screen-off tracking in the research paper.

---

## 4. Team Task Checklist

### Routing & Backend (`shared/`, `server/`)
- [x] Add `planTripsAtTime(fromStopId, toStopId, departureTime)` returning remaining bus count and stop-adjusted `lastBus` time
- [x] Add snap-to-route polyline distance & ETA helper in `shared/router.js`
- [x] Enforce strict GPS accuracy threshold + coordinate smoothing on live ride pings in `server/antiSpoof.js`

### Frontend & Offline (`client/`)
- [x] Add `"Free At / Leave At"` time selector + **Last Bus Alert** badge in `MorSearchTab.jsx`
- [x] Add offline SVG/Canvas corridor map fallback when OSM tiles fail in `MorMapTab.jsx`
- [x] Add IndexedDB queue for offline fare reports and ride check-ins

### Field Testing & Research Paper
- [x] Benchmark offline route & last-bus availability at `0 kbps` vs Google Maps / Chalo
- [ ] Record real smartphone GNSS + map-matched ETA accuracy on 2–3 Kolkata bus corridors
- [x] Document findings and evaluation plots for the research paper
