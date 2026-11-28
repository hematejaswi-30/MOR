import React, { useState } from 'react';
import { Radio, Play, Square, ShieldCheck, Navigation, Users } from 'lucide-react';
import { ROUTES } from '@shared/kolkataTransitData.js';
import { getStopById } from '@shared/router.js';

export function MorRideTab({
  lang,
  socket,
  connected,
  activeRides,
  simulatorRunning
}) {
  const [routeId, setRouteId] = useState(ROUTES[0].id);
  const [stopId, setStopId] = useState(ROUTES[0].stopIds[0]);
  const [crowd, setCrowd] = useState('standing');
  const [consent, setConsent] = useState(false);
  const [myRideId, setMyRideId] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  const selectedRoute = ROUTES.find((r) => r.id === routeId) || ROUTES[0];

  const handleCheckIn = () => {
    if (!consent) {
      setStatusMsg(
        lang === 'bn'
          ? 'চেক-ইন করার আগে সম্মতি বক্সে টিক দিন।'
          : 'Please tick explicit DPDP consent before sharing an anonymous ride ping.'
      );
      return;
    }
    if (!socket || !connected) {
      setStatusMsg(
        lang === 'bn'
          ? 'সার্ভার সংযুক্ত নেই। অফলাইন মোডে মোড় সার্চ ও ভাড়া কাজ করছে।'
          : 'Backend socket disconnected. Start the Express server for live multi-device Mor Ride.'
      );
      return;
    }

    const fallbackStop = getStopById(stopId) || getStopById(selectedRoute.stopIds[0]);

    const sendCheckIn = (lat, lng) => {
      const rideId = myRideId || `rider-${Math.random().toString(36).slice(2, 8)}`;
      socket.emit(
        'ride:checkin',
        {
          rideId,
          routeId: selectedRoute.id,
          direction: 'UP',
          lat,
          lng,
          nearestStopId: fallbackStop?.id,
          crowd,
          consent: true
        },
        (ack) => {
          if (ack?.error) {
            setStatusMsg(ack.error);
          } else {
            setMyRideId(rideId);
            setStatusMsg(
              lang === 'bn'
                ? `${selectedRoute.number} বাসে আপনার লাইভ চেক-ইন চালু হয়েছে!`
                : `Checked in live on ${selectedRoute.number}! Other tabs/devices see it now.`
            );
          }
        }
      );
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendCheckIn(pos.coords.latitude, pos.coords.longitude),
        () => sendCheckIn(fallbackStop.lat, fallbackStop.lng),
        { timeout: 3000 }
      );
    } else {
      sendCheckIn(fallbackStop.lat, fallbackStop.lng);
    }
  };

  const handleUpdateStopOrCrowd = (nextStopId, nextCrowd) => {
    setStopId(nextStopId);
    setCrowd(nextCrowd);
    if (!myRideId || !socket || !connected) return;
    const stop = getStopById(nextStopId);
    if (!stop) return;

    socket.emit(
      'ride:ping',
      {
        rideId: myRideId,
        routeId: selectedRoute.id,
        direction: 'UP',
        lat: stop.lat,
        lng: stop.lng,
        nearestStopId: stop.id,
        crowd: nextCrowd
      },
      (ack) => {
        if (ack?.error) setStatusMsg(ack.error);
      }
    );
  };

  const handleCheckout = () => {
    if (socket && myRideId) {
      socket.emit('ride:checkout', { rideId: myRideId });
    }
    setMyRideId(null);
    setStatusMsg(
      lang === 'bn' ? 'রাইড শেষ হয়েছে এবং লোকেশন শেয়ার বন্ধ হয়েছে।' : 'Checked out. Location sharing stopped.'
    );
  };

  const toggleSimulator = () => {
    if (!socket || !connected) return;
    socket.emit('demo:toggle', { enabled: !simulatorRunning });
  };

  return (
    <div className="stack">
      {/* Demo Simulator Banner for Pitch */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', background: '#fefce8' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: '0.94rem', color: '#713f12' }}>
            {lang === 'bn' ? 'হ্যাকাথন ডেমো সিমুলেটর' : 'Hackathon Live Demo Replay'}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#854d0e' }}>
            {lang === 'bn'
              ? 'সার্ভারে ৩টি চলন্ত বাস (215A, M-14, KB-16) রিয়েল-টাইমে সিমুলেট করুন।'
              : 'Simulate 3 moving Kolkata buses (215A, M-14, KB-16) over Socket.io for live map replay.'}
          </div>
        </div>
        <button type="button" className="btn-dark" onClick={toggleSimulator} disabled={!connected}>
          {simulatorRunning ? <Square size={15} /> : <Play size={15} />}
          {simulatorRunning
            ? lang === 'bn'
              ? 'সিমুলেটর বন্ধ করুন'
              : 'Stop Simulator'
            : lang === 'bn'
              ? 'সিমুলেটর চালু করুন'
              : 'Start Live Replay'}
        </button>
      </div>

      {/* Passenger Check-in Card */}
      <div className="card stack">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
            Mor Ride • {lang === 'bn' ? 'সহযাত্রীদের জন্য লাইভ নিশ্চিতকরণ' : 'Consent-Based Live Verification'}
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.83rem', color: '#475569' }}>
            {lang === 'bn'
              ? 'সরকারি ট্র্যাকিং না থাকা প্রাইভেট বাসের অবস্থান ও ভিড় জানান। প্রোডাকশনে ব্যাকগ্রাউন্ড ট্র্যাকিংয়ের জন্য নেটিভ অ্যান্ড্রয়েড সার্ভিস ব্যবহৃত হয়।'
              : 'Verifies private buses missing official tracking. Production background pings run via native Android foreground service; this web check-in syncs live via Socket.io.'}
          </p>
        </div>

        <div className="grid-2">
          <div>
            <label className="field-label">{lang === 'bn' ? 'আপনি কোন বাসে আছেন?' : 'Which bus are you riding?'}</label>
            <select
              className="select-input"
              value={routeId}
              disabled={Boolean(myRideId)}
              onChange={(e) => {
                const next = ROUTES.find((r) => r.id === e.target.value);
                setRouteId(e.target.value);
                if (next) setStopId(next.stopIds[0]);
              }}
            >
              {ROUTES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.number} — {lang === 'bn' ? r.nameBn : r.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">{lang === 'bn' ? 'কাছাকাছি মোড়' : 'Nearest Mor / Stop'}</label>
            <select
              className="select-input"
              value={stopId}
              onChange={(e) => handleUpdateStopOrCrowd(e.target.value, crowd)}
            >
              {selectedRoute.stopIds.map((id) => {
                const s = getStopById(id);
                return (
                  <option key={id} value={id}>
                    {lang === 'bn' ? s?.nameBn : s?.nameEn}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div>
          <label className="field-label">{lang === 'bn' ? 'বাসে ভিড় কেমন?' : 'Crowd Level Inside Bus'}</label>
          <div className="chip-row">
            {[
              { id: 'seats', en: 'Seats Available', bn: 'বসার সিট আছে', cls: 'badge-seats' },
              { id: 'standing', en: 'Standing Room', bn: 'দাঁড়ানোর জায়গা আছে', cls: 'badge-standing' },
              { id: 'packed', en: 'Packed', bn: 'খুব ভিড়', cls: 'badge-packed' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="btn-ghost"
                style={{
                  borderColor: crowd === opt.id ? '#0f172a' : undefined,
                  background: crowd === opt.id ? '#fef9c3' : undefined,
                  fontWeight: crowd === opt.id ? 800 : 600
                }}
                onClick={() => handleUpdateStopOrCrowd(stopId, opt.id)}
              >
                <Users size={14} />
                {lang === 'bn' ? opt.bn : opt.en}
              </button>
            ))}
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: '0.83rem', color: '#334155', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            style={{ marginTop: 3 }}
          />
          <span>
            <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: 4, color: '#059669' }} />
            {lang === 'bn'
              ? 'আমি শুধুমাত্র এই রাইডের সময় বেনামী বাসের অবস্থান ও ভিড়ের তথ্য শেয়ার করতে সম্মত (DPDP সম্মতি)।'
              : 'I explicitly consent to share anonymous route position & crowd status only until I check out (DPDP-aligned).'}
          </span>
        </label>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {!myRideId ? (
            <button type="button" className="btn-primary" onClick={handleCheckIn}>
              <Navigation size={16} />
              {lang === 'bn' ? 'Mor Ride শুরু করুন' : 'Start Mor Ride Check-In'}
            </button>
          ) : (
            <button type="button" className="btn-dark" onClick={handleCheckout}>
              <Square size={15} />
              {lang === 'bn' ? 'রাইড শেষ (Check Out)' : 'End Ride & Stop Sharing'}
            </button>
          )}
        </div>

        {statusMsg && (
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>{statusMsg}</div>
        )}
      </div>

      {/* Live Feed */}
      <div className="card stack">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '0.98rem' }}>
            <Radio size={15} style={{ verticalAlign: 'middle', marginRight: 6, color: '#059669' }} />
            {lang === 'bn' ? 'বর্তমানে লাইভ বাস' : 'Active Live Buses'} ({activeRides.length})
          </h3>
        </div>

        {activeRides.length === 0 ? (
          <div style={{ fontSize: '0.86rem', color: '#64748b' }}>
            {lang === 'bn'
              ? 'এখন কোনো লাইভ রাইড নেই। উপরের "সিমুলেটর চালু করুন" বা নিজের চেক-ইন শুরু করুন।'
              : 'No active rides right now. Click "Start Live Replay" above or check into a bus yourself.'}
          </div>
        ) : (
          <div className="stack">
            {activeRides.map((ride) => (
              <div
                key={ride.rideId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: '1px solid #e2ddd2',
                  flexWrap: 'wrap'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="badge badge-bus">{ride.routeNumber}</span>
                  <span className={`badge badge-${ride.crowd}`}>{ride.crowd}</span>
                  {ride.isSimulated && (
                    <span className="badge badge-gap">Demo Replay</span>
                  )}
                </div>
                <div style={{ fontSize: '0.82rem', color: '#334155', fontWeight: 600 }}>
                  {ride.nearestStopNameEn
                    ? lang === 'bn'
                      ? `কাছে: ${ride.nearestStopNameBn}`
                      : `Near ${ride.nearestStopNameEn}`
                    : `${ride.lat.toFixed(4)}, ${ride.lng.toFixed(4)}`}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
