import { fetchMerchants } from '@/api/merchants';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useAddress, distanceInMeters, DEFAULT_FALLBACK_COORDS } from '@/context/AddressContext';
import { useGender } from '@/context/GenderContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Skeleton from '../common/Skeleton';
import CompactStoreCard from '@/components/common/CompactStoreCard';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GRID_HORIZONTAL_PADDING = 20;
const GRID_GAP = 10;
const GRID_CARD_WIDTH = Math.floor((SCREEN_WIDTH - GRID_HORIZONTAL_PADDING * 2 - GRID_GAP * 2) / 3) - 1;

const MerchantLogosSkeleton = () => {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Skeleton width={100} height={20} />
        <Skeleton width={60} height={16} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {[1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={styles.compactCard}>
            <Skeleton width="100%" height={60} borderRadius={0} />
            <View style={styles.compactInfo}>
              <View style={{ position: 'absolute', top: -18, left: 8 }}>
                <Skeleton width={36} height={36} borderRadius={8} />
              </View>
              <View style={{ marginTop: 20 }}>
                <Skeleton width={80} height={12} style={{ marginBottom: 6 }} />
                <Skeleton width={50} height={10} />
              </View>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

interface Merchant {
  _id: string;
  shopName: string;
  logo: {
    url: string;
  };
  backgroundImage?: {
    url: string;
  };
  genderCategory: string[];
  shipsWithinHours: number;
  isOnline: boolean;
  isNearby: boolean;
  isWarehouse?: boolean;
  rating?: number;
  address?: {
    location?: {
      coordinates: number[]; // [lng, lat]
    };
    city?: string;
    area?: string;
  };
}

export default function MerchantLogosSection({
  refreshKey = 0,
  initialMerchants
}: {
  refreshKey?: number;
  initialMerchants?: Merchant[];
}) {
  const router = useRouter();
  const { selectedGender } = useGender();
  const { userLocation, selectedAddress } = useAddress();
  const styles = useThemedStyles(createStyles);

  const hasLocation = Boolean(selectedAddress || userLocation);

  const [merchants, setMerchants] = useState<Merchant[]>(initialMerchants || []);
  const [loading, setLoading] = useState(!initialMerchants);

  useEffect(() => {
    if (initialMerchants !== undefined) {
      setMerchants(initialMerchants);
      setLoading(false);
    } else {
      loadMerchants();
    }
  }, [refreshKey, initialMerchants]);

  const loadMerchants = async () => {
    try {
      setLoading(true);
      const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude ?? DEFAULT_FALLBACK_COORDS.latitude;
      const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude ?? DEFAULT_FALLBACK_COORDS.longitude;
      const response = await fetchMerchants(lat, lng, selectedGender, true); // strict=true
      const merchantsList = response?.merchants || response?.data?.merchants || [];
      setMerchants(merchantsList);
    } catch (error) {
      console.error('Failed to load merchants:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredMerchants = useMemo(() => {
    return merchants;
  }, [merchants]);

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

  if (loading) {
    return <MerchantLogosSkeleton />;
  }

  if (filteredMerchants.length === 0) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{hasLocation ? 'Stores near you' : 'Stores Available'}</Text>
        <TouchableOpacity onPress={() => router.push('/stores')}>
          <Text style={styles.viewAll}>View All</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.gridContent}>
        {filteredMerchants.slice(0, 6).map((merchant) => {
          const distanceStr = getDistanceStr(merchant);

          return (
            <View key={merchant._id}>
              <CompactStoreCard
                merchant={merchant}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  const isWh = merchant.isWarehouse || merchant.shopName?.toLowerCase().includes('warehouse') || merchant.shopName?.toLowerCase().includes('mart');
                  router.push({
                    pathname: '/merchant/[id]',
                    params: {
                      id: merchant._id,
                      fromExplore: 'false',
                      shopName: merchant.shopName,
                      isWarehouse: isWh ? 'true' : 'false',
                    }
                  } as any);
                }}
                subInfoText={distanceStr}
                subInfoIcon="location-outline"
                containerStyle={{ width: GRID_CARD_WIDTH, marginRight: 0 }}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  title: {
    fontSize: 15,
    fontFamily: Typography.fontFamily.extraBold,
    letterSpacing: -0.2,
    color: t.text.primary,
  },
  viewAll: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.semiBold,
    letterSpacing: 0.1,
    color: t.cta.primary,
  },
  scrollContent: {
    paddingLeft: 20,
    paddingRight: 4,
    paddingBottom: 8,
  },
  gridContent: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: GRID_HORIZONTAL_PADDING,
    gap: GRID_GAP,
    paddingBottom: 8,
  },
  compactCard: {
    width: 140,
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    marginRight: 12,
    overflow: 'hidden',
    shadowColor: t.text.matte,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: 4,
  },
  compactInfo: {
    padding: 8,
    paddingTop: 22,
    position: 'relative',
  },
});
