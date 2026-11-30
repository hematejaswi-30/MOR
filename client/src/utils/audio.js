/**
 * Audio helpers for Mor (মোড়):
 * 1. Bengali & English Text-to-Speech (TTS) readout via window.speechSynthesis
 * 2. Browser audio resampling to 16 kHz mono 16-bit PCM WAV for AI4Bharat IndicConformerASR
 */

export function isTtsSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking() {
  if (isTtsSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function buildJourneySpeechText(journey, lang = 'en') {
  if (!journey?.legs?.length) return '';
  const firstLeg = journey.legs[0];

  if (lang === 'bn') {
    if (journey.type === 'direct') {
      const hint = firstLeg.boardingHint?.bn
        ? ` দাঁড়াবেন: ${firstLeg.boardingHint.bn}।`
        : '';
      return (
        `${firstLeg.fromStop.nameBn} থেকে ${firstLeg.toStop.nameBn} যাওয়ার জন্য ` +
        `${firstLeg.route.number} নম্বর বাস ধরুন। ` +
        `প্রচলিত ভাড়া ${journey.totalTypicalFareInr} টাকা, সরকারি ভাড়া ${journey.totalOfficialFareInr} টাকা।` +
        hint
      );
    }

    const secondLeg = journey.legs[1];
    const hint = firstLeg.boardingHint?.bn
      ? ` প্রথমে দাঁড়াবেন: ${firstLeg.boardingHint.bn}।`
      : '';
    return (
      `প্রথমে ${firstLeg.route.number} বাসে ${journey.transferStop.nameBn} যান, ` +
      `সেখান থেকে ${secondLeg.route.number} বাস বদলে ${secondLeg.toStop.nameBn} পৌঁছান। ` +
      `মোট প্রচলিত ভাড়া ${journey.totalTypicalFareInr} টাকা।` +
      hint
    );
  }

  if (journey.type === 'direct') {
    const hint = firstLeg.boardingHint?.en
      ? ` Where to stand: ${firstLeg.boardingHint.en}.`
      : '';
    return (
      `Take bus ${firstLeg.route.number} from ${firstLeg.fromStop.nameEn} to ${firstLeg.toStop.nameEn}. ` +
      `Typical fare is ${journey.totalTypicalFareInr} rupees, official slab ${journey.totalOfficialFareInr} rupees.` +
      hint
    );
  }

  const secondLeg = journey.legs[1];
  const hint = firstLeg.boardingHint?.en
    ? ` Board first at: ${firstLeg.boardingHint.en}.`
    : '';
  return (
    `Take ${firstLeg.route.number} to ${journey.transferStop.nameEn}, then change to ` +
    `${secondLeg.route.number} for ${secondLeg.toStop.nameEn}. ` +
    `Total typical fare is ${journey.totalTypicalFareInr} rupees.` +
    hint
  );
}

export function speakText(text, lang = 'en', callbacks = {}) {
  if (!isTtsSupported() || !text) {
    callbacks.onError?.('unsupported');
    return false;
  }

  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  const targetLang = lang === 'bn' ? 'bn-IN' : 'en-IN';
  utterance.lang = targetLang;
  utterance.rate = 0.96;

  const voices = synth.getVoices();
  const preferredVoice =
    voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'bn' ? 'bn' : 'en'));
  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  utterance.onstart = () => callbacks.onStart?.();
  utterance.onend = () => callbacks.onEnd?.();
  utterance.onerror = () => callbacks.onError?.('tts-error');

  synth.speak(utterance);
  return true;
}

function encodeMonoWav(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

/**
 * Decode recorded browser audio and resample to 16 kHz mono 16-bit PCM WAV (base64),
 * matching AI4Bharat/IndicConformerASR input requirements.
 */
export async function blobTo16kMonoWavBase64(blob) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('AudioContext is unavailable in this browser.');
  }

  const arrayBuffer = await blob.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const targetRate = 16000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, frameCount, targetRate);

    // Mix down multi-channel audio to mono cleanly
    const monoBuffer = offline.createBuffer(1, decoded.length, decoded.sampleRate);
    const monoData = monoBuffer.getChannelData(0);
    for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
      const channelData = decoded.getChannelData(ch);
      for (let i = 0; i < decoded.length; i += 1) {
        monoData[i] += channelData[i] / decoded.numberOfChannels;
      }
    }

    const source = offline.createBufferSource();
    source.buffer = monoBuffer;
    source.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    const wavBytes = encodeMonoWav(rendered.getChannelData(0), targetRate);

    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < wavBytes.length; i += chunkSize) {
      binary += String.fromCharCode(...wavBytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  } finally {
    await ctx.close();
  }
}
