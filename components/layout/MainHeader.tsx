import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { memo, startTransition, useEffect, useMemo, useRef, useState } from "react";
import { Image } from "expo-image";
import {
    Animated,
    AppState,
    Dimensions,
    PanResponder,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import AnimatedReanimated, {
    useSharedValue,
    useAnimatedStyle,
    useFrameCallback,
    withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "@/components/common/Icon";
import { GarlandLights, GiftIcon } from "@/components/seasonal/SeasonalArt";
import { ThemeTokens } from "@/constants/themes";
import { useTheme, useThemedStyles } from "@/context/ThemeContext";

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CATEGORY_GAP = 16;
// Calculate item width to show exactly 4.3 items (4 full + peek of 5th)
const CATEGORY_ITEM_WIDTH = (SCREEN_WIDTH - 32 - (CATEGORY_GAP * 4)) / 4.3;
const LOGO_SIZE = CATEGORY_ITEM_WIDTH * 0.95; // Slightly smaller than container

const KEYWORDS = ['Sneakers', 'Jeans', 'Summer Wear', 'Accessories', 'T-Shirts', 'Jackets'];

/**
 * Isolated rotating search keyword component so 3s timer ticks do NOT re-render
 * MainHeader or its UI-thread category marquee track.
 */
const RotatingSearchTicker = memo(({
    isSeasonal,
    staticStyle,
    animatedStyle,
    containerStyle,
}: {
    isSeasonal: boolean;
    staticStyle: any;
    animatedStyle: any;
    containerStyle: any;
}) => {
    const [keywordIndex, setKeywordIndex] = useState(0);
    const fadeAnim = useRef(new Animated.Value(1)).current;
    const slideAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const interval = setInterval(() => {
            Animated.parallel([
                Animated.timing(fadeAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
                Animated.timing(slideAnim, { toValue: -12, duration: 250, useNativeDriver: true }),
            ]).start(() => {
                setKeywordIndex((prev) => (prev + 1) % KEYWORDS.length);
                slideAnim.setValue(12);
                Animated.parallel([
                    Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
                    Animated.spring(slideAnim, { toValue: 0, tension: 80, friction: 12, useNativeDriver: true }),
                ]).start();
            });
        }, 3000);
        return () => clearInterval(interval);
    }, [fadeAnim, slideAnim]);

    return (
        <View style={containerStyle}>
            <Text style={staticStyle}>{isSeasonal ? 'Gift ' : 'Try '}</Text>
            <Animated.Text style={[animatedStyle, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
                &ldquo;{KEYWORDS[keywordIndex]}&rdquo;
            </Animated.Text>
            <Text style={staticStyle}>{isSeasonal ? ' tried at home!' : ' at your Home! '}</Text>
        </View>
    );
});
RotatingSearchTicker.displayName = 'RotatingSearchTicker';

import { useCart } from "@/context/CartContext";
import { useCourierCart } from "@/context/CourierCartContext";
import { useWishlist } from "@/context/WishlistContext";
import { fetchCategories } from "../../api/categories";
import { Typography } from "../../constants/theme";
import { optimizeCloudinaryUrl } from "../../utils/cloudinary";
import { useAddress } from "../../context/AddressContext";
import { Gender, useGender } from "../../context/GenderContext";
import Skeleton from "../common/Skeleton";

interface MainHeaderProps {
    cartCount?: number;
    wishlistCount?: number;
    hideCategories?: boolean;
    scrollY?: Animated.Value;
    onHeaderLayout?: (height: number) => void;
    refreshKey?: number;
    disableSticky?: boolean;
}

const SCROLL_DISTANCE = 75;

const capitalize = (str?: string) => {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
};

export default function MainHeader({
    hideCategories = false,
    scrollY,
    onHeaderLayout,
    refreshKey,
    disableSticky = false,
}: MainHeaderProps) {
    const { cart } = useCart();
    const { courierCart } = useCourierCart();
    const { wishlistIds } = useWishlist();

    const instantCartCount = cart?.merchantCarts?.length || 0;
    const courierCartCount = courierCart?.items?.length || 0;
    const totalCartCount = instantCartCount + courierCartCount;
    const totalWishlistCount = wishlistIds?.length || 0;

    const router = useRouter();
    const {
        locationAddress,
        deliveryAvailable,
        locationLoading,
        locationPermission,
        selectedAddress,
        tbAvailable,
        isLocationOff,
        openAddressModal,
        isManualLocation,
        userLocation,
    } = useAddress();

    const insets = useSafeAreaInsets();

    const { selectedGender, setSelectedGender } = useGender();
    const { tokens, isSeasonal } = useTheme();
    const styles = useThemedStyles(createStyles);
    const genders: Gender[] = ['Men', 'Women', 'Kids'];
    const [genderTrackWidth, setGenderTrackWidth] = useState(0);
    const genderPillWidth = genderTrackWidth > 8 ? (genderTrackWidth - 8) / 3 : 0;
    const genderGliderX = useSharedValue(0);
    const categoryStripProgress = useSharedValue(selectedGender === 'Kids' ? 0 : 1);

    useEffect(() => {
        if (genderPillWidth <= 0) return;
        const idx = Math.max(0, genders.indexOf(selectedGender));
        genderGliderX.value = withTiming(idx * (genderPillWidth + 4), { duration: 220 });
    }, [selectedGender, genderPillWidth]);

    useEffect(() => {
        categoryStripProgress.value = withTiming(selectedGender === 'Kids' ? 0 : 1, { duration: 220 });
    }, [selectedGender]);

    const animatedGenderGliderStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: genderGliderX.value }],
    }));

    const animatedCategoryStripStyle = useAnimatedStyle(() => ({
        maxHeight: categoryStripProgress.value * 96,
        opacity: categoryStripProgress.value,
        marginTop: categoryStripProgress.value * 10,
        marginHorizontal: -16,
        overflow: 'hidden' as const,
    }));

    const headerLocationDisplay = useMemo(() => {
        // Priority 1: Saved address selected
        if (selectedAddress) {
            const statusTitle = tbAvailable 
                ? '30-Min Try at Home' 
                : (deliveryAvailable === false ? 'Try & Buy Unavailable' : 'FlashFits Delivery');
            const typeStr = capitalize(selectedAddress.addressType || 'Address');
            const lineStr = selectedAddress.addressLine1 || selectedAddress.area || 'Selected Address';
            return {
                title: statusTitle,
                subtitle: `${typeStr} - ${lineStr}`,
                showDot: true,
                dotColor: deliveryAvailable !== false ? tokens.status.okBright : tokens.status.warn,
            };
        }

        // Priority 2: Manual custom location pinned on map
        if (isManualLocation && locationAddress) {
            const statusTitle = tbAvailable 
                ? '30-Min Try at Home' 
                : (deliveryAvailable === false ? 'Try & Buy Unavailable' : 'FlashFits Delivery');
            return {
                title: statusTitle,
                subtitle: locationAddress,
                showDot: true,
                dotColor: deliveryAvailable !== false ? tokens.status.okBright : tokens.status.warn,
            };
        }

        // Priority 3: GPS device location resolved with geocoded text
        if (userLocation && locationAddress) {
            const statusTitle = tbAvailable 
                ? '30-Min Try at Home' 
                : (deliveryAvailable === false ? 'Try & Buy Unavailable' : 'FlashFits Delivery');
            return {
                title: statusTitle,
                subtitle: locationAddress,
                showDot: true,
                dotColor: deliveryAvailable !== false ? tokens.status.okBright : tokens.status.warn,
            };
        }

        // Priority 4: Initial boot locating (only if NO address or location known yet)
        if (locationLoading) {
            return {
                title: 'FlashFits Delivery',
                subtitle: 'Detecting location...',
                showDot: false,
                dotColor: tokens.text.faint,
            };
        }

        // Priority 5: Device Location is OFF
        if (isLocationOff) {
            return {
                title: 'FlashFits Delivery',
                subtitle: 'Tap to set delivery location',
                showDot: true,
                dotColor: tokens.status.warn,
            };
        }

        // Priority 6: Permission not granted
        if (locationPermission !== 'granted') {
            return {
                title: 'FlashFits Delivery',
                subtitle: 'Tap to set delivery location',
                showDot: true,
                dotColor: tokens.status.warn,
            };
        }

        // Priority 7: Clean default fallback
        return {
            title: 'FlashFits Delivery',
            subtitle: 'Tap to set delivery location',
            showDot: false,
            dotColor: tokens.status.okBright,
        };
    }, [selectedAddress, isManualLocation, userLocation, locationAddress, locationLoading, isLocationOff, locationPermission, tbAvailable, deliveryAvailable, tokens.status.okBright, tokens.status.warn, tokens.text.faint]);

    const [categories, setCategories] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

    const PIXELS_PER_SEC = 25; // Gentle, premium glide speed

    const translateX = useSharedValue(0);
    const isInteracting = useSharedValue(false);
    const dragStartX = useRef(0);
    const resumeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const categoryFadeAnim = useRef(new Animated.Value(1)).current;
    const isInitialGenderMount = useRef(true);

    const visibleCategories = useMemo(() => {
        const genderKey = selectedGender.toUpperCase();
        const filtered = categories.filter((cat) => {
            const genders: string[] = cat.allowedGenders || cat.allowedGender || [];
            if (!Array.isArray(genders) || genders.length === 0) return true;
            return genders.some((g: string) => String(g).toUpperCase() === genderKey);
        });
        return filtered.length > 0 ? filtered : categories;
    }, [categories, selectedGender]);

    const singleSetWidth = useMemo(() => {
        return visibleCategories.length * (CATEGORY_ITEM_WIDTH + CATEGORY_GAP);
    }, [visibleCategories]);

    const displayCategories = useMemo(() => {
        if (visibleCategories.length === 0) return [];
        // Ensure track width is wide enough for seamless infinite scroll (at least 5 sets)
        const setsNeeded = Math.max(5, Math.ceil((SCREEN_WIDTH * 3) / Math.max(singleSetWidth, 1)) + 1);
        const list: any[] = [];
        for (let i = 0; i < setsNeeded; i++) {
            for (let j = 0; j < visibleCategories.length; j++) {
                list.push({ ...visibleCategories[j], _repeatIndex: i });
            }
        }
        return list;
    }, [visibleCategories, singleSetWidth]);

    // Buttery-smooth hardware-accelerated UI worklet (runs directly on native UI thread / GPU at 60/120 FPS)
    const frameCallback = useFrameCallback((frameInfo) => {
        'worklet';
        if (isInteracting.value || singleSetWidth <= 0) return;

        const dt = (frameInfo.timeSincePreviousFrame ?? 16.67) / 1000;
        const delta = Math.min(dt, 0.05); // Cap at 50ms to prevent jumps if thread paused

        // Moving left-to-right: translateX increases towards 0 (items glide rightwards ➡️)
        let nextX = translateX.value + PIXELS_PER_SEC * delta;

        // Seamless wrap-around when reaching 0 (resets back by singleSetWidth to maintain infinite glide)
        if (nextX >= 0) {
            nextX = nextX - singleSetWidth;
        }

        translateX.value = nextX;
    });

    const animatedTrackStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: translateX.value }],
    }));

    // Reset initial position whenever singleSetWidth changes
    useEffect(() => {
        if (singleSetWidth > 0 && !loading) {
            translateX.value = -singleSetWidth;
            frameCallback.setActive(true);
        }
    }, [singleSetWidth, loading]);

    const panResponder = useMemo(
        () =>
            PanResponder.create({
                onStartShouldSetPanResponder: () => false,
                onStartShouldSetPanResponderCapture: () => false,
                onMoveShouldSetPanResponder: (_, gestureState) => {
                    return Math.abs(gestureState.dx) > 8 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
                },
                onMoveShouldSetPanResponderCapture: (_, gestureState) => {
                    return Math.abs(gestureState.dx) > 8 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
                },
                onPanResponderGrant: () => {
                    isInteracting.value = true;
                    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
                    dragStartX.current = translateX.value;
                },
                onPanResponderMove: (_, gestureState) => {
                    if (singleSetWidth <= 0) return;
                    let newX = dragStartX.current + gestureState.dx;
                    while (newX > 0) newX -= singleSetWidth;
                    while (newX < -singleSetWidth) newX += singleSetWidth;
                    translateX.value = newX;
                },
                onPanResponderRelease: () => {
                    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
                    resumeTimeoutRef.current = setTimeout(() => {
                        isInteracting.value = false;
                    }, 1200);
                },
                onPanResponderTerminate: () => {
                    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
                    resumeTimeoutRef.current = setTimeout(() => {
                        isInteracting.value = false;
                    }, 1200);
                },
            }),
        [singleSetWidth]
    );

    const handleCategoryPress = (cat: any) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push({
            pathname: '/(app)/(tabs)/categories' as any,
            params: {
                categoryId: cat._id,
            }
        });
    };

    useEffect(() => {
        const loadCategories = async () => {
            try {
                setLoading(true);
                const response = await fetchCategories();
                // Defensive unwrapping: support response.categories, response.data.categories, or array directly
                const allCategories = response?.categories || response?.data?.categories || (Array.isArray(response) ? response : []);
                // Filter only level 0 (top-level) and active categories
                const topLevel = allCategories.filter((cat: any) => cat.level === 0 && cat.isActive);
                setCategories(topLevel);
                if (topLevel.length > 0) {
                    setSelectedCategoryId(topLevel[0]._id);
                }
            } catch (error) {
                console.error("Failed to load categories:", error);
            } finally {
                setLoading(false);
                categoryFadeAnim.setValue(1);
            }
        };

        loadCategories();
    }, [refreshKey]);

    // Pause glide when app goes to background, resume when active
    useEffect(() => {
        const subscription = AppState.addEventListener('change', (nextAppState) => {
            if (nextAppState === 'active') {
                if (!loading && visibleCategories.length > 0 && singleSetWidth > 0) {
                    frameCallback.setActive(true);
                }
            } else {
                frameCallback.setActive(false);
            }
        });

        return () => {
            subscription.remove();
        };
    }, [loading, visibleCategories, singleSetWidth]);

    // Reset category on gender switch
    useEffect(() => {
        if (isInitialGenderMount.current) {
            isInitialGenderMount.current = false;
            return;
        }

        if (singleSetWidth > 0) {
            translateX.value = -singleSetWidth;
        }
    }, [selectedGender, singleSetWidth]);

    // Gradient transition
    const gradientAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(gradientAnim, {
            toValue: 0,
            duration: 400,
            useNativeDriver: false,
        }).start();
    }, [selectedGender]);

    const TOP_OFFSET = 54;

    const headerTranslate = scrollY ? scrollY.interpolate({
        inputRange: [0, 10000],
        outputRange: [0, -10000],
        extrapolateLeft: 'clamp',
        extrapolateRight: 'extend',
    }) : 0;

    const topRowOpacity = (scrollY && !disableSticky) ? scrollY.interpolate({
        inputRange: [0, TOP_OFFSET * 0.7],
        outputRange: [1, 0],
        extrapolate: 'clamp',
    }) : 1;

    const stickyCounterY = (scrollY && !disableSticky) ? scrollY.interpolate({
        inputRange: [0, TOP_OFFSET, TOP_OFFSET + 1],
        outputRange: [0, 0, 1],
        extrapolateLeft: 'clamp',
        extrapolateRight: 'extend'
    }) : 0;

    const stickyBgOpacity = (scrollY && !disableSticky) ? scrollY.interpolate({
        inputRange: [TOP_OFFSET, TOP_OFFSET + 20],
        outputRange: [0, 1],
        extrapolate: 'clamp'
    }) : 0;



    return (
        <Animated.View
            style={[
                styles.stickyWrapper,
                {
                    transform: [{ translateY: headerTranslate }],
                    zIndex: disableSticky ? 5 : 100,
                }
            ]}
            onLayout={(e) => onHeaderLayout?.(e.nativeEvent.layout.height)}
        >
            <LinearGradient
                colors={[tokens.header.top, tokens.header.mid, tokens.header.mid]}
                locations={[0, 0.7, 1]} // Reaches header mid by approx 70% height
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={[
                    styles.container,
                    {
                        paddingTop: insets.top + 10,
                        paddingBottom: hideCategories || selectedGender === 'Kids' ? 16 : 6,
                    },
                ]}
            >
                {/* ── Top Row: Location & Icons ── */}
                <Animated.View style={[styles.topRow, isSeasonal && styles.topRowSeasonal, { opacity: topRowOpacity, elevation: 12, zIndex: 20 }]}>
                    <TouchableOpacity
                        style={styles.locationContainer}
                        activeOpacity={0.6}
                        onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            openAddressModal();
                        }}
                        hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                    >
                        <View style={styles.locationPin} pointerEvents="none">
                            <Icon name="pin" variant="filled" size={18} color={tokens.header.ink} />
                        </View>
                        <View style={styles.addressInfo} pointerEvents="none">
                            {/* Top row: Status */}
                            <View style={styles.statusRow} pointerEvents="none">
                                {headerLocationDisplay.showDot && (
                                    <View style={[styles.statusDot, { backgroundColor: headerLocationDisplay.dotColor }]} pointerEvents="none" />
                                )}
                                <Text style={[styles.addressText, { color: tokens.header.ink }]} numberOfLines={1} pointerEvents="none">
                                    {headerLocationDisplay.title}
                                </Text>
                            </View>

                            {/* Bottom row: Address */}
                            <Text style={[styles.subText, { color: tokens.header.ink }]} numberOfLines={1} pointerEvents="none">
                                {headerLocationDisplay.subtitle}
                            </Text>
                        </View>
                        <Icon name="down" size={16} color={tokens.header.ink} style={{ marginLeft: 6 }} />
                    </TouchableOpacity>

                    <View style={styles.actionIcons}>

                        {/* Wishlist Button */}
                        <TouchableOpacity
                            style={styles.iconButton}
                            activeOpacity={0.7}
                            onPress={() => {
                                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                router.push("/wishlist" as any);
                            }}
                            hitSlop={{ top: 18, bottom: 18, left: 10, right: 10 }}
                        >
                            <View style={styles.iconWrapper} pointerEvents="none">
                                <Icon name="heart" variant="outline" size={20} color={tokens.header.ink} />
                                {totalWishlistCount > 0 && (
                                    <View style={[styles.badgeContainer, styles.topRightBadge]} pointerEvents="none">
                                        <Text style={[styles.badgeText, { color: tokens.header.ink }]}>
                                            {totalWishlistCount > 99 ? '99+' : totalWishlistCount}
                                        </Text>
                                    </View>
                                )}
                            </View>
                        </TouchableOpacity>

                        {/* Cart Button */}
                        <TouchableOpacity
                            style={styles.iconButton}
                            activeOpacity={0.7}
                            onPress={() => {
                                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                router.push("/cart" as any);
                            }}
                            hitSlop={{ top: 18, bottom: 18, left: 10, right: 10 }}
                        >
                            <View style={styles.iconWrapper} pointerEvents="none">
                                <Icon name="bag" variant="outline" size={20} color={tokens.header.ink} />

                                {/* Instant Cart Badge (Top Right) */}
                                {instantCartCount > 0 && (
                                    <View style={[styles.badgeContainer, styles.topRightBadge, { right: -8, paddingLeft: 2 }]} pointerEvents="none">
                                        <Text style={[styles.badgeText, { color: tokens.header.ink }]}>
                                            {instantCartCount > 99 ? '99+' : instantCartCount}
                                        </Text>
                                        <Icon name="flash" variant="filled" size={8} color={tokens.header.ink} style={{ marginLeft: 0.5 }} />
                                    </View>
                                )}

                                {/* Courier Cart Badge (Top Right if instant is 0, Bottom Right if both exist) */}
                                {courierCartCount > 0 && (
                                    <View
                                        style={[
                                            styles.badgeContainer,
                                            instantCartCount > 0 ? styles.bottomRightBadge : styles.topRightBadge,
                                        ]}
                                        pointerEvents="none"
                                    >
                                        <Text style={[styles.badgeText, { color: tokens.header.ink }]}>
                                            {courierCartCount > 99 ? '99+' : courierCartCount}
                                        </Text>
                                    </View>
                                )}
                            </View>
                        </TouchableOpacity>

                        {/* Menu / Profile Button */}
                        <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => {
                                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                router.push("/(app)/profile" as any);
                            }}
                            hitSlop={{ top: 18, bottom: 18, left: 10, right: 14 }}
                        >
                            <View style={styles.iconWrapper} pointerEvents="none">
                                <Icon name="menu" size={22} color={tokens.header.ink} />
                            </View>
                        </TouchableOpacity>
                    </View>
                </Animated.View>

                {isSeasonal ? (
                    <View style={styles.garlandWrap}>
                        <GarlandLights count={9} height={26} />
                    </View>
                ) : null}

                {/* ── Sticky Section Header ── */}
                <Animated.View
                    style={{ transform: [{ translateY: stickyCounterY }], zIndex: 10, elevation: 10 }}
                    pointerEvents="box-none"
                >
                    {/* Opaque Background for Sticky Section */}
                    <Animated.View
                        style={{
                            position: 'absolute',
                            top: -insets.top - 10,
                            bottom: -15,
                            left: -16,
                            right: -16,
                            opacity: stickyBgOpacity,
                            ...Platform.select({
                                ios: { shadowColor: tokens.text.matte, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8 },
                                android: { elevation: 8 }
                            }),
                        }}
                        pointerEvents="none"
                    >
                        <LinearGradient
                            colors={[tokens.header.top, tokens.header.mid, tokens.header.mid]}
                            locations={[0, 0.7, 1]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 0, y: 1 }}
                            style={StyleSheet.absoluteFillObject}
                        />
                    </Animated.View>

                    {/* ── Search Bar ── */}
                    <TouchableOpacity
                        style={styles.searchBar}
                        activeOpacity={0.85}
                        onPress={() => router.push("/search" as any)}
                    >
                        <Icon name="search" size={16} color={tokens.text.faint} style={{ marginRight: 8 }} />
                        <RotatingSearchTicker
                            isSeasonal={isSeasonal}
                            staticStyle={styles.staticSearchText}
                            animatedStyle={styles.animatedSearchText}
                            containerStyle={styles.searchTextContainer}
                        />
                        {isSeasonal ? <GiftIcon size={18} /> : null}
                    </TouchableOpacity>

                    {/* ── Compact & Professional Gender Switcher ── */}
                    <View style={styles.genderContainer}>
                        {/* Primary Segments: MEN | WOMEN | KIDS with gliding indicator */}
                        <View
                            style={styles.mainGenderTrack}
                            onLayout={(e) => setGenderTrackWidth(e.nativeEvent.layout.width)}
                        >
                            {genderPillWidth > 0 && (
                                <AnimatedReanimated.View
                                    pointerEvents="none"
                                    style={[
                                        styles.genderGlider,
                                        { width: genderPillWidth },
                                        animatedGenderGliderStyle,
                                    ]}
                                />
                            )}
                            {genders.map((g, idx) => {
                                const isActive = selectedGender === g;
                                return (
                                    <TouchableOpacity
                                        key={g}
                                        onPress={() => {
                                            Haptics.selectionAsync();
                                            if (genderPillWidth > 0) {
                                                genderGliderX.value = withTiming(idx * (genderPillWidth + 4), { duration: 180 });
                                            }
                                            categoryStripProgress.value = withTiming(g === 'Kids' ? 0 : 1, { duration: 200 });
                                            startTransition(() => {
                                                setSelectedGender(g);
                                            });
                                        }}
                                        style={styles.genderButton}
                                        activeOpacity={0.75}
                                    >
                                        <Text
                                            style={[
                                                styles.genderText,
                                                isActive ? styles.genderTextActive : styles.genderTextInactive,
                                            ]}
                                        >
                                            {g.toUpperCase()}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                </Animated.View>

                {/* ── Category List with Smooth Manual Scroll & Idle Auto-Glide ── */}
                {!hideCategories && (
                    <AnimatedReanimated.View
                        pointerEvents={selectedGender === 'Kids' ? 'none' : 'auto'}
                        style={animatedCategoryStripStyle}
                    >
                        {loading ? (
                            <View style={styles.skeletonRow}>
                                {[1, 2, 3, 4, 5].map((i) => (
                                    <View key={i} style={styles.categoryItem}>
                                        <Skeleton width={LOGO_SIZE} height={LOGO_SIZE} borderRadius={16} style={{ marginBottom: 4 }} />
                                        <Skeleton width={CATEGORY_ITEM_WIDTH * 0.7} height={10} />
                                    </View>
                                ))}
                            </View>
                        ) : (
                            <View
                                style={styles.categoriesWrapper}
                                {...panResponder.panHandlers}
                            >
                                <AnimatedReanimated.View
                                    style={[
                                        styles.categoriesTrack,
                                        animatedTrackStyle,
                                    ]}
                                >
                                    {displayCategories.map((cat, idx) => {
                                        const isActive = selectedCategoryId === cat._id;
                                        const genderKey = selectedGender.toUpperCase() as 'MEN' | 'WOMEN' | 'KIDS';
                                        const logoUrl = (cat.logos?.[genderKey]?.url && typeof cat.logos[genderKey].url === 'string' && cat.logos[genderKey].url.trim() !== '')
                                            ? cat.logos[genderKey].url
                                            : (cat.logo?.url || cat.image?.url || null);

                                        return (
                                            <TouchableOpacity
                                                key={`${cat._id}-${cat._repeatIndex || 0}-${idx}`}
                                                style={styles.categoryItem}
                                                activeOpacity={0.9}
                                                onPress={() => handleCategoryPress(cat)}
                                            >
                                                <View style={[styles.logoWrapper, isActive && styles.logoWrapperActive]}>
                                                    {logoUrl ? (
                                                        <Image
                                                            source={{ uri: optimizeCloudinaryUrl(logoUrl, 'THUMB') }}
                                                            style={styles.categoryLogo}
                                                            contentFit="contain"
                                                            cachePolicy="memory-disk"
                                                            priority="high"
                                                            transition={0}
                                                        />
                                                    ) : (
                                                        <View style={styles.placeholderLogo}>
                                                            <Text style={styles.placeholderText}>{cat.name ? cat.name[0] : '?'}</Text>
                                                        </View>
                                                    )}
                                                </View>
                                                <Text style={[styles.categoryName, { color: tokens.header.ink }]} numberOfLines={1}>
                                                    {cat.name}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </AnimatedReanimated.View>
                            </View>
                        )}
                    </AnimatedReanimated.View>
                )}
            </LinearGradient>
        </Animated.View>
    );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
    stickyWrapper: {
        position: 'absolute',
        top: -4,
        left: 0,
        right: 0,

    },
    container: {
        paddingHorizontal: 16,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
    },
    topRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 18,
    },
    topRowSeasonal: {
        marginBottom: 4,
    },
    garlandWrap: {
        marginHorizontal: -16,
        marginBottom: 4,
    },
    locationContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 12,
    },
    locationPin: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    addressInfo: {
        marginRight: 4,
        flexShrink: 1,
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    addressText: {
        fontSize: 14,
        fontFamily: Typography.fontFamily.bold,
        letterSpacing: 0.1,
    },
    statusDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        marginRight: 6,
    },
    subText: {
        fontSize: 10.5,
        fontFamily: Typography.fontFamily.medium,
        opacity: 0.72,
        marginTop: 1,
        letterSpacing: 0.1,
    },
    actionIcons: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    iconButton: {
        padding: 2,
    },
    iconWrapper: {
        position: 'relative',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 2,
    },
    badgeContainer: {
        position: 'absolute',
        flexDirection: 'row',
        alignItems: 'center',
    },
    badgeText: {
        fontSize: 10,
        fontFamily: Typography.fontFamily.extraBold,
        letterSpacing: -0.3,
        lineHeight: 11,
    },
    topRightBadge: {
        top: -3,
        right: -6,
    },
    bottomRightBadge: {
        bottom: -3,
        right: -6,
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: t.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: t.border,
        paddingHorizontal: 12,
        height: 40,
        ...Platform.select({
            ios: {
                shadowColor: t.text.matte,
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.04,
                shadowRadius: 6,
            },
            android: {
                elevation: 2,
            },
        }),
    },
    searchTextContainer: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        overflow: 'hidden',
    },
    staticSearchText: {
        fontSize: 13,
        color: t.text.faint,
        fontFamily: Typography.fontFamily.regular,
    },
    animatedSearchText: {
        fontSize: 13,
        color: t.text.primary,
        fontFamily: Typography.fontFamily.bold,
        letterSpacing: 0.1,
    },
    campaignSearchBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    campaignSearchBadgeText: {
        fontSize: 8,
        fontFamily: Typography.fontFamily.extraBold,
        letterSpacing: 0.3,
    },
    genderContainer: {
        backgroundColor: t.surface,
        borderRadius: 12,
        padding: 3,
        marginTop: 8,
        borderWidth: 1,
        borderColor: t.border,
        ...Platform.select({
            ios: {
                shadowColor: t.text.matte,
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 3,
            },
            android: {
                elevation: 1.5,
            },
        }),
    },
    mainGenderTrack: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        position: 'relative',
    },
    genderGlider: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        borderRadius: 8,
        backgroundColor: t.cta.primary,
        ...Platform.select({
            ios: {
                shadowColor: t.text.matte,
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.15,
                shadowRadius: 2,
            },
            android: {
                elevation: 1,
            },
        }),
    },
    genderButton: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 6,
        borderRadius: 8,
        zIndex: 1,
    },
    genderButtonActive: {
        backgroundColor: t.cta.primary,
        ...Platform.select({
            ios: {
                shadowColor: t.text.matte,
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.15,
                shadowRadius: 2,
            },
            android: {
                elevation: 1,
            },
        }),
    },
    genderText: {
        fontSize: 11.5,
        letterSpacing: 0.8,
    },
    genderTextActive: {
        color: t.cta.onPrimary,
        fontFamily: Typography.fontFamily.extraBold,
    },
    genderTextInactive: {
        color: t.text.muted,
        fontFamily: Typography.fontFamily.semiBold,
    },
    subGenderTrack: {
        paddingTop: 4,
        paddingBottom: 2,
    },
    subGenderDivider: {
        height: 1,
        backgroundColor: t.surfaceAlt,
        marginBottom: 4,
        marginHorizontal: 2,
    },
    subGenderPillRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 2,
    },
    subGenderPill: {
        flex: 1,
        paddingVertical: 4.5,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: t.bg,
        borderWidth: 1,
        borderColor: t.border,
    },
    subGenderPillActive: {
        backgroundColor: t.cta.primary,
        borderColor: t.cta.primary,
    },
    subGenderText: {
        fontSize: 10,
        fontFamily: Typography.fontFamily.bold,
        color: t.text.muted,
        letterSpacing: 0.5,
        textAlign: 'center',
    },
    subGenderTextActive: {
        color: t.cta.onPrimary,
    },
    categoriesWrapper: {
        marginHorizontal: -16,
        overflow: 'hidden',
    },
    categoriesTrack: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 16,
        gap: CATEGORY_GAP,
    },
    skeletonRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        gap: CATEGORY_GAP,
        marginHorizontal: -16,
    },
    categoryItem: {
        alignItems: 'center',
        gap: 2,
        width: CATEGORY_ITEM_WIDTH,
    },
    logoWrapper: {
        width: LOGO_SIZE,
        height: LOGO_SIZE,
        borderRadius: 16,
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    logoWrapperActive: {
        // No border or background for active state
    },
    categoryLogo: {
        width: '100%',
        height: '100%',
        zIndex: 2,
        opacity: 1,
    },
    placeholderLogo: {
        width: '150%',
        height: '150%',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'transparent',
        borderRadius: 16,
    },
    placeholderText: {
        fontSize: 24,
        fontFamily: Typography.fontFamily.bold,
        color: t.header.ink,
        opacity: 0.9,
    },
    categoryName: {
        fontSize: 9,
        fontFamily: Typography.fontFamily.serifSemiBold,
        textAlign: 'center',
        opacity: 1,
        marginBottom: 8,
    },
    categoryNameActive: {
        fontFamily: Typography.fontFamily.serifBold,
        opacity: 1,
    },
});
