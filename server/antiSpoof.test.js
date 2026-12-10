import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRidePing, smoothCoordinate, isWithinKolkataBounds } from './antiSpoof.js';

test('isWithinKolkataBounds accepts Kolkata and all West Bengal coordinates and rejects distant ones', () => {
  assert.equal(isWithinKolkataBounds(22.5726, 88.3639), true);
  assert.equal(isWithinKolkataBounds(22.838, 88.6495), true); // Banipur (Habra)
  assert.equal(isWithinKolkataBounds(26.7271, 88.3953), true); // Siliguri (North Bengal)
  assert.equal(isWithinKolkataBounds(23.5204, 87.3119), true); // Durgapur
  assert.equal(isWithinKolkataBounds(28.6139, 77.209), false); // Delhi
});

test('validateRidePing accepts normal bus movement and blocks teleport spoofing', () => {
  const now = Date.now();
  const normal = validateRidePing({
    previousPing: { lat: 22.5936, lng: 88.3899, timestampMs: now - 60_000 },
    lat: 22.5885,
    lng: 88.3915,
    timestampMs: now
  });
  assert.equal(normal.ok, true);

  const spoof = validateRidePing({
    previousPing: { lat: 22.5936, lng: 88.3899, timestampMs: now - 5_000 },
    lat: 22.4666,
    lng: 88.3932,
    timestampMs: now
  });
  assert.equal(spoof.ok, false);

  const coarse = validateRidePing({
    previousPing: null,
    lat: 22.5936,
    lng: 88.3899,
    timestampMs: now,
    accuracy: 1800
  });
  assert.equal(coarse.ok, false);

  const smoothed = smoothCoordinate({ lat: 22.5936, lng: 88.3899 }, 22.5940, 88.3905, 0.5);
  assert.ok(smoothed.lat > 22.5936 && smoothed.lat < 22.5940);
});
