import test from 'node:test';
import assert from 'node:assert/strict';
import {
  searchStops,
  parseVoiceQuery,
  findNearestStop,
  calculateBearingDeg,
  estimateBusEtaToStop,
  snapToRoutePolyline,
  estimateScheduledBusPositions,
  getUpcomingBusesForStop,
  getStopSchedulePlan,
  formatMinsToClock,
  getZoneSummary,
  getStopsInZone,
  getRoutesForStop,
  calculateFare,
  findJourneys
} from './router.js';
import { ROUTES } from './kolkataTransitData.js';

test('searchStops finds stops by English, Bengali, and mor/more aliases', () => {
  const hudco = searchStops('hudco');
  assert.equal(hudco[0].id, 'ultadanga');

  const bengali = searchStops('ধর্মতলা');
  assert.equal(bengali[0].id, 'esplanade');

  const moreSpelling = searchStops('Exide Mor');
  assert.equal(moreSpelling[0].id, 'exide');
});

test('parseVoiceQuery parses Bengali, Banglish, and destination-only queries', () => {
  const bn = parseVoiceQuery('উল্টোডাঙা থেকে হাওড়া কোন বাস');
  assert.equal(bn.mode, 'origin_destination');
  assert.equal(bn.fromStop?.id, 'ultadanga');
  assert.equal(bn.toStop?.id, 'howrah');

  const banglish = parseVoiceQuery('from Gariahat theke Esplanade jabo');
  assert.equal(banglish.mode, 'origin_destination');
  assert.equal(banglish.fromStop?.id, 'gariahat');
  assert.equal(banglish.toStop?.id, 'esplanade');

  const destOnlyBn = parseVoiceQuery('হাওড়া যাব');
  assert.equal(destOnlyBn.mode, 'destination_only');
  assert.equal(destOnlyBn.fromStop, null);
  assert.equal(destOnlyBn.toStop?.id, 'howrah');

  const destOnlyEn = parseVoiceQuery('Sector 5 jabo');
  assert.equal(destOnlyEn.mode, 'destination_only');
  assert.equal(destOnlyEn.toStop?.id, 'sector_v');
});

test('findNearestStop returns closest Kolkata mor for GPS coordinates', () => {
  const nearHudco = findNearestStop(22.5935, 88.39);
  assert.equal(nearHudco?.stop?.id, 'ultadanga');
  assert.ok(nearHudco.distanceKm < 1);
});

test('calculateFare returns official vs typical private fare gap', () => {
  const stage1 = calculateFare('Private', 1);
  assert.equal(stage1.officialFareInr, 7);
  assert.equal(stage1.typicalFareInr, 10);

  const multiStage = calculateFare('Private', 5);
  assert.ok(multiStage.typicalFareInr >= multiStage.officialFareInr);
});

test('findJourneys returns direct and 1-change routes cleanly', () => {
  const directTrip = findJourneys('ultadanga', 'howrah');
  assert.ok(directTrip.direct.length >= 1);
  assert.ok(directTrip.direct.some((j) => j.legs[0].route.number === '215A'));

  const transferTrip = findJourneys('banipur', 'behala');
  assert.equal(transferTrip.direct.length, 0);
  assert.ok(transferTrip.transfers.length >= 1);
  assert.equal(transferTrip.transfers[0].legs.length, 2);

  const airportToBehala = findJourneys('airport', 'behala');
  assert.ok(airportToBehala.direct.length >= 1);
});

test('searchStops tolerates common Kolkata Banglish typos', () => {
  assert.equal(searchStops('ultodanga')[0]?.id, 'ultadanga');
  assert.equal(searchStops('dharmotola')[0]?.id, 'esplanade');
});

test('estimateBusEtaToStop and calculateBearingDeg compute live ETA and heading', () => {
  const r215a = ROUTES.find((r) => r.id === 'r-215a');
  const etaEnRoute = estimateBusEtaToStop(
    { direction: 'UP', nearestStopId: 'ultadanga', lat: 22.5936, lng: 88.3899 },
    r215a,
    'sealdah'
  );
  assert.equal(etaEnRoute.status, 'en_route');
  assert.equal(etaEnRoute.stopsAway, 2);
  assert.ok(etaEnRoute.etaMins >= 3);

  const etaPassed = estimateBusEtaToStop(
    { direction: 'UP', nearestStopId: 'howrah', lat: 22.5839, lng: 88.3426 },
    r215a,
    'ultadanga'
  );
  assert.equal(etaPassed.status, 'passed');

  const bearing = calculateBearingDeg(22.5936, 88.3899, 22.5839, 88.3426);
  assert.ok(bearing > 200 && bearing < 280);
});

test('Banipur corridor supports nearest-mor snap, Bengali voice, and Kolkata journeys', () => {
  const nearest = findNearestStop(22.838, 88.6495);
  assert.equal(nearest?.stop?.id, 'banipur');
  assert.equal(nearest.distanceKm, 0);

  const voice = parseVoiceQuery('বাণীপুর থেকে উল্টোডাঙা');
  assert.equal(voice.fromStop?.id, 'banipur');
  assert.equal(voice.toStop?.id, 'ultadanga');

  const direct = findJourneys('banipur', 'ultadanga');
  assert.ok(direct.direct.some((j) => j.legs[0].route.number === 'DN-21'));

  const toHowrah = findJourneys('banipur', 'howrah');
  assert.ok(toHowrah.transfers.length >= 1);
});

test('estimateScheduledBusPositions returns UP and DOWN estimated positions for any route', () => {
  const s12 = ROUTES.find((r) => r.id === 'r-s12');
  const estimates = estimateScheduledBusPositions(s12, Date.UTC(2026, 10, 30, 7, 15, 0));
  assert.equal(estimates.length, 2);
  assert.equal(estimates[0].direction, 'UP');
  assert.equal(estimates[1].direction, 'DOWN');
  assert.equal(estimates[0].isScheduledEstimate, true);
  assert.ok(Number.isFinite(estimates[0].lat) && Number.isFinite(estimates[0].lng));
});

test('201 Bus Stand (Nimta) resolves and routes via Bus 201 to Sector V', () => {
  const stand = searchStops('201 bus stand');
  assert.equal(stand[0]?.id, 'nimta_201');

  const journey = findJourneys('nimta_201', 'sector_v');
  assert.ok(journey.direct.some((j) => j.legs[0].route.number === '201'));
});

test('getUpcomingBusesForStop returns only incoming buses with increasing arrival times', () => {
  const r215a = ROUTES.find((r) => r.id === 'r-215a');
  const nowMs = new Date(2026, 10, 30, 13, 10, 0).getTime();
  const list = getUpcomingBusesForStop(
    r215a,
    'sealdah',
    'UP',
    [
      {
        rideId: 'live-in',
        routeId: 'r-215a',
        direction: 'UP',
        nearestStopId: 'ultadanga',
        lat: 22.5936,
        lng: 88.3899,
        crowd: 'seats',
        confirmations: 2
      },
      {
        rideId: 'live-passed',
        routeId: 'r-215a',
        direction: 'UP',
        nearestStopId: 'howrah',
        lat: 22.5839,
        lng: 88.3426,
        crowd: 'packed'
      }
    ],
    nowMs,
    3
  );

  assert.equal(list.length, 3);
  assert.ok(list.some((b) => b.source === 'live' && b.id === 'live-in'));
  assert.ok(list.every((b) => b.id !== 'live-passed'));
  assert.ok(list[0].etaMins <= list[1].etaMins && list[1].etaMins <= list[2].etaMins);
});

test('West Bengal zone catalog indexes 2000+ small bus stands and routes by zone', () => {
  const zones = getZoneSummary();
  assert.ok(zones.length >= 10);

  const nimtaZone = getStopsInZone('Belghoria, Nimta & Dunlop');
  assert.ok(nimtaZone.length > 50);

  const sinthi = searchStops('Sinthi', 3);
  assert.ok(sinthi.length >= 1);
  const sinthiRoutes = getRoutesForStop(sinthi[0].id);
  assert.ok(sinthiRoutes.length >= 1);

  const durgapur = searchStops('Durgapur City Center', 1);
  assert.ok(durgapur.length >= 1);
});

test('getStopSchedulePlan computes remaining buses, stop-adjusted last bus, and late-night cutoff', () => {
  const r215a = ROUTES.find((r) => r.id === 'r-215a');
  const plan8pm = getStopSchedulePlan(r215a, 'ultadanga', 'UP', 20 * 60, Date.now(), 3);
  assert.equal(plan8pm.serviceEnded, false);
  assert.ok(plan8pm.remainingBuses >= 1);
  assert.ok(plan8pm.lastBusMins >= 20 * 60);
  assert.equal(plan8pm.leaveByMins, plan8pm.lastBusMins - 8);
  assert.ok(plan8pm.upcomingAtTime.length >= 1);
  assert.equal(plan8pm.windowHours, 3);
  assert.ok(plan8pm.windowDepartures.length >= 1);
  assert.ok(plan8pm.fullTimetable.length >= plan8pm.windowDepartures.length);
  assert.match(formatMinsToClock(plan8pm.lastBusMins), /PM|AM/);

  const planMidnight = getStopSchedulePlan(r215a, 'ultadanga', 'UP', 23 * 60 + 50);
  assert.equal(planMidnight.serviceEnded, true);
  assert.equal(planMidnight.remainingBuses, 0);
  assert.equal(planMidnight.upcomingAtTime.length, 0);
});

test('snapToRoutePolyline projects GPS coordinates onto route path for smooth ETA', () => {
  const r215a = ROUTES.find((r) => r.id === 'r-215a');
  const snap = snapToRoutePolyline(22.5936, 88.3915, r215a, 'UP');
  assert.ok(snap);
  assert.ok(snap.offRouteKm < 1.0);
  assert.ok(snap.alongRouteKm >= 0 && snap.alongRouteKm <= snap.totalRouteKm);
  assert.ok(snap.progressRatio >= 0 && snap.progressRatio <= 1);
});
