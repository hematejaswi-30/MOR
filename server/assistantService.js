import { ROUTES } from '../shared/kolkataTransitData.js';
import { findJourneys, parseVoiceQuery, searchStops } from '../shared/router.js';
import {
  buildMemorySystemPrompt,
  EMPTY_BRIEFING_FALLBACK,
  recallUserBriefing,
  rememberUserTurn
} from './geniffyMemory.js';

function buildTransitContext(message, activeRides = []) {
  const parsed = parseVoiceQuery(message);
  const lines = [];

  if (parsed?.fromStop && parsed?.toStop) {
    const journeys = findJourneys(parsed.fromStop.id, parsed.toStop.id);
    if (journeys?.direct?.length) {
      const top = journeys.direct.slice(0, 3).map((j) => {
        const leg = j.legs?.[0];
        return `Bus ${leg?.route?.number || '?'} (${leg?.route?.operatorType || 'bus'}): ${leg?.fromStop?.nameEn || parsed.fromStop.nameEn} -> ${leg?.toStop?.nameEn || parsed.toStop.nameEn}, ~${j.totalStops} stops, est. fare ₹${j.totalTypicalFareInr}`;
      });
      lines.push(`Direct routes found: ${top.join(' | ')}`);
    } else if (journeys?.transfers?.length) {
      const t = journeys.transfers[0];
      const leg1 = t.legs?.[0];
      const leg2 = t.legs?.[1];
      lines.push(
        `1-change route via ${t.transferStop?.nameEn || 'transfer hub'}: Bus ${leg1?.route?.number || '?'} then Bus ${leg2?.route?.number || '?'}.`
      );
    }
  } else {
    const matchedStops = searchStops(message, 4);
    if (matchedStops.length) {
      lines.push(
        `Matching Kolkata stops: ${matchedStops.map((s) => `${s.nameEn} (${s.nameBn})`).join(', ')}.`
      );
    }
  }

  if (activeRides.length > 0) {
    const live = activeRides
      .slice(0, 4)
      .map((r) => `Bus ${r.routeNumber} near ${r.nearestStopNameEn || 'corridor'} (${r.crowd})`);
    lines.push(`Live buses active now: ${live.join('; ')}.`);
  }

  lines.push(`Total curated Kolkata corridors in Mor: ${ROUTES.length}.`);
  return lines.join('\n');
}

async function callGemini(systemPrompt, userMessage) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userMessage }] }]
    })
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

async function callOpenAI(systemPrompt, userMessage) {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage }
      ]
    })
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  return data?.choices?.[0]?.message?.content?.trim() || null;
}

function buildLocalMemoryAwareReply(userMessage, briefing, transitContext) {
  const lower = userMessage.toLowerCase();
  const hasMemory = briefing && briefing !== EMPTY_BRIEFING_FALLBACK;

  const isQuestion =
    /\?/.test(lower) ||
    /^(what|which|where|when|who|how|do you|can you|tell me)\b/i.test(lower.trim());
  const personalReference =
    /\b(my|me|i|prefer|favorite|favourite|commute|home|office|work|usual|remember|know about me)\b/i.test(
      lower
    );

  const parts = [];

  if (personalReference && isQuestion) {
    if (hasMemory) {
      parts.push(`From what I remember about you:\n${briefing}`);
    } else {
      parts.push("I don't know that about you yet — we haven't saved any personal notes for your account.");
    }
  } else if (personalReference && !isQuestion) {
    parts.push('Got it — I have saved that to your Geniffy memory for future sessions.');
    if (hasMemory) {
      parts.push(`From what I already remember about you:\n${briefing}`);
    }
  } else if (hasMemory) {
    parts.push(`Noted from your commute profile:\n${briefing}`);
  }

  if (transitContext) {
    const routeLines = transitContext
      .split('\n')
      .filter((l) => !l.startsWith('Total curated'));
    if (routeLines.length > 0) {
      parts.push(routeLines.join('\n'));
    }
  }

  if (parts.length === 0) {
    parts.push(
      'I can help with Kolkata bus routes, fares, live Mor Ride buses, and remember your preferred stops, timings, or bus preferences for future sessions.'
    );
  }

  return parts.join('\n\n');
}

/**
 * Path 1 core flow:
 * 1. Recall user briefing from Geniffy (`user_${userId}` space) BEFORE answering
 * 2. Put briefing in `<memory>` tags in the system prompt
 * 3. Generate AI response
 * 4. Save ONLY the user's message to Geniffy (never the assistant's reply)
 */
export async function handleAssistantChat({ userId, message, activeRides = [] }) {
  const cleanMessage = String(message || '').trim();
  if (!cleanMessage) {
    throw new Error('Message is required.');
  }

  // 1. Recall before responding
  const { briefing, hasMemory } = await recallUserBriefing(userId, cleanMessage);

  // 2. Build system prompt with <memory> tags
  const transitContext = buildTransitContext(cleanMessage, activeRides);
  const systemPrompt = buildMemorySystemPrompt(briefing, transitContext);

  // 3. Generate response (Gemini -> OpenAI -> built-in memory+transit responder)
  let reply = null;
  let provider = 'mor-local';

  if (process.env.GEMINI_API_KEY?.trim()) {
    reply = await callGemini(systemPrompt, cleanMessage);
    if (reply) provider = 'gemini';
  }
  if (!reply && process.env.OPENAI_API_KEY?.trim()) {
    reply = await callOpenAI(systemPrompt, cleanMessage);
    if (reply) provider = 'openai';
  }
  if (!reply) {
    reply = buildLocalMemoryAwareReply(cleanMessage, briefing, transitContext);
  }

  // 4. Save ONLY what the user said (never save the AI reply)
  const source = await rememberUserTurn(userId, cleanMessage);

  return {
    reply,
    provider,
    hasMemory,
    briefing,
    systemPromptPreview: systemPrompt,
    savedSourceId: source?.id || null
  };
}
