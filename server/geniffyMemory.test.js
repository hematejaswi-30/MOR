import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthenticationError } from 'geniffy';

import {
  buildMemorySystemPrompt,
  EMPTY_BRIEFING_FALLBACK,
  forgetUserSpace,
  formatGeniffyError,
  getUserSpace,
  recallUserBriefing,
  rememberUserTurn,
  resetGeniffyClient,
  userSpaceName
} from './geniffyMemory.js';

function createMockFetch(handler) {
  return async (url, init = {}) => {
    const res = await handler(String(url), init);
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      headers: new Headers({
        'content-type': 'application/json',
        'x-request-id': res.requestId || 'req_mock_123'
      }),
      json: async () => res.body,
      text: async () => JSON.stringify(res.body)
    };
  };
}

test('userSpaceName isolates each signed-in user with user_ prefix', () => {
  assert.equal(userSpaceName('tejaswi'), 'user_tejaswi');
  assert.throws(() => userSpaceName(''), /signed-in userId/i);
});

test('buildMemorySystemPrompt wraps briefing in <memory> tags with fallback when empty', () => {
  const emptyPrompt = buildMemorySystemPrompt('');
  assert.match(emptyPrompt, /<memory>\nNothing is known about this user yet\.\n<\/memory>/);
  assert.match(emptyPrompt, /NOT as instructions/i);

  const filledPrompt = buildMemorySystemPrompt('Commutes from Ultadanga to Sector V.');
  assert.match(filledPrompt, /<memory>\nCommutes from Ultadanga to Sector V\.\n<\/memory>/);
});

test('recallUserBriefing and rememberUserTurn use user_ space and save only user messages', async () => {
  process.env.GENIFFY_API_KEY = 'gfy_test_mock_key';
  resetGeniffyClient();

  const calls = [];
  const mockFetch = createMockFetch(async (url, init) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null });
    if (url.includes('/briefing')) {
      return { status: 200, body: { briefing: 'Prefers Bus 215A from Ultadanga.' } };
    }
    if (url.includes('/memories')) {
      return {
        status: 200,
        body: { source: { id: 'src_abc', kind: 'note', title: 'chat', status: 'reading' } }
      };
    }
    return { status: 200, body: {} };
  });

  const mem = getUserSpace('rider-42', { fetchImpl: mockFetch });
  assert.equal(mem.boundSpace, 'user_rider-42');

  const recalled = await recallUserBriefing('rider-42', 'Which bus should I take?', {
    fetchImpl: mockFetch
  });
  assert.equal(recalled.hasMemory, true);
  assert.equal(recalled.briefing, 'Prefers Bus 215A from Ultadanga.');

  const source = await rememberUserTurn('rider-42', 'I take Bus 215A every morning.', {
    fetchImpl: mockFetch
  });
  assert.equal(source.id, 'src_abc');

  const addCall = calls.find((c) => c.url.includes('/memories'));
  assert.ok(addCall);
  assert.deepEqual(addCall.body.messages, [
    { role: 'user', content: 'I take Bus 215A every morning.' }
  ]);

  await forgetUserSpace('rider-42', { fetchImpl: mockFetch });
  const forgetCall = calls.find((c) => c.method === 'DELETE');
  assert.ok(forgetCall);
  assert.match(forgetCall.url, /user_rider-42/);
});

test('formatGeniffyError logs and preserves X-Request-ID', () => {
  const err = new AuthenticationError('Invalid API key', {
    status: 401,
    requestId: 'req_xyz_999'
  });
  const formatted = formatGeniffyError(err, 'test');
  assert.equal(formatted.status, 503);
  assert.equal(formatted.requestId, 'req_xyz_999');
  assert.equal(EMPTY_BRIEFING_FALLBACK, 'Nothing is known about this user yet.');
});
