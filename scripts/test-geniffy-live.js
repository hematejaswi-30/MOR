import test from 'node:test';
import assert from 'node:assert/strict';

import { loadEnv } from '../server/env.js';
import { getGeniffyClient, resetGeniffyClient } from '../server/geniffyMemory.js';

loadEnv();

const hasKey = Boolean(process.env.GENIFFY_API_KEY?.trim());

test(
  'Geniffy live Path 1 roundtrip: write note, wait with mem.sources.wait, check briefing, then forgetSpace',
  { skip: !hasKey && 'GENIFFY_API_KEY not set in .env or environment', timeout: 120_000 },
  async () => {
    resetGeniffyClient();
    const client = getGeniffyClient();
    const spaceName = `user_buildathon_test_${Date.now()}`;
    const mem = client.space(spaceName);

    try {
      const source = await mem.memories.add({
        messages: [
          {
            role: 'user',
            content: 'My daily Kolkata commute is from Ultadanga to Sector V on Bus 215A.'
          }
        ]
      });
      assert.ok(source.id, 'Expected source.id from mem.memories.add');

      const learned = await mem.sources.wait(source.id, { timeoutMs: 90_000 });
      assert.equal(learned.status, 'learned', `Expected learned status, got ${learned.status}`);

      const briefing = await mem.briefing({ cue: 'What is my daily Kolkata commute?' });
      assert.match(briefing, /Ultadanga|Sector V|215A/i);
    } finally {
      await client.forgetSpace(spaceName);
    }
  }
);
