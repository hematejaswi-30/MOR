/**
 * Export Mor's Kolkata starter dataset (STOPS & ROUTES) into standard GTFS files
 * in ./gtfs/ so they can be validated with MobilityData/gtfs-validator
 * or loaded into OpenTripPlanner later.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STOPS, ROUTES } from '../shared/kolkataTransitData.js';
import { calculateFare } from '../shared/router.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outDir = path.resolve(__dirname, '..', 'gtfs');

function csvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function writeCsv(filename, headers, rows) {
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => csvCell(row[h])).join(','))
  ];
  fs.writeFileSync(path.join(outDir, filename), `${lines.join('\n')}\n`, 'utf8');
}

function formatGtfsTime(totalMinutes) {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00`;
}

fs.mkdirSync(outDir, { recursive: true });

// 1. agency.txt
writeCsv(
  'agency.txt',
  ['agency_id', 'agency_name', 'agency_url', 'agency_timezone', 'agency_lang'],
  [
    {
      agency_id: 'mor-kolkata',
      agency_name: 'Mor Kolkata Crowd-Verified Bus Network',
      agency_url: 'https://github.com/hematejaswi-30/MOR',
      agency_timezone: 'Asia/Kolkata',
      agency_lang: 'bn'
    }
  ]
);

// 2. stops.txt (export stops with valid coordinates for GTFS compliance)
const validStops = STOPS.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
const validStopIdSet = new Set(validStops.map((s) => s.id));

writeCsv(
  'stops.txt',
  ['stop_id', 'stop_name', 'stop_lat', 'stop_lon', 'zone_id'],
  validStops.map((stop) => ({
    stop_id: stop.id,
    stop_name: stop.nameEn,
    stop_lat: stop.lat,
    stop_lon: stop.lng,
    zone_id: stop.area
  }))
);

// 3. routes.txt
writeCsv(
  'routes.txt',
  ['route_id', 'agency_id', 'route_short_name', 'route_long_name', 'route_type'],
  ROUTES.map((route) => ({
    route_id: route.id,
    agency_id: 'mor-kolkata',
    route_short_name: route.number,
    route_long_name: route.nameEn,
    route_type: 3 // Bus
  }))
);

// 4. calendar.txt
writeCsv(
  'calendar.txt',
  ['service_id', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'start_date', 'end_date'],
  [
    {
      service_id: 'daily',
      monday: 1,
      tuesday: 1,
      wednesday: 1,
      thursday: 1,
      friday: 1,
      saturday: 1,
      sunday: 1,
      start_date: '20260101',
      end_date: '20261231'
    }
  ]
);

// 5. trips.txt, stop_times.txt, frequencies.txt
const trips = [];
const stopTimes = [];
const frequencies = [];

for (const route of ROUTES) {
  const routeStopIds = route.stopIds.filter((id) => validStopIdSet.has(id));
  if (routeStopIds.length < 2) continue;

  const upTripId = `${route.id}-up`;
  trips.push({
    route_id: route.id,
    service_id: 'daily',
    trip_id: upTripId,
    direction_id: 0
  });

  let minutes = 6 * 60; // 06:00:00 start
  routeStopIds.forEach((stopId, idx) => {
    const t = formatGtfsTime(minutes);
    stopTimes.push({
      trip_id: upTripId,
      arrival_time: t,
      departure_time: t,
      stop_id: stopId,
      stop_sequence: idx + 1
    });
    minutes += 7;
  });

  frequencies.push({
    trip_id: upTripId,
    start_time: '06:00:00',
    end_time: '22:00:00',
    headway_secs: (route.frequencyMins || 15) * 60
  });
}

writeCsv('trips.txt', ['route_id', 'service_id', 'trip_id', 'direction_id'], trips);
writeCsv(
  'stop_times.txt',
  ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence'],
  stopTimes
);
writeCsv('frequencies.txt', ['trip_id', 'start_time', 'end_time', 'headway_secs'], frequencies);

// 6. fare_attributes.txt & fare_rules.txt (typical minimum stage-1 fare per route)
const fareAttributes = [];
const fareRules = [];
for (const route of ROUTES) {
  const baseFare = calculateFare(route.operatorType, 1);
  const fareId = `fare-${route.id}`;
  fareAttributes.push({
    fare_id: fareId,
    price: baseFare.typicalFareInr,
    currency_type: 'INR',
    payment_method: 0, // Paid on board
    transfers: 0
  });
  fareRules.push({
    fare_id: fareId,
    route_id: route.id
  });
}
writeCsv(
  'fare_attributes.txt',
  ['fare_id', 'price', 'currency_type', 'payment_method', 'transfers'],
  fareAttributes
);
writeCsv('fare_rules.txt', ['fare_id', 'route_id'], fareRules);

const validRouteIdSet = new Set(trips.map((t) => t.route_id));

// 7. translations.txt for Bengali (bn) stop & route names
const translations = [
  ...validStops.map((stop) => ({
    table_name: 'stops',
    field_name: 'stop_name',
    language: 'bn',
    translation: stop.nameBn,
    record_id: stop.id
  })),
  ...ROUTES.filter((r) => validRouteIdSet.has(r.id)).map((route) => ({
    table_name: 'routes',
    field_name: 'route_long_name',
    language: 'bn',
    translation: route.nameBn,
    record_id: route.id
  }))
];
writeCsv(
  'translations.txt',
  ['table_name', 'field_name', 'language', 'translation', 'record_id'],
  translations
);

console.log(
  `Exported GTFS feed to ${outDir} (${STOPS.length} stops, ${ROUTES.length} routes, ${translations.length} Bengali translations).`
);
