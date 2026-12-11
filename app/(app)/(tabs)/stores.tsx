import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Switch,
  Animated,
} from 'react-native';
import CompactStoreCard from '@/components/common/CompactStoreCard';
import Icon from '@/components/common/Icon';
import Loader from '@/components/common/Loader';
import { SnowflakeIcon } from '@/components/seasonal/SeasonalArt';
import { useRouter } from 'expo-router';
import { useGender } from '@/context/GenderContext';
import { fetchMerchants } from '@/api/merchants';
import { useAddress, distanceInMeters, DEFAULT_FALLBACK_COORDS } from '@/context/AddressContext';
import MainHeader from '@/components/layout/MainHeader';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import * as Haptics from 'expo-haptics';
import { ThemedView } from '@/components/common/themed-view';
import Skeleton from '@/components/common/Skeleton';
import PremiumRefreshWrapper from '@/components/common/PremiumRefreshWrapper';
import BrandFooter from '@/components/common/BrandFooter';

const { width } = Dimensions.get('window');
const COLUMN_WIDTH = (width - 100) / 4; // 4 columns with 20px horizontal padding and 20px gap

interface Merchant {
  _id: string;
  shopName: string;
  logo: {
    url: string;
  };
  genderCategory: string[];
  shipsWithinHours: number;
  isOnline: boolean;
  isNearby: boolean;
  isWarehouse?: boolean;
  address?: {
    location?: {
      coordinates: number[]; // [lng, lat]
    };
  };
  backgroundImage?: {
    url: string;
  };
  rating?: number;
  stats?: {
    totalProducts?: number;
  };
}

const MerchantSkeleton = () => {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.merchantCard, styles.skeletonCard]}>
      <Skeleton width="100%" height={60} borderRadius={0} />
      <View style={{ padding: 8, paddingTop: 22, position: 'relative' }}>
        <View style={styles.skeletonLogoWrap}>
          <Skeleton width="100%" height="100%" borderRadius={6} />
        </View>
        <Skeleton width="70%" height={12} style={{ marginBottom: 6 }} />
        <Skeleton width="50%" height={10} />
      </View>
    </View>
  );
};

export default function StoresScreen() {
  const router = useRouter();
  const { selectedGender } = useGender();
  const { userLocation, selectedAddress, openAddressModal } = useAddress();
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);

  const hasLocation = Boolean(selectedAddress || userLocation);
  
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [instantTry, setInstantTry] = useState(hasLocation);
  const scrollY = React.useRef(new Animated.Value(0)).current;

  // Keep instantTry synced with location state
  useEffect(() => {
    if (!hasLocation) {
      setInstantTry(false);
    }
  }, [hasLocation]);

  const handleToggleInstantTry = (value: boolean) => {
    if (value && !hasLocation) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      openAddressModal();
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setInstantTry(value);
  };

  useEffect(() => {
    loadMerchants();
  }, [selectedGender, userLocation, selectedAddress]);

  const loadMerchants = async () => {
    try {
      setLoading(true);
      const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude ?? DEFAULT_FALLBACK_COORDS.latitude;
      const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude ?? DEFAULT_FALLBACK_COORDS.longitude;
      
      const response = await fetchMerchants(lat, lng, selectedGender, false);
      const merchantsList = response?.merchants || response?.data?.merchants || [];
      setMerchants(merchantsList);
    } catch (error) {
      console.error('Failed to load merchants:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadMerchants();
  };

  const filteredMerchants = useMemo(() => {
    const targetUpper = selectedGender.toUpperCase();
    return merchants.filter(m => {
      const matchesGender = m.genderCategory && m.genderCategory.some(g => {
        const gUpper = String(g).toUpperCase();
        if (gUpper === targetUpper || gUpper === 'UNISEX' || gUpper === 'ALL') return true;
        if (targetUpper === 'KIDS') return ['KIDS', 'BOYS', 'GIRLS'].includes(gUpper);
        return false;
      });

      if (hasLocation && instantTry) {
        return matchesGender && m.isOnline && m.isNearby;
      }
      return matchesGender;
    });
  }, [merchants, selectedGender, instantTry, hasLocation]);

  const userLat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude;
  const userLng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude;

  const getDistanceStr = (merchant: Merchant) => {
    if (!hasLocation) return null; // Never display distance if user location is not set
    const mCoords = merchant.address?.location?.coordinates;
    if (!mCoords || !userLat || !userLng) return null;
    const dist = distanceInMeters(userLat, userLng, mCoords[1], mCoords[0]);
    if (dist > 10000) return null; // Only show if under 10 km
    if (dist < 1000) {
      return `${Math.round(dist)}m`;
    }
    return `${(dist / 1000).toFixed(1)} km`;
  };

  const topStores = useMemo(() => {
    const nearby = merchants.filter(m => {
      const matchesGender = m.genderCategory && (
        m.genderCategory.includes(selectedGender) || 
        m.genderCategory.includes('Unisex') ||
        m.genderCategory.some(g => g.toUpperCase() === selectedGender.toUpperCase())
      );
      return matchesGender && (hasLocation ? m.isNearby : true);
    });
    return nearby.sort((a, b) => {
      const ratingA = a.rating && a.rating > 0 ? a.rating : 4.5;
      const ratingB = b.rating && b.rating > 0 ? b.rating : 4.5;
      return ratingB - ratingA;
    });
  }, [merchants, selectedGender, hasLocation]);

  // Only show full-page loader on initial mount if we have absolutely nothing
  const isInitialLoading = loading && merchants.length === 0 && !refreshing;

  if (isInitialLoading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <Loader size={60} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <MainHeader onHeaderLayout={setHeaderHeight} hideCategories={true} />

      <PremiumRefreshWrapper
        scrollY={scrollY}
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        <Animated.ScrollView 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          scrollEventThrottle={16}
      >
        {headerHeight > 0 && <View style={{ height: headerHeight }} />}

        {/* Top Stores Section */}
        {topStores.length > 0 && (
          <View style={styles.topStoresSection}>
            <View style={styles.sectionTitleRow}>
              {isSeasonal ? <SnowflakeIcon size={16} color={tokens.accent.primary} /> : null}
              <Text style={styles.sectionTitle}>{hasLocation ? 'Top Stores Near You' : 'Stores Available'}</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.topStoresList}
            >
              {topStores.map((store) => {
  const distanceStr = getDistanceStr(store);
  return (
    <CompactStoreCard
      key={store._id}
      merchant={store}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        const isWh = store.isWarehouse || store.shopName?.toLowerCase().includes('warehouse') || store.shopName?.toLowerCase().includes('mart');
        router.push({
          pathname: '/merchant/[id]',
          params: {
            id: store._id,
            shopName: store.shopName,
            isWarehouse: isWh ? 'true' : 'false',
          }
        } as any);
      }}
      subInfoText={distanceStr}
      subInfoIcon="pin"
      containerStyle={{ width: (width - 50) / 2.3, marginRight: 0 }}
    />
  );
              })}
            </ScrollView>
          </View>
        )}
        
        {/* Instant Try Toggle Section */}
        <View style={styles.filterSection}>
          <TouchableOpacity 
            style={styles.instantTryContainer}
            activeOpacity={hasLocation ? 1 : 0.75}
            onPress={() => {
              if (!hasLocation) {
                handleToggleInstantTry(true);
              }
            }}
          >
            <View style={styles.instantTryLabelContainer}>
              <View style={[styles.flashIconContainer, { backgroundColor: tokens.brand.soft }]}>
                <Icon name="flash" variant="filled" size={16} color={tokens.cta.primary} />
              </View>
              <View>
                <Text style={styles.instantTryTitle}>Instant Try</Text>
                <Text style={styles.instantTrySubtitle}>
                  {hasLocation ? "Try & Buy available" : "Set location to enable 30-min Try at Home"}
                </Text>
              </View>
            </View>
            <Switch
              value={hasLocation && instantTry}
              onValueChange={handleToggleInstantTry}
              trackColor={{ false: tokens.border, true: tokens.cta.primary }}
              thumbColor={tokens.surface}
              ios_backgroundColor={tokens.border}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.content}>
          <Text style={styles.title}>{!hasLocation ? 'Stores Available' : (instantTry ? 'Instant Try Stores' : 'All Stores')}</Text>
          
          <View style={styles.grid}>
            {loading && !refreshing ? (
              // Show skeletons during gender change or refresh
              Array(12).fill(0).map((_, i) => <MerchantSkeleton key={i} />)
            ) : (
              filteredMerchants.map((merchant) => {
                const distanceStr = getDistanceStr(merchant);
                return (
                  <CompactStoreCard
                    key={merchant._id}
                    merchant={merchant}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      const isWh = merchant.isWarehouse || merchant.shopName?.toLowerCase().includes('warehouse') || merchant.shopName?.toLowerCase().includes('mart');
                      router.push({
                        pathname: '/merchant/[id]',
                        params: {
                          id: merchant._id,
                          shopName: merchant.shopName,
                          isWarehouse: isWh ? 'true' : 'false',
                        }
                      } as any);
                    }}
                    subInfoText={distanceStr}
                    subInfoIcon="pin"
                    containerStyle={styles.merchantCard}
                  />
                );
              })
            )}
          </View>
        </View>

        {/* Brand Footer */}
        <BrandFooter />

        {/* Bottom Tab Bar Spacer */}
        <View style={{ height: 110 }} />
      </Animated.ScrollView>
    </PremiumRefreshWrapper>
    </ThemedView>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: t.bg,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: t.bg,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  content: {
    paddingHorizontal: 20,
    marginTop: 10,
  },
  title: {
    fontSize: 22,
    fontFamily: Typography.fontFamily.bold,
    color: t.text.primary,
    marginBottom: 20,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  merchantCard: {
    width: '48%',
    marginRight: 0,
    marginBottom: 12,
  },
  skeletonCard: {
    backgroundColor: t.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.border,
    overflow: 'hidden',
    shadowColor: t.text.matte,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 2,
    paddingBottom: 12,
  },
  skeletonLogoWrap: {
    position: 'absolute',
    top: -16,
    left: 8,
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: t.surface,
    padding: 2,
    borderWidth: 1,
    borderColor: t.border,
  },
  filterSection: {
    paddingHorizontal: 20,
    marginTop: 20,
    marginBottom: 10,
  },
  instantTryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: t.surface,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: t.border,
  },
  instantTryLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flashIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  instantTryTitle: {
    fontSize: 15,
    fontFamily: Typography.fontFamily.bold,
    color: t.text.primary,
  },
  instantTrySubtitle: {
    fontSize: 11,
    color: t.text.muted,
    fontFamily: Typography.fontFamily.medium,
    marginTop: 1,
  },
  topStoresSection: {
    marginTop: 20,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: Typography.fontFamily.bold,
    color: t.text.primary,
  },
  topStoresList: {
    paddingHorizontal: 20,
    gap: 16,
  },
});
