/**
 * Import Kolkata & West Bengal bus stops and routes from Akash190104/kolkata-travel-router
 * (busdata.json), merge with Mor's curated Bengali stops/routes, interpolate corridor
 * coordinates between anchored stops, and partition every bus stand into small
 * geographic grid tiles & West Bengal zones.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CURATED_STOPS, CURATED_ROUTES } from '../shared/curatedTransitData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'shared', 'wbTransitCatalog.json');

const LOCAL_CACHE_CANDIDATES = [
  path.join(ROOT, 'scripts', 'busdata.json'),
  'C:/Users/Hema Tejaswi/.gemini/antigravity/brain/0f845e34-ac4a-4bcf-919f-7f6f565d533d/scratch/busdata.json'
];

const BUSDATA_URL =
  process.env.BUSDATA_URL ||
  'https://raw.githubusercontent.com/Akash190104/kolkata-travel-router/main/busdata.json';

function norm(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFC')
    .replace(/\bmore\b/g, 'mor')
    .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(str = '') {
  const base = String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || 'stop';
}

function classifyZone(lat, lng, scope) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return scope === 'regional' ? 'Regional West Bengal (Districts)' : 'Greater Kolkata & Suburbs';
  }
  if (lat > 22.95 || lng < 88.15 || lng > 88.78) return 'Regional West Bengal (Districts)';
  if (lat >= 22.66 && lng >= 88.44) return 'Barasat, Madhyamgram & Banipur';
  if (lat >= 22.70 && lng < 88.44) return 'Barrackpore & Hooghly Belt';
  if (lat >= 22.64 && lat < 22.70 && lng >= 88.35 && lng < 88.44) return 'Belghoria, Nimta & Dunlop';
  if (lat >= 22.55 && lat <= 22.63 && lng >= 88.405) return 'Salt Lake & New Town';
  if (lat >= 22.585 && lat < 22.66 && lng >= 88.38 && lng < 88.46) return 'Ultadanga, Lake Town & Airport';
  if (lat >= 22.55 && lat <= 22.66 && lng < 88.348) return 'Howrah & Santragachi';
  if (lat >= 22.58 && lat < 22.64 && lng >= 88.348 && lng < 88.395) return 'North Kolkata & Shyambazar';
  if (lat >= 22.54 && lat < 22.585 && lng >= 88.345 && lng < 88.405) return 'Central Kolkata & Sealdah';
  if (lat >= 22.45 && lat < 22.54 && lng < 88.33) return 'Behala & Taratala';
  if (lat >= 22.44 && lat < 22.55 && lng >= 88.38) return 'EM Bypass & Garia';
  if (lat < 22.45) return 'South 24 Parganas';
  return 'South Kolkata (Gariahat–Tollygunge)';
}

function computeTileId(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return 'wb-regional';
  // ~4 km x 4 km grid cell
  const latCell = (Math.floor(lat / 0.04) * 0.04).toFixed(2);
  const lngCell = (Math.floor(lng / 0.04) * 0.04).toFixed(2);
  return `${latCell}_${lngCell}`;
}

function mapOperatorType(kind, code) {
  const upper = String(code || '').toUpperCase();
  if (kind === 'metro') return 'Metro';
  if (kind === 'mini') return 'Minibus';
  if (upper.startsWith('AC') || upper.startsWith('VS') || upper.startsWith('V-')) return 'AC Shuttle';
  if (kind === 'government') return 'WBTC State';
  return 'Private';
}

async function loadRawBusData() {
  for (const candidate of LOCAL_CACHE_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return JSON.parse(fs.readFileSync(candidate, 'utf8'));
    }
  }
  const resp = await fetch(BUSDATA_URL);
  if (!resp.ok) throw new Error(`Failed to fetch busdata.json: HTTP ${resp.status}`);
  return resp.json();
}

async function main() {
  const raw = await loadRawBusData();
  const aliasMap = raw.aliases || {};

  // 1. Seed stop lookup with curated Mor stops
  const stopsById = new Map();
  const nameToStopId = new Map();

  for (const s of CURATED_STOPS) {
    const entry = {
      ...s,
      aliases: [...(s.aliases || [])],
      coordSource: 'curated',
      tileId: computeTileId(s.lat, s.lng),
      zone: classifyZone(s.lat, s.lng, 'local')
    };
    stopsById.set(entry.id, entry);
    nameToStopId.set(norm(s.nameEn), entry.id);
    nameToStopId.set(norm(s.nameBn), entry.id);
    for (const al of s.aliases || []) {
      nameToStopId.set(norm(al), entry.id);
    }
  }

  // Explicit bridges from kolkata-travel-router stop names to Mor curated stop IDs
  const curatedBridges = {
    'esplanade': 'esplanade',
    'dharmatala': 'esplanade',
    'ultadanga': 'ultadanga',
    'ultadanga hudco': 'ultadanga',
    'bidhannagar road': 'ultadanga',
    'howrah station': 'howrah',
    'bbd bag': 'bbd_bag',
    'dalhousie': 'bbd_bag',
    'sealdah': 'sealdah',
    'sealdah station': 'sealdah',
    'college street': 'college_street',
    'mg road': 'mg_road',
    'shyambazar': 'shyambazar',
    'dunlop': 'dunlop',
    'nimta bazar': 'nimta_201',
    'laketown': 'laketown',
    'lake town': 'laketown',
    'nagerbazar': 'nagerbazar',
    'airport gate 1': 'airport',
    'kankurgachi': 'kankurgachi',
    'beleghata': 'beleghata',
    'chingrighata': 'chingrighata',
    'karunamoyee': 'karunamoyee',
    'wipro': 'sector_v',
    'narkelbagan': 'biswa_bangla',
    'biswa bangla gate': 'biswa_bangla',
    'park circus': 'park_circus',
    'science city': 'science_city',
    'exide': 'exide',
    'exide mor': 'exide',
    'hazra': 'hazra',
    'hazra mor': 'hazra',
    'rashbehari': 'rashbehari',
    'gariahat': 'gariahat',
    'ruby': 'ruby',
    'jadavpur 8b': 'jadavpur',
    'tollygunge phari': 'tollygunge',
    'garia': 'garia',
    'behala chowrasta': 'behala',
    'taratala': 'taratala',
    'banipur': 'banipur',
    'habra': 'habra',
    'ashoknagar': 'ashoknagar',
    'barasat': 'barasat',
    'barasat chapadali': 'barasat',
    'madhyamgram': 'madhyamgram'
  };

  for (const [k, id] of Object.entries(curatedBridges)) {
    nameToStopId.set(norm(k), id);
  }

  const resolveStopName = (rawName) => {
    const canonical = aliasMap[rawName] || rawName;
    const key = norm(canonical);
    if (nameToStopId.has(key)) return nameToStopId.get(key);
    const rawKey = norm(rawName);
    if (nameToStopId.has(rawKey)) return nameToStopId.get(rawKey);
    return null;
  };

  // Track scope hints per stop from raw routes
  const stopScope = new Map();
  for (const r of raw.routes || []) {
    for (const sName of r.stops || []) {
      const prev = stopScope.get(norm(sName));
      if (prev !== 'local') stopScope.set(norm(sName), r.scope || 'local');
    }
  }

  // 2. Add all busdata.json stops
  for (const s of raw.stops || []) {
    const existingId = resolveStopName(s.name);
    if (existingId) {
      const existing = stopsById.get(existingId);
      if (existing && !existing.aliases.includes(s.name)) {
        existing.aliases.push(s.name);
      }
      if (
        existing &&
        !Number.isFinite(existing.lat) &&
        Number.isFinite(s.lat) &&
        Number.isFinite(s.lng)
      ) {
        existing.lat = s.lat;
        existing.lng = s.lng;
        existing.coordSource = 'busdata';
      }
      continue;
    }

    let id = `wb_${slugify(s.name)}`;
    let suffix = 2;
    while (stopsById.has(id)) {
      id = `wb_${slugify(s.name)}_${suffix}`;
      suffix += 1;
    }

    const lat = Number.isFinite(s.lat) ? s.lat : null;
    const lng = Number.isFinite(s.lng) ? s.lng : null;
    const scope = stopScope.get(norm(s.name)) || 'local';

    stopsById.set(id, {
      id,
      nameEn: s.name,
      nameBn: s.name,
      area: classifyZone(lat, lng, scope),
      lat,
      lng,
      aliases: [s.name.toLowerCase()],
      coordSource: lat !== null ? 'busdata' : 'pending',
      tileId: computeTileId(lat, lng),
      zone: classifyZone(lat, lng, scope)
    });
    nameToStopId.set(norm(s.name), id);
  }

  // Add aliases pointing to resolved stop IDs
  for (const [aliasName, targetName] of Object.entries(aliasMap)) {
    const targetId = resolveStopName(targetName);
    if (targetId && stopsById.has(targetId)) {
      const st = stopsById.get(targetId);
      if (!st.aliases.some((a) => norm(a) === norm(aliasName))) {
        st.aliases.push(aliasName);
      }
    }
  }

  // 3. Build routes (curated first, then imported + deduplicated UP/DOWN pairs)
  const routes = CURATED_ROUTES.map((r) => ({ ...r, source: 'curated' }));
  const curatedSigSet = new Set(
    CURATED_ROUTES.map((r) => norm(r.number).replace(/\s+/g, ''))
  );

  const importedPairs = new Map();
  for (const r of raw.routes || []) {
    const stopIds = [];
    for (const rawStop of r.stops || []) {
      let sid = resolveStopName(rawStop);
      if (!sid) {
        sid = `wb_${slugify(rawStop)}`;
        let n = 2;
        while (stopsById.has(sid)) {
          sid = `wb_${slugify(rawStop)}_${n}`;
          n += 1;
        }
        stopsById.set(sid, {
          id: sid,
          nameEn: rawStop,
          nameBn: rawStop,
          area: r.scope === 'regional' ? 'Regional West Bengal (Districts)' : 'Greater Kolkata & Suburbs',
          lat: null,
          lng: null,
          aliases: [rawStop.toLowerCase()],
          coordSource: 'pending',
          tileId: 'wb-regional',
          zone: r.scope === 'regional' ? 'Regional West Bengal (Districts)' : 'Greater Kolkata & Suburbs'
        });
        nameToStopId.set(norm(rawStop), sid);
      }
      if (stopIds[stopIds.length - 1] !== sid) {
        stopIds.push(sid);
      }
    }

    if (stopIds.length < 2) continue;

    const codeNorm = norm(r.code).replace(/\s+/g, '');
    if (curatedSigSet.has(codeNorm)) continue;

    const fwd = stopIds.join('|');
    const rev = [...stopIds].reverse().join('|');
    const canonicalPairKey = `${codeNorm}::${fwd < rev ? fwd : rev}`;

    if (!importedPairs.has(canonicalPairKey)) {
      importedPairs.set(canonicalPairKey, {
        code: r.code,
        kind: r.kind,
        scope: r.scope || 'local',
        stopIds,
        hasReverse: false
      });
    } else {
      const existing = importedPairs.get(canonicalPairKey);
      if (existing.stopIds.join('|') === rev) {
        existing.hasReverse = true;
      }
    }
  }

  let routeIdx = 0;
  for (const entry of importedPairs.values()) {
    routeIdx += 1;
    const first = stopsById.get(entry.stopIds[0]);
    const last = stopsById.get(entry.stopIds[entry.stopIds.length - 1]);
    const opType = mapOperatorType(entry.kind, entry.code);
    const id = `wb-r-${slugify(entry.code)}-${routeIdx}`;
    routes.push({
      id,
      number: entry.code,
      operatorType: opType,
      scope: entry.scope,
      nameEn: `${first?.nameEn || 'Origin'} — ${last?.nameEn || 'Destination'}`,
      nameBn: `${first?.nameBn || first?.nameEn || ''} — ${last?.nameBn || last?.nameEn || ''}`,
      frequencyMins: opType === 'AC Shuttle' ? 20 : opType === 'Minibus' ? 12 : 14,
      firstBus: '05:45',
      lastBus: '21:45',
      yatriSathiCovered: opType === 'WBTC State' || opType === 'AC Shuttle',
      directionalOnly: !entry.hasReverse,
      boardingHints: {},
      stopIds: entry.stopIds,
      source: 'kolkata-travel-router'
    });
  }

  // 4. Multi-pass corridor coordinate interpolation for un-anchored intermediate stops
  for (let pass = 0; pass < 5; pass += 1) {
    let updated = 0;
    for (const route of routes) {
      const anchoredIndices = [];
      route.stopIds.forEach((sid, idx) => {
        const s = stopsById.get(sid);
        if (s && Number.isFinite(s.lat) && Number.isFinite(s.lng)) {
          anchoredIndices.push(idx);
        }
      });

      if (anchoredIndices.length < 2) continue;

      for (let a = 0; a < anchoredIndices.length - 1; a += 1) {
        const startIdx = anchoredIndices[a];
        const endIdx = anchoredIndices[a + 1];
        if (endIdx - startIdx <= 1) continue;

        const startStop = stopsById.get(route.stopIds[startIdx]);
        const endStop = stopsById.get(route.stopIds[endIdx]);

        for (let k = startIdx + 1; k < endIdx; k += 1) {
          const mid = stopsById.get(route.stopIds[k]);
          if (!mid || (Number.isFinite(mid.lat) && Number.isFinite(mid.lng))) continue;
          const t = (k - startIdx) / (endIdx - startIdx);
          mid.lat = Number((startStop.lat + (endStop.lat - startStop.lat) * t).toFixed(5));
          mid.lng = Number((startStop.lng + (endStop.lng - startStop.lng) * t).toFixed(5));
          mid.coordSource = 'interpolated';
          mid.tileId = computeTileId(mid.lat, mid.lng);
          mid.zone = classifyZone(mid.lat, mid.lng, route.scope);
          mid.area = mid.zone;
          updated += 1;
        }
      }
    }
    if (updated === 0) break;
  }

  const allStops = Array.from(stopsById.values());
  const geocodedCount = allStops.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng)).length;

  const zoneCounts = {};
  for (const s of allStops) {
    zoneCounts[s.zone] = (zoneCounts[s.zone] || 0) + 1;
  }

  fs.writeFileSync(
    OUT_FILE,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      stopsCount: allStops.length,
      geocodedStopsCount: geocodedCount,
      routesCount: routes.length,
      zones: zoneCounts,
      stops: allStops,
      routes
    }),
    'utf8'
  );

  console.log(
    `Built ${OUT_FILE}: ${allStops.length} stops (${geocodedCount} with coordinates), ${routes.length} routes across ${Object.keys(zoneCounts).length} zones.`
  );
  console.log('Zone breakdown:', zoneCounts);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
