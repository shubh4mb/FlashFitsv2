
import { AddressProvider } from '@/context/AddressContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { CampaignProvider } from '@/context/CampaignContext';
import { CartProvider } from '@/context/CartContext';
import { CourierCartProvider } from '@/context/CourierCartContext';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import { WishlistProvider } from '@/context/WishlistContext';
import { OffersProvider } from '@/context/OffersContext';
import { AlertProvider } from '@/context/AlertContext';
import GlobalAlert from '@/components/common/GlobalAlert';
import { OtaUpdateBanner } from '@/components/common/OtaUpdateBanner';
import { AppUpdateModal } from '@/components/modals/AppUpdateModal';
import { useAppUpdate } from '@/hooks/useAppUpdate';
import { useOtaUpdates } from '@/hooks/useOtaUpdates';
import { useSeasonalAppIcon } from '@/hooks/useSeasonalAppIcon';
import { RateAppModal } from '@/components/modals/RateAppModal';
import { useRateApp } from '@/hooks/useRateApp';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import CustomSplashScreen from '@/components/common/SplashScreen';
import { useFonts as usePlayfair, PlayfairDisplay_400Regular_Italic } from '@expo-google-fonts/playfair-display';
import '../global.css';

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

// Suppress console logs in production release builds to prevent bridge serialization overhead
if (!__DEV__) {
  console.log = () => {};
  console.info = () => {};
  console.debug = () => {};
}

import {
  Manrope_300Light,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts as useManrope,
} from '@expo-google-fonts/manrope';
import {
  WorkSans_400Regular,
  WorkSans_500Medium,
  WorkSans_600SemiBold,
  WorkSans_700Bold,
  WorkSans_800ExtraBold,
  WorkSans_900Black,
  useFonts as useWorkSans,
} from '@expo-google-fonts/work-sans';

export default function RootLayout() {
  const [manropeLoaded] = useManrope({
    Manrope_300Light,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  const [workSansLoaded] = useWorkSans({
    WorkSans_400Regular,
    WorkSans_500Medium,
    WorkSans_600SemiBold,
    WorkSans_700Bold,
    WorkSans_800ExtraBold,
    WorkSans_900Black,
  });

  const [playfairLoaded] = usePlayfair({
    PlayfairDisplay_400Regular_Italic,
  });

  const fontsLoaded = Boolean(manropeLoaded && workSansLoaded && playfairLoaded);
  const [showCustomSplash, setShowCustomSplash] = React.useState(true);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <CampaignProvider>
        <ThemeProvider>
          <AlertProvider>
            <AuthProvider>
              <AddressProvider>
                <WishlistProvider>
                  <CartProvider>
                    <CourierCartProvider>
                      <OffersProvider>
                        <RootNavigator fontsLoaded={fontsLoaded} />
                        <GlobalAlert />
                        <OtaUpdateGatekeeper isSplashVisible={showCustomSplash} />
                        <SeasonalAppIconGatekeeper isSplashVisible={showCustomSplash} />
                        <AppUpdateGatekeeper />
                        <RateAppGatekeeper />
                        <StatusBar style="dark" />
                        {showCustomSplash && (
                          <CustomSplashScreen onFinish={() => setShowCustomSplash(false)} />
                        )}
                      </OffersProvider>
                    </CourierCartProvider>
                  </CartProvider>
                </WishlistProvider>
              </AddressProvider>
            </AuthProvider>
          </AlertProvider>
        </ThemeProvider>
      </CampaignProvider>
    </GestureHandlerRootView>
  );
}

function OtaUpdateGatekeeper({ isSplashVisible }: { isSplashVisible: boolean }) {
  const { isBannerVisible, isApplying, applyUpdateNow, dismissBanner } = useOtaUpdates({
    isSplashVisible,
  });

  return (
    <OtaUpdateBanner
      visible={isBannerVisible}
      isApplying={isApplying}
      onRefresh={applyUpdateNow}
      onDismiss={dismissBanner}
    />
  );
}

function SeasonalAppIconGatekeeper({ isSplashVisible }: { isSplashVisible: boolean }) {
  useSeasonalAppIcon({ isSplashVisible });
  return null;
}

function AppUpdateGatekeeper() {
  const {
    updateType,
    isModalVisible,
    versionPolicy,
    currentAppVersion,
    dismissOptionalUpdate,
  } = useAppUpdate();

  if (!versionPolicy || updateType === 'UP_TO_DATE') {
    return null;
  }

  return (
    <AppUpdateModal
      visible={isModalVisible}
      type={updateType}
      currentVersion={currentAppVersion}
      latestVersion={versionPolicy.latestVersion}
      storeUrl={versionPolicy.storeUrl}
      webUrl={versionPolicy.webUrl}
      title={
        updateType === 'MANDATORY'
          ? versionPolicy.mandatoryTitle
          : versionPolicy.optionalTitle
      }
      message={
        updateType === 'MANDATORY'
          ? versionPolicy.mandatoryMessage
          : versionPolicy.optionalMessage
      }
      releaseNotes={versionPolicy.releaseNotes}
      onDismiss={dismissOptionalUpdate}
    />
  );
}

function RateAppGatekeeper() {
  const segments = useSegments();
  const isInApp = segments[0] === '(app)';
  const { isRateModalVisible, closeRateModal, markAsRated } = useRateApp({ enabled: isInApp });

  if (!isInApp) {
    return null;
  }

  return (
    <RateAppModal
      visible={isRateModalVisible}
      onClose={closeRateModal}
      onRateSuccess={markAsRated}
    />
  );
}

function RootNavigator({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { isAuthenticated, isLoading, signOut } = useAuth();
  const { tokens } = useTheme();

  useEffect(() => {
    const handleUnauthorized = () => {
      console.log('Unauthorized event received, signing out...');
      signOut();
    };
    const subscription = DeviceEventEmitter.addListener('auth_unauthorized', handleUnauthorized);
    return () => { subscription.remove(); };
  }, [signOut]);

  useEffect(() => {
    if (fontsLoaded && !isLoading) {
      // Hide the native splash screen cleanly once both fonts and auth state are ready
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, isLoading]);

  if (isLoading) {
    return null;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: tokens.bg },
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(app)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false, animation: 'fade' }} />
    </Stack>
  );
}
