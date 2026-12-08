import { fetchMerchants } from '@/api/merchants';
import { fetchWarehouseMerchants } from '@/api/products';
import Skeleton from '@/components/common/Skeleton';
import { SectionHeaderStyles, Typography } from '@/constants/theme';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import { DEFAULT_FALLBACK_COORDS, useAddress } from '@/context/AddressContext';
import { useGender } from '@/context/GenderContext';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export interface WarehousePartner {
  _id: string;
  shopName: string;
  logo?: {
    url: string;
  };
  backgroundImage?: {
    url: string;
  };
  rating?: number;
  stats?: {
    totalProducts?: number;
  };
  primaryWarehouseId?: string | null;
  assignedWarehouseIds?: string[];
}

const ExpressBoutiquesSkeleton = () => (
  <View style={styles.container}>
    <View style={styles.header}>
      <View style={styles.headerLeftRow}>
        <Skeleton width={34} height={34} borderRadius={17} />
        <View>
          <Skeleton width={140} height={18} style={{ marginBottom: 4 }} />
          <Skeleton width={180} height={12} />
        </View>
      </View>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      {[1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={styles.logoItem}>
          <Skeleton width={68} height={68} borderRadius={34} />
          <Skeleton width={56} height={11} style={{ marginTop: 8 }} />
        </View>
      ))}
    </ScrollView>
  </View>
);

export default function WarehousePartnersSection({
  refreshKey = 0,
  initialPartners,
  warehouseStores = [],
}: {
  refreshKey?: number;
  initialPartners?: WarehousePartner[];
  warehouseStores?: any[];
}) {
  const router = useRouter();
  const { selectedGender } = useGender();
  const { userLocation, selectedAddress } = useAddress();

  const [partners, setPartners] = useState<WarehousePartner[]>(initialPartners || []);
  const [loading, setLoading] = useState(initialPartners === undefined);

  useEffect(() => {
    if (initialPartners && initialPartners.length > 0) {
      setPartners(initialPartners);
      setLoading(false);
    } else {
      loadPartners();
    }
  }, [refreshKey, initialPartners, selectedGender, selectedAddress, userLocation]);

  const loadPartners = async () => {
    try {
      setLoading(true);
      const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude ?? DEFAULT_FALLBACK_COORDS.latitude;
      const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude ?? DEFAULT_FALLBACK_COORDS.longitude;
      const response = await fetchMerchants(lat, lng, selectedGender, true);
      let list: WarehousePartner[] = response?.warehousePartners || response?.data?.warehousePartners || [];

      if (!list || list.length === 0) {
        const whRes = await fetchWarehouseMerchants(lat, lng, selectedGender).catch(() => null);
        const rawWhList = whRes?.merchants || whRes?.data?.merchants || [];
        const targetUpper = (selectedGender || '').toUpperCase();
        list = rawWhList.filter((m: any) => {
          if (!m || m.isWarehouse) return false;
          const name = (m.shopName || m.name || '').toLowerCase();
          if (name.includes('warehouse') || name.includes('ff kaloor') || name.includes('flashfits hub')) {
            return false;
          }
          if (targetUpper && targetUpper !== 'ALL' && Array.isArray(m.genderCategory) && m.genderCategory.length > 0) {
            return m.genderCategory.some((g: string) => {
              const gUpper = String(g).toUpperCase();
              if (gUpper === targetUpper || gUpper === 'UNISEX' || gUpper === 'ALL') return true;
              if (targetUpper === 'KIDS') return ['KIDS', 'BOYS', 'GIRLS'].includes(gUpper);
              return false;
            });
          }
          return true;
        });
      }

      setPartners(list);
    } catch (error) {
      console.error('Failed to load express boutiques:', error);
    } finally {
      setLoading(false);
    }
  };

  // Map warehouseId -> warehouse display name from the virtual warehouse store cards
  const warehouseNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const store of warehouseStores || []) {
      if (store?._id && (store?.isWarehouse || store?.storeType === 'warehouse')) {
        map.set(String(store._id), store.shopName || 'FlashFits Hub');
      }
    }
    return map;
  }, [warehouseStores]);

  const defaultHub = useMemo(() => {
    const hub = (warehouseStores || []).find(
      (s) => s?._id && (s?.isWarehouse || s?.storeType === 'warehouse')
    );
    return {
      id: hub?._id ? String(hub._id) : 'ff-warehouse-hub',
      name: hub?.shopName || 'FlashFits Hub',
    };
  }, [warehouseStores]);

  if (loading) {
    return <ExpressBoutiquesSkeleton />;
  }

  if (!partners || partners.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeftRow}>
          <View style={styles.headerIconCircle}>
            <Ionicons name="flash" size={16} color="#0284C7" />
          </View>
          <View style={styles.headerTextContainer}>
            <Text style={styles.title} numberOfLines={1}>FlashMart</Text>
            <Text style={styles.subtitle} numberOfLines={1}>30-min trial from your nearest FlashFits Hub</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.hubPill}
          activeOpacity={0.75}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push({
              pathname: '/merchant/[id]',
              params: {
                id: defaultHub.id,
                fromExplore: 'false',
                shopName: defaultHub.name,
                isWarehouse: 'true',
              },
            } as any);
          }}
        >
          <Text style={styles.hubPillText}>All Hub</Text>
          <Ionicons name="chevron-forward" size={13} color="#0F172A" />
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        decelerationRate="normal"
      >
        {partners.map((partner) => {
          const targetWarehouseId =
            partner.primaryWarehouseId ||
            (Array.isArray(partner.assignedWarehouseIds) && partner.assignedWarehouseIds[0]) ||
            defaultHub.id;
          const targetWarehouseName =
            warehouseNameMap.get(String(targetWarehouseId)) || defaultHub.name;
          const hasLogo = Boolean(partner.logo?.url);
          const initial = (partner.shopName || 'B').charAt(0).toUpperCase();

          return (
            <TouchableOpacity
              key={partner._id}
              style={styles.logoItem}
              activeOpacity={0.8}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push({
                  pathname: '/merchant/[id]',
                  params: {
                    id: String(targetWarehouseId),
                    fromExplore: 'false',
                    shopName: targetWarehouseName,
                    isWarehouse: 'true',
                    brandId: partner._id,
                    brandName: partner.shopName,
                  },
                } as any);
              }}
            >
              <View style={styles.logoRing}>
                {hasLogo ? (
                  <Image
                    source={{ uri: optimizeCloudinaryUrl(partner.logo?.url, 'THUMB') }}
                    style={styles.logoImage}
                    contentFit="cover"
                    transition={200}
                  />
                ) : (
                  <LinearGradient
                    colors={['#1E293B', '#0F172A']}
                    style={styles.fallbackAvatar}
                  >
                    <Text style={styles.fallbackText}>{initial}</Text>
                  </LinearGradient>
                )}

                <View style={styles.expressBadge}>
                  <Ionicons name="flash" size={10} color="#FFFFFF" />
                </View>
              </View>

              <Text style={styles.partnerName} numberOfLines={1}>
                {partner.shopName}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 14,
    gap: 12,
  },
  headerLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextContainer: {
    flex: 1,
  },
  title: {
    ...SectionHeaderStyles.title,
    fontSize: 17,
  },
  subtitle: {
    fontSize: 11,
    color: '#64748B',
    fontFamily: Typography.fontFamily.medium,
    marginTop: 1,
  },
  hubPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  hubPillText: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
  },
  scrollContent: {
    paddingHorizontal: 20,
    gap: 14,
  },
  logoItem: {
    width: 74,
    alignItems: 'center',
  },
  logoRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 3,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
    position: 'relative',
  },
  logoImage: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
  },
  fallbackAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fallbackText: {
    fontSize: 22,
    fontFamily: Typography.fontFamily.bold,
    color: '#FFFFFF',
  },
  expressBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#0284C7',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  partnerName: {
    marginTop: 7,
    fontSize: 12,
    fontFamily: Typography.fontFamily.medium,
    color: '#0F172A',
    textAlign: 'center',
  },
});
