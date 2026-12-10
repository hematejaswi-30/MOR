export const VALID_CROWD_LEVELS = ['seats', 'standing', 'packed'];

// Bounding box covering all of West Bengal (Kolkata, North/South 24 Pgs, Howrah, Hooghly, Siliguri, Durgapur, etc.)
const WEST_BENGAL_BOUNDS = {
  minLat: 21.40,
  maxLat: 27.35,
  minLng: 85.80,
  maxLng: 89.90
};

export function isWithinWestBengalBounds(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= WEST_BENGAL_BOUNDS.minLat &&
    lat <= WEST_BENGAL_BOUNDS.maxLat &&
    lng >= WEST_BENGAL_BOUNDS.minLng &&
    lng <= WEST_BENGAL_BOUNDS.maxLng
  );
}

export const isWithinKolkataBounds = isWithinWestBengalBounds;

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

export function smoothCoordinate(previousPing, lat, lng, alpha = 0.65) {
  if (!previousPing || !Number.isFinite(previousPing.lat) || !Number.isFinite(previousPing.lng)) {
    return { lat, lng };
  }
  const jumpKm = distanceKm(previousPing.lat, previousPing.lng, lat, lng);
  // Only smooth small GPS jitter (< 350m); larger genuine travel moves directly
  if (jumpKm >= 0.35) {
    return { lat, lng };
  }
  return {
    lat: previousPing.lat + (lat - previousPing.lat) * alpha,
    lng: previousPing.lng + (lng - previousPing.lng) * alpha
  };
}

export function validateRidePing({ previousPing, lat, lng, timestampMs, accuracy = null }) {
  if (!isWithinWestBengalBounds(lat, lng)) {
    return {
      ok: false,
      reason: 'Coordinates outside West Bengal service area.'
    };
  }

  if (Number.isFinite(accuracy) && accuracy > 500) {
    return {
      ok: false,
      reason: `GPS accuracy too coarse (±${Math.round(accuracy)}m). Use mobile GPS outdoors or manual stop selection.`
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
