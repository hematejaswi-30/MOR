import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  ArrowLeftRight,
  MapPin,
  IndianRupee,
  Clock,
  Navigation,
  Sparkles,
  Radio,
  Volume2,
  VolumeX,
  LocateFixed
} from 'lucide-react';
import {
  searchStops,
  parseVoiceQuery,
  findJourneys,
  findNearestStop,
  estimateBusEtaToStop,
  getUpcomingBusesForStop,
  getStopSchedulePlan,
  formatMinsToClock,
  getStopById
} from '@shared/router.js';
import {
  blobTo16kMonoWavBase64,
  buildJourneySpeechText,
  isTtsSupported,
  speakText,
  stopSpeaking
} from '../utils/audio.js';

const POPULAR_PAIRS = [
  { from: 'banipur', to: 'ultadanga', labelEn: 'Banipur → Ultadanga', labelBn: 'বাণীপুর → উল্টোডাঙা' },
  { from: 'ultadanga', to: 'howrah', labelEn: 'Ultadanga → Howrah', labelBn: 'উল্টোডাঙা → হাওড়া' },
  { from: 'gariahat', to: 'esplanade', labelEn: 'Gariahat → Esplanade', labelBn: 'গড়িয়াহাট → ধর্মতলা' },
  { from: 'sector_v', to: 'behala', labelEn: 'Sector V → Behala', labelBn: 'সেক্টর ৫ → বেহালা' },
  { from: 'airport', to: 'behala', labelEn: 'Airport → Behala (1-Change)', labelBn: 'এয়ারপোর্ট → বেহালা' }
];

const VOICE_EXAMPLES = [
  'বাণীপুর থেকে উল্টোডাঙা',
  'উল্টোডাঙা থেকে হাওড়া কোন বাস',
  'হাওড়া যাব',
  'Sector 5 jabo'
];

function StopInput({
  label,
  valueId,
  draftText,
  onDraftChange,
  onSelect,
  onEnterCommit,
  placeholder,
  lang
}) {
  const selectedStop = getStopById(valueId);
  const [open, setOpen] = useState(false);

  const suggestions = useMemo(() => searchStops(draftText, 7), [draftText]);

  const commitTopSuggestion = () => {
    const match = suggestions[0] || selectedStop;
    if (match) {
      onSelect(match.id);
      onDraftChange(lang === 'bn' ? match.nameBn : match.nameEn);
    }
    setOpen(false);
    return match;
  };

  return (
    <div className="input-box" style={{ flex: 1, minWidth: 0 }}>
      <label className="field-label">{label}</label>
      <input
        className="text-input"
        value={draftText}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 160)}
        onChange={(e) => {
          onDraftChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const matched = commitTopSuggestion();
            onEnterCommit?.(matched);
          }
        }}
      />
      {open && suggestions.length > 0 && (
        <div className="autocomplete-list">
          {suggestions.map((stop) => (
            <button
              key={stop.id}
              type="button"
              className="autocomplete-item"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(stop.id);
                onDraftChange(lang === 'bn' ? stop.nameBn : stop.nameEn);
                setOpen(false);
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                  {lang === 'bn' ? stop.nameBn : stop.nameEn}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  {lang === 'bn' ? stop.nameEn : stop.nameBn}
                </div>
              </div>
              <span style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 600 }}>
                {stop.area}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function MorSearchTab({
  lang,
  fromId,
  toId,
  setFromId,
  setToId,
  activeRides,
  communityReports = [],
  userLocation,
  nearestMor,
  locationStatus,
  onRequestLocation,
  onInspectMap,
  onInspectFare
}) {
  const [voiceStatus, setVoiceStatus] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceInput, setVoiceInput] = useState('');
  const [voiceLang, setVoiceLang] = useState(lang === 'bn' ? 'bn-IN' : 'en-IN');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingKey, setSpeakingKey] = useState(null);
  const [indicAsrAvailable, setIndicAsrAvailable] = useState(false);
  const [useIndicAsr, setUseIndicAsr] = useState(false);
  const [fromDraft, setFromDraft] = useState('');
  const [toDraft, setToDraft] = useState('');
  const [showVoicePanel, setShowVoicePanel] = useState(false);
  const [plannedTime, setPlannedTime] = useState('');
  const [clockNowMs, setClockNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setClockNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const s = getStopById(fromId);
    if (s) setFromDraft(lang === 'bn' ? s.nameBn : s.nameEn);
  }, [fromId, lang]);

  useEffect(() => {
    const s = getStopById(toId);
    if (s) setToDraft(lang === 'bn' ? s.nameBn : s.nameEn);
  }, [toId, lang]);

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);

  useEffect(() => {
    setVoiceLang(lang === 'bn' ? 'bn-IN' : 'en-IN');
  }, [lang]);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.indicAsrConfigured) {
          setIndicAsrAvailable(true);
        }
      })
      .catch(() => {
        // Offline mode: browser search & TTS still work
      });

    return () => {
      active = false;
      recognitionRef.current?.abort?.();
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks?.().forEach((t) => t.stop());
      stopSpeaking();
    };
  }, []);

  const journeys = useMemo(() => findJourneys(fromId, toId), [fromId, toId]);

  const plannedMinsToday = useMemo(() => {
    if (!plannedTime || !/^\d{2}:\d{2}$/.test(plannedTime)) return null;
    const [h, m] = plannedTime.split(':').map(Number);
    return h * 60 + m;
  }, [plannedTime]);

  const sortedDirectJourneys = useMemo(() => {
    if (plannedMinsToday === null) return journeys.direct;
    return [...journeys.direct].sort((a, b) => {
      const planA = getStopSchedulePlan(a.legs[0].route, a.legs[0].fromStop.id, a.legs[0].direction, plannedMinsToday, clockNowMs);
      const planB = getStopSchedulePlan(b.legs[0].route, b.legs[0].fromStop.id, b.legs[0].direction, plannedMinsToday, clockNowMs);
      if (planA?.serviceEnded !== planB?.serviceEnded) return planA?.serviceEnded ? 1 : -1;
      return (planB?.remainingBuses || 0) - (planA?.remainingBuses || 0);
    });
  }, [journeys.direct, plannedMinsToday, clockNowMs]);

  const ridesByRoute = useMemo(() => {
    const map = new Map();
    for (const ride of activeRides) {
      if (!map.has(ride.routeId)) map.set(ride.routeId, []);
      map.get(ride.routeId).push(ride);
    }
    return map;
  }, [activeRides]);

  const handleSpeakJourney = (journey, key) => {
    if (speakingKey === key) {
      stopSpeaking();
      setSpeakingKey(null);
      return;
    }

    const text = buildJourneySpeechText(journey, lang);
    speakText(text, lang, {
      onStart: () => setSpeakingKey(key),
      onEnd: () => setSpeakingKey(null),
      onError: () => setSpeakingKey(null)
    });
  };

  const speakTopResult = (nextFromId, nextToId) => {
    if (!autoSpeak || !isTtsSupported()) return;
    const computed = findJourneys(nextFromId, nextToId);
    const best = computed.direct[0] || computed.transfers[0];
    if (!best) return;

    const key = computed.direct[0] ? 'direct-0' : 'transfer-0';
    const text = buildJourneySpeechText(best, lang);
    speakText(text, lang, {
      onStart: () => setSpeakingKey(key),
      onEnd: () => setSpeakingKey(null),
      onError: () => setSpeakingKey(null)
    });
  };

  const applyNaturalQuery = (transcript, { fromVoice = false } = {}) => {
    setVoiceInput(transcript);
    const parsed = parseVoiceQuery(transcript);

    if (parsed.mode === 'origin_destination' && parsed.fromStop && parsed.toStop) {
      setFromId(parsed.fromStop.id);
      setToId(parsed.toStop.id);
      setVoiceStatus(
        lang === 'bn'
          ? `বোঝা গেছে: ${parsed.fromStop.nameBn} → ${parsed.toStop.nameBn}`
          : `Matched: ${parsed.fromStop.nameEn} → ${parsed.toStop.nameEn}`
      );
      if (fromVoice) speakTopResult(parsed.fromStop.id, parsed.toStop.id);
      return;
    }

    if (parsed.toStop) {
      setToId(parsed.toStop.id);
      setVoiceStatus(
        lang === 'bn'
          ? `গন্তব্য সেট হয়েছে: ${parsed.toStop.nameBn} (উৎস: ${getStopById(fromId)?.nameBn || ''})`
          : `Destination set: ${parsed.toStop.nameEn} (from ${getStopById(fromId)?.nameEn || 'current origin'})`
      );
      if (fromVoice) speakTopResult(fromId, parsed.toStop.id);
      return;
    }

    if (parsed.fromStop) {
      setFromId(parsed.fromStop.id);
      setVoiceStatus(
        lang === 'bn'
          ? `শুরুর মোড় সেট হয়েছে: ${parsed.fromStop.nameBn}`
          : `Matched origin: ${parsed.fromStop.nameEn}`
      );
      return;
    }

    setVoiceStatus(
      lang === 'bn'
        ? 'দুঃখিত, "হাওড়া যাব" বা "উল্টোডাঙা থেকে হাওড়া" এভাবে বলুন বা লিখুন।'
        : 'Try phrasing like "Howrah", "Sector 5 jabo", or "Ultadanga to Howrah".'
    );
  };

  const stopAllCapture = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setListening(false);
  };

  const startIndicConformerCapture = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceStatus(
        lang === 'bn'
          ? 'এই ব্রাউজারে অডিও রেকর্ডিং সাপোর্ট নেই।'
          : 'Audio recording (MediaRecorder) is unavailable in this browser.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data?.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        setListening(false);
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;

        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (!blob.size) return;

        setVoiceStatus(
          lang === 'bn'
            ? 'IndicConformerASR-এ বাংলা অডিও বিশ্লেষণ হচ্ছে...'
            : 'Transcribing 16 kHz mono audio with AI4Bharat IndicConformerASR...'
        );

        try {
          const audioBase64 = await blobTo16kMonoWavBase64(blob);
          const resp = await fetch('/api/asr', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              lang: voiceLang.startsWith('bn') ? 'bn' : 'en',
              decoding: 'ctc'
            })
          });
          const data = await resp.json();
          if (!resp.ok || !data?.transcript) {
            setVoiceStatus(
              data?.error ||
                (lang === 'bn'
                  ? 'IndicConformerASR থেকে উত্তর পাওয়া যায়নি—নিচের নমুনা বা টেক্সট ব্যবহার করুন।'
                  : 'IndicConformerASR unavailable — use Browser Voice or type your destination below.')
            );
            return;
          }
          applyNaturalQuery(data.transcript, { fromVoice: true });
        } catch {
          setVoiceStatus(
            lang === 'bn'
              ? 'অফলাইন বা ASR সার্ভার বন্ধ—নিচের নমুনা বা টেক্সট সার্চ ব্যবহার করুন।'
              : 'ASR request failed (offline or server not running) — type or tap a landmark below.'
          );
        }
      };

      setListening(true);
      setVoiceStatus(
        lang === 'bn'
          ? 'রেকর্ড হচ্ছে... কথা শেষ হলে আবার চাপুন (IndicConformer 16kHz)'
          : 'Recording for IndicConformerASR... tap Stop when done'
      );
      recorder.start();
    } catch {
      setListening(false);
      setVoiceStatus(
        lang === 'bn'
          ? 'মাইক্রোফোন অনুমতি দেওয়া হয়নি।'
          : 'Microphone permission denied — allow mic access or type below.'
      );
    }
  };

  const handleVoiceCapture = () => {
    if (listening) {
      stopAllCapture();
      return;
    }

    stopSpeaking();

    if (useIndicAsr && indicAsrAvailable) {
      startIndicConformerCapture();
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceStatus(
        lang === 'bn'
          ? 'এই ব্রাউজারে মাইক্রোফোন ভয়েস সাপোর্ট নেই—নিচের নমুনা বাক্য চাপুন বা টাইপ করুন।'
          : 'Browser SpeechRecognition unavailable here — tap a sample phrase or type a Bengali/English query below.'
      );
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = voiceLang;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    setListening(true);
    setVoiceStatus(
      voiceLang.startsWith('bn')
        ? 'শুনছি (বাংলা)... গন্তব্য বলুন, যেমন "হাওড়া যাব"'
        : 'Listening... say destination, e.g. "Howrah" or "Sector 5 to Esplanade"'
    );

    recognition.onresult = (event) => {
      const result = event.results[event.results.length - 1];
      const transcript = result?.[0]?.transcript || '';
      setVoiceInput(transcript);
      if (result?.isFinal) {
        setListening(false);
        applyNaturalQuery(transcript, { fromVoice: true });
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      const code = event?.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setVoiceStatus(
          lang === 'bn'
            ? 'মাইক্রোফোন ব্যবহারের অনুমতি বন্ধ আছে—অনুমতি দিন বা টাইপ করুন।'
            : 'Microphone permission blocked — allow mic access or type below.'
        );
      } else if (code === 'network') {
        setVoiceStatus(
          lang === 'bn'
            ? 'অফলাইনে ব্রাউজার ভয়েস কাজ করে না—নিচের অফলাইন সার্চ বা ল্যান্ডমার্ক ব্যবহার করুন।'
            : 'Browser SpeechRecognition needs internet. Offline route & fare search below still works 100%.'
        );
      } else if (code === 'no-speech') {
        setVoiceStatus(
          lang === 'bn'
            ? 'কোনো কথা শোনা যায়নি—আবার চেষ্টা করুন।'
            : 'No speech detected — tap Speak Query and try again.'
        );
      } else {
        setVoiceStatus(
          lang === 'bn'
            ? 'ভয়েস নেওয়া যায়নি—নিচের নমুনা বা টেক্সট সার্চ ব্যবহার করুন।'
            : 'Could not capture audio — use the natural-query box or sample chips below.'
        );
      }
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    recognition.start();
  };

  const handleUseNearestMor = () => {
    if (nearestMor?.stop) {
      setFromId(nearestMor.stop.id);
      setVoiceStatus(
        lang === 'bn'
          ? `নিকটবর্তী মোড়: ${nearestMor.stop.nameBn} (~${nearestMor.distanceKm} কিমি)`
          : `Nearest mor set: ${nearestMor.stop.nameEn} (~${nearestMor.distanceKm} km away)`
      );
      return;
    }

    onRequestLocation?.();
    setVoiceStatus(
      locationStatus === 'denied'
        ? lang === 'bn'
          ? 'ব্রাউজারে লোকেশন অনুমতি বন্ধ আছে—অনুমতি দিন বা ম্যানুয়ালি বেছে নিন।'
          : 'Location permission blocked — enable GPS in browser settings or pick manually.'
        : lang === 'bn'
          ? 'লাইভ GPS খোঁজা হচ্ছে...'
          : 'Fetching your live GPS location...'
    );
  };

  const handleCommitFromTo = (e) => {
    e?.preventDefault?.();
    const fromMatch = searchStops(fromDraft, 1)[0] || getStopById(fromId);
    const toMatch = searchStops(toDraft, 1)[0] || getStopById(toId);
    if (fromMatch) {
      setFromId(fromMatch.id);
      setFromDraft(lang === 'bn' ? fromMatch.nameBn : fromMatch.nameEn);
    }
    if (toMatch) {
      setToId(toMatch.id);
      setToDraft(lang === 'bn' ? toMatch.nameBn : toMatch.nameEn);
    }
    if (fromMatch && toMatch) {
      setVoiceStatus(
        lang === 'bn'
          ? `রুট আপডেট হয়েছে: ${fromMatch.nameBn} → ${toMatch.nameBn}`
          : `Updated route: ${fromMatch.nameEn} → ${toMatch.nameEn}`
      );
    }
  };

  const swapStops = () => {
    setFromId(toId);
    setToId(fromId);
  };

  const renderJourneyCard = (journey, idx) => {
    const firstLeg = journey.legs[0];
    const secondLeg = journey.legs[1] || null;
    const liveMatches = journey.legs.flatMap((leg) =>
      (ridesByRoute.get(leg.route.id) || []).filter((r) => r.direction === leg.direction)
    );
    const firstLegLive = (ridesByRoute.get(firstLeg.route.id) || []).filter(
      (r) => r.direction === firstLeg.direction
    );
    const bestIncoming = firstLegLive
      .map((r) => ({ ride: r, eta: estimateBusEtaToStop(r, firstLeg.route, firstLeg.fromStop.id) }))
      .filter((x) => x.eta && x.eta.status !== 'passed')
      .sort((a, b) => a.eta.etaMins - b.eta.etaMins)[0] || null;

    const matchingReport = communityReports.find(
      (rep) =>
        rep.routeId === firstLeg.route.id &&
        (!rep.fromStopId || rep.fromStopId === firstLeg.fromStop.id)
    );

    const upcomingBuses = getUpcomingBusesForStop(
      firstLeg.route,
      firstLeg.fromStop.id,
      firstLeg.direction,
      activeRides,
      clockNowMs,
      3
    );

    const schedulePlan = getStopSchedulePlan(
      firstLeg.route,
      firstLeg.fromStop.id,
      firstLeg.direction,
      plannedMinsToday,
      clockNowMs
    );

    const speakKey = `${journey.type}-${idx}`;
    const isSpeaking = speakingKey === speakKey;

    return (
      <div key={speakKey} className="route-card">
        <div className="route-card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {journey.legs.map((leg, legIdx) => (
              <React.Fragment key={leg.route.id}>
                <span className="badge badge-bus">{leg.route.number}</span>
                <span className="badge" style={{ background: '#e2e8f0', color: '#1e293b' }}>
                  {leg.route.operatorType}
                </span>
                {legIdx < journey.legs.length - 1 && (
                  <span style={{ fontWeight: 800, color: '#64748b' }}>→</span>
                )}
              </React.Fragment>
            ))}

            {firstLeg.route.yatriSathiCovered && (
              <span className="badge badge-ys">
                {lang === 'bn' ? 'Yatri Sathi সহায়ক' : 'Also on Yatri Sathi'}
              </span>
            )}

            {liveMatches.length > 0 && (
              <span className="badge badge-live">
                <Radio size={12} />
                {bestIncoming
                  ? bestIncoming.eta.status === 'approaching'
                    ? lang === 'bn'
                      ? 'কাছেই আসছে (~২ মি.)'
                      : 'Approaching (~2m)'
                    : lang === 'bn'
                      ? `~${bestIncoming.eta.etaMins} মি. দূরে`
                      : `~${bestIncoming.eta.etaMins}m away`
                  : `${liveMatches.length} ${lang === 'bn' ? 'লাইভ' : 'Live'}`}
                {' • '}
                {liveMatches[0].crowd === 'seats'
                  ? lang === 'bn'
                    ? 'সিট আছে'
                    : 'Seats'
                  : liveMatches[0].crowd === 'packed'
                    ? lang === 'bn'
                      ? 'ভিড়'
                      : 'Packed'
                    : lang === 'bn'
                      ? 'দাঁড়িয়ে'
                      : 'Standing'}
                {liveMatches[0].confirmations > 1 ? ` (${liveMatches[0].confirmations})` : ''}
              </span>
            )}

            {matchingReport && (
              <span className="badge" style={{ background: '#ecfdf5', color: '#065f46' }}>
                ✓ {matchingReport.confirmations} {lang === 'bn' ? 'জন যাচাই করেছে' : 'crowd verified'}
              </span>
            )}
          </div>

          <div style={{ textAlign: 'right', fontSize: '0.82rem', color: '#475569', fontWeight: 700 }}>
            <Clock size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            ~{journey.estimatedMinutes} {lang === 'bn' ? 'মিনিট' : 'mins'} •{' '}
            {journey.totalStops} {lang === 'bn' ? 'স্টপ' : 'stops'}
          </div>
        </div>

        <div style={{ fontSize: '0.92rem', fontWeight: 700 }}>
          {journey.type === 'direct'
            ? lang === 'bn'
              ? firstLeg.route.nameBn
              : firstLeg.route.nameEn
            : lang === 'bn'
              ? `${journey.transferStop.nameBn}-এ বাস বদলান`
              : `Change bus at ${journey.transferStop.nameEn}`}
        </div>

        <div className="fare-box">
          <span>
            <IndianRupee size={13} style={{ verticalAlign: 'middle' }} />
            <strong>{lang === 'bn' ? 'প্রচলিত ভাড়া:' : 'Typical Fare:'}</strong> ₹
            {journey.totalTypicalFareInr}
          </span>
          <span style={{ color: '#64748b' }}>
            ({lang === 'bn' ? 'সরকারি স্ল্যাব:' : 'Official slab:'} ₹
            {journey.totalOfficialFareInr})
          </span>
          <span style={{ color: '#64748b' }}>
            {lang === 'bn' ? 'প্রতি' : 'Every'} {firstLeg.route.frequencyMins}{' '}
            {lang === 'bn' ? 'মি.' : 'min'}
          </span>
          {schedulePlan && (
            <span
              className="badge"
              style={{
                background: schedulePlan.serviceEnded
                  ? '#fff1f2'
                  : schedulePlan.lastBusSoon
                    ? '#fff7ed'
                    : '#f1f5f9',
                color: schedulePlan.serviceEnded
                  ? '#be123c'
                  : schedulePlan.lastBusSoon
                    ? '#c2410c'
                    : '#334155',
                border: schedulePlan.lastBusSoon && !schedulePlan.serviceEnded
                  ? '1px solid #fed7aa'
                  : '1px solid transparent'
              }}
            >
              {schedulePlan.serviceEnded
                ? lang === 'bn'
                  ? `শেষ বাস গেছে (${formatMinsToClock(schedulePlan.lastBusMins)})`
                  : `Last bus passed (${formatMinsToClock(schedulePlan.lastBusMins)})`
                : lang === 'bn'
                  ? `শেষ বাস: ${formatMinsToClock(schedulePlan.lastBusMins)} • ${schedulePlan.remainingBuses}টি বাকি`
                  : `Last bus: ${formatMinsToClock(schedulePlan.lastBusMins)} • ${schedulePlan.remainingBuses} left`}
            </span>
          )}
        </div>

        {plannedMinsToday !== null && schedulePlan ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: '0.79rem' }}>
            <strong style={{ color: '#0f172a' }}>
              {lang === 'bn'
                ? `${formatMinsToClock(plannedMinsToday)}-এর পর ${firstLeg.fromStop.nameBn}-এ বাস:`
                : `Buses after ${formatMinsToClock(plannedMinsToday)} at ${firstLeg.fromStop.nameEn}:`}
            </strong>
            {schedulePlan.serviceEnded ? (
              <span className="badge" style={{ background: '#fff1f2', color: '#be123c' }}>
                {lang === 'bn'
                  ? `আজ আর বাস নেই — কাল প্রথম বাস ${formatMinsToClock(schedulePlan.firstBusMins)}`
                  : `No bus left today — tomorrow first ${formatMinsToClock(schedulePlan.firstBusMins)}`}
              </span>
            ) : (
              <>
                {schedulePlan.upcomingAtTime.map((mins, slotIdx) => (
                  <span
                    key={`${firstLeg.route.id}-plan-${mins}`}
                    className="badge"
                    style={{
                      background: slotIdx === 0 ? '#fff7ed' : '#f1f5f9',
                      color: slotIdx === 0 ? '#c2410c' : '#334155',
                      border: slotIdx === 0 ? '1px solid #fed7aa' : '1px solid #e2e8f0'
                    }}
                  >
                    {formatMinsToClock(mins)}
                  </span>
                ))}
                <span style={{ color: '#64748b', fontSize: '0.75rem' }}>
                  •{' '}
                  {lang === 'bn'
                    ? `শেষ বাস ধরতে ${formatMinsToClock(schedulePlan.leaveByMins)}-এর মধ্যে পৌঁছান`
                    : `Reach stop by ${formatMinsToClock(schedulePlan.leaveByMins)} for last bus`}
                </span>
              </>
            )}
          </div>
        ) : upcomingBuses.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: '0.79rem' }}>
            <strong style={{ color: '#0f172a' }}>
              {lang === 'bn'
                ? `${firstLeg.fromStop.nameBn}-এ আসছে:`
                : `Next buses arriving at ${firstLeg.fromStop.nameEn}:`}
            </strong>
            {upcomingBuses.map((bus) => {
              const clockStr = new Date(bus.arrivalMs).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit'
              });
              const isLive = bus.source === 'live';
              return (
                <span
                  key={bus.id}
                  className="badge"
                  style={{
                    background: isLive ? '#ecfdf5' : '#f1f5f9',
                    color: isLive ? '#065f46' : '#334155',
                    border: `1px solid ${isLive ? '#a7f3d0' : '#cbd5e1'}`
                  }}
                >
                  {isLive ? '● LIVE ' : ''}
                  {clockStr} ({lang === 'bn' ? `${bus.etaMins} মি. পরে` : `in ${bus.etaMins}m`})
                </span>
              );
            })}
          </div>
        )}

        {firstLeg.boardingHint && (
          <div className="hint-box">
            <strong>{lang === 'bn' ? 'কোথায় দাঁড়াবেন:' : 'Where to stand:'}</strong>{' '}
            {lang === 'bn' ? firstLeg.boardingHint.bn : firstLeg.boardingHint.en}
          </div>
        )}

        {secondLeg?.boardingHint && (
          <div className="hint-box">
            <strong>
              {lang === 'bn'
                ? `বদলের পর (${secondLeg.route.number}):`
                : `At transfer (${secondLeg.route.number}):`}
            </strong>{' '}
            {lang === 'bn' ? secondLeg.boardingHint.bn : secondLeg.boardingHint.en}
          </div>
        )}

        {matchingReport?.hintText && (
          <div style={{ fontSize: '0.78rem', color: '#065f46', background: '#f0fdf4', padding: '7px 10px', borderRadius: 8 }}>
            <strong>{lang === 'bn' ? 'যাত্রী নোট:' : 'Crowd note:'}</strong> {matchingReport.hintText}
          </div>
        )}

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-dark"
            onClick={() => onInspectMap(journey)}
          >
            <Navigation size={15} />
            {lang === 'bn' ? 'Mor Map-এ দেখুন' : 'View on Mor Map'}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onInspectFare(firstLeg.route.id, firstLeg.fromStop.id, firstLeg.toStop.id)}
          >
            <IndianRupee size={15} />
            {lang === 'bn' ? 'ধাপ অনুযায়ী ভাড়া' : 'Stage Fare Breakdown'}
          </button>
          {isTtsSupported() && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => handleSpeakJourney(journey, speakKey)}
            >
              {isSpeaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
              {isSpeaking
                ? lang === 'bn'
                  ? 'থামান'
                  : 'Stop Audio'
                : lang === 'bn'
                  ? 'শুনুন'
                  : 'Listen'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="stack">
      {/* 1. Primary Origin / Destination Search Card (Top) */}
      <form className="card stack" onSubmit={handleCommitFromTo}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '10px 12px',
            borderRadius: 12,
            background: 'var(--brand-soft)',
            border: '1px solid var(--brand-border)',
            flexWrap: 'wrap'
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--navy)' }}>
              {lang === 'bn'
                ? 'কলকাতা ও পশ্চিমবঙ্গ বাস রুট খুঁজুন'
                : 'Find Kolkata & West Bengal Buses'}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 2 }}>
              {lang === 'bn'
                ? 'রুট, ভাড়া, কাছের মোড় এবং লাইভ বাস ট্র্যাকিং'
                : 'Direct routes, 1-change hops, stage fares & live surroundings'}
            </div>
          </div>
          <img
            src={`${import.meta.env.BASE_URL}mor-bus-minimal.jpg`}
            alt={lang === 'bn' ? 'মিনিমাল কলকাতা বাস' : 'Minimal Kolkata bus illustration'}
            style={{
              width: 112,
              height: 62,
              objectFit: 'cover',
              borderRadius: 10,
              border: '1px solid var(--brand-border)',
              flexShrink: 0
            }}
          />
        </div>

        <div className="search-row">
          <StopInput
            label={lang === 'bn' ? 'কোথা থেকে উঠবেন (Mor)' : 'From Mor / Landmark'}
            valueId={fromId}
            draftText={fromDraft}
            onDraftChange={setFromDraft}
            onSelect={setFromId}
            onEnterCommit={(matched) => {
              const toMatch = searchStops(toDraft, 1)[0] || getStopById(toId);
              if (toMatch) setToId(toMatch.id);
              if (matched && toMatch) {
                setVoiceStatus(
                  lang === 'bn'
                    ? `রুট আপডেট হয়েছে: ${matched.nameBn} → ${toMatch.nameBn}`
                    : `Updated route: ${matched.nameEn} → ${toMatch.nameEn}`
                );
              }
            }}
            lang={lang}
            placeholder={lang === 'bn' ? 'যেমন: উল্টোডাঙা, বাণীপুর...' : 'e.g. Ultadanga, Banipur, 201 Bus Stand...'}
          />

          <StopInput
            label={lang === 'bn' ? 'কোথায় যাবেন' : 'To Destination'}
            valueId={toId}
            draftText={toDraft}
            onDraftChange={setToDraft}
            onSelect={setToId}
            onEnterCommit={(matched) => {
              const fromMatch = searchStops(fromDraft, 1)[0] || getStopById(fromId);
              if (fromMatch) setFromId(fromMatch.id);
              if (fromMatch && matched) {
                setVoiceStatus(
                  lang === 'bn'
                    ? `রুট আপডেট হয়েছে: ${fromMatch.nameBn} → ${matched.nameBn}`
                    : `Updated route: ${fromMatch.nameEn} → ${matched.nameEn}`
                );
              }
            }}
            lang={lang}
            placeholder={lang === 'bn' ? 'যেমন: হাওড়া, ধর্মতলা...' : 'e.g. Howrah, Esplanade, Sector V...'}
          />

          <button type="submit" className="btn-primary">
            {lang === 'bn' ? 'এন্টার' : 'Enter'}
          </button>
        </div>

        {/* Departure Time / Last Bus Planner Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
            padding: '8px 10px',
            borderRadius: 10,
            background: '#f8fafc',
            border: '1px solid var(--border)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#475569', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock size={13} color="#c2410c" />
              {lang === 'bn' ? 'কখন বেরোবেন:' : 'Leave At:'}
            </span>
            {[
              { val: '', en: 'Now', bn: 'এখনই' },
              { val: '20:00', en: '8:00 PM', bn: 'রাত ৮:০০' },
              { val: '21:00', en: '9:00 PM', bn: 'রাত ৯:০০' },
              { val: '22:00', en: '10:00 PM', bn: 'রাত ১০:০০' }
            ].map((opt) => (
              <button
                key={opt.val || 'now'}
                type="button"
                className="btn-ghost"
                style={{
                  padding: '4px 9px',
                  fontSize: '0.74rem',
                  background: plannedTime === opt.val ? 'var(--brand-soft)' : undefined,
                  borderColor: plannedTime === opt.val ? 'var(--brand-border)' : undefined,
                  color: plannedTime === opt.val ? 'var(--navy)' : undefined
                }}
                onClick={() => setPlannedTime(opt.val)}
              >
                {lang === 'bn' ? opt.bn : opt.en}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="time"
              aria-label={lang === 'bn' ? 'বেরোনোর সময় বেছে নিন' : 'Choose departure time'}
              value={plannedTime}
              onChange={(e) => setPlannedTime(e.target.value)}
              style={{
                height: 32,
                padding: '2px 8px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: '#fff',
                color: 'var(--text)',
                fontSize: '0.78rem'
              }}
            />
            {plannedTime && (
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: '4px 8px', fontSize: '0.73rem' }}
                onClick={() => setPlannedTime('')}
              >
                {lang === 'bn' ? 'রিসেট' : 'Reset'}
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div className="chip-row">
            <button type="button" className="btn-ghost" onClick={handleUseNearestMor}>
              <LocateFixed size={14} />
              {lang === 'bn' ? 'কাছের মোড়' : 'Near Me'}
            </button>
            <button type="button" className="btn-ghost" onClick={swapStops}>
              <ArrowLeftRight size={14} />
              {lang === 'bn' ? 'উল্টে দিন' : 'Swap'}
            </button>
            <button
              type="button"
              className="btn-ghost"
              style={
                listening
                  ? { background: '#fef2f2', borderColor: '#fecaca', color: '#be123c' }
                  : undefined
              }
              onClick={handleVoiceCapture}
            >
              {listening ? <MicOff size={14} /> : <Mic size={14} />}
              {listening
                ? lang === 'bn'
                  ? 'থামান...'
                  : 'Stop'
                : lang === 'bn'
                  ? 'ভয়েস'
                  : 'Voice'}
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setShowVoicePanel((prev) => !prev)}
            >
              <Sparkles size={13} />
              {lang === 'bn' ? 'বাক্যে খুঁজুন' : 'Phrase / Audio Options'}
            </button>
          </div>

          {isTtsSupported() && (
            <button
              type="button"
              className="btn-ghost"
              style={
                autoSpeak
                  ? { background: '#ecfdf5', borderColor: '#a7f3d0', color: '#047857' }
                  : undefined
              }
              onClick={() => {
                if (autoSpeak) stopSpeaking();
                setAutoSpeak((prev) => !prev);
              }}
            >
              {autoSpeak ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {lang === 'bn' ? 'উত্তর শোনান' : 'Auto-speak'}
            </button>
          )}
        </div>

        <div className="chip-row">
          {POPULAR_PAIRS.map((pair) => (
            <button
              key={`${pair.from}-${pair.to}`}
              type="button"
              className="btn-ghost"
              onClick={() => {
                setFromId(pair.from);
                setToId(pair.to);
              }}
            >
              <MapPin size={13} />
              {lang === 'bn' ? pair.labelBn : pair.labelEn}
            </button>
          ))}
        </div>

        {showVoicePanel && (
          <div className="stack" style={{ paddingTop: 10, borderTop: '1px solid var(--border)', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="text-input"
                style={{ flex: '1 1 220px' }}
                value={voiceInput}
                onChange={(e) => setVoiceInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyNaturalQuery(voiceInput);
                  }
                }}
                placeholder={
                  lang === 'bn'
                    ? 'যেমন: গড়িয়াহাট থেকে ধর্মতলা বা "হাওড়া যাব"...'
                    : 'Type natural phrase e.g. "Hudco theke Howrah" or "Sector 5 jabo"...'
                }
              />
              <button
                type="button"
                className="btn-dark"
                style={{ height: 42 }}
                onClick={() => applyNaturalQuery(voiceInput)}
              >
                {lang === 'bn' ? 'খুঁজুন' : 'Match'}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setVoiceLang((prev) => (prev === 'bn-IN' ? 'en-IN' : 'bn-IN'))}
              >
                {voiceLang === 'bn-IN' ? 'বাংলা (bn-IN)' : 'English (en-IN)'}
              </button>
              {indicAsrAvailable && (
                <button
                  type="button"
                  className="btn-ghost"
                  style={
                    useIndicAsr
                      ? { background: '#0f172a', color: '#fff', borderColor: '#0f172a' }
                      : undefined
                  }
                  onClick={() => setUseIndicAsr((prev) => !prev)}
                >
                  {useIndicAsr ? 'IndicConformer ON' : 'Use IndicConformer'}
                </button>
              )}
            </div>

            <div className="chip-row">
              {VOICE_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  className="btn-ghost"
                  onClick={() => applyNaturalQuery(ex)}
                >
                  “{ex}”
                </button>
              ))}
            </div>
          </div>
        )}

        {voiceStatus && (
          <div style={{ fontSize: '0.82rem', color: 'var(--sky)', fontWeight: 600 }}>
            {voiceStatus}
          </div>
        )}
      </form>

      {/* 2. Available & Upcoming Buses Directly Below Search Bar */}
      <div className="stack">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.02rem' }}>
            {lang === 'bn' ? 'সরাসরি বাস' : 'Direct Buses'} ({journeys.direct.length})
          </h2>
        </div>

        {sortedDirectJourneys.length === 0 ? (
          <div className="card" style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
            {lang === 'bn'
              ? 'এই দুটি মোড়ের মধ্যে সরাসরি রুট পাওয়া যায়নি। নিচে ১-বদল (1-change) রুট দেখুন।'
              : 'No direct bus between these stops. Check 1-change transfer options below.'}
          </div>
        ) : (
          sortedDirectJourneys.map(renderJourneyCard)
        )}

        {journeys.transfers.length > 0 && (
          <>
            <h2 style={{ margin: '6px 0 0', fontSize: '1.02rem' }}>
              {lang === 'bn' ? '১ বার বাস বদলে যান' : '1-Change Transfer Options'} (
              {journeys.transfers.length})
            </h2>
            {journeys.transfers.map(renderJourneyCard)}
          </>
        )}
      </div>
    </div>
  );
}
