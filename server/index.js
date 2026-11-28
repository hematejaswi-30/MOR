import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';

import { DATA_DISCLAIMER, STOPS, ROUTES } from '../shared/kolkataTransitData.js';
import { getStopById, findJourneys, searchStops } from '../shared/router.js';
import { VALID_CROWD_LEVELS, validateRidePing } from './antiSpoof.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 4000;
const RIDE_TTL_MS = 10 * 60 * 1000; // 10 minutes without ping expires ride

const app = express();
app.use(cors());
app.use(express.json());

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
  return Array.from(activeRides.values());
}

function broadcastRides() {
  io.emit('rides:snapshot', serializeRides());
}

function findRoute(routeId) {
  return ROUTES.find((r) => r.id === routeId) || null;
}

function upsertRide({ rideId, routeId, direction, lat, lng, nearestStopId, crowd, isSimulated = false }) {
  const route = findRoute(routeId);
  if (!route) return { error: 'Unknown routeId.' };
  const safeCrowd = VALID_CROWD_LEVELS.includes(crowd) ? crowd : 'standing';

  const existing = activeRides.get(rideId);
  const now = Date.now();

  if (!isSimulated) {
    const check = validateRidePing({
      previousPing: existing ? { lat: existing.lat, lng: existing.lng, timestampMs: existing.updatedAt } : null,
      lat: Number(lat),
      lng: Number(lng),
      timestampMs: now
    });
    if (!check.ok) {
      return { error: check.reason };
    }
  }

  const stopObj = nearestStopId ? getStopById(nearestStopId) : null;
  const ride = {
    rideId,
    routeId: route.id,
    routeNumber: route.number,
    operatorType: route.operatorType,
    direction: direction === 'DOWN' ? 'DOWN' : 'UP',
    lat: Number(lat),
    lng: Number(lng),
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
  broadcastRides();
  return { ride };
}

// REST Endpoints
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, activeRides: serializeRides().length, service: 'mor-api' });
});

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

function startDemoSimulator() {
  if (simulatorInterval) return;

  const simConfigs = [
    { rideId: 'sim-215a', routeId: 'r-215a', crowd: 'standing', step: 1, progress: 0 },
    { rideId: 'sim-m14', routeId: 'r-m14', crowd: 'seats', step: 0, progress: 0.4 },
    { rideId: 'sim-kb16', routeId: 'r-kb16', crowd: 'packed', step: 2, progress: 0.2 }
  ];

  const tick = () => {
    for (const sim of simConfigs) {
      const route = findRoute(sim.routeId);
      if (!route || route.stopIds.length < 2) continue;

      sim.progress += 0.35;
      if (sim.progress >= 1) {
        sim.progress = 0;
        sim.step = (sim.step + 1) % (route.stopIds.length - 1);
      }

      const fromStop = getStopById(route.stopIds[sim.step]);
      const toStop = getStopById(route.stopIds[sim.step + 1]);
      if (!fromStop || !toStop) continue;

      const lat = fromStop.lat + (toStop.lat - fromStop.lat) * sim.progress;
      const lng = fromStop.lng + (toStop.lng - fromStop.lng) * sim.progress;

      upsertRide({
        rideId: sim.rideId,
        routeId: route.id,
        direction: 'UP',
        lat,
        lng,
        nearestStopId: sim.progress < 0.5 ? fromStop.id : toStop.id,
        crowd: sim.crowd,
        isSimulated: true
      });
    }
  };

  tick();
  simulatorInterval = setInterval(tick, 3000);
}

function stopDemoSimulator() {
  if (simulatorInterval) {
    clearInterval(simulatorInterval);
    simulatorInterval = null;
  }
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
