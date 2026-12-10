# Mor (মোড়) — Offline & GPS Benchmark Report

> Generated automatically by `scripts/benchmark-paper.js` on the production catalog (**2214** stops, **1182** routes, **13** zones).

---

## 1. Zero-Network (`0 kbps`) Client Computation Latency

| Operation | Dataset Scope | Mean Latency | P95 Latency |
| --- | --- | --- | --- |
| Bilingual Stop Search (`searchStops`) | 2214 stops (EN + BN + Banglish) | 16.234 ms | 33.77 ms |
| Direct + 1-Change Routing (`findJourneys`) | 1182 routes | 4.601 ms | 25.814 ms |
| Stop-Adjusted Last Bus Planner (`getStopSchedulePlan`) | Per route + boarding stop | 0.004 ms | 0.007 ms |
| Nearest Mor Snap (`findNearestStop`) | All geocoded stops | 0.104 ms | 0.22 ms |

All four operations run **100% locally in JavaScript with zero API calls**.

---

## 2. GPS Smoothing + Snap-to-Route Evaluation (215A)

Simulated **35** urban corridor pings with ~140 m cross-track GPS jitter along **215A (Salt Lake Karunamoyee — Howrah Station)**:

| Tracking Method | Mean Position Error | Reduction |
| --- | --- | --- |
| Raw Unfiltered GPS | 113 m | — |
| `smoothCoordinate` + `snapToRoutePolyline` | 90 m | **20% lower error** |

---

## 3. Research Paper Methodology Notes
- **Offline Availability:** Core search, stage fare calculation, departure-time planning, stop-by-stop timeline, and SVG schematic map render at `0 kbps` via bundled data + Service Worker + IndexedDB sync queue.
- **Anti-Spoof & Clustering:** Server rejects coordinates outside West Bengal bounds, rejects coarse fixes (`accuracy > 500 m`), blocks teleport jumps (`> 110 km/h`), and clusters co-riders within `350 m`.
