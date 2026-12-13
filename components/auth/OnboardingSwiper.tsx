import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    Easing,
    FlatList,
    Text,
    TouchableOpacity,
    View,
    Image,
    StyleSheet,
    Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandColors } from '@/constants/theme';
import { useGender, GenderPreference } from '@/context/GenderContext';
import { useAlert } from '@/context/AlertContext';
import Icon from '@/components/common/Icon';
import { ThemeTokens } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';

// Safe import of expo-device — native module may not be available in Expo Go or Web
let Device: { isDevice: boolean; totalMemory?: number } = { isDevice: Platform.OS !== 'web' };
try {
  Device = require('expo-device');
} catch (e) {
  console.warn('expo-device native module not available, using fallback');
}

const isLowSpec = !Device.isDevice || (Device.totalMemory ? Device.totalMemory < 3 * 1024 * 1024 * 1024 : false);

const { width, height } = Dimensions.get('window');

const SLIDES = [
    {
        id: '1',
        icon: 'bag-handle-outline',
        title: 'Style, Delivered.',
        description:
            'Order multiple sizes and styles to your doorstep. No upfront payment—just a tiny delivery fee.',
    },
    {
        id: '2',
        icon: 'shirt-outline',
        title: 'Try Before You Buy',
        description:
            'Your room is the fitting room. Our rider brings your picks in 30 minutes for a relaxed home try-on.',
    },
    {
        id: '3',
        icon: 'heart-outline',
        title: 'Keep What Fits',
        description:
            "Found your perfect match? Keep it and pay securely. Smart discounts are applied instantly.",
    },
    {
        id: '4',
        icon: 'refresh-circle-outline',
        title: 'Instant Returns',
        description:
            "Not your vibe? Hand it back to the rider right away. Zero return hassle, zero extra cost.",
    },
];

// Floating background assets
const FLOATING_ASSETS_RESOURCES = [
  require("../../assets/splashScreenAssests/24.png"),
  require("../../assets/splashScreenAssests/25.png"),
  require("../../assets/splashScreenAssests/26.png"),
  require("../../assets/splashScreenAssests/27.png"),
  require("../../assets/splashScreenAssests/28.png"),
  require("../../assets/splashScreenAssests/29.png"),
  require("../../assets/splashScreenAssests/30.png"),
  require("../../assets/splashScreenAssests/31.png"),
  require("../../assets/splashScreenAssests/32.png"),
  require("../../assets/splashScreenAssests/33.png"),
  require("../../assets/splashScreenAssests/34.png"),
];

interface MovingAssetProps {
  source: any;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  baseScale: number;
  isLowSpec?: boolean;
}

function MovingAsset({ source, minX, maxX, minY, maxY, baseScale, isLowSpec }: MovingAssetProps) {
  const floatAnimX = useRef(new Animated.Value(0)).current;
  const floatAnimY = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(baseScale)).current;

  useEffect(() => {
    // Fade in
    Animated.timing(fadeAnim, {
      toValue: 0.75,
      duration: 1200,
      useNativeDriver: true,
    }).start();

    // Constant non-linear movements (only on high-spec devices)
    const move = () => {
      const targetX = minX + Math.random() * (maxX - minX);
      const targetY = minY + Math.random() * (maxY - minY);
      const targetRotate = (Math.random() - 0.5) * 60;
      const targetScale = baseScale * (0.8 + Math.random() * 0.4);
      const duration = 8000 + Math.random() * 6000;

      Animated.parallel([
        Animated.timing(floatAnimX, {
          toValue: targetX,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnimY, {
          toValue: targetY,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(rotateAnim, {
          toValue: targetRotate,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: targetScale,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start(() => move());
    };

    // Set initial position immediately without transition
    const startX = minX + Math.random() * (maxX - minX);
    const startY = minY + Math.random() * (maxY - minY);
    floatAnimX.setValue(startX);
    floatAnimY.setValue(startY);

    // Delay start of movement slightly if not low spec
    if (!isLowSpec) {
      const timer = setTimeout(move, 200);
      return () => clearTimeout(timer);
    }
  }, []);

  const interpolatedRotate = rotateAnim.interpolate({
    inputRange: [-180, 180],
    outputRange: ["-180deg", "180deg"],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.floatingAsset,
        {
          opacity: fadeAnim,
          transform: [
            { translateX: floatAnimX },
            { translateY: floatAnimY },
            { scale: scaleAnim },
            { rotate: interpolatedRotate },
          ],
        },
      ]}
    >
      <Image source={source} style={styles.floatingAssetImage} resizeMode="contain" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  floatingAsset: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 100,
    height: 100,
    alignItems: "center",
    justifyContent: "center",
    zIndex: -1,
  },
  floatingAssetImage: {
    width: "100%",
    height: "100%",
  },
});

interface OnboardingSwiperProps {
    onComplete: () => void;
}

export default function OnboardingSwiper({ onComplete }: OnboardingSwiperProps) {
    const flatListRef = useRef<FlatList>(null);
    const scrollX = useRef(new Animated.Value(0)).current;
    const [currentIndex, setCurrentIndex] = useState(0);
    const [showGenderStep, setShowGenderStep] = useState(false);
    const [selectedPref, setSelectedPref] = useState<GenderPreference | null>(null);
    const [savingPref, setSavingPref] = useState(false);
    const { top, bottom } = useSafeAreaInsets();
    const { setGenderPreference } = useGender();
    const showAlert = useAlert();
    const logoSource = require('../../assets/images/logo/logo.png');
    const { tokens, isSeasonal } = useTheme();
    const themedStyles = useThemedStyles(createThemedStyles);

    const randomAssets = useRef(
        (() => {
            const shuffled = [...FLOATING_ASSETS_RESOURCES].sort(() => 0.5 - Math.random());
            const selected = shuffled.slice(0, isLowSpec ? 2 : 4);
            return selected.map((source, index) => {
                let minX = 0;
                let maxX = 0;
                let minY = 0;
                let maxY = 0;
                const baseScale = 0.45;

                if (index === 0) {
                    minX = -30;
                    maxX = width * 0.35;
                    minY = height * 0.02;
                    maxY = height * 0.18;
                } else if (index === 1) {
                    minX = width * 0.55;
                    maxX = width - 50;
                    minY = height * 0.02;
                    maxY = height * 0.18;
                } else if (index === 2) {
                    minX = -30;
                    maxX = width * 0.35;
                    minY = height * 0.78;
                    maxY = height * 0.90;
                } else {
                    minX = width * 0.55;
                    maxX = width - 50;
                    minY = height * 0.78;
                    maxY = height * 0.90;
                }

                return {
                    source,
                    minX,
                    maxX,
                    minY,
                    maxY,
                    baseScale,
                };
            });
        })()
    ).current;

    const handleNext = () => {
        if (currentIndex < SLIDES.length - 1) {
            const nextIndex = currentIndex + 1;
            setCurrentIndex(nextIndex);
            flatListRef.current?.scrollToOffset({
                offset: nextIndex * width,
                animated: true,
            });
        } else {
            setShowGenderStep(true);
        }
    };

    const handleConfirmGender = async () => {
        if (!selectedPref || savingPref) return;
        setSavingPref(true);
        try {
            await setGenderPreference(selectedPref);
            const title =
                selectedPref === 'male'
                    ? 'Men Selected as Default'
                    : selectedPref === 'female'
                        ? 'Women Selected as Default'
                        : 'Women Set as Starting Default';
            const message =
                selectedPref === 'prefer_not_to_say'
                    ? 'Your top filter starts on Women and will automatically remember whichever section you browse last. You can change this anytime in Profile.'
                    : `Your top navigation filter is now defaulted to ${selectedPref === 'male' ? 'Men' : 'Women'}. You can change this anytime in Profile.`;
            showAlert({
                title,
                message,
                type: 'success',
                buttons: [{ text: 'Continue', onPress: onComplete }],
            });
        } finally {
            setSavingPref(false);
        }
    };

    const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
        if (viewableItems && viewableItems.length > 0 && viewableItems[0].index != null) {
            const newIndex = viewableItems[0].index;
            setCurrentIndex(newIndex);
        }
    }).current;

    const viewabilityConfig = useRef({
        viewAreaCoveragePercentThreshold: 50,
    }).current;

    if (showGenderStep) {
        const GENDER_OPTIONS: {
            key: GenderPreference;
            label: string;
            subtitle: string;
            icon: keyof typeof Ionicons.glyphMap;
        }[] = [
            {
                key: 'male',
                label: 'Male',
                subtitle: 'Default top navigation filter to Men',
                icon: 'man-outline',
            },
            {
                key: 'female',
                label: 'Female',
                subtitle: 'Default top navigation filter to Women',
                icon: 'woman-outline',
            },
            {
                key: 'prefer_not_to_say',
                label: 'Prefer not to say',
                subtitle: 'Starts with Women & remembers the last section you used',
                icon: 'sparkles-outline',
            },
        ];

        return (
            <View className="flex-1 bg-white" style={{ paddingTop: Math.max(top, 20) + 16, paddingBottom: Math.max(bottom, 20) + 16, paddingHorizontal: 24 }}>
                <StatusBar style="dark" />
                <Image source={logoSource} style={{ width: 136, height: 36, marginBottom: 28 }} resizeMode="contain" />

                <Text className="text-[28px] font-extrabold text-slate-900 tracking-tight mb-2">
                    Who are you shopping for?
                </Text>
                <Text className="text-[14px] text-slate-500 leading-5 mb-7">
                    We&apos;ll set this as your default top filter so you see the most relevant styles right away.
                </Text>

                <View style={{ gap: 12, flex: 1 }}>
                    {GENDER_OPTIONS.map((opt) => {
                        const isSelected = selectedPref === opt.key;
                        return (
                            <TouchableOpacity
                                key={opt.key}
                                activeOpacity={0.8}
                                onPress={() => setSelectedPref(opt.key)}
                                accessibilityRole="radio"
                                accessibilityState={{ selected: isSelected }}
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    padding: 16,
                                    borderRadius: 18,
                                    borderWidth: 1.5,
                                    borderColor: isSelected ? BrandColors.primaryDeep : '#E2E8F0',
                                    backgroundColor: isSelected ? '#F0F9FF' : '#F8FAFC',
                                    gap: 14,
                                }}
                            >
                                <View
                                    style={{
                                        width: 44,
                                        height: 44,
                                        borderRadius: 14,
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        backgroundColor: isSelected ? BrandColors.primaryDeep : '#FFFFFF',
                                        borderWidth: 1,
                                        borderColor: isSelected ? BrandColors.primaryDeep : '#E2E8F0',
                                    }}
                                >
                                    <Ionicons name={opt.icon} size={22} color={isSelected ? '#FFFFFF' : '#334155'} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 16, fontWeight: '700', color: '#0F172A' }}>{opt.label}</Text>
                                    <Text style={{ fontSize: 12.5, color: '#64748B', marginTop: 2 }}>{opt.subtitle}</Text>
                                </View>
                                <Ionicons
                                    name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                                    size={22}
                                    color={isSelected ? BrandColors.primaryDeep : '#94A3B8'}
                                />
                            </TouchableOpacity>
                        );
                    })}
                </View>

                <TouchableOpacity
                    onPress={handleConfirmGender}
                    disabled={!selectedPref || savingPref}
                    activeOpacity={0.85}
                    style={{
                        borderRadius: 16,
                        overflow: 'hidden',
                        opacity: !selectedPref || savingPref ? 0.5 : 1,
                    }}
                >
                    <LinearGradient
                        colors={BrandColors.buttonGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={{ paddingVertical: 16, alignItems: 'center', justifyContent: 'center' }}
                    >
                        <Text style={{ fontSize: 16, fontWeight: '700', color: '#FFFFFF' }}>
                            Continue
                        </Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>
        );
    }

    const getItemLayout = (_: any, index: number) => ({
        length: width,
        offset: width * index,
        index,
    });

    const onScrollToIndexFailed = (info: { index: number }) => {
        setTimeout(() => {
            flatListRef.current?.scrollToOffset({
                offset: info.index * width,
                animated: true,
            });
        }, 50);
    };

    const handleMomentumScrollEnd = (event: any) => {
        const contentOffsetX = event.nativeEvent.contentOffset.x;
        const index = Math.round(contentOffsetX / width);
        if (index >= 0 && index < SLIDES.length && index !== currentIndex) {
            setCurrentIndex(index);
        }
    };

    const isLastSlide = currentIndex === SLIDES.length - 1;

    const renderSlide = ({ item, index }: { item: typeof SLIDES[0]; index: number }) => {
        const inputRange = [(index - 1) * width, index * width, (index + 1) * width];

        const iconScaleInterp = scrollX.interpolate({
            inputRange,
            outputRange: [0.5, 1, 0.5],
            extrapolate: 'clamp',
        });

        const iconOpacity = scrollX.interpolate({
            inputRange,
            outputRange: [0, 1, 0],
            extrapolate: 'clamp',
        });

        const textTranslateY = scrollX.interpolate({
            inputRange,
            outputRange: [40, 0, 40],
            extrapolate: 'clamp',
        });

        const textOpacity = scrollX.interpolate({
            inputRange,
            outputRange: [0, 1, 0],
            extrapolate: 'clamp',
        });

        return (
            <View style={{ width }} className="flex-1 items-center justify-center px-8">
                <Animated.View
                    style={{ transform: [{ scale: iconScaleInterp }], opacity: iconOpacity }}
                    className="mb-10"
                >
                    <View
                        style={[
                            themedStyles.outerRing,
                        ]}
                        className="w-[200px] h-[200px] rounded-full items-center justify-center border"
                    >
                        <View
                            style={themedStyles.innerRing}
                            className="w-[148px] h-[148px] rounded-full items-center justify-center border"
                        >
                            <Ionicons name={item.icon as any} size={76} color={tokens.brand.primary} />
                        </View>
                    </View>
                </Animated.View>

                <Animated.View
                    style={[
                        { opacity: textOpacity },
                        themedStyles.stepBadge,
                    ]}
                    className="px-4 py-1.5 rounded-full mb-6"
                >
                    <Text
                        style={{ color: tokens.brand.deep }}
                        className="text-[10px] font-black tracking-[2px] uppercase"
                    >
                        STEP {index + 1} OF {SLIDES.length}
                    </Text>
                </Animated.View>

                <Animated.Text
                    style={[{ opacity: textOpacity, transform: [{ translateY: textTranslateY }] }, themedStyles.slideTitle]}
                    className="text-[34px] font-extrabold text-center mb-4 tracking-tight leading-[42px]"
                >
                    {item.title}
                </Animated.Text>

                <Animated.Text
                    style={[{ opacity: textOpacity, transform: [{ translateY: textTranslateY }] }, themedStyles.slideDescription]}
                    className="text-[16px] font-medium text-center leading-[26px] px-2"
                >
                    {item.description}
                </Animated.Text>
            </View>
        );
    };

    return (
        <View className="flex-1">
            <StatusBar style="dark" />

            {/* Sibling absolute background layout */}
            <LinearGradient
                colors={[tokens.surface, tokens.bg, tokens.brand.soft]}
                style={[StyleSheet.absoluteFillObject, { zIndex: -2 }]}
            />

            {/* Floating Assets in Background */}
            <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
                {randomAssets.map((asset, index) => (
                    <MovingAsset key={index} {...asset} isLowSpec={isLowSpec} />
                ))}
            </View>

            <View style={{ top: Math.max(top, 20) + 8 }} className="absolute left-6 z-10">
                <Image source={logoSource} style={{ width: 140, height: 38 }} resizeMode="contain" />
            </View>

            {!isLastSlide && (
                <TouchableOpacity
                    style={[themedStyles.skipBtn, { top: Math.max(top, 20) + 10 }]}
                    className="absolute right-6 z-10 px-4 py-1.5 rounded-full border shadow-sm"
                    onPress={() => setShowGenderStep(true)}
                    activeOpacity={0.7}
                >
                    <Text style={themedStyles.skipText} className="text-[12px] font-bold tracking-widest uppercase">Skip</Text>
                </TouchableOpacity>
            )}

            <View className="flex-1">
                <Animated.FlatList
                    ref={flatListRef}
                    data={SLIDES}
                    renderItem={renderSlide}
                    keyExtractor={(item) => item.id}
                    horizontal
                    pagingEnabled
                    showsHorizontalScrollIndicator={false}
                    bounces={false}
                    getItemLayout={getItemLayout}
                    onScrollToIndexFailed={onScrollToIndexFailed}
                    onMomentumScrollEnd={handleMomentumScrollEnd}
                    onScroll={Animated.event(
                        [{ nativeEvent: { contentOffset: { x: scrollX } } }],
                        { useNativeDriver: false }
                    )}
                    onViewableItemsChanged={onViewableItemsChanged}
                    viewabilityConfig={viewabilityConfig}
                    scrollEventThrottle={16}
                />
            </View>

            <View
                style={{
                    paddingBottom: Math.max(bottom, 20) + 10,
                    zIndex: 50,
                    elevation: 10,
                }}
                className="px-8 pt-4 w-full items-center bg-transparent"
            >
                <View className="flex-row items-center mb-8 gap-2.5">
                    {SLIDES.map((slide, index) => {
                        const dotWidth = scrollX.interpolate({
                            inputRange: [(index - 1) * width, index * width, (index + 1) * width],
                            outputRange: [8, 32, 8],
                            extrapolate: 'clamp',
                        });

                        const dotOpacity = scrollX.interpolate({
                            inputRange: [(index - 1) * width, index * width, (index + 1) * width],
                            outputRange: [0.35, 1, 0.35],
                            extrapolate: 'clamp',
                        });

                        const dotBg = scrollX.interpolate({
                            inputRange: [(index - 1) * width, index * width, (index + 1) * width],
                            outputRange: [tokens.borderStrong, tokens.brand.primary, tokens.borderStrong],
                            extrapolate: 'clamp',
                        });

                        return (
                            <Animated.View
                                key={slide.id}
                                style={{
                                    width: dotWidth,
                                    opacity: dotOpacity,
                                    backgroundColor: dotBg,
                                }}
                                className="h-2 rounded-full"
                            />
                        );
                    })}
                </View>

                <TouchableOpacity
                    style={themedStyles.ctaShadow}
                    onPress={handleNext}
                    activeOpacity={0.8}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                    <LinearGradient
                        colors={isSeasonal ? [tokens.cta.primary, tokens.cta.secondary] : [tokens.brand.primary, tokens.brand.dark]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        pointerEvents="none"
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '100%',
                            paddingVertical: 16,
                            gap: 8,
                        }}
                    >
                        <Text style={[themedStyles.ctaText, { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 }]}>
                            {isLastSlide ? 'Get Started' : 'Next'}
                        </Text>
                        <Icon name={isLastSlide ? 'arrow' : 'fwd'} size={20} color={tokens.cta.onPrimary} />
                    </LinearGradient>
                </TouchableOpacity>

                <View className="h-6 mt-3 w-full items-center justify-center">
                    {isLastSlide ? (
                        <TouchableOpacity onPress={() => setShowGenderStep(true)} activeOpacity={0.7} className="py-1">
                            <Text style={{ color: tokens.brand.dark }} className="text-sm font-bold tracking-tight">
                                Explore FlashFits →
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
            </View>
        </View>
    );
}

const createThemedStyles = (t: ThemeTokens) => StyleSheet.create({
    outerRing: {
        backgroundColor: t.brand.soft,
        borderColor: t.brand.softLine,
        borderWidth: 1.5,
        shadowColor: t.brand.primary,
        shadowOpacity: 0.22,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 8 },
        elevation: 6,
    },
    innerRing: {
        backgroundColor: 'rgba(0, 194, 232, 0.12)',
        borderColor: 'rgba(0, 194, 232, 0.25)',
    },
    stepBadge: {
        backgroundColor: t.brand.soft,
        borderWidth: 1,
        borderColor: t.brand.softLine,
    },
    slideTitle: {
        color: t.text.matte,
    },
    slideDescription: {
        color: t.text.secondary,
    },
    skipBtn: {
        borderColor: t.border,
        backgroundColor: t.surface,
    },
    skipText: {
        color: t.text.secondary,
    },
    ctaShadow: {
        width: '100%',
        borderRadius: 16,
        overflow: 'hidden',
        shadowColor: t.brand.primary,
        shadowOpacity: 0.35,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 5,
    },
    ctaText: {
        color: t.cta.onPrimary,
    },
});
