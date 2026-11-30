import React, { useEffect, useRef, useState } from 'react';
import { Radio, Play, Square, ShieldCheck, Navigation, Users, Compass } from 'lucide-react';
import { ROUTES } from '@shared/kolkataTransitData.js';
import { getStopById } from '@shared/router.js';
import { RouteSelect } from './RouteSelect.jsx';

function formatAgo(updatedAt, lang) {
  const secs = Math.max(0, Math.round((Date.now() - updatedAt) / 1000));
  if (secs < 10) return lang === 'bn' ? 'এইমাত্র' : 'just now';
  if (secs < 60) return lang === 'bn' ? `${secs} সে. আগে` : `${secs}s ago`;
  const mins = Math.round(secs / 60);
  return lang === 'bn' ? `${mins} মি. আগে` : `${mins}m ago`;
}

export function MorRideTab({
  lang,
  socket,
  connected,
  activeRides,
  simulatorRunning,
  onToggleSimulator,
  onLocalRideUpsert,
  onLocalRideRemove,
  userLocation,
  nearestMor,
  locationStatus,
  onRequestLocation,
  session,
  preselectedRouteId,
  preselectedDirection
}) {
  const [routeId, setRouteId] = useState(preselectedRouteId || ROUTES[0].id);
  const [direction, setDirection] = useState(preselectedDirection || 'UP');
  const [stopId, setStopId] = useState(ROUTES[0].stopIds[0]);
  const [crowd, setCrowd] = useState('standing');
  const [consent, setConsent] = useState(false);
  const [myRideId, setMyRideId] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (!myRideId && preselectedRouteId) {
      const target = ROUTES.find((r) => r.id === preselectedRouteId);
      if (target) {
        setRouteId(target.id);
        setStopId(target.stopIds[0]);
      }
    }
    if (!myRideId && preselectedDirection) {
      setDirection(preselectedDirection === 'DOWN' ? 'DOWN' : 'UP');
    }
  }, [myRideId, preselectedRouteId, preselectedDirection]);

  const lastPingMsRef = useRef(0);

  const selectedRoute = ROUTES.find((r) => r.id === routeId) || ROUTES[0];
  const upTerminal = getStopById(selectedRoute.stopIds[selectedRoute.stopIds.length - 1]);
  const downTerminal = getStopById(selectedRoute.stopIds[0]);
  const gpsStreaming = Boolean(myRideId && locationStatus === 'live' && userLocation);

  // Pre-fill nearest mor before check-in if it lies on the selected route
  useEffect(() => {
    if (
      !myRideId &&
      nearestMor?.stop &&
      nearestMor.distanceKm <= 55 &&
      selectedRoute.stopIds.includes(nearestMor.stop.id)
    ) {
      setStopId(nearestMor.stop.id);
    }
  }, [myRideId, nearestMor, selectedRoute.stopIds]);

  // Stream automatic live GPS updates from App's watchPosition while checked in
  useEffect(() => {
    if (!myRideId || !userLocation) return;

    const now = Date.now();
    if (now - lastPingMsRef.current < 2500) return;
    lastPingMsRef.current = now;

    const nextStopId =
      nearestMor?.stop && selectedRoute.stopIds.includes(nearestMor.stop.id)
        ? nearestMor.stop.id
        : stopId;
    if (nextStopId !== stopId) setStopId(nextStopId);

    const payload = {
      rideId: myRideId,
      routeId: selectedRoute.id,
      direction,
      lat: userLocation.lat,
      lng: userLocation.lng,
      nearestStopId: nextStopId,
      crowd
    };

    if (socket && connected) {
      socket.emit('ride:ping', payload, (ack) => {
        if (ack?.error) setStatusMsg(ack.error);
      });
    } else {
      onLocalRideUpsert?.(payload);
    }
  }, [userLocation, nearestMor, myRideId, socket, connected, selectedRoute.id, direction, crowd, stopId, onLocalRideUpsert]);

  const handleCheckIn = () => {
    if (!consent) {
      setStatusMsg(
        lang === 'bn'
          ? 'চেক-ইন করার আগে সম্মতি বক্সে টিক দিন।'
          : 'Please tick explicit DPDP consent before sharing an anonymous ride ping.'
      );
      return;
    }

    const fallbackStop = getStopById(stopId) || getStopById(selectedRoute.stopIds[0]);

    const sendCheckIn = (lat, lng, nearestStopId) => {
      const rideId =
        myRideId ||
        session?.riderId ||
        `rider-${Math.random().toString(36).slice(2, 8)}`;
      lastPingMsRef.current = Date.now();

      const payload = {
        rideId,
        routeId: selectedRoute.id,
        direction,
        lat,
        lng,
        nearestStopId: nearestStopId || fallbackStop?.id,
        crowd,
        consent: true
      };

      if (socket && connected) {
        socket.emit('ride:checkin', payload, (ack) => {
          if (ack?.error) {
            setStatusMsg(ack.error);
          } else {
            setMyRideId(rideId);
            setStatusMsg(
              lang === 'bn'
                ? `${selectedRoute.number} বাসে আপনার লাইভ চেক-ইন চালু হয়েছে! ট্যাব খোলা থাকলে GPS অটো আপডেট হবে।`
                : `Checked in live on ${selectedRoute.number}! Live GPS auto-streams while this tab stays open.`
            );
          }
        });
      } else {
        onLocalRideUpsert?.(payload);
        setMyRideId(rideId);
        setStatusMsg(
          lang === 'bn'
            ? `${selectedRoute.number} বাসে আপনার লাইভ চেক-ইন চালু হয়েছে (ব্রাউজার লাইভ মোড)।`
            : `Checked in live on ${selectedRoute.number}! Updating your live map & seat status.`
        );
      }
    };

    if (userLocation && nearestMor?.distanceKm <= 55) {
      const matchedStopId =
        nearestMor?.stop && selectedRoute.stopIds.includes(nearestMor.stop.id)
          ? nearestMor.stop.id
          : fallbackStop?.id;
      sendCheckIn(userLocation.lat, userLocation.lng, matchedStopId);
    } else {
      onRequestLocation?.();
      sendCheckIn(fallbackStop.lat, fallbackStop.lng, fallbackStop?.id);
    }
  };

  const handleUpdateStopOrCrowd = (nextStopId, nextCrowd) => {
    setStopId(nextStopId);
    setCrowd(nextCrowd);
    if (!myRideId) return;
    const stop = getStopById(nextStopId);
    if (!stop) return;

    const payload = {
      rideId: myRideId,
      routeId: selectedRoute.id,
      direction,
      lat: stop.lat,
      lng: stop.lng,
      nearestStopId: stop.id,
      crowd: nextCrowd
    };

    if (socket && connected) {
      socket.emit('ride:ping', payload, (ack) => {
        if (ack?.error) setStatusMsg(ack.error);
      });
    } else {
      onLocalRideUpsert?.(payload);
    }
  };

  const handleCheckout = () => {
    if (myRideId) {
      if (socket && connected) {
        socket.emit('ride:checkout', { rideId: myRideId });
      } else {
        onLocalRideRemove?.(myRideId);
      }
    }
    setMyRideId(null);
    setStatusMsg(
      lang === 'bn' ? 'রাইড শেষ হয়েছে এবং লোকেশন শেয়ার বন্ধ হয়েছে।' : 'Checked out. Location sharing stopped.'
    );
  };

  const toggleSimulator = () => {
    if (onToggleSimulator) {
      onToggleSimulator();
    } else if (socket && connected) {
      socket.emit('demo:toggle', { enabled: !simulatorRunning });
    }
  };

  return (
    <div className="stack">
      {/* Virtual Live Bus Preview Banner */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--navy)' }}>
            {lang === 'bn' ? 'ভার্চুয়াল লাইভ বাস প্রিভিউ' : 'Virtual Live Bus Preview'}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
            {lang === 'bn'
              ? 'আসল যাত্রী GPS না থাকলে রিয়েল-টাইমে চলন্ত বাসের প্রিভিউ দেখুন।'
              : 'Preview moving buses in real time when no live commuter GPS is active.'}
          </div>
        </div>
        <button type="button" className="btn-primary" onClick={toggleSimulator}>
          {simulatorRunning ? <Square size={15} /> : <Play size={15} />}
          {simulatorRunning
            ? lang === 'bn'
              ? 'প্রিভিউ বন্ধ করুন'
              : 'Stop Bus Preview'
            : lang === 'bn'
              ? 'প্রিভিউ চালু করুন'
              : 'Start Bus Preview'}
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
            <RouteSelect
              value={routeId}
              disabled={Boolean(myRideId)}
              lang={lang}
              onChange={(nextId) => {
                const next = ROUTES.find((r) => r.id === nextId);
                setRouteId(nextId);
                if (next) setStopId(next.stopIds[0]);
              }}
            />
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
          <label className="field-label">{lang === 'bn' ? 'কোন দিকে যাচ্ছে?' : 'Bus Direction'}</label>
          <div className="chip-row">
            <button
              type="button"
              className="btn-ghost"
              disabled={Boolean(myRideId)}
              style={{
                borderColor: direction === 'UP' ? '#0f172a' : undefined,
                background: direction === 'UP' ? '#fef9c3' : undefined,
                fontWeight: direction === 'UP' ? 800 : 600
              }}
              onClick={() => setDirection('UP')}
            >
              <Compass size={14} />
              UP → {lang === 'bn' ? upTerminal?.nameBn : upTerminal?.nameEn}
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={Boolean(myRideId)}
              style={{
                borderColor: direction === 'DOWN' ? '#0f172a' : undefined,
                background: direction === 'DOWN' ? '#fef9c3' : undefined,
                fontWeight: direction === 'DOWN' ? 800 : 600
              }}
              onClick={() => setDirection('DOWN')}
            >
              <Compass size={14} />
              DOWN → {lang === 'bn' ? downTerminal?.nameBn : downTerminal?.nameEn}
            </button>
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

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {!myRideId ? (
            <button type="button" className="btn-primary" onClick={handleCheckIn}>
              <Navigation size={16} />
              {lang === 'bn' ? 'Mor Ride শুরু করুন' : 'Start Mor Ride Check-In'}
            </button>
          ) : (
            <>
              <button type="button" className="btn-dark" onClick={handleCheckout}>
                <Square size={15} />
                {lang === 'bn' ? 'রাইড শেষ (Check Out)' : 'End Ride & Stop Sharing'}
              </button>
              <span className="badge badge-live">
                <span className="pulse-dot" />
                {gpsStreaming
                  ? lang === 'bn'
                    ? 'লাইভ GPS স্ট্রিমিং চালু'
                    : 'Live GPS watchPosition active'
                  : lang === 'bn'
                    ? 'ম্যানুয়াল মোড় মোড'
                    : 'Manual stop mode'}
              </span>
            </>
          )}
        </div>

        <div className="hint-box" style={{ fontSize: '0.78rem' }}>
          <strong>Traccar Client (Android Background GPS):</strong>{' '}
          {lang === 'bn'
            ? 'স্ক্রিন বন্ধ থাকলেও ট্র্যাকিং চালু রাখতে Traccar Client অ্যাপে সার্ভার URL দিন:'
            : 'For background tracking with screen off, point Traccar Client (OsmAnd) to:'}{' '}
          <code>{`/api/traccar?routeId=${selectedRoute.id}&direction=${direction}&crowd=${crowd}`}</code>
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
                  <span className="badge" style={{ background: '#e2e8f0', color: '#0f172a' }}>
                    {ride.direction}
                  </span>
                  <span className={`badge badge-${ride.crowd}`}>{ride.crowd}</span>
                  {ride.confirmations > 1 && (
                    <span className="badge badge-live">
                      {ride.confirmations} {lang === 'bn' ? 'যাত্রী নিশ্চিত' : 'riders'}
                    </span>
                  )}
                  {ride.isSimulated && (
                    <span className="badge badge-gap">Virtual Preview</span>
                  )}
                </div>
                <div style={{ fontSize: '0.82rem', color: '#334155', fontWeight: 600 }}>
                  {ride.nearestStopNameEn
                    ? lang === 'bn'
                      ? `কাছে: ${ride.nearestStopNameBn}`
                      : `Near ${ride.nearestStopNameEn}`
                    : `${ride.lat.toFixed(4)}, ${ride.lng.toFixed(4)}`}{' '}
                  <span style={{ color: '#64748b', fontWeight: 500 }}>
                    • {formatAgo(ride.updatedAt, lang)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
