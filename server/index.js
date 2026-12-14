import { loadEnv } from './env.js';
loadEnv();

import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';

import { DATA_DISCLAIMER, STOPS, ROUTES } from '../shared/kolkataTransitData.js';
import {
  calculateBearingDeg,
  findJourneys,
  findNearestStop,
  getStopById,
  haversineKm,
  searchStops
} from '../shared/router.js';
import { VALID_CROWD_LEVELS, smoothCoordinate, validateRidePing } from './antiSpoof.js';
import {
  addCommunityReport,
  confirmCommunityReport,
  listCommunityReports
} from './communityStore.js';
import { geocodeWestBengalPlace, getNearbyTransit } from './nearbyService.js';
import {
  clearSessionCookie,
  getAuthenticatedUser,
  requireAuth,
  setSessionCookie,
  signInUser
} from './authSession.js';
import { handleAssistantChat } from './assistantService.js';
import {
  correctUserMemory,
  forgetUserSpace,
  formatGeniffyError,
  listUserMemories,
  recallUserBriefing,
  rememberUserTurn
} from './geniffyMemory.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 4000;
const INDIC_ASR_URL = process.env.INDIC_ASR_URL || '';
const RIDE_TTL_MS = 10 * 60 * 1000; // 10 minutes without ping expires ride

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' }
});

/** @type {Map<string, any>} */
const activeRides = new Map();
let simulatorInterval = null;

function serializeRides() {
  const now = Date.now();
  for (const [id, ride] of activeRides.entries()) {
    if (now - ride.updatedAt > RIDE_TTL_MS) {
      activeRides.delete(id);
    }
  }

  // Cluster multiple riders on the same route+direction within 350m into one verified bus
  const clusters = [];
  for (const ride of activeRides.values()) {
    const match = clusters.find(
      (c) =>
        c.routeId === ride.routeId &&
        c.direction === ride.direction &&
        haversineKm(c.lat, c.lng, ride.lat, ride.lng) <= 0.35
    );

    if (!match) {
      clusters.push({ ...ride, confirmations: 1 });
    } else {
      match.confirmations += 1;
      if (ride.updatedAt >= match.updatedAt) {
        match.lat = ride.lat;
        match.lng = ride.lng;
        match.nearestStopId = ride.nearestStopId;
        match.nearestStopNameEn = ride.nearestStopNameEn;
        match.nearestStopNameBn = ride.nearestStopNameBn;
        match.crowd = ride.crowd;
        match.bearingDeg = ride.bearingDeg ?? match.bearingDeg;
        match.updatedAt = ride.updatedAt;
      }
      match.isSimulated = match.isSimulated && ride.isSimulated;
    }
  }
  return clusters;
}

function broadcastRides() {
  io.emit('rides:snapshot', serializeRides());
}

function broadcastCommunity() {
  io.emit('community:snapshot', listCommunityReports());
}

function findRoute(routeId) {
  return ROUTES.find((r) => r.id === routeId) || null;
}

function upsertRide({
  rideId,
  routeId,
  direction,
  lat,
  lng,
  accuracy = null,
  nearestStopId,
  crowd,
  isSimulated = false,
  bearingDeg = null,
  broadcast = true
}) {
  const route = findRoute(routeId);
  if (!route) return { error: 'Unknown routeId.' };
  const safeCrowd = VALID_CROWD_LEVELS.includes(crowd) ? crowd : 'standing';
  let numLat = Number(lat);
  let numLng = Number(lng);

  const existing = activeRides.get(rideId);
  const now = Date.now();

  if (!isSimulated) {
    const check = validateRidePing({
      previousPing: existing ? { lat: existing.lat, lng: existing.lng, timestampMs: existing.updatedAt } : null,
      lat: numLat,
      lng: numLng,
      timestampMs: now,
      accuracy: accuracy !== null && accuracy !== undefined ? Number(accuracy) : null
    });
    if (!check.ok) {
      return { error: check.reason };
    }
    const smoothed = smoothCoordinate(existing, numLat, numLng);
    numLat = smoothed.lat;
    numLng = smoothed.lng;
  }

  let computedBearing = Number.isFinite(Number(bearingDeg))
    ? Number(bearingDeg)
    : existing?.bearingDeg ?? 0;

  if (!Number.isFinite(Number(bearingDeg)) && existing) {
    const movedKm = haversineKm(existing.lat, existing.lng, numLat, numLng);
    if (movedKm > 0.015) {
      computedBearing = Math.round(calculateBearingDeg(existing.lat, existing.lng, numLat, numLng));
    }
  }

  const stopObj = nearestStopId
    ? getStopById(nearestStopId)
    : findNearestStop(numLat, numLng)?.stop || null;

  const ride = {
    rideId,
    routeId: route.id,
    routeNumber: route.number,
    operatorType: route.operatorType,
    direction: direction === 'DOWN' ? 'DOWN' : 'UP',
    lat: numLat,
    lng: numLng,
    bearingDeg: computedBearing,
    nearestStopId: stopObj?.id || null,
    nearestStopNameEn: stopObj?.nameEn || null,
    nearestStopNameBn: stopObj?.nameBn || null,
    crowd: safeCrowd,
    isSimulated: Boolean(isSimulated),
    confirmations: existing ? existing.confirmations : 1,
    startedAt: existing ? existing.startedAt : now,
    updatedAt: now
  };

  activeRides.set(rideId, ride);
  if (broadcast) {
    broadcastRides();
  }
  return { ride };
}

// REST Endpoints
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    activeRides: serializeRides().length,
    service: 'mor-api',
    indicAsrConfigured: Boolean(INDIC_ASR_URL),
    geniffyConfigured: Boolean(process.env.GENIFFY_API_KEY?.trim())
  });
});

// Server-side commuter sign-in (user_id always comes from verified session, never request body)
app.get('/api/auth/me', (req, res) => {
  res.json({ user: getAuthenticatedUser(req) });
});

app.post('/api/auth/signin', (req, res) => {
  const { name } = req.body || {};
  const user = signInUser(name);
  setSessionCookie(res, user);
  return res.json({ user });
});

app.post('/api/auth/signout', (_req, res) => {
  clearSessionCookie(res);
  return res.json({ ok: true });
});

// Geniffy Path 1: Recall -> Respond -> Remember (per-user isolated space)
app.post('/api/assistant/chat', requireAuth, async (req, res) => {
  const { message } = req.body || {};
  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'message is required.' });
  }
  try {
    const result = await handleAssistantChat({
      userId: req.authUser.id,
      message: message.trim(),
      activeRides: serializeRides()
    });
    return res.json(result);
  } catch (err) {
    const formatted = formatGeniffyError(err, 'assistant:chat');
    return res.status(formatted.status).json({
      error: formatted.error,
      requestId: formatted.requestId
    });
  }
});

app.get('/api/memory', requireAuth, async (req, res) => {
  try {
    const page = await listUserMemories(req.authUser.id, 50);
    return res.json({
      space: `user_${req.authUser.id}`,
      memories: page.memories || [],
      total: page.total || 0
    });
  } catch (err) {
    const formatted = formatGeniffyError(err, 'memory:list');
    return res.status(formatted.status).json({
      error: formatted.error,
      requestId: formatted.requestId
    });
  }
});

app.get('/api/memory/briefing', requireAuth, async (req, res) => {
  const cue = String(req.query.cue || 'Kolkata bus commute preferences and frequent stops').trim();
  try {
    const result = await recallUserBriefing(req.authUser.id, cue);
    return res.json({
      space: `user_${req.authUser.id}`,
      briefing: result.briefing,
      hasMemory: result.hasMemory
    });
  } catch (err) {
    const formatted = formatGeniffyError(err, 'memory:briefing');
    return res.status(formatted.status).json({
      error: formatted.error,
      requestId: formatted.requestId
    });
  }
});

app.post('/api/memory/note', requireAuth, async (req, res) => {
  const { text } = req.body || {};
  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Note text is required.' });
  }
  try {
    const source = await rememberUserTurn(req.authUser.id, text.trim());
    return res.json({
      ok: true,
      space: `user_${req.authUser.id}`,
      sourceId: source?.id || null
    });
  } catch (err) {
    const formatted = formatGeniffyError(err, 'memory:note');
    return res.status(formatted.status).json({
      error: formatted.error,
      requestId: formatted.requestId
    });
  }
});

app.post('/api/memory/correct', requireAuth, async (req, res) => {
  const { id, text } = req.body || {};
  if (!id || !text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Memory id and corrected text are required.' });
  }
  try {
    const result = await correctUserMemory(req.authUser.id, id, text.trim());
    return res.json(result);
  } catch (err) {
    const formatted = formatGeniffyError(err, 'memory:correct');
    return res.status(formatted.status).json({
      error: formatted.error,
      requestId: formatted.requestId
    });
  }
});

app.post('/api/memory/forget', requireAuth, async (req, res) => {
  try {
    const result = await forgetUserSpace(req.authUser.id);
    return res.json(result);
  } catch (err) {
    const formatted = formatGeniffyError(err, 'memory:forget');
    return res.status(formatted.status).json({
      error: formatted.error,
      requestId: formatted.requestId
    });
  }
});

// Proxy 16 kHz mono WAV audio to a running AI4Bharat IndicConformerASR service
app.post('/api/asr', async (req, res) => {
  const { audioBase64, lang = 'bn', decoding = 'ctc' } = req.body || {};
  if (!audioBase64 || typeof audioBase64 !== 'string') {
    return res.status(400).json({ error: 'audioBase64 (16 kHz mono WAV) is required.' });
  }
  if (!INDIC_ASR_URL) {
    return res.status(503).json({
      error:
        'IndicConformerASR service is not configured. Set INDIC_ASR_URL (e.g. http://127.0.0.1:8001/transcribe) and run scripts/indic_asr_service.py.'
    });
  }

  try {
    const upstream = await fetch(INDIC_ASR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64, lang, decoding })
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: data?.error || 'IndicConformerASR upstream error.' });
    }
    return res.json({ transcript: data?.transcript || '' });
  } catch (err) {
    return res.status(502).json({ error: `Failed to reach IndicConformerASR: ${err.message}` });
  }
});

// Traccar Client (OsmAnd HTTP protocol) receiver for background Android GPS pings
function handleTraccarPing(req, res) {
  const src = { ...(req.query || {}), ...(req.body || {}) };
  const deviceId = src.id || src.deviceid;
  const lat = Number(src.lat);
  const lon = Number(src.lon ?? src.lng);
  const routeId = src.routeId || ROUTES[0]?.id;

  if (!deviceId || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: 'OsmAnd Traccar ping requires id, lat, and lon.' });
  }

  const nearest = findNearestStop(lat, lon);
  const result = upsertRide({
    rideId: `traccar-${String(deviceId).replace(/[^a-zA-Z0-9_-]/g, '')}`,
    routeId,
    direction: src.direction === 'DOWN' ? 'DOWN' : 'UP',
    lat,
    lng: lon,
    nearestStopId: nearest?.stop?.id || null,
    crowd: src.crowd || 'standing'
  });

  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  return res.status(200).json({ ok: true, ride: result.ride });
}

app.get('/api/traccar', handleTraccarPing);
app.post('/api/traccar', handleTraccarPing);

app.get('/api/transit', (_req, res) => {
  res.json({
    disclaimer: DATA_DISCLAIMER,
    stops: STOPS,
    routes: ROUTES,
    activeRides: serializeRides()
  });
});

app.get('/api/stops', (req, res) => {
  const q = String(req.query.q || '');
  res.json({ stops: searchStops(q, 12) });
});

app.get('/api/journeys', (req, res) => {
  const from = String(req.query.from || '');
  const to = String(req.query.to || '');
  res.json(findJourneys(from, to));
});

app.get('/api/nearby', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const radiusKm = Number(req.query.radiusKm) || 5;
  const result = await getNearbyTransit({
    lat,
    lng,
    activeRides: serializeRides(),
    radiusKm
  });
  if (result.error) return res.status(400).json({ error: result.error });
  return res.json(result);
});

app.get('/api/geocode', async (req, res) => {
  const q = String(req.query.q || '');
  const result = await geocodeWestBengalPlace(q);
  if (result.error) return res.status(404).json({ error: result.error });
  return res.json(result);
});

app.post('/api/rides/checkin', (req, res) => {
  const { rideId, routeId, direction, lat, lng, nearestStopId, crowd, consent } = req.body || {};
  if (!consent) {
    return res.status(400).json({ error: 'Explicit rider consent is required before sharing location.' });
  }
  const id = rideId || `ride-${Math.random().toString(36).slice(2, 9)}`;
  const result = upsertRide({ rideId: id, routeId, direction, lat, lng, nearestStopId, crowd });
  if (result.error) return res.status(400).json({ error: result.error });
  return res.json(result.ride);
});

app.post('/api/rides/ping', (req, res) => {
  const { rideId, routeId, direction, lat, lng, nearestStopId, crowd } = req.body || {};
  if (!rideId) return res.status(400).json({ error: 'rideId is required.' });
  const result = upsertRide({ rideId, routeId, direction, lat, lng, nearestStopId, crowd });
  if (result.error) return res.status(400).json({ error: result.error });
  return res.json(result.ride);
});

app.post('/api/rides/checkout', (req, res) => {
  const { rideId } = req.body || {};
  if (rideId && activeRides.has(rideId)) {
    activeRides.delete(rideId);
    broadcastRides();
  }
  res.json({ ok: true });
});

app.post('/api/demo/simulator', (req, res) => {
  const { enabled } = req.body || {};
  if (enabled) {
    startDemoSimulator();
  } else {
    stopDemoSimulator();
  }
  res.json({ running: Boolean(simulatorInterval), activeRides: serializeRides() });
});

app.post('/api/demo/route', (req, res) => {
  const { routeId, direction } = req.body || {};
  if (!routeId || !findRoute(routeId)) {
    return res.status(400).json({ error: 'Valid routeId is required.' });
  }
  startDemoSimulator(routeId, direction);
  io.emit('demo:status', { running: Boolean(simulatorInterval) });
  return res.json({ running: Boolean(simulatorInterval), activeRides: serializeRides() });
});

app.get('/api/community', (_req, res) => {
  res.json({ reports: listCommunityReports() });
});

app.post('/api/community/report', (req, res) => {
  const result = addCommunityReport(req.body || {});
  if (result.error) return res.status(400).json({ error: result.error });
  broadcastCommunity();
  return res.status(201).json(result);
});

app.post('/api/community/verify/:id', (req, res) => {
  const result = confirmCommunityReport(req.params.id);
  if (result.error) return res.status(404).json({ error: result.error });
  broadcastCommunity();
  return res.json(result);
});

const DEFAULT_SIM_CONFIGS = [
  { rideId: 'sim-201-up', routeId: 'r-201', direction: 'UP', crowd: 'standing', step: 0, progress: 0.2 },
  { rideId: 'sim-dn21-up', routeId: 'r-dn21', direction: 'UP', crowd: 'seats', step: 0, progress: 0.35 },
  { rideId: 'sim-215a-up', routeId: 'r-215a', direction: 'UP', crowd: 'standing', step: 0, progress: 0.1 },
  { rideId: 'sim-215a-down', routeId: 'r-215a', direction: 'DOWN', crowd: 'seats', step: 1, progress: 0.3 },
  { rideId: 'sim-m14-up', routeId: 'r-m14', direction: 'UP', crowd: 'seats', step: 0, progress: 0.4 },
  { rideId: 'sim-kb16-up', routeId: 'r-kb16', direction: 'UP', crowd: 'packed', step: 2, progress: 0.2 }
];

let activeSimConfigs = DEFAULT_SIM_CONFIGS.map((c) => ({ ...c }));

function startDemoSimulator(customRouteId = null, customDirection = 'UP') {
  if (customRouteId && findRoute(customRouteId)) {
    const dir = customDirection === 'DOWN' ? 'DOWN' : 'UP';
    const rideId = `sim-${customRouteId}-${dir.toLowerCase()}`;
    if (!activeSimConfigs.some((c) => c.rideId === rideId)) {
      activeSimConfigs.unshift({
        rideId,
        routeId: customRouteId,
        direction: dir,
        crowd: 'standing',
        step: 0,
        progress: 0.2
      });
    }
  }

  // 36 km/h realistic city/corridor bus speed -> 0.01 km (10 meters) per 1s tick
  const TICK_MS = 1000;
  const BUS_SPEED_KMH = 36;
  const STEP_KM = (BUS_SPEED_KMH / 3600) * (TICK_MS / 1000);

  const tick = () => {
    for (const sim of activeSimConfigs) {
      const route = findRoute(sim.routeId);
      if (!route || route.stopIds.length < 2) continue;

      let orderedStops =
        sim.direction === 'DOWN' ? [...route.stopIds].reverse() : route.stopIds;

      let fromStop = getStopById(orderedStops[sim.step]);
      let toStop = getStopById(orderedStops[sim.step + 1]);
      if (!fromStop || !toStop) continue;

      const segmentKm = Math.max(0.2, haversineKm(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng));
      sim.progress += STEP_KM / segmentKm;

      if (sim.progress >= 1) {
        sim.progress = 0;
        sim.step += 1;
        if (sim.step >= orderedStops.length - 1) {
          // Reverse smoothly at route terminal instead of teleporting back
          sim.direction = sim.direction === 'UP' ? 'DOWN' : 'UP';
          sim.step = 0;
          orderedStops =
            sim.direction === 'DOWN' ? [...route.stopIds].reverse() : route.stopIds;
        }
        fromStop = getStopById(orderedStops[sim.step]);
        toStop = getStopById(orderedStops[sim.step + 1]);
        if (!fromStop || !toStop) continue;
      }

      const lat = fromStop.lat + (toStop.lat - fromStop.lat) * sim.progress;
      const lng = fromStop.lng + (toStop.lng - fromStop.lng) * sim.progress;
      const bearingDeg = Math.round(
        calculateBearingDeg(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng)
      );

      upsertRide({
        rideId: sim.rideId,
        routeId: route.id,
        direction: sim.direction,
        lat,
        lng,
        bearingDeg,
        nearestStopId: sim.progress < 0.5 ? fromStop.id : toStop.id,
        crowd: sim.crowd,
        isSimulated: true,
        broadcast: false
      });
    }
    broadcastRides();
  };

  tick();
  if (!simulatorInterval) {
    simulatorInterval = setInterval(tick, TICK_MS);
  }
}

function stopDemoSimulator() {
  if (simulatorInterval) {
    clearInterval(simulatorInterval);
    simulatorInterval = null;
  }
  activeSimConfigs = DEFAULT_SIM_CONFIGS.map((c) => ({ ...c }));
  for (const [id, ride] of activeRides.entries()) {
    if (ride.isSimulated) {
      activeRides.delete(id);
    }
  }
  broadcastRides();
}

io.on('connection', (socket) => {
  socket.emit('rides:snapshot', serializeRides());
  socket.emit('demo:status', { running: Boolean(simulatorInterval) });
  socket.emit('community:snapshot', listCommunityReports());

  socket.on('ride:checkin', (payload, ack) => {
    if (!payload?.consent) {
      ack?.({ error: 'Consent required.' });
      return;
    }
    const id = payload.rideId || `ride-${socket.id.slice(0, 6)}`;
    const result = upsertRide({ ...payload, rideId: id });
    ack?.(result);
  });

  socket.on('ride:ping', (payload, ack) => {
    if (!payload?.rideId) {
      ack?.({ error: 'rideId required.' });
      return;
    }
    const result = upsertRide(payload);
    ack?.(result);
  });

  socket.on('ride:checkout', ({ rideId } = {}) => {
    if (rideId && activeRides.has(rideId)) {
      activeRides.delete(rideId);
      broadcastRides();
    }
  });

  socket.on('demo:toggle', ({ enabled } = {}) => {
    if (enabled) startDemoSimulator();
    else stopDemoSimulator();
    io.emit('demo:status', { running: Boolean(simulatorInterval) });
  });

  socket.on('demo:route', ({ routeId, direction } = {}) => {
    if (routeId) {
      startDemoSimulator(routeId, direction);
      io.emit('demo:status', { running: Boolean(simulatorInterval) });
    }
  });
});

// Serve built client in production if present
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

httpServer.listen(PORT, () => {
  console.log(`Mor (মোড়) API & Socket.io server listening on http://localhost:${PORT}`);
});
