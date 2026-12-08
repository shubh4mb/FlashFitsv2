import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import * as Updates from 'expo-updates';

const FOREGROUND_CHECK_COOLDOWN_MS = 5 * 60 * 1000;

interface UseOtaUpdatesOptions {
  isSplashVisible: boolean;
}

export function useOtaUpdates({ isSplashVisible }: UseOtaUpdatesOptions) {
  const [isBannerVisible, setIsBannerVisible] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const lastCheckRef = useRef<number>(Date.now());

  const { isUpdatePending } = Updates.useUpdates();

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

      if (!wasBackground || nextState !== 'active') return;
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
