import { STOPS, ROUTES } from '../shared/kolkataTransitData.js';
import { haversineKm, normalizeQuery, searchStops } from '../shared/router.js';

const OVERPASS_URL = process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter';
const NOMINATIM_URL = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search';
const CACHE_TTL_MS = 10 * 60 * 1000;

/** @type {Map<string, { fetchedAt: number, stops: any[], routeRefs: string[] }>} */
const osmGridCache = new Map();

/** @type {Map<string, { fetchedAt: number, place: any | null }>} */
const geocodeCache = new Map();

/**
 * Resolve any place, bus stand, or landmark across West Bengal using local Mor stops first,
 * then OpenStreetMap Nominatim bounded to West Bengal.
 */
export async function geocodeWestBengalPlace(rawQuery) {
  const text = String(rawQuery || '').trim();
  if (!text) return { error: 'Place query is required.' };

  const norm = normalizeQuery(text);
  const localMatches = searchStops(text, 3);
  if (localMatches.length > 0) {
    const top = localMatches[0];
    const topText = normalizeQuery(`${top.nameEn} ${top.nameBn} ${(top.aliases || []).join(' ')}`);
    const isStrongMatch =
      topText.includes(norm) ||
      norm.split(' ').some((tok) => tok.length >= 3 && topText.includes(tok));
    if (isStrongMatch) {
      return {
        place: {
          name: top.nameEn,
          nameBn: top.nameBn,
          lat: top.lat,
          lng: top.lng,
          stopId: top.id,
          source: 'mor'
        }
      };
    }
  }

  const cached = geocodeCache.get(norm);
  if (cached && Date.now() - cached.fetchedAt < 30 * 60 * 1000) {
    return cached.place ? { place: cached.place } : { error: 'Place not found in West Bengal.' };
  }

  try {
    const params = new URLSearchParams({
      q: `${text}, West Bengal, India`,
      format: 'jsonv2',
      limit: '3',
      countrycodes: 'in',
      viewbox: '85.80,27.35,89.90,21.40',
      bounded: '1'
    });

    const resp = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
      headers: {
        'User-Agent': 'MorKolkataBusGuide/1.0 (https://github.com/hematejaswi-30/MOR)',
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(6500)
    });
    if (!resp.ok) throw new Error(`Nominatim HTTP ${resp.status}`);

    const rows = await resp.json();
    const hit = Array.isArray(rows) ? rows[0] : null;
    if (!hit) {
      geocodeCache.set(norm, { fetchedAt: Date.now(), place: null });
      return { error: `No place named "${text}" found in West Bengal.` };
    }

    const place = {
      name: hit.display_name?.split(',').slice(0, 2).join(', ') || text,
      nameBn: hit.display_name?.split(',')[0] || text,
      lat: Number(hit.lat),
      lng: Number(hit.lon),
      stopId: null,
      source: 'osm_nominatim'
    };
    geocodeCache.set(norm, { fetchedAt: Date.now(), place });
    return { place };
  } catch (err) {
    return { error: `Geocoding unavailable (${err.message}).` };
  }
}

/**
 * Fetch surrounding real bus stops and bus route refs from OpenStreetMap Overpass API.
 * Gracefully degrades to empty results when offline or rate-limited.
 */
async function fetchOsmNearby(lat, lng, radiusMeters = 2200) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = osmGridCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { ...cached, source: 'cache' };
  }

  const query = `
    [out:json][timeout:7];
    (
      node["highway"="bus_stop"](around:${radiusMeters},${lat},${lng});
      node["public_transport"~"platform|stop_position"]["bus"="yes"](around:${radiusMeters},${lat},${lng});
      relation["type"="route"]["route"="bus"](around:${radiusMeters},${lat},${lng});
    );
    out center tags 80;
  `.trim();

  try {
    const resp = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(7500)
    });

    if (!resp.ok) {
      throw new Error(`Overpass HTTP ${resp.status}`);
    }

    const data = await resp.json();
    const elements = Array.isArray(data?.elements) ? data.elements : [];

    const stops = [];
    const seenCoords = new Set();
    const routeRefs = new Set();

    for (const el of elements) {
      if (el.type === 'relation' && el.tags?.route === 'bus') {
        const ref = el.tags.ref || el.tags.name;
        if (ref) routeRefs.add(String(ref).trim());
        continue;
      }

      const sLat = el.lat ?? el.center?.lat;
      const sLng = el.lon ?? el.center?.lon;
      if (!Number.isFinite(sLat) || !Number.isFinite(sLng)) continue;

      const coordKey = `${sLat.toFixed(4)},${sLng.toFixed(4)}`;
      if (seenCoords.has(coordKey)) continue;
      seenCoords.add(coordKey);

      const name =
        el.tags?.name ||
        el.tags?.['name:en'] ||
        el.tags?.['name:bn'] ||
        el.tags?.ref ||
        'Local Bus Stop';

      stops.push({
        id: `osm-${el.id}`,
        nameEn: el.tags?.['name:en'] || name,
        nameBn: el.tags?.['name:bn'] || name,
        lat: sLat,
        lng: sLng,
        source: 'osm',
        routeRef: el.tags?.route_ref || null
      });
    }

    const entry = {
      fetchedAt: Date.now(),
      stops: stops.slice(0, 45),
      routeRefs: Array.from(routeRefs).slice(0, 20)
    };
    osmGridCache.set(key, entry);
    return { ...entry, source: 'overpass' };
  } catch (err) {
    return {
      fetchedAt: Date.now(),
      stops: cached?.stops || [],
      routeRefs: cached?.routeRefs || [],
      source: 'offline_fallback',
      error: err.message
    };
  }
}

/**
 * Compute surrounding Mor stops, OSM bus stops, nearby routes, and active buses
 * for any GPS coordinate (used for live surrounding map & "Buses Near Me" feed).
 */
export async function getNearbyTransit({ lat, lng, activeRides = [], radiusKm = 5 }) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
    return { error: 'Valid lat and lng query parameters are required.' };
  }

  const osmPromise = fetchOsmNearby(latNum, lngNum, Math.min(3500, Math.round(radiusKm * 600)));

  // Score all geocoded Mor stops by distance
  const rankedMorStops = STOPS.filter(
    (stop) => Number.isFinite(stop.lat) && Number.isFinite(stop.lng)
  )
    .map((stop) => ({
      ...stop,
      source: 'mor',
      distanceKm: Number(haversineKm(latNum, lngNum, stop.lat, stop.lng).toFixed(2))
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const nearbyMorStops = rankedMorStops.filter((s) => s.distanceKm <= radiusKm);
  const nearestWithinMetro = rankedMorStops[0]?.distanceKm <= 25;
  const effectiveMorStops =
    nearbyMorStops.length > 0
      ? nearbyMorStops
      : nearestWithinMetro
        ? rankedMorStops.slice(0, 3)
        : [];
  const nearbyStopIdSet = new Set(effectiveMorStops.map((s) => s.id));

  // Routes serving the closest stops
  const nearbyRoutes = ROUTES.filter((route) =>
    route.stopIds.some((id) => nearbyStopIdSet.has(id))
  ).map((route) => {
    const servedStops = route.stopIds
      .filter((id) => nearbyStopIdSet.has(id))
      .map((id) => effectiveMorStops.find((s) => s.id === id))
      .filter(Boolean)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    const liveOnRoute = activeRides.filter((r) => r.routeId === route.id);
    return {
      id: route.id,
      number: route.number,
      operatorType: route.operatorType,
      nameEn: route.nameEn,
      nameBn: route.nameBn,
      frequencyMins: route.frequencyMins,
      yatriSathiCovered: route.yatriSathiCovered,
      closestStop: servedStops[0] || null,
      liveCount: liveOnRoute.length
    };
  }).slice(0, 18);

  // All live buses near the user (sorted by distance)
  const nearbyLiveBuses = activeRides
    .map((ride) => ({
      ...ride,
      distanceKm: Number(haversineKm(latNum, lngNum, ride.lat, ride.lng).toFixed(2))
    }))
    .filter((ride) => ride.distanceKm <= Math.max(radiusKm * 2, 10))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const osm = await osmPromise;
  const osmStopsWithDist = osm.stops
    .map((s) => ({
      ...s,
      distanceKm: Number(haversineKm(latNum, lngNum, s.lat, s.lng).toFixed(2))
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return {
    center: { lat: latNum, lng: lngNum },
    nearestMorStop: rankedMorStops[0] || null,
    morStops: nearbyMorStops,
    osmStops: osmStopsWithDist,
    osmRouteRefs: osm.routeRefs,
    osmSource: osm.source,
    nearbyRoutes,
    nearbyLiveBuses
  };
}
