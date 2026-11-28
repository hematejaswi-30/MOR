import React, { useMemo, useState } from 'react';
import {
  Mic,
  ArrowLeftRight,
  MapPin,
  IndianRupee,
  Clock,
  Navigation,
  Sparkles,
  Radio
} from 'lucide-react';
import { searchStops, parseVoiceQuery, findJourneys, getStopById } from '@shared/router.js';

const POPULAR_PAIRS = [
  { from: 'ultadanga', to: 'howrah', labelEn: 'Ultadanga → Howrah', labelBn: 'উল্টোডাঙা → হাওড়া' },
  { from: 'gariahat', to: 'esplanade', labelEn: 'Gariahat → Esplanade', labelBn: 'গড়িয়াহাট → ধর্মতলা' },
  { from: 'sector_v', to: 'behala', labelEn: 'Sector V → Behala', labelBn: 'সেক্টর ৫ → বেহালা' },
  { from: 'airport', to: 'behala', labelEn: 'Airport → Behala (1-Change)', labelBn: 'এয়ারপোর্ট → বেহালা' }
];

const VOICE_EXAMPLES = [
  'উল্টোডাঙা থেকে হাওড়া কোন বাস',
  'Gariahat theke Esplanade',
  'Sector 5 to Howrah',
  'Airport to Behala'
];

function StopInput({ label, valueId, onSelect, placeholder, lang }) {
  const selectedStop = getStopById(valueId);
  const [text, setText] = useState(
    selectedStop ? (lang === 'bn' ? selectedStop.nameBn : selectedStop.nameEn) : ''
  );
  const [open, setOpen] = useState(false);

  React.useEffect(() => {
    if (selectedStop) {
      setText(lang === 'bn' ? selectedStop.nameBn : selectedStop.nameEn);
    }
  }, [valueId, lang]);

  const suggestions = useMemo(() => searchStops(text, 7), [text]);

  return (
    <div className="input-box">
      <label className="field-label">{label}</label>
      <input
        className="text-input"
        value={text}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 160)}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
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
                setText(lang === 'bn' ? stop.nameBn : stop.nameEn);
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
  onInspectMap,
  onInspectFare
}) {
  const [voiceStatus, setVoiceStatus] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceInput, setVoiceInput] = useState('');

  const journeys = useMemo(() => findJourneys(fromId, toId), [fromId, toId]);

  const ridesByRoute = useMemo(() => {
    const map = new Map();
    for (const ride of activeRides) {
      if (!map.has(ride.routeId)) map.set(ride.routeId, []);
      map.get(ride.routeId).push(ride);
    }
    return map;
  }, [activeRides]);

  const applyNaturalQuery = (transcript) => {
    setVoiceInput(transcript);
    const parsed = parseVoiceQuery(transcript);
    if (parsed.fromStop && parsed.toStop) {
      setFromId(parsed.fromStop.id);
      setToId(parsed.toStop.id);
      setVoiceStatus(
        lang === 'bn'
          ? `বোঝা গেছে: ${parsed.fromStop.nameBn} → ${parsed.toStop.nameBn}`
          : `Matched: ${parsed.fromStop.nameEn} → ${parsed.toStop.nameEn}`
      );
    } else if (parsed.fromStop) {
      setFromId(parsed.fromStop.id);
      setVoiceStatus(
        lang === 'bn'
          ? `শুরুর মোড় সেট হয়েছে: ${parsed.fromStop.nameBn}`
          : `Matched origin: ${parsed.fromStop.nameEn}`
      );
    } else {
      setVoiceStatus(
        lang === 'bn'
          ? 'দুঃখিত, "উল্টোডাঙা থেকে হাওড়া" এভাবে বলুন বা লিখুন।'
          : 'Try phrasing like "Ultadanga to Howrah" or "উল্টোডাঙা থেকে হাওড়া".'
      );
    }
  };

  const handleVoiceCapture = () => {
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
    recognition.lang = lang === 'bn' ? 'bn-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    setVoiceStatus(lang === 'bn' ? 'শুনছি... বলুন' : 'Listening... speak your mor query');

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      setListening(false);
      applyNaturalQuery(transcript);
    };
    recognition.onerror = () => {
      setListening(false);
      setVoiceStatus(
        lang === 'bn'
          ? 'ভয়েস নেওয়া যায়নি—নিচের নমুনা বা টেক্সট সার্চ ব্যবহার করুন।'
          : 'Could not capture audio — use the natural-query box or sample chips below.'
      );
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const swapStops = () => {
    setFromId(toId);
    setToId(fromId);
  };

  const renderJourneyCard = (journey, idx) => {
    const firstLeg = journey.legs[0];
    const liveMatches = journey.legs.flatMap((leg) => ridesByRoute.get(leg.route.id) || []);

    return (
      <div key={`${journey.type}-${idx}`} className="route-card">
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

            {!firstLeg.route.yatriSathiCovered ? (
              <span className="badge badge-gap">
                {lang === 'bn' ? 'Yatri Sathi-তে অসম্পূর্ণ' : 'Not on Yatri Sathi'}
              </span>
            ) : (
              <span className="badge badge-ys">
                {lang === 'bn' ? 'Yatri Sathi সহায়ক' : 'Also on Yatri Sathi'}
              </span>
            )}

            {liveMatches.length > 0 && (
              <span className="badge badge-live">
                <Radio size={12} />
                {liveMatches.length}{' '}
                {lang === 'bn' ? 'লাইভ Mor Ride' : 'Live Mor Ride'}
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
        </div>

        {firstLeg.boardingHint && (
          <div className="hint-box">
            <strong>{lang === 'bn' ? 'কোথায় দাঁড়াবেন:' : 'Where to stand:'}</strong>{' '}
            {lang === 'bn' ? firstLeg.boardingHint.bn : firstLeg.boardingHint.en}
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
        </div>
      </div>
    );
  };

  return (
    <div className="stack">
      {/* Voice & Natural Language Card */}
      <div className="card stack" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', color: '#fff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '0.78rem', color: '#facc15', fontWeight: 800, textTransform: 'uppercase' }}>
              <Sparkles size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              Mor Search • {lang === 'bn' ? 'বাংলা ও ইংরেজি ভয়েস' : 'Bengali & English Voice'}
            </div>
            <div style={{ fontSize: '0.96rem', fontWeight: 600, marginTop: 3 }}>
              {lang === 'bn'
                ? 'বলুন বা লিখুন: "উল্টোডাঙা থেকে হাওড়া কোন বাস"'
                : 'Ask naturally: "Ultadanga to Howrah" or "উল্টোডাঙা থেকে হাওড়া"'}
            </div>
          </div>

          <button
            type="button"
            className="btn-primary"
            onClick={handleVoiceCapture}
          >
            <Mic size={17} />
            {listening
              ? lang === 'bn'
                ? 'শুনছি...'
                : 'Listening...'
              : lang === 'bn'
                ? 'ভয়েস সার্চ'
                : 'Speak Query'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="text-input"
            style={{ background: 'rgba(255,255,255,0.96)' }}
            value={voiceInput}
            onChange={(e) => setVoiceInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyNaturalQuery(voiceInput);
            }}
            placeholder={
              lang === 'bn'
                ? 'যেমন: গড়িয়াহাট থেকে ধর্মতলা...'
                : 'Type natural phrase e.g. "Hudco theke Howrah"...'
            }
          />
          <button
            type="button"
            className="btn-primary"
            onClick={() => applyNaturalQuery(voiceInput)}
          >
            {lang === 'bn' ? 'খুঁজুন' : 'Go'}
          </button>
        </div>

        <div className="chip-row">
          {VOICE_EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              className="btn-ghost"
              style={{ background: 'rgba(255,255,255,0.12)', color: '#f8fafc', borderColor: 'rgba(255,255,255,0.2)' }}
              onClick={() => applyNaturalQuery(ex)}
            >
              “{ex}”
            </button>
          ))}
        </div>

        {voiceStatus && (
          <div style={{ fontSize: '0.82rem', color: '#fde047', fontWeight: 600 }}>
            {voiceStatus}
          </div>
        )}
      </div>

      {/* Origin / Destination Picker */}
      <div className="card stack">
        <div className="grid-2" style={{ alignItems: 'end' }}>
          <StopInput
            label={lang === 'bn' ? 'কোথা থেকে উঠবেন (Mor)' : 'From Mor / Landmark'}
            valueId={fromId}
            onSelect={setFromId}
            lang={lang}
            placeholder={lang === 'bn' ? 'যেমন: উল্টোডাঙা, হুদকো...' : 'e.g. Ultadanga, Hudco, Exide...'}
          />
          <StopInput
            label={lang === 'bn' ? 'কোথায় যাবেন' : 'To Destination'}
            valueId={toId}
            onSelect={setToId}
            lang={lang}
            placeholder={lang === 'bn' ? 'যেমন: হাওড়া, ধর্মতলা...' : 'e.g. Howrah, Esplanade, Sector V...'}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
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

          <button type="button" className="btn-ghost" onClick={swapStops}>
            <ArrowLeftRight size={14} />
            {lang === 'bn' ? 'উল্টে দিন' : 'Swap'}
          </button>
        </div>
      </div>

      {/* Results */}
      <div className="stack">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
            {lang === 'bn' ? 'সরাসরি বাস' : 'Direct Buses'} ({journeys.direct.length})
          </h2>
        </div>

        {journeys.direct.length === 0 ? (
          <div className="card" style={{ color: '#475569', fontSize: '0.9rem' }}>
            {lang === 'bn'
              ? 'এই দুটি মোড়ের মধ্যে সরাসরি রুট পাওয়া যায়নি। নিচে ১-বদল (1-change) রুট দেখুন।'
              : 'No direct bus in the starter dataset between these stops. Check 1-change transfer options below.'}
          </div>
        ) : (
          journeys.direct.map(renderJourneyCard)
        )}

        {journeys.transfers.length > 0 && (
          <>
            <h2 style={{ margin: '8px 0 0', fontSize: '1.05rem' }}>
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
