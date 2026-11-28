import test from 'node:test';
import assert from 'node:assert/strict';
import {
  searchStops,
  parseVoiceQuery,
  calculateFare,
  findJourneys
} from './router.js';

test('searchStops finds stops by English, Bengali, and mor/more aliases', () => {
  const hudco = searchStops('hudco');
  assert.equal(hudco[0].id, 'ultadanga');

  const bengali = searchStops('ধর্মতলা');
  assert.equal(bengali[0].id, 'esplanade');

  const moreSpelling = searchStops('Exide Mor');
  assert.equal(moreSpelling[0].id, 'exide');
});

test('parseVoiceQuery parses Bengali and Banglish origin-destination queries', () => {
  const bn = parseVoiceQuery('উল্টোডাঙা থেকে হাওড়া কোন বাস');
  assert.equal(bn.fromStop?.id, 'ultadanga');
  assert.equal(bn.toStop?.id, 'howrah');

  const banglish = parseVoiceQuery('Gariahat theke Esplanade');
  assert.equal(banglish.fromStop?.id, 'gariahat');
  assert.equal(banglish.toStop?.id, 'esplanade');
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
  assert.equal(directTrip.direct[0].legs[0].route.number, '215A');

  const transferTrip = findJourneys('airport', 'behala');
  assert.equal(transferTrip.direct.length, 0);
  assert.ok(transferTrip.transfers.length >= 1);
  assert.equal(transferTrip.transfers[0].legs.length, 2);
});
