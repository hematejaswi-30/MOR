import { STOPS, ROUTES } from './kolkataTransitData.js';

const stopMap = new Map(STOPS.map((s) => [s.id, s]));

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

export function getStopById(id) {
  return stopMap.get(id) || null;
}

/**
 * Search Kolkata stops/mores across English names, Bengali names, area, and aliases.
 */
export function searchStops(query, limit = 8) {
  const norm = normalizeQuery(query);
  if (!norm) {
    return STOPS.slice(0, limit);
  }

  const scored = [];
  for (const stop of STOPS) {
    const candidates = [
      stop.nameEn,
      stop.nameBn,
      stop.area,
      ...(stop.aliases || [])
    ].map(normalizeQuery);

    let bestScore = 0;
    for (const candidate of candidates) {
      if (!candidate) continue;
      if (candidate === norm) {
        bestScore = Math.max(bestScore, 100);
      } else if (candidate.startsWith(norm)) {
        bestScore = Math.max(bestScore, 80);
      } else if (candidate.includes(norm)) {
        bestScore = Math.max(bestScore, 60);
      } else {
        // Token overlap
        const tokens = norm.split(' ');
        const matched = tokens.filter((t) => t.length >= 2 && candidate.includes(t)).length;
        if (matched > 0) {
          bestScore = Math.max(bestScore, 30 + (matched / tokens.length) * 20);
        }
      }
    }

    if (bestScore > 0) {
      scored.push({ stop, score: bestScore });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.stop.nameEn.localeCompare(b.stop.nameEn));
  return scored.slice(0, limit).map((item) => item.stop);
}

/**
 * Parse a natural Bengali/Banglish/English voice or text query like:
 * - "Ultadanga to Howrah"
 * - "উল্টোডাঙা থেকে হাওড়া কোন বাস"
 * - "Gariahat theke Esplanade"
 */
export function parseVoiceQuery(transcript = '') {
  const cleaned = String(transcript)
    .replace(/কোন\s*বাস.*/i, '')
    .replace(/which\s*bus.*/i, '')
    .replace(/bus\s*to\s*/i, '')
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
    fromQuery: cleaned,
    toQuery: '',
    fromStop: single[0] || null,
    toStop: null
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

function getSliceBetween(route, fromStopId, toStopId) {
  const fromIdx = route.stopIds.indexOf(fromStopId);
  const toIdx = route.stopIds.indexOf(toStopId);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return null;

  const direction = fromIdx < toIdx ? 'UP' : 'DOWN';
  const segmentIds =
    fromIdx < toIdx
      ? route.stopIds.slice(fromIdx, toIdx + 1)
      : route.stopIds.slice(toIdx, fromIdx + 1).reverse();

  return {
    direction,
    segmentIds,
    stopsCount: segmentIds.length - 1,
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
 * Find direct and 1-change journeys between two Kolkata stops/mores.
 */
export function findJourneys(fromStopId, toStopId) {
  if (!fromStopId || !toStopId || fromStopId === toStopId) {
    return { direct: [], transfers: [] };
  }

  const direct = [];
  const directRouteIds = new Set();

  for (const route of ROUTES) {
    const slice = getSliceBetween(route, fromStopId, toStopId);
    if (!slice) continue;
    directRouteIds.add(route.id);
    const fare = calculateFare(route.operatorType, slice.stopsCount);
    direct.push({
      type: 'direct',
      totalStops: slice.stopsCount,
      estimatedMinutes: Math.max(8, slice.stopsCount * 7),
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
      a.totalStops - b.totalStops ||
      a.totalTypicalFareInr - b.totalTypicalFareInr
  );

  // 1-change transfers
  const transfers = [];
  const seenPairs = new Set();

  for (const r1 of ROUTES) {
    if (!r1.stopIds.includes(fromStopId)) continue;
    for (const transferStopId of r1.stopIds) {
      if (transferStopId === fromStopId || transferStopId === toStopId) continue;
      const leg1Slice = getSliceBetween(r1, fromStopId, transferStopId);
      if (!leg1Slice) continue;

      for (const r2 of ROUTES) {
        if (r2.id === r1.id || !r2.stopIds.includes(toStopId)) continue;
        // Skip trivial 1-change if both routes are already direct
        const leg2Slice = getSliceBetween(r2, transferStopId, toStopId);
        if (!leg2Slice) continue;

        const pairKey = `${r1.id}->${transferStopId}->${r2.id}`;
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        const fare1 = calculateFare(r1.operatorType, leg1Slice.stopsCount);
        const fare2 = calculateFare(r2.operatorType, leg2Slice.stopsCount);
        const totalStops = leg1Slice.stopsCount + leg2Slice.stopsCount;

        transfers.push({
          type: 'transfer',
          transferStop: getStopById(transferStopId),
          totalStops,
          estimatedMinutes: Math.max(15, totalStops * 7 + 6),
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

  return {
    direct,
    transfers: transfers.slice(0, 6)
  };
}
