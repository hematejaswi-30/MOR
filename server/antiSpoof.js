export const VALID_CROWD_LEVELS = ['seats', 'standing', 'packed'];

// Bounding box covering Greater Kolkata Metropolitan Area
const KOLKATA_BOUNDS = {
  minLat: 22.35,
  maxLat: 22.85,
  minLng: 88.15,
  maxLng: 88.65
};

/**
 * Haversine distance in kilometers between two coordinates.
 */
export function distanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isWithinKolkataBounds(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= KOLKATA_BOUNDS.minLat &&
    lat <= KOLKATA_BOUNDS.maxLat &&
    lng >= KOLKATA_BOUNDS.minLng &&
    lng <= KOLKATA_BOUNDS.maxLng
  );
}

/**
 * Validate an incoming Mor Ride ping against Kolkata bounds and impossible GPS jumps.
 */
export function validateRidePing({ previousPing, lat, lng, timestampMs }) {
  if (!isWithinKolkataBounds(lat, lng)) {
    return {
      ok: false,
      reason: 'Coordinates outside Greater Kolkata service area.'
    };
  }

  if (previousPing) {
    const elapsedHours = Math.max((timestampMs - previousPing.timestampMs) / 3600000, 1 / 3600);
    const distKm = distanceKm(previousPing.lat, previousPing.lng, lat, lng);
    const speedKmh = distKm / elapsedHours;

    // Reject obvious teleport/mock-GPS spikes (> 110 km/h on city roads)
    if (distKm > 0.5 && speedKmh > 110) {
      return {
        ok: false,
        reason: `Unrealistic speed jump detected (${Math.round(speedKmh)} km/h). Ping rejected.`
      };
    }
  }

  return { ok: true };
}
