import React, { useEffect, useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useGender } from '@/context/GenderContext';
import { useAddress, DEFAULT_FALLBACK_COORDS } from '@/context/AddressContext';
import { fetchCourierProducts } from '@/api/products';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';

interface Merchant {
  _id: string;
  shopName: string;
  logo?: {
    url: string;
  };
  isWarehouse?: boolean;
}

interface AvailableBrandsSectionProps {
  initialMerchants?: Merchant[];
  refreshKey?: number;
  hideExploreLink?: boolean;
  sectionTitle?: string;
  sectionSubtitle?: string;
}

export default function AvailableBrandsSection({ 
  initialMerchants, 
  refreshKey = 0,
  hideExploreLink = false,
  sectionTitle = "Brands Available",
  sectionSubtitle = "Verified partner brands in your zone"
}: AvailableBrandsSectionProps) {
  const router = useRouter();
  const { selectedGender, selectedSubGender } = useGender();
  const { userLocation, selectedAddress } = useAddress();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);

  const isWarehouseEntity = (item: any) => {
    if (!item) return true;
    if (item.isWarehouse) return true;
    const name = (item.shopName || item.name || '').toLowerCase();
    return name.includes('warehouse') || name.includes('ff kaloor') || name.includes('flashfits hub');
  };

  const [merchants, setMerchants] = useState<Merchant[]>(
    (initialMerchants || []).filter((m) => !isWarehouseEntity(m))
  );
  const [loading, setLoading] = useState(!initialMerchants);

  useEffect(() => {
    // Only fetch automatically if this component is NOT controlled by initialMerchants
    if (initialMerchants === undefined) {
      loadCourierMerchants();
    }
  }, [refreshKey, selectedGender, selectedSubGender, selectedAddress, userLocation]);

  useEffect(() => {
    if (initialMerchants) {
      setMerchants(initialMerchants.filter((m) => !isWarehouseEntity(m)));
    }
  }, [initialMerchants]);

  const loadCourierMerchants = async () => {
    try {
      if (!initialMerchants) setLoading(true);
      
      const apiGender = selectedGender === 'Kids' && selectedSubGender !== 'All'
        ? selectedSubGender.toUpperCase()
        : (selectedGender === 'Kids' ? 'KIDS' : selectedGender.toUpperCase());
      
      const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude ?? DEFAULT_FALLBACK_COORDS.latitude;
      const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude ?? DEFAULT_FALLBACK_COORDS.longitude;

      const data = await fetchCourierProducts(apiGender, 1, lat, lng);
      const list = data?.merchants || [];
      setMerchants(list.filter((m: any) => !isWarehouseEntity(m)));
    } catch (error) {
      console.error('Error loading courier merchants:', error);
    } finally {
      setLoading(false);
    }
  };

  const renderItem = useCallback(({ item }: { item: Merchant }) => {
    const hasLogo = !!item.logo?.url;
    const initial = (item.shopName || 'B').charAt(0).toUpperCase();

    return (
      <TouchableOpacity 
        style={styles.merchantItem}
        activeOpacity={0.8}
        onPress={() => {
          const isWh = item.isWarehouse || item.shopName?.toLowerCase().includes('warehouse') || item.shopName?.toLowerCase().includes('mart');
          router.push({
            pathname: '/merchant/[id]',
            params: {
              id: item._id,
              shopName: item.shopName,
              isWarehouse: isWh ? 'true' : 'false',
            }
          } as any);
        }}
      >
        <View style={styles.merchantLogoContainer}>
          {hasLogo ? (
            <Image 
              source={{ uri: optimizeCloudinaryUrl(item.logo?.url, 'THUMB') }} 
              style={styles.merchantLogo} 
              contentFit="cover"
              transition={200}
            />
          ) : (
            <LinearGradient
              colors={[tokens.hero.a, tokens.hero.b]}
              style={styles.fallbackAvatar}
            >
              <Text style={styles.fallbackText}>{initial}</Text>
            </LinearGradient>
          )}
        </View>

        {/* Verified Badge Overlay */}
        <View style={styles.verifiedBadge}>
          <Icon name="checkmark-circle" size={15} color={tokens.status.okBright} />
        </View>

        <Text style={styles.merchantName} numberOfLines={1}>
          {item.shopName}
        </Text>
      </TouchableOpacity>
    );
  }, [router, styles, tokens]);

  if (loading && !initialMerchants) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="small" color={tokens.cta.primary} />
      </View>
    );
  }

  if (merchants.length === 0) return null;

  return (
    <View style={styles.merchantsSection}>
      {/* Premium Header */}
      <View style={styles.sectionHeader}>
        <View style={styles.headerLeftRow}>
          <View style={[styles.headerIconCircle, { backgroundColor: tokens.brand.soft }]}>
            <Icon name="sparkle" size={16} color={tokens.brand.dark} />
          </View>
          <View style={styles.headerTextContainer}>
            <Text style={styles.sectionTitle} numberOfLines={1}>{sectionTitle}</Text>
            <Text style={styles.sectionSubtitle} numberOfLines={1}>{sectionSubtitle}</Text>
          </View>
        </View>

        {!hideExploreLink && (
          <TouchableOpacity 
            style={styles.explorePill}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push('/explore');
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.explorePillText, { color: tokens.text.primary }]}>View All</Text>
            <Icon name="fwd" size={14} color={tokens.text.primary} />
          </TouchableOpacity>
        )}
      </View>

      <FlashList
        data={merchants}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item: any) => item._id}
        contentContainerStyle={styles.merchantsList}
        renderItem={renderItem as any}
      />
    </View>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    loaderContainer: {
      paddingVertical: 24,
      alignItems: 'center',
    },
    merchantsSection: {
      marginVertical: 12,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      marginBottom: 16,
      gap: 12,
    },
    headerLeftRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    headerTextContainer: {
      flex: 1,
    },
    headerIconCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionTitle: {
      fontSize: 16,
      fontFamily: Typography.fontFamily.bold,
      fontWeight: '800',
      color: t.text.primary,
      letterSpacing: -0.2,
    },
    sectionSubtitle: {
      fontSize: 11,
      color: t.text.muted,
      fontFamily: Typography.fontFamily.medium,
      marginTop: 1,
    },
    explorePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      backgroundColor: t.surfaceAlt,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.border,
      flexShrink: 0,
    },
    explorePillText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
    },
    merchantsList: {
      paddingHorizontal: 20,
    },
    merchantItem: {
      alignItems: 'center',
      marginRight: 16,
      width: 76,
      position: 'relative',
    },
    merchantLogoContainer: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
      justifyContent: 'center',
      alignItems: 'center',
      overflow: 'hidden',
      ...Platform.select({
        ios: {
          shadowColor: t.shadow,
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.08,
          shadowRadius: 4,
        },
        android: {
          elevation: 2,
        },
      }),
    },
    merchantLogo: {
      width: '100%',
      height: '100%',
    },
    fallbackAvatar: {
      width: '100%',
      height: '100%',
      justifyContent: 'center',
      alignItems: 'center',
    },
    fallbackText: {
      fontSize: 22,
      fontFamily: Typography.fontFamily.bold,
      color: t.hero.ink,
    },
    verifiedBadge: {
      position: 'absolute',
      bottom: 20,
      right: 2,
      backgroundColor: t.surface,
      borderRadius: 10,
      padding: 1,
      ...Platform.select({
        ios: {
          shadowColor: t.shadow,
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.1,
          shadowRadius: 2,
        },
        android: {
          elevation: 2,
        },
      }),
    },
    merchantName: {
      fontSize: 11.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      textAlign: 'center',
      width: '100%',
      marginTop: 8,
    },
  });
