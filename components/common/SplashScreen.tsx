import { BrandColors, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import * as NativeSplashScreen from 'expo-splash-screen';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const { width } = Dimensions.get('window');
// logo.png aspect ratio: 1288 / 492 = 2.618
const LOGO_WIDTH = Math.min(width * 0.72, 270);
const LOGO_HEIGHT = Math.round(LOGO_WIDTH / 2.618);

interface SplashScreenProps {
  onFinish?: () => void;
}

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const { isLoading } = useAuth();
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const hasHiddenNativeSplash = useRef(false);

  // Overall screen fade-out on exit transition
  const screenFadeAnim = useRef(new Animated.Value(1)).current;

  // Tagline reveal animation (smooth entrance below the rock-solid logo)
  const taglineFadeAnim = useRef(new Animated.Value(0)).current;
  const taglineTranslateY = useRef(new Animated.Value(8)).current;

  const hideNativeSplashOnce = useCallback(() => {
    if (!hasHiddenNativeSplash.current) {
      hasHiddenNativeSplash.current = true;
      NativeSplashScreen.hideAsync().catch(() => {});
    }
  }, []);

  const handleLayout = useCallback(() => {
    // Hide native splash cleanly once our matching custom splash screen is measured and painted
    hideNativeSplashOnce();
  }, [hideNativeSplashOnce]);

  useEffect(() => {
    // Safety fallback: ensure native splash hides if onLayout is delayed
    const hideTimer = setTimeout(() => {
      hideNativeSplashOnce();
    }, 100);

    // Smoothly glide and fade the tagline in below the centered logo
    Animated.parallel([
      Animated.timing(taglineFadeAnim, {
        toValue: 1,
        duration: 350,
        delay: 60,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(taglineTranslateY, {
        toValue: 0,
        duration: 350,
        delay: 60,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    // Responsive hold duration: ~800ms
    const timer = setTimeout(() => {
      setMinTimeElapsed(true);
    }, 800);

    return () => {
      clearTimeout(hideTimer);
      clearTimeout(timer);
    };
  }, [hideNativeSplashOnce]);

  // Smooth exit transition once hold time has elapsed & auth state is ready
  useEffect(() => {
    if (minTimeElapsed && !isLoading && !isExiting) {
      setIsExiting(true);
      Animated.timing(screenFadeAnim, {
        toValue: 0,
        duration: 280,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(() => {
        if (onFinish) {
          onFinish();
        }
      });
    }
  }, [minTimeElapsed, isLoading, isExiting, onFinish]);

  return (
    <Animated.View
      pointerEvents={isExiting ? 'none' : 'auto'}
      style={[
        styles.fullScreen,
        { opacity: screenFadeAnim },
      ]}
      onLayout={handleLayout}
    >
      {/* 
        The logo container is placed at the exact vertical and horizontal center of the screen,
        matching the native OS splash screen's logo position pixel-for-pixel with 100% opacity.
      */}
      <View style={styles.logoContainer}>
        <Image
          source={require('@/assets/images/logo/logo.png')}
          style={styles.logo}
          resizeMode="contain"
          fadeDuration={0}
          onLoad={hideNativeSplashOnce}
        />
      </View>

      {/* 
        Tagline is positioned absolutely relative to the center,
        ensuring it never pushes or shifts the logo off-center.
      */}
      <Animated.View
        style={[
          styles.taglineWrapper,
          {
            opacity: taglineFadeAnim,
            transform: [{ translateY: taglineTranslateY }],
          },
        ]}
      >
        <Text style={styles.taglineText}>JUST MINUTES, JUST FASHION</Text>
        <Text style={styles.subTaglineText}>TRY & BUY</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fullScreen: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: BrandColors.primary, // Exact solid color matching native splash (#00C2E8)
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  logoContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  logo: {
    width: LOGO_WIDTH,
    height: LOGO_HEIGHT,
  },
  taglineWrapper: {
    position: 'absolute',
    top: '50%',
    marginTop: (LOGO_HEIGHT / 2) + 20,
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 24,
  },
  taglineText: {
    fontSize: 15,
    fontFamily: Typography.fontFamily.bold,
    color: BrandColors.matteBlack,
    letterSpacing: 2.2,
    textAlign: 'center',
  },
  subTaglineText: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.bold,
    color: BrandColors.matteBlack,
    letterSpacing: 3.5,
    marginTop: 6,
    opacity: 0.75,
    textAlign: 'center',
  },
});
