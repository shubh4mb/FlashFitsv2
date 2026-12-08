// Haversine Distance Calculator
export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // earth radius (km)
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Check if location is within range (meters)
export function isWithinRange(lat1: number, lon1: number, lat2: number, lon2: number, rangeMeters: number) {
  const distanceKm = calculateDistanceKm(lat1, lon1, lat2, lon2);
  return (distanceKm * 1000) <= rangeMeters;
}

export interface ExtractedAddressFields {
  city: string;
  state: string;
  pincode: string;
  street: string;
}

/**
 * Normalizes address fields from either Expo Location.reverseGeocodeAsync
 * (city, subregion, district, region, postalCode, street) or
 * OpenStreetMap Nominatim (city/town/village, state, postcode/postal_code, road/suburb).
 */
export function extractAddressFields(raw: any): ExtractedAddressFields {
  if (!raw || typeof raw !== 'object') {
    return { city: '', state: '', pincode: '', street: '' };
  }

  const city =
    raw.city ||
    raw.town ||
    raw.village ||
    raw.municipality ||
    raw.subregion ||
    raw.district ||
    raw.county ||
    raw.suburb ||
    '';

  const state = raw.state || raw.region || '';

  const rawPincode = raw.postcode || raw.postal_code || raw.postalCode || '';
  const pincode = String(rawPincode).trim();

  const street =
    raw.street ||
    raw.road ||
    raw.neighbourhood ||
    raw.quarter ||
    raw.suburb ||
    '';

  return {
    city: String(city).trim(),
    state: String(state).trim(),
    pincode,
    street: String(street).trim(),
  };
}
