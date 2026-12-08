import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';

// Dec 11, 2026 00:00:00 IST (UTC+05:30) through Jan 1, 2027 23:59:59 IST
const XMAS_CAMPAIGN_START_MS = Date.parse('2026-12-10T18:30:00.000Z');
const XMAS_CAMPAIGN_END_MS = Date.parse('2027-01-01T18:30:00.000Z');
const XMAS_ICON_NAME = 'Xmas';

type AlternateAppIconsModule = typeof import('expo-alternate-app-icons');

function loadAlternateAppIconsModule(): AlternateAppIconsModule | null {
  try {
    // Loaded lazily so binaries built without the native module never crash on startup
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-alternate-app-icons') as AlternateAppIconsModule;
  } catch {
    return null;
  }
}

function getDesiredIconName(): string | null {
  const now = Date.now();
  return now >= XMAS_CAMPAIGN_START_MS && now < XMAS_CAMPAIGN_END_MS ? XMAS_ICON_NAME : null;
}

/**
 * Automatically switches the app icon to the bundled Xmas alternate icon
 * starting Dec 11, 2026 00:00 IST without requiring a store update.
 *
 * - iOS: switches while active after the splash screen hides.
 * - Android: switches when moving to the background so the activity-alias
 *   swap never interrupts an active user session.
 */
export function useSeasonalAppIcon({ isSplashVisible }: { isSplashVisible: boolean }) {
  const isApplyingRef = useRef(false);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    const alternateIcons = loadAlternateAppIconsModule();
    if (!alternateIcons || !alternateIcons.supportsAlternateIcons) {
      return;
    }

    const syncIcon = async () => {
      if (isApplyingRef.current) return;
      const desiredIcon = getDesiredIconName();

      try {
        const currentIcon = alternateIcons.getAppIconName();
        if (currentIcon === desiredIcon) {
          return;
        }

        isApplyingRef.current = true;
        await alternateIcons.setAlternateAppIcon(desiredIcon);
      } catch (err) {
        console.warn('[useSeasonalAppIcon] Failed to switch app icon:', err);
      } finally {
        isApplyingRef.current = false;
      }
    };

    if (Platform.OS === 'ios' && !isSplashVisible && AppState.currentState === 'active') {
      syncIcon();
    }

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (Platform.OS === 'ios' && nextState === 'active' && !isSplashVisible) {
        syncIcon();
      } else if (Platform.OS === 'android' && nextState === 'background') {
        syncIcon();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [isSplashVisible]);
}
