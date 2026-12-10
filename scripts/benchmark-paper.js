import { performance } from 'node:perf_hooks';
import fs from 'node:fs';
import path from 'node:path';
import { STOPS, ROUTES, ZONES } from '../shared/kolkataTransitData.js';
import {
  findJourneys,
  findNearestStop,
  getStopById,
  getStopSchedulePlan,
  haversineKm,
  searchStops,
  snapToRoutePolyline
} from '../shared/router.js';
import { smoothCoordinate } from '../server/antiSpoof.js';

function timeMs(fn, runs = 50) {
  const times = [];
  for (let i = 0; i < runs; i += 1) {
    const t0 = performance.now();
    fn(i);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const avg = times.reduce((s, x) => s + x, 0) / times.length;
  const p95 = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))];
  return { avg: Number(avg.toFixed(3)), p95: Number(p95.toFixed(3)) };
}

// 1. Offline Routing & Search Latency Benchmarks (0 kbps)
const searchQueries = ['ultadanga', 'বাণীপুর', '201 bus stand', 'dharmotola', 'manipal', 'durgapur'];
const searchStats = timeMs((i) => searchStops(searchQueries[i % searchQueries.length], 8), 120);

const journeyPairs = [
  ['ultadanga', 'howrah'],
  ['banipur', 'ultadanga'],
  ['airport', 'behala'],
  ['nimta_201', 'sector_v'],
  ['gariahat', 'esplanade']
];
const journeyStats = timeMs((i) => {
  const [f, t] = journeyPairs[i % journeyPairs.length];
  return findJourneys(f, t);
}, 100);

const sampleRoute = ROUTES.find((r) => r.id === 'r-215a') || ROUTES[0];
const lastBusStats = timeMs(
  () => getStopSchedulePlan(sampleRoute, sampleRoute.stopIds[1] || sampleRoute.stopIds[0], 'UP', 20 * 60),
  200
);

const nearestStats = timeMs(
  (i) => findNearestStop(22.57 + (i % 10) * 0.01, 88.36 + (i % 10) * 0.01),
  150
);

// 2. Snap-to-Route + Coordinate Smoothing vs Raw Jittery GPS Simulation
const corridorStops = sampleRoute.stopIds
  .map((id) => getStopById(id))
  .filter((s) => s && Number.isFinite(s.lat) && Number.isFinite(s.lng));

let rawOffRouteSum = 0;
let smoothedOffRouteSum = 0;
let samples = 0;
let prevSmoothed = null;

for (let i = 0; i < corridorStops.length - 1; i += 1) {
  const a = corridorStops[i];
  const b = corridorStops[i + 1];
  for (let step = 0; step < 5; step += 1) {
    const t = step / 5;
    const trueLat = a.lat + (b.lat - a.lat) * t;
    const trueLng = a.lng + (b.lng - a.lng) * t;

    // Deterministic synthetic ~140m urban GPS jitter
    const jitterLat = Math.sin((i * 5 + step) * 1.7) * 0.0011;
    const jitterLng = Math.cos((i * 5 + step) * 2.3) * 0.0011;
    const rawLat = trueLat + jitterLat;
    const rawLng = trueLng + jitterLng;

    const rawDistErrKm = haversineKm(trueLat, trueLng, rawLat, rawLng);
    const smoothed = smoothCoordinate(prevSmoothed, rawLat, rawLng, 0.55);
    prevSmoothed = smoothed;
    const snapped = snapToRoutePolyline(smoothed.lat, smoothed.lng, sampleRoute, 'UP');
    const snappedErrKm = snapped ? haversineKm(trueLat, trueLng, snapped.snappedLat, snapped.snappedLng) : rawDistErrKm;

    rawOffRouteSum += rawDistErrKm;
    smoothedOffRouteSum += snappedErrKm;
    samples += 1;
  }
}

const avgRawErrM = Math.round((rawOffRouteSum / Math.max(1, samples)) * 1000);
const avgSnappedErrM = Math.round((smoothedOffRouteSum / Math.max(1, samples)) * 1000);
const errReductionPct = avgRawErrM > 0 ? Math.round(((avgRawErrM - avgSnappedErrM) / avgRawErrM) * 100) : 0;

const md = `# Mor (মোড়) — Offline & GPS Benchmark Report

> Generated automatically by \`scripts/benchmark-paper.js\` on the production catalog (**${STOPS.length}** stops, **${ROUTES.length}** routes, **${Object.keys(ZONES).length}** zones).

---

## 1. Zero-Network (\`0 kbps\`) Client Computation Latency

| Operation | Dataset Scope | Mean Latency | P95 Latency |
| --- | --- | --- | --- |
| Bilingual Stop Search (\`searchStops\`) | ${STOPS.length} stops (EN + BN + Banglish) | ${searchStats.avg} ms | ${searchStats.p95} ms |
| Direct + 1-Change Routing (\`findJourneys\`) | ${ROUTES.length} routes | ${journeyStats.avg} ms | ${journeyStats.p95} ms |
| Stop-Adjusted Last Bus Planner (\`getStopSchedulePlan\`) | Per route + boarding stop | ${lastBusStats.avg} ms | ${lastBusStats.p95} ms |
| Nearest Mor Snap (\`findNearestStop\`) | All geocoded stops | ${nearestStats.avg} ms | ${nearestStats.p95} ms |

All four operations run **100% locally in JavaScript with zero API calls**.

---

## 2. GPS Smoothing + Snap-to-Route Evaluation (${sampleRoute.number})

Simulated **${samples}** urban corridor pings with ~140 m cross-track GPS jitter along **${sampleRoute.number} (${sampleRoute.nameEn})**:

| Tracking Method | Mean Position Error | Reduction |
| --- | --- | --- |
| Raw Unfiltered GPS | ${avgRawErrM} m | — |
| \`smoothCoordinate\` + \`snapToRoutePolyline\` | ${avgSnappedErrM} m | **${errReductionPct}% lower error** |

---

## 3. Research Paper Methodology Notes
- **Offline Availability:** Core search, stage fare calculation, departure-time planning, stop-by-stop timeline, and SVG schematic map render at \`0 kbps\` via bundled data + Service Worker + IndexedDB sync queue.
- **Anti-Spoof & Clustering:** Server rejects coordinates outside West Bengal bounds, rejects coarse fixes (\`accuracy > 500 m\`), blocks teleport jumps (\`> 110 km/h\`), and clusters co-riders within \`350 m\`.
`;

const outPath = path.resolve('RESEARCH_BENCHMARKS.md');
fs.writeFileSync(outPath, md, 'utf-8');
console.log(`Wrote ${outPath} (Raw=${avgRawErrM}m, Snapped=${avgSnappedErrM}m, Reduction=${errReductionPct}%)`);
