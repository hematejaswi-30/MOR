import { STOPS, ROUTES, ZONES } from './kolkataTransitData.js';

const stopMap = new Map(STOPS.map((s) => [s.id, s]));

/** @type {Map<string, any[]>} */
const routesByStopId = new Map();
for (const route of ROUTES) {
  for (const sid of route.stopIds) {
    if (!routesByStopId.has(sid)) routesByStopId.set(sid, []);
    routesByStopId.get(sid).push(route);
  }
}

/**
 * Normalize text for bilingual English + Bengali + Kolkata mor spelling tolerance.
 * Treats "more" and "mor" equivalently and normalizes spacing/punctuation.
 */
export function normalizeQuery(input = '') {
  return String(input)
    .toLowerCase()
    .normalize('NFC')
    .replace(/\bmore\b/g, 'mor')
    .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SEARCH_INDEX = STOPS.map((stop) => ({
  stop,
  candidates: [stop.nameEn, stop.nameBn, stop.area, ...(stop.aliases || [])]
    .map(normalizeQuery)
    .filter(Boolean)
}));

export function getStopById(id) {
  return stopMap.get(id) || null;
}

export function getZoneSummary() {
  return Object.entries(ZONES)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

export function getStopsInZone(zoneName) {
  return STOPS.filter((s) => (s.zone || s.area) === zoneName).sort((a, b) =>
    a.nameEn.localeCompare(b.nameEn)
  );
}

export function getRoutesForStop(stopId) {
  return routesByStopId.get(stopId) || [];
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calculateBearingDeg(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

/**
 * Find the closest Kolkata stop/mor to a GPS coordinate.
 */
export function findNearestStop(lat, lng) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return null;

  let nearest = null;
  let bestDistanceKm = Infinity;
  for (const stop of STOPS) {
    if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) continue;
    const dist = haversineKm(latNum, lngNum, stop.lat, stop.lng);
    if (dist < bestDistanceKm) {
      bestDistanceKm = dist;
      nearest = stop;
    }
  }
  return nearest ? { stop: nearest, distanceKm: Number(bestDistanceKm.toFixed(2)) } : null;
}

/**
 * Search Kolkata & West Bengal stops/mores across English names, Bengali names, area, and aliases.
 */
export function searchStops(query, limit = 8) {
  const norm = normalizeQuery(query);
  if (!norm) {
    return STOPS.slice(0, limit);
  }

  const scored = [];
  for (const entry of SEARCH_INDEX) {
    let bestScore = 0;
    for (const candidate of entry.candidates) {
      if (candidate === norm) {
        bestScore = Math.max(bestScore, 100);
      } else if (candidate.startsWith(norm)) {
        bestScore = Math.max(bestScore, 80);
      } else if (candidate.includes(norm)) {
        bestScore = Math.max(bestScore, 60);
      } else {
        const tokens = norm.split(' ');
        const matched = tokens.filter((t) => t.length >= 2 && candidate.includes(t)).length;
        if (matched > 0) {
          bestScore = Math.max(bestScore, 30 + (matched / tokens.length) * 20);
        }
      }
    }

    if (bestScore > 0) {
      scored.push({ stop: entry.stop, score: bestScore });
    }
  }

  // Only run typo-tolerant Levenshtein pass when exact/substring matches are scarce
  if (scored.length < limit && norm.length >= 4) {
    const seen = new Set(scored.map((s) => s.stop.id));
    for (const entry of SEARCH_INDEX) {
      if (seen.has(entry.stop.id)) continue;
      let bestScore = 0;
      for (const candidate of entry.candidates) {
        const words = candidate.split(' ');
        for (const word of words) {
          if (word.length < 4) continue;
          const dist = editDistance(norm, word);
          if (dist <= 2) {
            bestScore = Math.max(bestScore, dist === 1 ? 52 : 38);
          }
        }
      }
      if (bestScore > 0) {
        scored.push({ stop: entry.stop, score: bestScore });
      }
    }
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      (a.stop.coordSource === 'curated' ? -1 : 1) - (b.stop.coordSource === 'curated' ? -1 : 1) ||
      a.stop.nameEn.localeCompare(b.stop.nameEn)
  );
  return scored.slice(0, limit).map((item) => item.stop);
}

/**
 * Parse a natural Bengali/Banglish/English voice or text query like:
 * - "Ultadanga to Howrah"
 * - "উল্টোডাঙা থেকে হাওড়া কোন বাস"
 * - "Gariahat theke Esplanade"
 * - Destination-only: "হাওড়া যাব", "Esplanade", "Sector 5 jabo"
 */
export function parseVoiceQuery(transcript = '') {
  const cleaned = String(transcript)
    .replace(/কোন\s*বাসটা.*/i, '')
    .replace(/কোন\s*বাস.*/i, '')
    .replace(/বাস\s*যাবে.*/i, '')
    .replace(/which\s*bus.*/i, '')
    .replace(/how\s+to\s+go\s+to\s+/i, '')
    .replace(/take\s+me\s+to\s+/i, '')
    .replace(/bus\s*to\s*/i, '')
    .replace(/^(from|থেকে)\s+/i, '')
    .replace(/\s+(?:যেতে\s*চাই|যাবো|যাব|যাবে|যাই|যাওয়া|jabo|jabe|jete\s*chai)(?:\s+.*|$)/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  const separators = [/\s+থেকে\s+/i, /\s+theke\s+/i, /\s+to\s+/i, /\s*->\s*/, /\s*→\s*/];
  for (const sep of separators) {
    const parts = cleaned.split(sep);
    if (parts.length >= 2 && parts[0].trim() && parts[1].trim()) {
      const fromMatches = searchStops(parts[0].trim(), 1);
      const toMatches = searchStops(parts[1].trim(), 1);
      return {
        raw: transcript,
        mode: 'origin_destination',
        fromQuery: parts[0].trim(),
        toQuery: parts[1].trim(),
        fromStop: fromMatches[0] || null,
        toStop: toMatches[0] || null
      };
    }
  }

  const single = searchStops(cleaned, 1);
  return {
    raw: transcript,
    mode: 'destination_only',
    fromQuery: '',
    toQuery: cleaned,
    fromStop: null,
    toStop: single[0] || null
  };
}

/**
 * Calculate stage-wise official (notified) vs. typical ground fare in INR.
 * Reflects Kolkata's documented gap (e.g., Rs 7 official stage-1 vs Rs 10 typical).
 */
export function calculateFare(operatorType, stopHopCount) {
  const hops = Math.max(1, Number(stopHopCount) || 1);
  const stages = Math.max(1, Math.ceil(hops / 2));

  if (operatorType === 'AC Shuttle') {
    const official = 20 + (stages - 1) * 10;
    return {
      stages,
      officialFareInr: official,
      typicalFareInr: official,
      fareGapNoteEn: 'WBTC AC shuttle fares are fixed per slab.',
      fareGapNoteBn: 'এসি শাটলে সাধারণত নির্ধারিত স্ল্যাব অনুযায়ী ভাড়া নেওয়া হয়।'
    };
  }

  if (operatorType === 'WBTC State') {
    const official = 7 + (stages - 1) * 3;
    const typical = 10 + (stages - 1) * 3;
    return {
      stages,
      officialFareInr: official,
      typicalFareInr: Math.max(10, typical),
      fareGapNoteEn: 'State buses follow official slabs closely; minimum Rs 10 is common on some routes.',
      fareGapNoteBn: 'সরকারি বাসে নির্ধারিত ভাড়া প্রচলিত, কিছু রুটে ন্যূনতম ১০ টাকা।'
    };
  }

  if (operatorType === 'Minibus') {
    const official = 8 + (stages - 1) * 3;
    const typical = 10 + (stages - 1) * 4;
    return {
      stages,
      officialFareInr: official,
      typicalFareInr: typical,
      fareGapNoteEn: 'Minibuses start around Rs 10 typically vs. Rs 8 notified base.',
      fareGapNoteBn: 'মিনিবাসে সাধারণত ন্যূনতম ১০ টাকা থেকে শুরু হয় (সরকারি ৮ টাকা)।'
    };
  }

  // Private bus default
  const official = 7 + (stages - 1) * 3;
  const typical = 10 + (stages - 1) * 3;
  return {
    stages,
    officialFareInr: official,
    typicalFareInr: typical,
    fareGapNoteEn: 'Official stage-1 slab is Rs 7; private operators typically charge Rs 10 minimum.',
    fareGapNoteBn: 'সরকারি প্রথম ধাপের ভাড়া ৭ টাকা, কিন্তু বাস্তবে সাধারণত ১০ টাকা নেওয়া হয়।'
  };
}

function hasCoords(stop) {
  return Boolean(stop && Number.isFinite(stop.lat) && Number.isFinite(stop.lng));
}

function estimateSegmentKm(segmentIds) {
  let km = 0;
  let lastAnchored = null;
  let unanchoredHops = 0;

  for (const id of segmentIds) {
    const stop = getStopById(id);
    if (hasCoords(stop)) {
      if (lastAnchored) {
        km += haversineKm(lastAnchored.lat, lastAnchored.lng, stop.lat, stop.lng);
      } else if (unanchoredHops > 0) {
        km += unanchoredHops * 1.4;
      }
      lastAnchored = stop;
      unanchoredHops = 0;
    } else {
      unanchoredHops += 1;
    }
  }
  if (unanchoredHops > 0) {
    km += unanchoredHops * 1.4;
  }
  return Number(km.toFixed(2));
}

function getSliceBetween(route, fromStopId, toStopId) {
  const fromIdx = route.stopIds.indexOf(fromStopId);
  const toIdx = route.stopIds.indexOf(toStopId);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return null;
  if (route.directionalOnly && fromIdx > toIdx) return null;

  const direction = fromIdx < toIdx ? 'UP' : 'DOWN';
  const segmentIds =
    fromIdx < toIdx
      ? route.stopIds.slice(fromIdx, toIdx + 1)
      : route.stopIds.slice(toIdx, fromIdx + 1).reverse();

  const distanceKm = estimateSegmentKm(segmentIds);

  return {
    direction,
    segmentIds,
    stopsCount: segmentIds.length - 1,
    distanceKm,
    terminalNameEn:
      direction === 'UP'
        ? getStopById(route.stopIds[route.stopIds.length - 1])?.nameEn
        : getStopById(route.stopIds[0])?.nameEn,
    terminalNameBn:
      direction === 'UP'
        ? getStopById(route.stopIds[route.stopIds.length - 1])?.nameBn
        : getStopById(route.stopIds[0])?.nameBn
  };
}

/**
 * Snap a GPS coordinate (lat, lng) onto the nearest segment of a route's stop-to-stop polyline
 * and compute cumulative along-route distance from the origin terminal.
 */
export function snapToRoutePolyline(lat, lng, route, direction = 'UP') {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !route?.stopIds?.length) {
    return null;
  }
  const orderedIds = direction === 'DOWN' ? [...route.stopIds].reverse() : route.stopIds;
  const stops = orderedIds.map((id) => getStopById(id)).filter((s) => hasCoords(s));
  if (stops.length === 0) return null;
  if (stops.length === 1) {
    return {
      snappedLat: stops[0].lat,
      snappedLng: stops[0].lng,
      segmentIdx: 0,
      t: 0,
      offRouteKm: Number(haversineKm(lat, lng, stops[0].lat, stops[0].lng).toFixed(3)),
      alongRouteKm: 0,
      totalRouteKm: 0,
      progressRatio: 0,
      nearestStop: stops[0]
    };
  }

  const cumKm = [0];
  for (let i = 0; i < stops.length - 1; i += 1) {
    cumKm.push(cumKm[i] + haversineKm(stops[i].lat, stops[i].lng, stops[i + 1].lat, stops[i + 1].lng));
  }
  const totalRouteKm = cumKm[cumKm.length - 1];
  const cosLat = Math.cos((lat * Math.PI) / 180);

  let best = null;
  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = stops[i];
    const b = stops[i + 1];
    const ax = a.lng * cosLat;
    const ay = a.lat;
    const bx = b.lng * cosLat;
    const by = b.lat;
    const px = lng * cosLat;
    const py = lat;

    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;
    const t =
      abLenSq > 0
        ? Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLenSq))
        : 0;

    const snappedLat = a.lat + (b.lat - a.lat) * t;
    const snappedLng = a.lng + (b.lng - a.lng) * t;
    const offRouteKm = haversineKm(lat, lng, snappedLat, snappedLng);

    if (!best || offRouteKm < best.offRouteKm) {
      const segLenKm = cumKm[i + 1] - cumKm[i];
      const alongRouteKm = cumKm[i] + segLenKm * t;
      best = {
        snappedLat,
        snappedLng,
        segmentIdx: i,
        t,
        offRouteKm: Number(offRouteKm.toFixed(3)),
        alongRouteKm: Number(alongRouteKm.toFixed(3)),
        totalRouteKm: Number(totalRouteKm.toFixed(3)),
        progressRatio: totalRouteKm > 0 ? Number((alongRouteKm / totalRouteKm).toFixed(4)) : 0,
        nearestStop: t < 0.5 ? a : b
      };
    }
  }
  return best;
}

/**
 * Estimate live bus ETA (in minutes & along-route distance) to a commuter's boarding stop.
 */
export function estimateBusEtaToStop(ride, route, targetStopId) {
  if (!ride || !route || !targetStopId) return null;
  const orderedIds =
    ride.direction === 'DOWN' ? [...route.stopIds].reverse() : route.stopIds;
  const targetIdx = orderedIds.indexOf(targetStopId);
  if (targetIdx === -1) return null;

  const targetStop = getStopById(targetStopId);
  const directDistKm = hasCoords(targetStop)
    ? Number(haversineKm(ride.lat, ride.lng, targetStop.lat, targetStop.lng).toFixed(2))
    : 0;

  // Prefer continuous snap-to-route distance when coordinates are within 2.5 km of corridor
  const snap =
    Number.isFinite(ride.lat) && Number.isFinite(ride.lng)
      ? snapToRoutePolyline(ride.lat, ride.lng, route, ride.direction)
      : null;

  if (snap && snap.offRouteKm <= 2.5) {
    const targetAlongKm = estimateSegmentKm(orderedIds.slice(0, targetIdx + 1));
    const remainingKm = Number((targetAlongKm - snap.alongRouteKm).toFixed(2));
    if (remainingKm < -0.25) {
      return { status: 'passed', stopsAway: 0, etaMins: 0, distanceKm: directDistKm };
    }
    const snappedBusIdx = Math.round(snap.segmentIdx + snap.t);
    const stopsAway = Math.max(0, targetIdx - snappedBusIdx);
    if (remainingKm <= 0.45) {
      return {
        status: 'approaching',
        stopsAway: 0,
        etaMins: 2,
        distanceKm: Math.max(0, remainingKm)
      };
    }
    const etaMins = Math.max(3, Math.round((remainingKm / 19) * 60 + stopsAway * 1.0));
    return {
      status: 'en_route',
      stopsAway,
      etaMins,
      distanceKm: remainingKm
    };
  }

  let busIdx = ride.nearestStopId ? orderedIds.indexOf(ride.nearestStopId) : -1;
  if (busIdx === -1) {
    let minD = Infinity;
    orderedIds.forEach((id, idx) => {
      const s = getStopById(id);
      if (!hasCoords(s)) return;
      const d = haversineKm(ride.lat, ride.lng, s.lat, s.lng);
      if (d < minD) {
        minD = d;
        busIdx = idx;
      }
    });
  }
  if (busIdx === -1) busIdx = 0;

  if (busIdx > targetIdx) {
    return { status: 'passed', stopsAway: 0, etaMins: 0, distanceKm: directDistKm };
  }

  const stopsAway = targetIdx - busIdx;
  if (stopsAway === 0 || directDistKm <= 0.45) {
    return { status: 'approaching', stopsAway: 0, etaMins: 2, distanceKm: directDistKm };
  }

  const segmentKm = estimateSegmentKm(orderedIds.slice(busIdx, targetIdx + 1));
  const etaMins = Math.max(3, Math.round((segmentKm / 19) * 60 + stopsAway * 1.2));
  return {
    status: 'en_route',
    stopsAway,
    etaMins,
    distanceKm: segmentKm || directDistKm
  };
}

/**
 * Compute deterministic schedule-estimated UP & DOWN bus positions along a route
 * when no live crowd-verified Mor Ride / Traccar ping is active.
 */
export function estimateScheduledBusPositions(route, nowMs = Date.now()) {
  if (!route || !Array.isArray(route.stopIds) || route.stopIds.length < 2) {
    return [];
  }

  const freqMins = Math.max(6, Number(route.frequencyMins) || 12);
  const totalKm = Math.max(1, estimateSegmentKm(route.stopIds));
  const tripDurationMs = Math.max(12 * 60_000, ((totalKm / 22) * 60 + (route.stopIds.length - 1) * 1.2) * 60_000);
  const headwayMs = freqMins * 60_000;

  const buildForDirection = (direction, offsetMs) => {
    const orderedIds = (direction === 'DOWN' ? [...route.stopIds].reverse() : route.stopIds).filter((id) =>
      hasCoords(getStopById(id))
    );
    if (orderedIds.length < 2) return null;
    const elapsedInCycle = ((nowMs + offsetMs) % headwayMs) / headwayMs;
    // Place bus cleanly along the corridor proportional to headway fraction (bounded 8%..88%)
    const routeFraction = 0.08 + elapsedInCycle * 0.8;

    const segLengths = [];
    let cumKm = 0;
    for (let i = 0; i < orderedIds.length - 1; i += 1) {
      const a = getStopById(orderedIds[i]);
      const b = getStopById(orderedIds[i + 1]);
      const km = a && b ? Math.max(0.1, haversineKm(a.lat, a.lng, b.lat, b.lng)) : 1;
      segLengths.push(km);
      cumKm += km;
    }

    const targetKm = routeFraction * cumKm;
    let walkedKm = 0;
    let segIdx = 0;
    let segProgress = 0;

    for (let i = 0; i < segLengths.length; i += 1) {
      if (walkedKm + segLengths[i] >= targetKm || i === segLengths.length - 1) {
        segIdx = i;
        segProgress = Math.max(0, Math.min(1, (targetKm - walkedKm) / segLengths[i]));
        break;
      }
      walkedKm += segLengths[i];
    }

    const fromStop = getStopById(orderedIds[segIdx]);
    const toStop = getStopById(orderedIds[segIdx + 1]);
    if (!fromStop || !toStop) return null;

    const lat = fromStop.lat + (toStop.lat - fromStop.lat) * segProgress;
    const lng = fromStop.lng + (toStop.lng - fromStop.lng) * segProgress;
    const nearest = segProgress < 0.5 ? fromStop : toStop;

    return {
      rideId: `sched-${route.id}-${direction.toLowerCase()}`,
      routeId: route.id,
      routeNumber: route.number,
      operatorType: route.operatorType,
      direction,
      lat,
      lng,
      bearingDeg: Math.round(calculateBearingDeg(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng)),
      nearestStopId: nearest.id,
      nearestStopNameEn: nearest.nameEn,
      nearestStopNameBn: nearest.nameBn,
      crowd: 'standing',
      isScheduledEstimate: true,
      isSimulated: false,
      confirmations: 0,
      tripMins: Math.round(tripDurationMs / 60_000),
      updatedAt: nowMs
    };
  };

  return [buildForDirection('UP', 0), buildForDirection('DOWN', Math.round(headwayMs * 0.45))].filter(Boolean);
}

function parseHhMmToMins(hhmm, fallbackMins) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMins;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Return the next `count` incoming buses (live GPS first, then upcoming scheduled times)
 * heading in `direction` toward `stopId`, excluding buses that already passed `stopId`.
 */
export function getUpcomingBusesForStop(
  route,
  stopId,
  direction = 'UP',
  liveRides = [],
  nowMs = Date.now(),
  count = 3
) {
  if (!route || !stopId) return [];
  const dir = direction === 'DOWN' ? 'DOWN' : 'UP';
  const freqMins = Math.max(5, Number(route.frequencyMins) || 12);

  const upcoming = [];

  // 1. Live crowd-verified / simulated buses on this route+direction that haven't passed stopId
  const matchingLive = (liveRides || []).filter(
    (r) => r.routeId === route.id && r.direction === dir
  );
  for (const ride of matchingLive) {
    const eta = estimateBusEtaToStop(ride, route, stopId);
    if (!eta || eta.status === 'passed') continue;
    upcoming.push({
      id: ride.rideId,
      source: 'live',
      etaMins: eta.etaMins,
      arrivalMs: nowMs + eta.etaMins * 60_000,
      stopsAway: eta.stopsAway,
      nearestStopNameEn: ride.nearestStopNameEn,
      nearestStopNameBn: ride.nearestStopNameBn,
      crowd: ride.crowd,
      confirmations: ride.confirmations || 1,
      ride
    });
  }
  upcoming.sort((a, b) => a.etaMins - b.etaMins);

  // 2. Upcoming scheduled buses for this direction
  const orderedIds = dir === 'DOWN' ? [...route.stopIds].reverse() : route.stopIds;
  const targetIdx = orderedIds.indexOf(stopId);
  const kmFromStart =
    targetIdx > 0 ? estimateSegmentKm(orderedIds.slice(0, targetIdx + 1)) : 0;
  const minsFromTerminal =
    targetIdx > 0 ? Math.round((kmFromStart / 21) * 60 + targetIdx * 1.2) : 0;

  const firstDepMins = parseHhMmToMins(route.firstBus, 5 * 60 + 30);
  const lastDepMins = parseHhMmToMins(route.lastBus, 22 * 60);

  const nowDate = new Date(nowMs);
  const midnightMs = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
    0,
    0,
    0,
    0
  ).getTime();
  const nowMinsToday = (nowMs - midnightMs) / 60_000;

  const schedDir = estimateScheduledBusPositions(route, nowMs).find((b) => b.direction === dir);
  const schedEta = schedDir ? estimateBusEtaToStop(schedDir, route, stopId) : null;

  let firstUpcomingEta;
  if (nowMinsToday < firstDepMins + minsFromTerminal) {
    firstUpcomingEta = Math.max(1, Math.round(firstDepMins + minsFromTerminal - nowMinsToday));
  } else if (nowMinsToday > lastDepMins + minsFromTerminal) {
    // Next morning's first bus
    firstUpcomingEta = Math.round(24 * 60 - nowMinsToday + firstDepMins + minsFromTerminal);
  } else if (schedEta && schedEta.status !== 'passed') {
    firstUpcomingEta = schedEta.etaMins;
  } else {
    const minsSinceFirst = nowMinsToday - (firstDepMins + minsFromTerminal);
    const rem = freqMins - (minsSinceFirst % freqMins);
    firstUpcomingEta = Math.max(2, Math.round(rem));
  }

  for (let slot = 0; slot < count + 2 && upcoming.length < count; slot += 1) {
    const etaMins = firstUpcomingEta + slot * freqMins;
    const tooCloseToLive = upcoming.some(
      (u) => u.source === 'live' && Math.abs(u.etaMins - etaMins) <= 2
    );
    if (tooCloseToLive) continue;

    upcoming.push({
      id: `sched-${route.id}-${dir.toLowerCase()}-${slot}`,
      source: 'scheduled',
      etaMins,
      arrivalMs: nowMs + etaMins * 60_000,
      stopsAway: slot === 0 && schedEta && schedEta.status !== 'passed' ? schedEta.stopsAway : null,
      nearestStopNameEn: slot === 0 && schedEta ? schedEta.nearestStopNameEn : null,
      nearestStopNameBn: slot === 0 && schedEta ? schedEta.nearestStopNameBn : null,
      crowd: null,
      confirmations: 0,
      ride: slot === 0 ? schedDir : null
    });
  }

  upcoming.sort((a, b) => a.etaMins - b.etaMins);
  return upcoming.slice(0, count);
}

/**
 * Format minutes since midnight (e.g. 20*60 + 15) into "8:15 PM".
 */
export function formatMinsToClock(minsFromMidnight) {
  const total = ((Math.round(minsFromMidnight) % 1440) + 1440) % 1440;
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/**
 * Compute stop-adjusted schedule plan for a given departure time:
 * - firstBusMins / lastBusMins passing `stopId` (terminal departure + route travel offset)
 * - remainingBuses at or after `plannedMinsToday`
 * - leaveByMins (practical 8-min buffer before last bus)
 * - upcomingAtTime (next 3 departures after `plannedMinsToday`)
 */
export function getStopSchedulePlan(
  route,
  stopId,
  direction = 'UP',
  plannedMinsToday = null,
  nowMs = Date.now(),
  windowHours = 3
) {
  if (!route || !stopId) return null;
  const dir = direction === 'DOWN' ? 'DOWN' : 'UP';
  const freqMins = Math.max(5, Number(route.frequencyMins) || 12);
  const safeWindowHours = Math.max(1, Math.min(6, Number(windowHours) || 3));

  const orderedIds = dir === 'DOWN' ? [...route.stopIds].reverse() : route.stopIds;
  const targetIdx = orderedIds.indexOf(stopId);
  const kmFromStart =
    targetIdx > 0 ? estimateSegmentKm(orderedIds.slice(0, targetIdx + 1)) : 0;
  const minsFromTerminal =
    targetIdx > 0 ? Math.round((kmFromStart / 21) * 60 + targetIdx * 1.2) : 0;

  const firstDepMins = parseHhMmToMins(route.firstBus, 5 * 60 + 30);
  const lastDepMins = parseHhMmToMins(route.lastBus, 22 * 60);

  const firstStopMins = firstDepMins + minsFromTerminal;
  const rawLastStopMins = Math.max(firstStopMins, lastDepMins + minsFromTerminal);
  const lastBusMins =
    firstStopMins + Math.floor((rawLastStopMins - firstStopMins) / freqMins) * freqMins;

  let queryMins = plannedMinsToday;
  if (!Number.isFinite(queryMins)) {
    const d = new Date(nowMs);
    queryMins = d.getHours() * 60 + d.getMinutes();
  }

  const effectiveStart =
    queryMins <= firstStopMins
      ? firstStopMins
      : firstStopMins + Math.ceil((queryMins - firstStopMins) / freqMins) * freqMins;

  const serviceEnded = effectiveStart > lastBusMins;
  const remainingBuses = serviceEnded
    ? 0
    : Math.floor((lastBusMins - effectiveStart) / freqMins) + 1;

  const upcomingAtTime = [];
  const windowEndMins = queryMins + safeWindowHours * 60;
  const windowDepartures = [];

  if (!serviceEnded) {
    for (let slot = 0; slot < 3; slot += 1) {
      const m = effectiveStart + slot * freqMins;
      if (m > lastBusMins) break;
      upcomingAtTime.push(m);
    }
    const maxWindowLimit = Math.min(lastBusMins, windowEndMins);
    for (let m = effectiveStart; m <= maxWindowLimit; m += freqMins) {
      windowDepartures.push(m);
    }
  }

  const fullTimetable = [];
  for (let m = firstStopMins; m <= lastBusMins; m += freqMins) {
    fullTimetable.push(m);
  }

  return {
    firstBusMins: firstStopMins,
    lastBusMins,
    leaveByMins: Math.max(0, lastBusMins - 8),
    remainingBuses,
    serviceEnded,
    lastBusSoon: !serviceEnded && lastBusMins - queryMins <= 45,
    nextBusMins: upcomingAtTime[0] ?? null,
    upcomingAtTime,
    windowHours: safeWindowHours,
    windowDepartures,
    windowCount: windowDepartures.length,
    fullTimetable,
    minsFromTerminal
  };
}

/**
 * Find direct and 1-change journeys between two Kolkata/West Bengal stops using the inverted stop index.
 */
export function findJourneys(fromStopId, toStopId) {
  if (!fromStopId || !toStopId || fromStopId === toStopId) {
    return { direct: [], transfers: [] };
  }

  const fromRoutes = routesByStopId.get(fromStopId) || [];
  const toRoutes = routesByStopId.get(toStopId) || [];

  const direct = [];
  const directRouteIds = new Set();

  for (const route of fromRoutes) {
    const slice = getSliceBetween(route, fromStopId, toStopId);
    if (!slice) continue;
    directRouteIds.add(route.id);
    const fare = calculateFare(route.operatorType, slice.stopsCount);
    const estimatedMinutes = Math.max(8, Math.round((slice.distanceKm / 19) * 60 + slice.stopsCount * 1.5));
    direct.push({
      type: 'direct',
      totalStops: slice.stopsCount,
      distanceKm: slice.distanceKm,
      estimatedMinutes,
      totalTypicalFareInr: fare.typicalFareInr,
      totalOfficialFareInr: fare.officialFareInr,
      legs: [
        {
          route,
          fromStop: getStopById(fromStopId),
          toStop: getStopById(toStopId),
          boardingHint: route.boardingHints?.[fromStopId] || null,
          ...slice,
          fare
        }
      ]
    });
  }

  direct.sort(
    (a, b) =>
      (a.legs[0].route.source === 'curated' ? -1 : 1) -
        (b.legs[0].route.source === 'curated' ? -1 : 1) ||
      a.totalStops - b.totalStops ||
      a.totalTypicalFareInr - b.totalTypicalFareInr
  );

  // 1-change transfers (indexed intersection of fromRoutes x toRoutes)
  const transfers = [];
  const seenPairs = new Set();

  if (direct.length < 6) {
    const r2Candidates = toRoutes.filter((r2) => !directRouteIds.has(r2.id));
    const r2SetByStop = new Map();
    for (const r2 of r2Candidates) {
      for (const sid of r2.stopIds) {
        if (sid === fromStopId || sid === toStopId) continue;
        if (!r2SetByStop.has(sid)) r2SetByStop.set(sid, []);
        r2SetByStop.get(sid).push(r2);
      }
    }

    for (const r1 of fromRoutes) {
      if (directRouteIds.has(r1.id)) continue;
      for (const transferStopId of r1.stopIds) {
        if (transferStopId === fromStopId || transferStopId === toStopId) continue;
        const connectingR2s = r2SetByStop.get(transferStopId);
        if (!connectingR2s) continue;

        const leg1Slice = getSliceBetween(r1, fromStopId, transferStopId);
        if (!leg1Slice) continue;

        for (const r2 of connectingR2s) {
          if (r2.id === r1.id) continue;
          const leg2Slice = getSliceBetween(r2, transferStopId, toStopId);
          if (!leg2Slice) continue;

          const pairKey = `${r1.number}->${transferStopId}->${r2.number}`;
          if (seenPairs.has(pairKey)) continue;
          seenPairs.add(pairKey);

          const fare1 = calculateFare(r1.operatorType, leg1Slice.stopsCount);
          const fare2 = calculateFare(r2.operatorType, leg2Slice.stopsCount);
          const totalStops = leg1Slice.stopsCount + leg2Slice.stopsCount;
          const totalKm = Number((leg1Slice.distanceKm + leg2Slice.distanceKm).toFixed(2));
          const estimatedMinutes = Math.max(15, Math.round((totalKm / 19) * 60 + totalStops * 1.5 + 6));

          transfers.push({
            type: 'transfer',
            transferStop: getStopById(transferStopId),
            totalStops,
            distanceKm: totalKm,
            estimatedMinutes,
            totalTypicalFareInr: fare1.typicalFareInr + fare2.typicalFareInr,
            totalOfficialFareInr: fare1.officialFareInr + fare2.officialFareInr,
            legs: [
              {
                route: r1,
                fromStop: getStopById(fromStopId),
                toStop: getStopById(transferStopId),
                boardingHint: r1.boardingHints?.[fromStopId] || null,
                ...leg1Slice,
                fare: fare1
              },
              {
                route: r2,
                fromStop: getStopById(transferStopId),
                toStop: getStopById(toStopId),
                boardingHint: r2.boardingHints?.[transferStopId] || null,
                ...leg2Slice,
                fare: fare2
              }
            ]
          });
        }
      }
    }

    transfers.sort(
      (a, b) =>
        a.totalStops - b.totalStops ||
        a.totalTypicalFareInr - b.totalTypicalFareInr
    );
  }

  return {
    direct: direct.slice(0, 20),
    transfers: transfers.slice(0, 8)
  };
}
