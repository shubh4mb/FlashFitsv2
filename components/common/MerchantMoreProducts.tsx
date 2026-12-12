import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { fetchProductsByMerchant, fetchWarehouseProducts } from '@/api/products';
import ProductCard from '@/components/common/ProductCard';
import Skeleton from '@/components/common/Skeleton';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import { useAddress } from '@/context/AddressContext';
import { useGender } from '@/context/GenderContext';

interface MerchantMoreProductsProps {
  merchantId: string;
  shopName?: string;
  cartProductIds?: (string | undefined)[];
  isOnline?: boolean;
  isNearby?: boolean;
  lat?: number;
  lng?: number;
  isWarehouse?: boolean;
  containerStyle?: any;
}

export default function MerchantMoreProducts({
  merchantId,
  shopName = 'Store',
  cartProductIds = [],
  isOnline = true,
  isNearby = false,
  lat: propLat,
  lng: propLng,
  isWarehouse = false,
  containerStyle,
}: MerchantMoreProductsProps) {
  const router = useRouter();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { selectedAddress, userLocation } = useAddress();
  const { selectedGender } = useGender();

  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const effectiveLat = propLat ?? selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude;
  const effectiveLng = propLng ?? selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude;

  const effectiveShopName = useMemo(() => {
    const isGeneric = !shopName || shopName.trim().toLowerCase() === 'store';
    const isLikelyProductName = products.some(
      (p: any) => p.name && shopName && p.name.trim().toLowerCase() === shopName.trim().toLowerCase()
    );

    if (!isGeneric && !isLikelyProductName) {
      return shopName;
    }

    const storeFromProduct =
      products[0]?.merchantId?.shopName ||
      products[0]?.shopMerchantName ||
      products[0]?.shopName;

    if (storeFromProduct) {
      return storeFromProduct;
    }

    return shopName || 'Store';
  }, [shopName, products]);

  const isWarehouseMerchant = useMemo(() => {
    if (isWarehouse) return true;
    const lowerId = (merchantId || '').toLowerCase();
    const lowerName = (effectiveShopName || shopName || '').toLowerCase();
    return (
      lowerId === 'flashmart' ||
      lowerId === 'ff-warehouse-hub' ||
      lowerId === 'warehouse' ||
      lowerId.includes('warehouse') ||
      lowerName.includes('warehouse') ||
      lowerName.includes('flashfit mart') ||
      lowerName.includes('flashfits mart')
    );
  }, [merchantId, shopName, effectiveShopName, isWarehouse]);

  useEffect(() => {
    let isMounted = true;

    if (!merchantId || merchantId === 'unknown') {
      setLoading(false);
      return;
    }

    const loadMerchantProducts = async () => {
      try {
        setLoading(true);
        const res = await fetchProductsByMerchant(merchantId, effectiveLat, effectiveLng, selectedGender).catch(() => null);

        let items = res?.products || res?.data?.products || res?.data || (Array.isArray(res) ? res : []);

        // Fallback for warehouse stores if merchant products are empty
        if ((!items || items.length === 0) && isWarehouseMerchant) {
          const whRes = await fetchWarehouseProducts(selectedGender || 'All', 1, effectiveLat, effectiveLng).catch(() => null);
          items = whRes?.cards || whRes?.data?.cards || whRes?.products || whRes?.data || [];
        }

        if (isMounted) {
          setProducts(Array.isArray(items) ? items : []);
        }
      } catch (err) {
        if (isMounted) {
          setProducts([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadMerchantProducts();

    return () => {
      isMounted = false;
    };
  }, [merchantId, effectiveLat, effectiveLng, isWarehouseMerchant, selectedGender]);

  // Exclude products that are already in the cart so recommendations stay fresh
  const filteredProducts = useMemo(() => {
    if (!products || products.length === 0) return [];
    const excludedIds = new Set(
      cartProductIds
        .filter(Boolean)
        .map((id) => String(id).toLowerCase())
    );

    return products.filter((p: any) => {
      const pId = String(p._id || p.id || '').toLowerCase();
      return !excludedIds.has(pId);
    });
  }, [products, cartProductIds]);

  const handleViewStore = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: '/merchant/[id]',
      params: {
        id: merchantId,
        shopName: effectiveShopName,
        isWarehouse: isWarehouseMerchant ? 'true' : 'false',
      },
    } as any);
  };

  // If loading, show shimmer skeleton
  if (loading) {
    return (
      <View style={[styles.container, containerStyle]}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Skeleton width={34} height={34} borderRadius={17} />
            <View style={{ gap: 4 }}>
              <Skeleton width={140} height={15} borderRadius={4} />
              <Skeleton width={95} height={11} borderRadius={4} />
            </View>
          </View>
          <Skeleton width={68} height={26} borderRadius={13} />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.productListContent}
          nestedScrollEnabled
        >
          {[1, 2, 3].map((i) => (
            <View key={i} style={styles.skeletonCardWrapper}>
              <Skeleton width={140} height={210} borderRadius={14} style={{ marginBottom: 8 }} />
              <Skeleton width={110} height={14} borderRadius={4} style={{ marginBottom: 4 }} />
              <Skeleton width={65} height={14} borderRadius={4} />
            </View>
          ))}
        </ScrollView>
      </View>
    );
  }

  // If no products available from this merchant, render nothing cleanly
  if (filteredProducts.length === 0) {
    return null;
  }

  // Display up to 8 top products from this merchant
  const displayedProducts = filteredProducts.slice(0, 8);

  return (
    <View style={[styles.container, containerStyle]}>
      {/* Header with Title and "See All" trigger */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.iconCircle}>
            <Icon name="storefront-outline" size={16} color={tokens.text.primary} />
          </View>
          <View style={{ flex: 1, paddingRight: 6 }}>
            <Text style={styles.title} numberOfLines={1}>
              More from {effectiveShopName}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              Discover more styles from this store
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.seeAllButton}
          activeOpacity={0.7}
          onPress={handleViewStore}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`See all products from ${effectiveShopName}`}
        >
          <Text style={styles.seeAllText}>See All</Text>
          <Icon name="fwd" size={13} color={tokens.text.primary} />
        </TouchableOpacity>
      </View>

      {/* Horizontal Carousel of Products */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.productListContent}
        nestedScrollEnabled
      >
        {displayedProducts.map((item: any, index: number) => (
          <ProductCard
            key={item._id || item.id || String(index)}
            product={item}
            width={140}
            isNearby={isNearby || item.isInstantBuyable || item.isNearby}
            isOnline={isOnline !== false && item.isOnline !== false}
            onPress={() => {
              router.push({
                pathname: '/(app)/product/[id]' as any,
                params: {
                  id: item._id || item.id,
                  fromStore: 'true',
                  variantId: item.variantId || undefined,
                },
              });
            }}
          />
        ))}

        {/* End Card to view all products in store */}
        <TouchableOpacity
          style={styles.viewMoreEndCard}
          activeOpacity={0.8}
          onPress={handleViewStore}
          accessibilityRole="button"
          accessibilityLabel={`See more products from ${effectiveShopName}`}
        >
          <View style={styles.viewMoreIconCircle}>
            <Icon name="arrow" size={18} color={tokens.text.primary} />
          </View>
          <Text style={styles.viewMoreEndTitle}>See More</Text>
          <Text style={styles.viewMoreEndSubtitle} numberOfLines={2}>
            from {effectiveShopName}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Navigation CTA Bar */}
      <TouchableOpacity
        style={styles.bottomNavStrip}
        activeOpacity={0.75}
        onPress={handleViewStore}
        accessibilityRole="button"
        accessibilityLabel={`Visit ${effectiveShopName} store`}
      >
        <View style={styles.bottomNavLeft}>
          <Icon name="bag-handle-outline" size={15} color={tokens.text.secondary} />
          <Text style={styles.bottomNavText} numberOfLines={1}>
            See more products from {effectiveShopName}
          </Text>
        </View>
        <View style={styles.bottomNavArrow}>
          <Text style={styles.bottomNavCtaText}>Visit Store</Text>
          <Icon name="arrow" size={13} color={tokens.text.primary} />
        </View>
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    container: {
      backgroundColor: t.surface,
      borderRadius: 16,
      paddingTop: 14,
      paddingBottom: 12,
      marginBottom: 14,
      borderWidth: 1,
      borderColor: t.border,
      shadowColor: t.shadow,
      shadowOpacity: 0.03,
      shadowRadius: 8,
      elevation: 2,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      marginBottom: 12,
    },
    headerLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    iconCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: t.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontSize: 14.5,
      fontFamily: Typography.fontFamily.extraBold,
      color: t.text.primary,
    },
    subtitle: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
      marginTop: 1,
    },
    seeAllButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: t.surfaceAlt,
      borderWidth: 1,
      borderColor: t.border,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 20,
    },
    seeAllText: {
      fontSize: 11.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    productListContent: {
      paddingHorizontal: 14,
      paddingRight: 4,
      alignItems: 'flex-start',
    },
    skeletonCardWrapper: {
      width: 140,
      marginRight: 10,
    },
    viewMoreEndCard: {
      width: 125,
      height: 265,
      borderRadius: 14,
      backgroundColor: t.surfaceAlt,
      borderWidth: 1.5,
      borderColor: t.border,
      borderStyle: 'dashed',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 12,
      marginRight: 14,
    },
    viewMoreIconCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 8,
    },
    viewMoreEndTitle: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.extraBold,
      color: t.text.primary,
      textAlign: 'center',
    },
    viewMoreEndSubtitle: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
      textAlign: 'center',
      marginTop: 2,
    },
    bottomNavStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: t.surfaceAlt,
      marginHorizontal: 14,
      marginTop: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
    },
    bottomNavLeft: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingRight: 8,
    },
    bottomNavText: {
      flex: 1,
      flexShrink: 1,
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.secondary,
    },
    bottomNavArrow: {
      flexShrink: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    bottomNavCtaText: {
      fontSize: 11.5,
      fontFamily: Typography.fontFamily.extraBold,
      color: t.text.primary,
    },
  });
