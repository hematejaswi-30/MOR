import React, { useMemo } from 'react';
import { getStopById } from '@shared/router.js';

export function OfflineSchematicMap({ route, buses = [], userLocation, lang }) {
  const layout = useMemo(() => {
    const stops = (route?.stopIds || [])
      .map((id) => getStopById(id))
      .filter((s) => s && Number.isFinite(s.lat) && Number.isFinite(s.lng));

    if (stops.length === 0) return null;

    const lats = stops.map((s) => s.lat);
    const lngs = stops.map((s) => s.lng);
    if (userLocation && Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lng)) {
      lats.push(userLocation.lat);
      lngs.push(userLocation.lng);
    }

    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const spanLat = Math.max(0.008, maxLat - minLat);
    const spanLng = Math.max(0.008, maxLng - minLng);

    const W = 760;
    const H = 360;
    const PAD = 48;

    const project = (lat, lng) => ({
      x: PAD + ((lng - minLng) / spanLng) * (W - PAD * 2),
      y: H - PAD - ((lat - minLat) / spanLat) * (H - PAD * 2)
    });

    const stopPts = stops.map((s, idx) => ({
      stop: s,
      idx,
      ...project(s.lat, s.lng)
    }));

    const busPts = buses
      .filter((b) => Number.isFinite(b.lat) && Number.isFinite(b.lng))
      .map((b) => ({
        bus: b,
        ...project(b.lat, b.lng)
      }));

    const userPt =
      userLocation && Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lng)
        ? project(userLocation.lat, userLocation.lng)
        : null;

    return { W, H, stopPts, busPts, userPt };
  }, [route, buses, userLocation]);

  if (!layout) return null;

  const polylinePoints = layout.stopPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div
      className="map-container"
      style={{
        background: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 12
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span className="badge" style={{ background: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa' }}>
          {lang === 'bn' ? 'অফলাইন রুট স্কিম্যাটিক ম্যাপ (০ kbps)' : 'Offline Route Schematic Map (0 kbps)'}
        </span>
        <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
          {route?.number} • {layout.stopPts.length} {lang === 'bn' ? 'টি জিওকোডেড স্টপ' : 'geocoded stops'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${layout.W} ${layout.H}`}
        style={{ width: '100%', height: '100%', maxHeight: 335 }}
        role="img"
        aria-label="Offline route corridor map"
      >
        <polyline
          fill="none"
          stroke="#c2410c"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />

        {layout.stopPts.map(({ stop, idx, x, y }) => {
          const isTerminal = idx === 0 || idx === layout.stopPts.length - 1;
          const showLabel =
            isTerminal ||
            layout.stopPts.length <= 10 ||
            idx % Math.ceil(layout.stopPts.length / 7) === 0;
          return (
            <g key={stop.id}>
              <circle
                cx={x}
                cy={y}
                r={isTerminal ? 6.5 : 4.2}
                fill={isTerminal ? '#c2410c' : '#ffffff'}
                stroke="#0f172a"
                strokeWidth="2"
              />
              {showLabel && (
                <text
                  x={x}
                  y={y - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isTerminal ? '700' : '600'}
                  fill="#0f172a"
                >
                  {(lang === 'bn' ? stop.nameBn : stop.nameEn).slice(0, 18)}
                </text>
              )}
            </g>
          );
        })}

        {layout.userPt && (
          <g>
            <circle cx={layout.userPt.x} cy={layout.userPt.y} r="7" fill="#2563eb" stroke="#ffffff" strokeWidth="2.5" />
            <text x={layout.userPt.x} y={layout.userPt.y + 18} textAnchor="middle" fontSize="11" fontWeight="700" fill="#1d4ed8">
              {lang === 'bn' ? 'আপনি' : 'You'}
            </text>
          </g>
        )}

        {layout.busPts.map(({ bus, x, y }) => (
          <g key={`${bus.rideId}-${bus.direction}`}>
            <rect
              x={x - 24}
              y={y - 12}
              width="48"
              height="22"
              rx="11"
              fill={bus.isScheduledEstimate ? '#334155' : '#047857'}
              stroke="#fde047"
              strokeWidth="2"
            />
            <text x={x} y={y + 3} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#ffffff">
              {bus.routeNumber}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
