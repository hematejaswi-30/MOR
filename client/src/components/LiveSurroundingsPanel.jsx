import React, { useMemo } from 'react';
import {
  Compass,
  LocateFixed,
  MapPin,
  Navigation,
  Radio,
  ArrowRight
} from 'lucide-react';
import { ROUTES } from '@shared/kolkataTransitData.js';
import {
  calculateBearingDeg,
  getStopById,
  getUpcomingBusesForStop,
  haversineKm
} from '@shared/router.js';

const routeById = new Map(ROUTES.map((r) => [r.id, r]));

const COMPASS_POINTS = [
  { en: 'N', bn: 'উত্তর' },
  { en: 'NE', bn: 'উত্তর-পূর্ব' },
  { en: 'E', bn: 'পূর্ব' },
  { en: 'SE', bn: 'দক্ষিণ-পূর্ব' },
  { en: 'S', bn: 'দক্ষিণ' },
  { en: 'SW', bn: 'দক্ষিণ-পশ্চিম' },
  { en: 'W', bn: 'পশ্চিম' },
  { en: 'NW', bn: 'উত্তর-পশ্চিম' }
];

function bearingToCompass(deg, lang = 'en') {
  if (!Number.isFinite(deg)) return '';
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return lang === 'bn' ? COMPASS_POINTS[idx].bn : COMPASS_POINTS[idx].en;
}

function getDestinationTerminal(routeId, direction, lang) {
  const route = routeById.get(routeId);
  if (!route || !route.stopIds?.length) return '';
  const terminalId =
    direction === 'DOWN' ? route.stopIds[0] : route.stopIds[route.stopIds.length - 1];
  const terminal = getStopById(terminalId);
  if (!terminal) return '';
  return lang === 'bn' ? terminal.nameBn : terminal.nameEn;
}

function formatClock(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function LiveSurroundingsPanel({
  lang,
  userLocation,
  nearestMor,
  locationStatus,
  manualLocationActive,
  manualLocationLabel,
  nearbyTransit,
  activeRides,
  simulatorRunning,
  onToggleSimulator,
  onOpenLocationEditor,
  onResetAutoGps,
  onTrackRoute,
  onSetOrigin
}) {
  const primaryStop = nearbyTransit?.nearestMorStop || nearestMor?.stop || null;
  const primaryDistanceKm =
    nearbyTransit?.nearestMorStop?.distanceKm ?? nearestMor?.distanceKm ?? null;

  const liveBuses = useMemo(() => {
    const nearbyList = nearbyTransit?.nearbyLiveBuses || [];
    if (nearbyList.length > 0) return nearbyList.slice(0, 6);

    if (!activeRides?.length) return [];
    return activeRides
      .map((ride) => ({
        ...ride,
        distanceKm:
          userLocation && Number.isFinite(ride.lat) && Number.isFinite(ride.lng)
            ? Number(haversineKm(userLocation.lat, userLocation.lng, ride.lat, ride.lng).toFixed(2))
            : null
      }))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
      .slice(0, 5);
  }, [nearbyTransit, activeRides, userLocation]);

  const upcomingRoutes = useMemo(() => {
    const routes = nearbyTransit?.nearbyRoutes || [];
    const now = Date.now();
    return routes.slice(0, 6).map((nr) => {
      const fullRoute = routeById.get(nr.id);
      const nextStopId = nr.closestStop?.id;
      const nextUp =
        fullRoute && nextStopId
          ? getUpcomingBusesForStop(fullRoute, nextStopId, 'UP', activeRides, now, 1)[0]
          : null;
      return {
        ...nr,
        nextArrivalMs: nextUp?.arrivalMs || null,
        nextEtaMins: nextUp?.etaMins ?? null
      };
    });
  }, [nearbyTransit, activeRides]);

  const morStopsNearby = (nearbyTransit?.morStops || []).slice(0, 5);
  const osmStopsNearby = (nearbyTransit?.osmStops || []).slice(0, 4);

  return (
    <aside className="card stack live-sidebar" aria-label={lang === 'bn' ? 'লাইভ লোকেশন ও কাছের বাস' : 'Live Location and Nearby Buses'}>
      {/* 1. Overall Location Summary */}
      <div className="stack" style={{ gap: 8, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span className="field-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <LocateFixed size={13} color="#047857" />
            {lang === 'bn' ? 'আপনার সামগ্রিক লোকেশন' : 'Your Overall Location'}
          </span>
          <span
            className={`pill ${locationStatus === 'live' ? 'pill-live' : 'pill-offline'}`}
            style={{ padding: '3px 8px', fontSize: '0.68rem' }}
          >
            {manualLocationActive
              ? lang === 'bn'
                ? 'কাস্টম সেট'
                : 'Custom'
              : locationStatus === 'live'
                ? lang === 'bn'
                  ? 'লাইভ GPS'
                  : 'GPS Live'
                : lang === 'bn'
                  ? 'খোঁজা হচ্ছে'
                  : 'Locating'}
          </span>
        </div>

        <div>
          <div style={{ fontWeight: 800, fontSize: '0.98rem', color: 'var(--navy)' }}>
            {manualLocationActive && manualLocationLabel
              ? manualLocationLabel
              : primaryStop
                ? lang === 'bn'
                  ? primaryStop.nameBn
                  : primaryStop.nameEn
                : lang === 'bn'
                  ? 'লোকেশন শনাক্ত হচ্ছে...'
                  : 'Detecting location...'}
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
            {primaryStop && (
              <>
                {primaryStop.area ? `${primaryStop.area} • ` : ''}
                {primaryDistanceKm != null
                  ? lang === 'bn'
                    ? `নিকটতম মোড় (${primaryDistanceKm} কিমি)`
                    : `Nearest mor (${primaryDistanceKm} km away)`
                  : ''}
              </>
            )}
            {userLocation && Number.isFinite(userLocation.lat) && (
              <div style={{ fontSize: '0.72rem', marginTop: 2 }}>
                {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
                {!userLocation.isManual && userLocation.accuracy > 1500 && (
                  <span style={{ color: '#b45309', fontWeight: 600 }}>
                    {lang === 'bn'
                      ? ` • আনুমানিক Wi-Fi/IP লোকেশন (±${Math.max(1, Math.round(userLocation.accuracy / 1000))} কিমি) — সঠিক জায়গা দিতে Change চাপুন`
                      : ` • Approx. Wi-Fi/IP fix (±${Math.max(1, Math.round(userLocation.accuracy / 1000))} km) — tap Change to pin exact place`}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="chip-row">
          <button type="button" className="btn-ghost" onClick={onOpenLocationEditor}>
            <MapPin size={13} />
            {lang === 'bn' ? 'পরিবর্তন' : 'Change'}
          </button>
          {manualLocationActive && (
            <button type="button" className="btn-ghost" onClick={onResetAutoGps}>
              {lang === 'bn' ? 'অটো GPS' : 'Auto GPS'}
            </button>
          )}
          {primaryStop && (
            <button
              type="button"
              className="btn-dark"
              style={{ height: 34, padding: '5px 10px', fontSize: '0.76rem' }}
              onClick={() => onSetOrigin(primaryStop.id)}
            >
              {lang === 'bn' ? 'এখান থেকে খুঁজুন' : 'Search From Here'}
            </button>
          )}
        </div>
      </div>

      {/* 2. Live Buses & Direction */}
      <div className="stack" style={{ gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span className="field-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Compass size={13} color="#0f172a" />
            {lang === 'bn' ? 'লাইভ বাস ও অভিমুখ' : 'Live Buses & Direction'}
          </span>
          <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--emerald)' }}>
            {liveBuses.length > 0
              ? lang === 'bn'
                ? `${liveBuses.length}টি সক্রিয়`
                : `${liveBuses.length} active`
              : lang === 'bn'
                ? '০টি লাইভ'
                : '0 live'}
          </span>
        </div>

        {liveBuses.length === 0 ? (
          <div
            style={{
              background: 'var(--surface-alt)',
              borderRadius: 10,
              padding: '10px 12px',
              fontSize: '0.78rem',
              color: 'var(--muted)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8
            }}
          >
            <span>
              {lang === 'bn'
                ? 'এই মুহূর্তে কোনো লাইভ বাস সিঙ্ক করা নেই। নিচে কাছের রুটের সম্ভাব্য সময় দেখুন বা ডেমো চালু করুন।'
                : 'No live bus GPS stream active right now. Turn on live demo buses or pick a nearby route below.'}
            </span>
            {!simulatorRunning && onToggleSimulator && (
              <button type="button" className="btn-primary" onClick={onToggleSimulator}>
                <Radio size={14} />
                {lang === 'bn' ? 'লাইভ বাস প্রিভিউ চালু' : 'Start Live Bus Preview'}
              </button>
            )}
          </div>
        ) : (
          <div className="stack" style={{ gap: 7 }}>
            {liveBuses.map((bus) => {
              const terminal = getDestinationTerminal(bus.routeId, bus.direction, lang);
              const travelCompass = bearingToCompass(bus.bearingDeg, lang);
              const relativeCompass =
                userLocation && Number.isFinite(bus.lat) && Number.isFinite(bus.lng)
                  ? bearingToCompass(
                      calculateBearingDeg(userLocation.lat, userLocation.lng, bus.lat, bus.lng),
                      lang
                    )
                  : '';

              return (
                <button
                  key={`${bus.rideId}-${bus.direction}`}
                  type="button"
                  className="sidebar-bus-btn live"
                  onClick={() => onTrackRoute(bus.routeId)}
                  title={lang === 'bn' ? 'Mor Map-এ লাইভ দেখুন' : 'Track live on Mor Map'}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="pulse-dot" />
                      <strong style={{ fontSize: '0.86rem', color: 'var(--navy)' }}>
                        {bus.routeNumber}
                      </strong>
                      {terminal && (
                        <span
                          style={{
                            fontSize: '0.77rem',
                            fontWeight: 700,
                            color: '#065f46',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3
                          }}
                        >
                          <ArrowRight size={11} />
                          {terminal}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: '#047857', marginTop: 3 }}>
                      {bus.nearestStopNameEn
                        ? lang === 'bn'
                          ? `অবস্থান: ${bus.nearestStopNameBn || bus.nearestStopNameEn}`
                          : `Near ${bus.nearestStopNameEn}`
                        : bus.direction}
                      {travelCompass
                        ? lang === 'bn'
                          ? ` • অভিমুখ: ${travelCompass}`
                          : ` • Heading ${travelCompass}`
                        : ''}
                      {bus.distanceKm != null
                        ? ` • ${bus.distanceKm} km${relativeCompass ? ` (${relativeCompass})` : ''}`
                        : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3, flexShrink: 0 }}>
                    <span className="badge badge-live" style={{ fontSize: '0.67rem', padding: '2px 7px' }}>
                      {bus.crowd || 'Live'}
                    </span>
                    <span style={{ fontSize: '0.68rem', color: '#047857', fontWeight: 700 }}>
                      <Navigation size={10} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                      {lang === 'bn' ? 'ম্যাপ' : 'Map'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Nearby Scheduled Routes */}
      {upcomingRoutes.length > 0 && (
        <div className="stack" style={{ gap: 7, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
          <span className="field-label" style={{ margin: 0 }}>
            {lang === 'bn' ? 'কাছাকাছি রুট ও সম্ভাব্য সময়' : 'Nearby Bus Routes & Direction'}
          </span>
          <div className="stack" style={{ gap: 6 }}>
            {upcomingRoutes.map((nr) => (
              <button
                key={nr.id}
                type="button"
                className="sidebar-bus-btn"
                onClick={() => onTrackRoute(nr.id)}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="badge badge-bus" style={{ fontSize: '0.7rem', padding: '2px 7px' }}>
                      {nr.number}
                    </span>
                    <span
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        color: 'var(--navy)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {lang === 'bn' ? nr.nameBn : nr.nameEn}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 2 }}>
                    {nr.closestStop
                      ? `${lang === 'bn' ? nr.closestStop.nameBn : nr.closestStop.nameEn} (${nr.closestStop.distanceKm} km)`
                      : nr.operatorType}
                    {nr.nextArrivalMs
                      ? ` • ${lang === 'bn' ? 'সম্ভাব্য' : 'Next'} ~${formatClock(nr.nextArrivalMs)}`
                      : ` • Every ${nr.frequencyMins}m`}
                  </div>
                </div>
                <span style={{ fontSize: '0.7rem', color: 'var(--sky)', fontWeight: 700, flexShrink: 0 }}>
                  {nr.liveCount > 0 ? `${nr.liveCount} live` : lang === 'bn' ? 'রুট' : 'View'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. Surrounding Stops */}
      {(morStopsNearby.length > 0 || osmStopsNearby.length > 0) && (
        <div className="stack" style={{ gap: 6, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
          <span className="field-label" style={{ margin: 0 }}>
            {lang === 'bn' ? 'কাছের বাস স্ট্যান্ড' : 'Nearest Bus Stands'}
          </span>
          <div className="chip-row">
            {morStopsNearby.map((st) => (
              <button
                key={st.id}
                type="button"
                className="btn-ghost"
                style={{ padding: '4px 9px', fontSize: '0.74rem' }}
                onClick={() => onSetOrigin(st.id)}
                title={lang === 'bn' ? 'এখান থেকে যাত্রা শুরু করুন' : 'Set as starting point'}
              >
                {lang === 'bn' ? st.nameBn : st.nameEn} ({st.distanceKm} km)
              </button>
            ))}
            {osmStopsNearby.map((st) => (
              <span
                key={st.id}
                className="badge"
                style={{ background: 'var(--sky-bg)', color: 'var(--sky)', fontSize: '0.71rem' }}
              >
                {lang === 'bn' ? st.nameBn : st.nameEn} ({st.distanceKm} km)
              </span>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
