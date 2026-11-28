import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRidePing, isWithinKolkataBounds } from './antiSpoof.js';

test('isWithinKolkataBounds accepts Kolkata coordinates and rejects distant ones', () => {
  assert.equal(isWithinKolkataBounds(22.5726, 88.3639), true);
  assert.equal(isWithinKolkataBounds(28.6139, 77.209), false);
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
});
