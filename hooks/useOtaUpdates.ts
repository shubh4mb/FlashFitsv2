import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import * as Updates from 'expo-updates';

const FOREGROUND_CHECK_COOLDOWN_MS = 5 * 60 * 1000;
const AUTO_RELOAD_IDLE_MS = 30 * 60 * 1000; // Auto-apply downloaded OTA update after 30+ mins in background

interface UseOtaUpdatesOptions {
  isSplashVisible: boolean;
}

export function useOtaUpdates({ isSplashVisible }: UseOtaUpdatesOptions) {
  const [isBannerVisible, setIsBannerVisible] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const backgroundedAtRef = useRef<number | null>(null);
  const lastCheckRef = useRef<number>(Date.now());
  const isUpdatePendingRef = useRef(false);

  const { isUpdatePending } = Updates.useUpdates();
  isUpdatePendingRef.current = isUpdatePending;

  const applyUpdateNow = useCallback(async () => {
    if (__DEV__ || !Updates.isEnabled || isApplying) return;
    try {
      setIsApplying(true);
      await Updates.reloadAsync();
    } catch {
      setIsApplying(false);
    }
  }, [isApplying]);

  const dismissBanner = useCallback(() => {
    setIsBannerVisible(false);
  }, []);

  // Show the refresh banner once the custom splash screen has finished
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    if (isUpdatePending && !isSplashVisible) {
      setIsBannerVisible(true);
    }
  }, [isUpdatePending, isSplashVisible]);

  // Check for new OTA updates when app returns to foreground (throttled)
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;

    const subscription = AppState.addEventListener('change', async (nextState) => {
      const wasBackground = appStateRef.current.match(/inactive|background/);
      appStateRef.current = nextState;

      if (nextState === 'background') {
        backgroundedAtRef.current = Date.now();
        return;
      }

      if (!wasBackground || nextState !== 'active') return;

      const idleDurationMs = backgroundedAtRef.current ? Date.now() - backgroundedAtRef.current : 0;
      backgroundedAtRef.current = null;

      // If an OTA update was already downloaded and the user was away >= 30 mins, apply it silently
      if (isUpdatePendingRef.current && idleDurationMs >= AUTO_RELOAD_IDLE_MS) {
        try {
          await Updates.reloadAsync();
          return;
        } catch {
          // Fall back to banner if reload fails
        }
      }

      if (Date.now() - lastCheckRef.current < FOREGROUND_CHECK_COOLDOWN_MS) return;

      lastCheckRef.current = Date.now();
      try {
        const result = await Updates.checkForUpdateAsync();
        if (result.isAvailable) {
          const fetched = await Updates.fetchUpdateAsync();
          if (fetched.isNew) {
            setIsBannerVisible(true);
          }
        }
      } catch {
        // Silent failure offline or if server is unreachable
      }
    });

    return () => subscription.remove();
  }, []);

  return {
    isBannerVisible,
    isApplying,
    applyUpdateNow,
    dismissBanner,
  };
}
