# Graph Report - MOR  (2026-12-01)

## Corpus Check
- 37 files · ~161,327 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 1, .pptx 1, .webmanifest 1)

## Summary
- 234 nodes · 435 edges · 12 communities (10 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Express & Socket.io Server
- GTFS Export & Build Tooling
- App Shell & Live Panel
- Root Package & Scripts
- Client Dependencies & Vite
- WB Network Data Importer
- IndicConformer ASR Service
- Mor Search & Voice Audio
- Community Fare & Reports
- GPS Anti-Spoof Validator
- Helper Module 10
- Helper Module 11

## God Nodes (most connected - your core abstractions)
1. `getStopById()` - 11 edges
2. `haversineKm()` - 11 edges
3. `react` - 10 edges
4. `scripts` - 10 edges
5. `upsertRide()` - 10 edges
6. `MorSearchTab()` - 9 edges
7. `App()` - 8 edges
8. `searchStops()` - 8 edges
9. `estimateSegmentKm()` - 8 edges
10. `estimateScheduledBusPositions()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `addCommunityReport()` --calls--> `getStopById()`  [EXTRACTED]
  server/communityStore.js → shared/router.js
- `serializeRides()` --calls--> `haversineKm()`  [EXTRACTED]
  server/index.js → shared/router.js
- `upsertRide()` --calls--> `calculateBearingDeg()`  [EXTRACTED]
  server/index.js → shared/router.js
- `upsertRide()` --calls--> `findNearestStop()`  [EXTRACTED]
  server/index.js → shared/router.js
- `upsertRide()` --calls--> `getStopById()`  [EXTRACTED]
  server/index.js → shared/router.js

## Import Cycles
- None detected.

## Communities (12 total, 2 thin omitted)

### Community 0 - "Express & Socket.io Server"
Cohesion: 0.09
Nodes (48): activeRides, activeSimConfigs, app, broadcastRides(), clientDist, DEFAULT_SIM_CONFIGS, __dirname, __filename (+40 more)

### Community 1 - "GTFS Export & Build Tooling"
Cohesion: 0.08
Nodes (24): __dirname, __filename, @vitejs/plugin-react, csvCell(), __dirname, fareAttributes, fareRules, __filename (+16 more)

### Community 2 - "App Shell & Live Panel"
Cohesion: 0.17
Nodes (19): App(), LANDMARK_COORDS, bearingToCompass(), COMPASS_POINTS, formatClock(), getDestinationTerminal(), LiveSurroundingsPanel(), routeById (+11 more)

### Community 3 - "Root Package & Scripts"
Cohesion: 0.09
Nodes (22): dependencies, cors, express, socket.io, description, name, private, scripts (+14 more)

### Community 4 - "Client Dependencies & Vite"
Cohesion: 0.10
Nodes (19): dependencies, leaflet, lucide-react, react, react-dom, socket.io-client, devDependencies, vite (+11 more)

### Community 5 - "WB Network Data Importer"
Cohesion: 0.16
Nodes (15): classifyZone(), computeTileId(), __dirname, __filename, loadRawBusData(), LOCAL_CACHE_CANDIDATES, main(), mapOperatorType() (+7 more)

### Community 6 - "IndicConformer ASR Service"
Cohesion: 0.13
Nodes (4): get_model(), health(), transcribe(), TranscribeRequest

### Community 7 - "Mor Search & Voice Audio"
Cohesion: 0.38
Nodes (10): MorSearchTab(), POPULAR_PAIRS, StopInput(), VOICE_EXAMPLES, blobTo16kMonoWavBase64(), buildJourneySpeechText(), encodeMonoWav(), isTtsSupported() (+2 more)

### Community 8 - "Community Fare & Reports"
Cohesion: 0.29
Nodes (10): addCommunityReport(), confirmCommunityReport(), __dirname, ensureStore(), __filename, listCommunityReports(), saveReports(), SEED_REPORTS (+2 more)

### Community 9 - "GPS Anti-Spoof Validator"
Cohesion: 0.39
Nodes (6): distanceKm(), isWithinKolkataBounds, isWithinWestBengalBounds(), VALID_CROWD_LEVELS, validateRidePing(), WEST_BENGAL_BOUNDS

## Knowledge Gaps
- **81 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+76 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 101 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@vitejs/plugin-react` connect `GTFS Export & Build Tooling` to `Client Dependencies & Vite`?**
  _High betweenness centrality (0.166) - this node is a cross-community bridge._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _81 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Express & Socket.io Server` be split into smaller, more focused modules?**
  _Cohesion score 0.08709273182957393 - nodes in this community are weakly interconnected._
- **Why does `vite` connect `Client Dependencies & Vite` to `GTFS Export & Build Tooling`?**
  _High betweenness centrality (0.166) - this node is a cross-community bridge._
- **Should `GTFS Export & Build Tooling` be split into smaller, more focused modules?**
  _Cohesion score 0.07741935483870968 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App Shell & Live Panel` to `Client Dependencies & Vite`, `Mor Search & Voice Audio`?**
  _High betweenness centrality (0.119) - this node is a cross-community bridge._
- **Should `Root Package & Scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._