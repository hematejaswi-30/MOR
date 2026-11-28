import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { ROUTES } from '@shared/kolkataTransitData.js';
import { getStopById } from '@shared/router.js';

export function MorMapTab({
  lang,
  selectedRouteId,
  setSelectedRouteId,
  selectedJourney,
  activeRides
}) {
  const mapElRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);

  const activeRoute =
    selectedJourney?.legs?.[0]?.route ||
    ROUTES.find((r) => r.id === selectedRouteId) ||
    ROUTES[0];

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapInstanceRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [22.5726, 88.3639],
      zoom: 12
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Redraw route polyline, stop markers, and live Mor Ride buses
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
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
        .filter(Boolean);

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

    // Draw live Mor Ride buses
    for (const ride of activeRides) {
      const liveIcon = L.divIcon({
        className: 'mor-live-bus-pin',
        html: `<div style="background:#059669;color:#fff;border:2px solid #facc15;border-radius:999px;padding:3px 8px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.28);">${ride.routeNumber}</div>`,
        iconSize: [54, 24],
        iconAnchor: [27, 12]
      });

      const busMarker = L.marker([ride.lat, ride.lng], { icon: liveIcon }).addTo(group);
      busMarker.bindPopup(
        `<strong>${ride.routeNumber} (${ride.operatorType})</strong><br/>` +
          `Crowd: <b>${ride.crowd}</b><br/>` +
          `${ride.nearestStopNameEn ? `Near: ${ride.nearestStopNameEn}<br/>` : ''}` +
          `<small>${ride.isSimulated ? 'Simulated Demo Replay' : 'Live Mor Ride Ping'}</small>`
      );
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(boundsPoints, { padding: [36, 36] });
    }
  }, [activeRoute, selectedJourney, activeRides, lang]);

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

          <div style={{ minWidth: 240 }}>
            <select
              className="select-input"
              value={activeRoute.id}
              onChange={(e) => setSelectedRouteId(e.target.value)}
            >
              {ROUTES.map((route) => (
                <option key={route.id} value={route.id}>
                  {route.number} — {lang === 'bn' ? route.nameBn : route.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div ref={mapElRef} className="map-container" />
      </div>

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
                  <div style={{ fontSize: '0.77rem', color: '#64748b' }}>
                    {lang === 'bn' ? stop.nameEn : stop.nameBn} • {stop.area}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
