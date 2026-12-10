import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ROUTES } from '@shared/kolkataTransitData.js';
import {
  estimateScheduledBusPositions,
  getRoutesForStop,
  getStopById,
  getStopsInZone,
  getUpcomingBusesForStop,
  getZoneSummary
} from '@shared/router.js';
import { RouteSelect } from './RouteSelect.jsx';
import { OfflineSchematicMap } from './OfflineSchematicMap.jsx';

function createBusIcon(ride) {
  const bearing = Number.isFinite(ride.bearingDeg) ? ride.bearingDeg : 0;
  const badge = ride.confirmations > 1 ? ` ×${ride.confirmations}` : '';
  const isEst = Boolean(ride.isScheduledEstimate);
  const bg = isEst ? '#334155' : '#059669';
  const borderStyle = isEst ? '2px dashed #facc15' : '2px solid #facc15';
  const prefix = isEst ? '~' : '';
  return L.divIcon({
    className: 'mor-live-bus-pin',
    html:
      `<div style="display:inline-flex;align-items:center;gap:4px;background:${bg};color:#fff;border:${borderStyle};border-radius:999px;padding:3px 8px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.28);">` +
      `<span style="display:inline-block;transform:rotate(${bearing}deg);font-size:11px;line-height:1;">▲</span>` +
      `<span>${prefix}${ride.routeNumber}${badge}</span>` +
      `</div>`,
    iconSize: [78, 26],
    iconAnchor: [39, 13]
  });
}

export function MorMapTab({
  lang,
  selectedRouteId,
  setSelectedRouteId,
  selectedJourney,
  activeRides,
  userLocation,
  nearestMor,
  nearbyTransit,
  simulatorRunning,
  connected,
  onToggleSimulator,
  onSimulateRoute,
  onShareBus,
  onSelectOrigin
}) {
  const [onlySelectedRoute, setOnlySelectedRoute] = useState(true);
  const [useSchematicMap, setUseSchematicMap] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [scheduleNowMs, setScheduleNowMs] = useState(() => Date.now());
  const zones = useMemo(() => getZoneSummary(), []);
  const [selectedZone, setSelectedZone] = useState(() => zones[0]?.name || '');
  const [zoneStopFilter, setZoneStopFilter] = useState('');
  const [focusedStandId, setFocusedStandId] = useState(null);
  const mapElRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const routeLayerRef = useRef(null);
  const nearbyLayerRef = useRef(null);
  const liveLayerRef = useRef(null);
  const userLayerRef = useRef(null);
  const liveMarkersRef = useRef(new Map());
  const animFrameRef = useRef(null);
  const centeredOnUserRef = useRef(false);

  const activeRoute =
    selectedJourney?.legs?.[0]?.route ||
    ROUTES.find((r) => r.id === selectedRouteId) ||
    ROUTES[0];

  const selectedRouteIds = useMemo(() => {
    if (selectedJourney?.legs?.length) {
      return new Set(selectedJourney.legs.map((leg) => leg.route.id));
    }
    return new Set([activeRoute.id]);
  }, [selectedJourney, activeRoute.id]);

  // Refresh schedule-estimated positions every 10s when no live GPS ping exists on route
  useEffect(() => {
    const id = setInterval(() => setScheduleNowMs(Date.now()), 10_000);
    return () => clearInterval(id);
  }, []);

  const routeLiveRides = useMemo(
    () => activeRides.filter((r) => selectedRouteIds.has(r.routeId)),
    [activeRides, selectedRouteIds]
  );

  const estimatedRouteBuses = useMemo(() => {
    if (routeLiveRides.length > 0) return [];
    const list = [];
    for (const rId of selectedRouteIds) {
      const rObj = ROUTES.find((r) => r.id === rId);
      if (rObj) list.push(...estimateScheduledBusPositions(rObj, scheduleNowMs));
    }
    return list;
  }, [routeLiveRides.length, selectedRouteIds, scheduleNowMs]);

  const busesToRender = useMemo(() => {
    if (!onlySelectedRoute) {
      return activeRides.length > 0 ? activeRides : estimatedRouteBuses;
    }
    return routeLiveRides.length > 0 ? routeLiveRides : estimatedRouteBuses;
  }, [onlySelectedRoute, activeRides, routeLiveRides, estimatedRouteBuses]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapInstanceRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [22.5726, 88.3639],
      zoom: 12
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18
    }).addTo(map);

    let tileErrors = 0;
    tileLayer.on('tileerror', () => {
      tileErrors += 1;
      if (tileErrors >= 3) setUseSchematicMap(true);
    });
    tileLayer.on('tileload', () => {
      tileErrors = 0;
    });

    routeLayerRef.current = L.layerGroup().addTo(map);
    nearbyLayerRef.current = L.layerGroup().addTo(map);
    liveLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      liveMarkersRef.current.clear();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Draw static route polyline & stops only when route/journey/lang changes (never re-zoom on live ticks)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = routeLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints = [];

    const legsToDraw = selectedJourney?.legs?.length
      ? selectedJourney.legs.map((leg, i) => ({
          stopIds: leg.segmentIds,
          color: i === 0 ? '#0F172A' : '#C2410C',
          label: leg.route.number
        }))
      : [
          {
            stopIds: activeRoute.stopIds,
            color: '#0F172A',
            label: activeRoute.number
          }
        ];

    for (const leg of legsToDraw) {
      const coords = leg.stopIds
        .map((id) => getStopById(id))
        .filter((s) => s && Number.isFinite(s.lat) && Number.isFinite(s.lng));

      if (coords.length >= 2) {
        const latLngs = coords.map((s) => [s.lat, s.lng]);
        L.polyline(latLngs, {
          color: leg.color,
          weight: 5,
          opacity: 0.88
        }).addTo(group);
        boundsPoints.push(...latLngs);
      }

      coords.forEach((stop, idx) => {
        const isTerminal = idx === 0 || idx === coords.length - 1;
        const marker = L.circleMarker([stop.lat, stop.lng], {
          radius: isTerminal ? 8 : 6,
          color: '#0F172A',
          weight: 2.5,
          fillColor: isTerminal ? '#FACC15' : '#FFFFFF',
          fillOpacity: 1
        }).addTo(group);

        marker.bindPopup(
          `<strong>${lang === 'bn' ? stop.nameBn : stop.nameEn}</strong><br/>` +
            `<span>${lang === 'bn' ? stop.nameEn : stop.nameBn}</span><br/>` +
            `<small>Route ${leg.label}</small>`
        );
      });
    }

    if (boundsPoints.length >= 2 && (selectedJourney || !userLocation)) {
      map.fitBounds(boundsPoints, { padding: [36, 36] });
    }
  }, [activeRoute, selectedJourney, lang, userLocation]);

  // Smoothly animate live & schedule-estimated bus markers (Uber-style glide)
  useEffect(() => {
    const liveLayer = liveLayerRef.current;
    if (!liveLayer) return;

    const seenKeys = new Set();
    const animations = [];

    for (const ride of busesToRender) {
      const key = `${ride.routeId}-${ride.direction}-${ride.rideId}`;
      seenKeys.add(key);

      const secsAgo = Math.max(0, Math.round((Date.now() - ride.updatedAt) / 1000));
      const modeLabel = ride.isScheduledEstimate
        ? `Schedule-Estimated (Every ${ROUTES.find((r) => r.id === ride.routeId)?.frequencyMins || 12} min)`
        : ride.isSimulated
          ? `Virtual Bus Preview • ${secsAgo}s ago`
          : `Live Mor Ride • ${secsAgo}s ago`;

      const popupHtml =
        `<strong>${ride.routeNumber} (${ride.direction} • ${ride.operatorType})</strong><br/>` +
        `${ride.isScheduledEstimate ? 'Status: <b>Estimated by timetable</b><br/>' : `Crowd: <b>${ride.crowd}</b> • ${ride.confirmations || 1} rider(s)<br/>`}` +
        `${ride.nearestStopNameEn ? `Near: ${ride.nearestStopNameEn}<br/>` : ''}` +
        `<small>${modeLabel}</small>`;

      const existing = liveMarkersRef.current.get(key);
      if (!existing) {
        const marker = L.marker([ride.lat, ride.lng], { icon: createBusIcon(ride) }).addTo(liveLayer);
        marker.bindPopup(popupHtml);
        liveMarkersRef.current.set(key, {
          marker,
          lat: ride.lat,
          lng: ride.lng
        });
      } else {
        existing.marker.setIcon(createBusIcon(ride));
        existing.marker.setPopupContent(popupHtml);

        const fromLat = existing.lat;
        const fromLng = existing.lng;
        if (Math.abs(fromLat - ride.lat) > 1e-6 || Math.abs(fromLng - ride.lng) > 1e-6) {
          animations.push({
            entry: existing,
            fromLat,
            fromLng,
            toLat: ride.lat,
            toLng: ride.lng
          });
        }
      }
    }

    for (const [key, entry] of liveMarkersRef.current.entries()) {
      if (!seenKeys.has(key)) {
        liveLayer.removeLayer(entry.marker);
        liveMarkersRef.current.delete(key);
      }
    }

    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (animations.length > 0) {
      const start = performance.now();
      const durationMs = 950;
      const step = (now) => {
        const rawT = Math.min(1, (now - start) / durationMs);
        const eased = 1 - (1 - rawT) ** 2;
        for (const anim of animations) {
          const curLat = anim.fromLat + (anim.toLat - anim.fromLat) * eased;
          const curLng = anim.fromLng + (anim.toLng - anim.fromLng) * eased;
          anim.entry.marker.setLatLng([curLat, curLng]);
          anim.entry.lat = curLat;
          anim.entry.lng = curLng;
        }
        if (rawT < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        }
      };
      animFrameRef.current = requestAnimationFrame(step);
    }
  }, [busesToRender]);

  // Draw user's automatic live "You are here" blue marker + accuracy circle
  useEffect(() => {
    const userLayer = userLayerRef.current;
    if (!userLayer) return;
    userLayer.clearLayers();
    if (!userLocation) return;

    if (userLocation.accuracy > 0 && userLocation.accuracy < 1500) {
      L.circle([userLocation.lat, userLocation.lng], {
        radius: userLocation.accuracy,
        color: '#2563eb',
        weight: 1,
        fillColor: '#3b82f6',
        fillOpacity: 0.14
      }).addTo(userLayer);
    }

    const userPin = L.divIcon({
      className: 'mor-user-gps-pin',
      html: `<div style="width:16px;height:16px;border-radius:999px;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,0.28);"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });

    const marker = L.marker([userLocation.lat, userLocation.lng], { icon: userPin }).addTo(userLayer);
    marker.bindPopup(
      `<strong>${lang === 'bn' ? 'আপনার বর্তমান অবস্থান' : 'Your Live Location'}</strong><br/>` +
        `${nearestMor?.stop ? `${lang === 'bn' ? 'কাছের মোড়:' : 'Nearest mor:'} ${lang === 'bn' ? nearestMor.stop.nameBn : nearestMor.stop.nameEn} (${nearestMor.distanceKm} km)` : ''}`
    );

    if (!selectedJourney && (userLocation.isManual || !centeredOnUserRef.current)) {
      centeredOnUserRef.current = true;
      mapInstanceRef.current?.setView([userLocation.lat, userLocation.lng], 13);
    }
  }, [userLocation, nearestMor, selectedJourney, lang]);

  // Draw surrounding OpenStreetMap & nearby Mor stops around live location
  useEffect(() => {
    const nearbyLayer = nearbyLayerRef.current;
    if (!nearbyLayer) return;
    nearbyLayer.clearLayers();
    if (!userLocation) return;

    // 2.2 km surrounding radar ring
    L.circle([userLocation.lat, userLocation.lng], {
      radius: 2200,
      color: '#0284c7',
      weight: 1.5,
      dashArray: '5 5',
      fillColor: '#0ea5e9',
      fillOpacity: 0.05
    }).addTo(nearbyLayer);

    for (const stop of nearbyTransit?.osmStops || []) {
      const m = L.circleMarker([stop.lat, stop.lng], {
        radius: 5,
        color: '#0369a1',
        weight: 2,
        fillColor: '#38bdf8',
        fillOpacity: 0.9
      }).addTo(nearbyLayer);
      m.bindPopup(
        `<strong>${lang === 'bn' ? stop.nameBn : stop.nameEn}</strong><br/>` +
          `<small>OpenStreetMap Stop • ${stop.distanceKm} km away</small>` +
          `${stop.routeRef ? `<br/><small>Routes: ${stop.routeRef}</small>` : ''}`
      );
    }

    for (const stop of nearbyTransit?.morStops || []) {
      const m = L.circleMarker([stop.lat, stop.lng], {
        radius: 7,
        color: '#ca8a04',
        weight: 2.5,
        fillColor: '#fde047',
        fillOpacity: 0.95
      }).addTo(nearbyLayer);
      m.bindPopup(
        `<strong>${lang === 'bn' ? stop.nameBn : stop.nameEn}</strong><br/>` +
          `<small>Mor Stop • ${stop.distanceKm} km away</small>`
      );
    }
  }, [userLocation, nearbyTransit, lang]);

  const targetStopId =
    selectedJourney?.legs?.[0]?.fromStop?.id ||
    (nearestMor?.stop && activeRoute.stopIds.includes(nearestMor.stop.id)
      ? nearestMor.stop.id
      : activeRoute.stopIds[0]);
  const targetDirection = selectedJourney?.legs?.[0]?.direction || 'UP';

  const upcomingForBoardStop = useMemo(
    () =>
      getUpcomingBusesForStop(
        activeRoute,
        targetStopId,
        targetDirection,
        activeRides,
        scheduleNowMs,
        3
      ),
    [activeRoute, targetStopId, targetDirection, activeRides, scheduleNowMs]
  );

  const stopIdsToList = selectedJourney?.legs?.length
    ? selectedJourney.legs.flatMap((leg, idx) =>
        leg.segmentIds.map((id) => ({
          id,
          routeNumber: leg.route.number,
          isTransfer:
            idx === 0 &&
            selectedJourney.transferStop?.id === id
        }))
      )
    : activeRoute.stopIds.map((id) => ({
        id,
        routeNumber: activeRoute.number,
        isTransfer: false
      }));

  return (
    <div className="stack">
      <div className="card stack">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
              Mor Map • {lang === 'bn' ? 'রুট ও মোড়ের অবস্থান' : 'Route & Boarding Map'}
            </h2>
            <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
              {lang === 'bn'
                ? 'ম্যাপ লোড না হলেও নিচের অফলাইন মোড় তালিকা কাজ করবে।'
                : 'Offline stop-by-stop timeline below always works even without map tiles.'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setOnlySelectedRoute((prev) => !prev)}
            >
              {onlySelectedRoute
                ? lang === 'bn'
                  ? `শুধু ${activeRoute.number} বাস`
                  : `${activeRoute.number} Only`
                : lang === 'bn'
                  ? 'সব রুট দেখান'
                  : 'All Routes'}
            </button>
            {userLocation && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  mapInstanceRef.current?.setView([userLocation.lat, userLocation.lng], 15);
                }}
              >
                {lang === 'bn' ? '📍 আমার অবস্থান' : '📍 Center on Me'}
              </button>
            )}
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setUseSchematicMap((prev) => !prev)}
            >
              {useSchematicMap
                ? lang === 'bn'
                  ? 'লাইভ টাইল ম্যাপ'
                  : 'Live Tile Map'
                : lang === 'bn'
                  ? 'অফলাইন স্কিম্যাটিক'
                  : 'Offline Schematic'}
            </button>
            <RouteSelect
              value={activeRoute.id}
              onChange={setSelectedRouteId}
              lang={lang}
            />
          </div>
        </div>

        <div
          ref={mapElRef}
          className="map-container"
          style={useSchematicMap ? { display: 'none' } : undefined}
        />
        {useSchematicMap && (
          <OfflineSchematicMap
            route={activeRoute}
            buses={busesToRender}
            userLocation={userLocation}
            lang={lang}
          />
        )}

        <div className="stack" style={{ gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
              {routeLiveRides.length > 0
                ? lang === 'bn'
                  ? `${activeRoute.number} রুটে ${routeLiveRides.length}টি লাইভ বাস চলছে (ক্লিক করলে ম্যাপে ফোকাস হবে):`
                  : `${routeLiveRides.length} live ${activeRoute.number} bus(es) active (click to focus on map):`
                : lang === 'bn'
                  ? `${activeRoute.number} রুটে এখনো কোনো যাত্রী GPS নেই — সময়সূচি অনুযায়ী সম্ভাব্য অবস্থান দেখানো হচ্ছে:`
                  : `No live rider GPS on ${activeRoute.number} yet — showing schedule-estimated positions:`}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {routeLiveRides.length === 0 && onSimulateRoute && (
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  onClick={() => onSimulateRoute(activeRoute.id, targetDirection)}
                >
                  {lang === 'bn'
                    ? `${activeRoute.number} লাইভ প্রিভিউ`
                    : `Preview ${activeRoute.number} Live`}
                </button>
              )}
              {onShareBus && (
                <button
                  type="button"
                  className="btn-dark"
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  onClick={() => onShareBus(activeRoute.id, targetDirection)}
                >
                  {lang === 'bn'
                    ? `আমি ${activeRoute.number} বাসে আছি (GPS দিন)`
                    : `I'm on ${activeRoute.number} (Share GPS)`}
                </button>
              )}
            </div>
          </div>

          {upcomingForBoardStop.length > 0 && (
            <div className="chip-row">
              {upcomingForBoardStop.map((bus, idx) => {
                const clockStr = new Date(bus.arrivalMs).toLocaleTimeString([], {
                  hour: 'numeric',
                  minute: '2-digit'
                });
                const isLive = bus.source === 'live';
                const nearName = lang === 'bn' ? bus.nearestStopNameBn : bus.nearestStopNameEn;
                const stopLabel = lang === 'bn' ? getStopById(targetStopId)?.nameBn : getStopById(targetStopId)?.nameEn;

                return (
                  <button
                    key={bus.id}
                    type="button"
                    className="btn-ghost"
                    style={{
                      background: isLive ? '#ecfdf5' : '#f1f5f9',
                      borderColor: isLive ? '#a7f3d0' : '#cbd5e1',
                      color: isLive ? '#065f46' : '#334155'
                    }}
                    onClick={() => {
                      if (bus.ride) {
                        mapInstanceRef.current?.setView([bus.ride.lat, bus.ride.lng], 14);
                        const key = `${bus.ride.routeId}-${bus.ride.direction}-${bus.ride.rideId}`;
                        liveMarkersRef.current.get(key)?.marker?.openPopup();
                      }
                    }}
                  >
                    <span
                      className="pulse-dot"
                      style={isLive ? undefined : { background: '#64748b', boxShadow: 'none' }}
                    />
                    <strong>
                      {idx === 0 ? (lang === 'bn' ? 'পরবর্তী:' : 'Next:') : `#${idx + 1}`}{' '}
                      {clockStr}
                    </strong>
                    <span>
                      ({lang === 'bn' ? `${bus.etaMins} মি. পরে` : `in ${bus.etaMins}m`})
                    </span>
                    {stopLabel ? ` • ${stopLabel}` : ''}
                    {nearName ? ` • ${lang === 'bn' ? 'এখন:' : 'Now:'} ${nearName}` : ''}
                    {isLive ? ' • LIVE' : lang === 'bn' ? ' (সময়সূচি)' : ' (Est.)'}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 2. Stop-by-Stop Offline Sequence directly below Map */}
      <div className="card">
        <h3 style={{ marginTop: 0, fontSize: '0.96rem' }}>
          {lang === 'bn' ? 'স্টপ ও মোড়ের ক্রম' : 'Stop-by-Stop Offline Sequence'}
        </h3>
        <div className="timeline">
          {stopIdsToList.map((entry, idx) => {
            const stop = getStopById(entry.id);
            if (!stop) return null;
            return (
              <div key={`${entry.id}-${idx}`} className="timeline-step">
                <span className="timeline-dot" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                    {lang === 'bn' ? stop.nameBn : stop.nameEn}{' '}
                    <span className="badge badge-bus" style={{ fontSize: '0.68rem', padding: '2px 7px' }}>
                      {entry.routeNumber}
                    </span>
                    {entry.isTransfer && (
                      <span className="badge badge-gap" style={{ marginLeft: 6 }}>
                        {lang === 'bn' ? 'বাস বদলান' : 'Transfer Here'}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.77rem', color: 'var(--muted)' }}>
                    {lang === 'bn' ? stop.nameEn : stop.nameBn} • {stop.area}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Kolkata & West Bengal Zone-by-Zone Bus Stand Directory */}
      <div className="card stack">
        <div>
          <h3 style={{ margin: 0, fontSize: '0.98rem' }}>
            {lang === 'bn'
              ? 'জোন অনুযায়ী কলকাতা ও পশ্চিমবঙ্গের সব বাস স্ট্যান্ড'
              : 'Explore Kolkata & West Bengal by Zone (All Bus Stands & Buses)'}
          </h3>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>
            {lang === 'bn'
              ? 'ছোট ছোট এলাকায় ভাগ করা হয়েছে — যেকোনো জোনের বাস স্ট্যান্ডে চাপ দিলে সেখানকার সব বাস দেখাবে।'
              : 'Divided into small regional pieces — pick a zone and tap any local bus stand to see all routes passing there.'}
          </div>
        </div>

        <div className="chip-row">
          {zones.map((z) => (
            <button
              key={z.name}
              type="button"
              className="btn-ghost"
              style={{
                background: selectedZone === z.name ? '#0f172a' : undefined,
                color: selectedZone === z.name ? '#facc15' : undefined,
                borderColor: selectedZone === z.name ? '#0f172a' : undefined
              }}
              onClick={() => {
                setSelectedZone(z.name);
                setZoneStopFilter('');
                setFocusedStandId(null);
              }}
            >
              {z.name} ({z.count})
            </button>
          ))}
        </div>

        <input
          className="text-input"
          style={{ padding: '8px 11px', fontSize: '0.86rem' }}
          value={zoneStopFilter}
          onChange={(e) => setZoneStopFilter(e.target.value)}
          placeholder={
            lang === 'bn'
              ? `${selectedZone} জোনের ভেতর ছোট স্টপ খুঁজুন...`
              : `Filter bus stands inside ${selectedZone}...`
          }
        />

        {(() => {
          const allInZone = getStopsInZone(selectedZone);
          const q = zoneStopFilter.trim().toLowerCase();
          const filtered = q
            ? allInZone.filter(
                (s) =>
                  s.nameEn.toLowerCase().includes(q) ||
                  s.nameBn.toLowerCase().includes(q) ||
                  (s.aliases || []).some((a) => a.toLowerCase().includes(q))
              )
            : allInZone;
          const visibleStands = filtered.slice(0, 36);
          const focusedStop = focusedStandId ? getStopById(focusedStandId) : null;
          const standRoutes = focusedStop ? getRoutesForStop(focusedStop.id) : [];

          return (
            <div className="stack" style={{ gap: 10 }}>
              <div className="chip-row">
                {visibleStands.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className="btn-ghost"
                    style={{
                      background: focusedStandId === st.id ? '#fef9c3' : undefined,
                      borderColor: focusedStandId === st.id ? '#ca8a04' : undefined
                    }}
                    onClick={() => {
                      setFocusedStandId(st.id);
                      if (Number.isFinite(st.lat) && Number.isFinite(st.lng)) {
                        mapInstanceRef.current?.setView([st.lat, st.lng], 14);
                      }
                    }}
                  >
                    {lang === 'bn' ? st.nameBn : st.nameEn}
                  </button>
                ))}
                {filtered.length > visibleStands.length && (
                  <span style={{ fontSize: '0.78rem', color: '#64748b', alignSelf: 'center' }}>
                    +{filtered.length - visibleStands.length} more (type above to narrow)
                  </span>
                )}
              </div>

              {focusedStop && (
                <div style={{ background: '#f8fafc', padding: 12, borderRadius: 12, border: '1px solid #e2ddd2' }} className="stack">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                      {lang === 'bn' ? focusedStop.nameBn : focusedStop.nameEn} —{' '}
                      {standRoutes.length} {lang === 'bn' ? 'টি বাস রুট' : 'bus route(s)'}
                    </div>
                    {onSelectOrigin && (
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ padding: '5px 11px', fontSize: '0.78rem' }}
                        onClick={() => onSelectOrigin(focusedStop.id)}
                      >
                        {lang === 'bn' ? 'এখান থেকে খুঁজুন' : 'Search From Here'}
                      </button>
                    )}
                  </div>
                  <div className="chip-row">
                    {standRoutes.slice(0, 24).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className="btn-ghost"
                        onClick={() => setSelectedRouteId(r.id)}
                      >
                        <span className="badge badge-bus" style={{ fontSize: '0.7rem', padding: '2px 7px' }}>
                          {r.number}
                        </span>
                        <span>{lang === 'bn' ? r.nameBn : r.nameEn}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
