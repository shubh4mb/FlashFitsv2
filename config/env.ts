import Constants from 'expo-constants';

const FALLBACK_BACKEND_URL = 'https://api.theflashfits.com';

/**
 * Single source of truth for the backend origin (without trailing slash).
 * Prefers EXPO_PUBLIC_BACKEND_URL (.env.development.local / .env.production / EAS profile env),
 * then falls back to app.json extra.BACKEND_URL and the production origin.
 */
export function getBackendBaseUrl(): string {
  const raw =
    process.env.EXPO_PUBLIC_BACKEND_URL ||
    Constants.expoConfig?.extra?.BACKEND_URL ||
    FALLBACK_BACKEND_URL;
  return raw.trim().replace(/\/+$/, '');
}
