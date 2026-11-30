/**
 * Resumable OpenStreetMap Overpass tile harvester for Kolkata & West Bengal bus stands.
 * Divides a bounding region into small ~4 km x 4 km (0.04 deg) grid cells and
 * fetches all `highway=bus_stop` / `public_transport=platform` nodes tile-by-tile
 * into shared/osmWbBusStops.json.
 *
 * Run: node scripts/harvest-osm-tiles.js
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_FILE = path.resolve(__dirname, '..', 'shared', 'osmWbBusStops.json');

const OVERPASS_URL = process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter';
const TILE_STEP = 0.06; // ~6.5 km small geographic tile

// Default: Greater Kolkata + North 24 Pgs + Howrah + Banipur grid
const REGION = {
  minLat: Number(process.env.MIN_LAT) || 22.44,
  maxLat: Number(process.env.MAX_LAT) || 22.86,
  minLng: Number(process.env.MIN_LNG) || 88.24,
  maxLng: Number(process.env.MAX_LNG) || 88.68
};

function buildTiles() {
  const tiles = [];
  for (let lat = REGION.minLat; lat < REGION.maxLat; lat += TILE_STEP) {
    for (let lng = REGION.minLng; lng < REGION.maxLng; lng += TILE_STEP) {
      tiles.push({
        id: `${lat.toFixed(2)}_${lng.toFixed(2)}`,
        s: Number(lat.toFixed(4)),
        w: Number(lng.toFixed(4)),
        n: Number(Math.min(REGION.maxLat, lat + TILE_STEP).toFixed(4)),
        e: Number(Math.min(REGION.maxLng, lng + TILE_STEP).toFixed(4))
      });
    }
  }
  return tiles;
}

async function fetchTile(tile) {
  const query = `
    [out:json][timeout:15];
    (
      node["highway"="bus_stop"](${tile.s},${tile.w},${tile.n},${tile.e});
      node["public_transport"~"platform|stop_position"]["bus"="yes"](${tile.s},${tile.w},${tile.n},${tile.e});
    );
    out body;
  `.trim();

  const resp = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'MorKolkataBusGuide/1.0'
    },
    body: `data=${encodeURIComponent(query)}`,
    signal: AbortSignal.timeout(16000)
  });

  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const text = await resp.text();
  if (!text.trim().startsWith('{')) throw new Error('Non-JSON Overpass response');
  return JSON.parse(text).elements || [];
}

async function main() {
  let state = { completedTiles: [], stops: {} };
  if (fs.existsSync(OUT_FILE)) {
    try {
      state = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
    } catch {
      // start fresh if corrupt
    }
  }

  const doneSet = new Set(state.completedTiles || []);
  const tiles = buildTiles();
  console.log(`Total tiles in region: ${tiles.length} (already completed: ${doneSet.size})`);

  for (const tile of tiles) {
    if (doneSet.has(tile.id)) continue;
    try {
      const elements = await fetchTile(tile);
      for (const el of elements) {
        if (!Number.isFinite(el.lat) || !Number.isFinite(el.lon)) continue;
        state.stops[String(el.id)] = {
          id: `osm-${el.id}`,
          nameEn: el.tags?.['name:en'] || el.tags?.name || 'Bus Stop',
          nameBn: el.tags?.['name:bn'] || el.tags?.name || 'বাস স্টপ',
          lat: el.lat,
          lng: el.lon,
          tileId: tile.id,
          routeRef: el.tags?.route_ref || null
        };
      }
      doneSet.add(tile.id);
      state.completedTiles = Array.from(doneSet);
      fs.writeFileSync(OUT_FILE, JSON.stringify(state, null, 2), 'utf8');
      console.log(`Tile ${tile.id}: +${elements.length} nodes (total unique: ${Object.keys(state.stops).length})`);
      await new Promise((r) => setTimeout(r, 1500));
    } catch (err) {
      console.warn(`Tile ${tile.id} skipped (${err.message}); re-run script later to resume.`);
    }
  }
}

main();
