import { fetchCourierProducts } from '@/api/products';
import { fetchCollectionsExplore } from '@/api/collections';
import BrandFooter from '@/components/common/BrandFooter';
import Icon from '@/components/common/Icon';
import PremiumRefreshWrapper from '@/components/common/PremiumRefreshWrapper';
import ProductCard from '@/components/common/ProductCard';
import CompactStoreCard from '@/components/common/CompactStoreCard';
import MainHeader from '@/components/layout/MainHeader';
import { HangerTree, SleighIcon } from '@/components/seasonal/SeasonalArt';
import KidsComingSoonSection from '@/components/sections/KidsComingSoonSection';
import FeaturedCollectionsSection from '@/components/sections/FeaturedCollectionsSection';
import SlimFreeDeliveryBanner from '@/components/common/SlimFreeDeliveryBanner';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useAddress, distanceInMeters, DEFAULT_FALLBACK_COORDS } from '@/context/AddressContext';
import { useGender } from '@/context/GenderContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { Product } from '@/utils/recentlyViewed';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = (SCREEN_WIDTH - 34) / 2; // 2-column grid with reduced padding (12 left + 12 right + 10 gap)

interface Merchant {
  _id: string;
  shopName: string;
  logo: {
    url: string;
  };
  backgroundImage?: {
    url: string;
  };
  isOnline?: boolean;
  isWarehouse?: boolean;
  rating?: number;
  stats?: {
    totalProducts?: number;
  };
  genderCategory?: string[];
  address?: {
    city?: string;
    street?: string;
    location?: {
      coordinates: number[]; // [lng, lat]
    };
  };
}

export default function ExploreScreen() {
  const router = useRouter();
  const { selectedGender } = useGender();
  const { userLocation, selectedAddress } = useAddress();
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);
  const scrollY = React.useRef(new Animated.Value(0)).current;
  const [headerHeight, setHeaderHeight] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [products, setProducts] = useState<Product[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const genderMap: Record<string, string> = { Men: 'MEN', Women: 'WOMEN', Kids: 'KIDS', All: 'MEN' };
  const apiGender = genderMap[selectedGender] || 'MEN';

  const getDistanceStr = (merchant: Merchant) => {
    const mCoords = merchant.address?.location?.coordinates;
    const userLat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude;
    const userLng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude;
    if (!mCoords || !userLat || !userLng) {
      return merchant.address?.city || null;
    }
    const dist = distanceInMeters(userLat, userLng, mCoords[1], mCoords[0]);
    if (dist < 1000) {
      return `${Math.round(dist)}m`;
    }
    if (dist <= 50000) {
      return `${(dist / 1000).toFixed(1)} km`;
    }
    return merchant.address?.city || `${(dist / 1000).toFixed(0)} km`;
  };

  const loadData = useCallback(async (pageNum: number = 1, append: boolean = false) => {
    try {
      if (selectedGender === 'Kids') {
        setProducts([]);
        setCollections([]);
        setMerchants([]);
        setLoading(false);
        return;
      }
      if (pageNum === 1) setLoading(true);
      else setLoadingMore(true);

      const lat =
        selectedAddress?.location?.coordinates?.[1] ??
        (selectedAddress as any)?.latitude ??
        userLocation?.latitude ??
        DEFAULT_FALLBACK_COORDS.latitude;
      const lng =
        selectedAddress?.location?.coordinates?.[0] ??
        (selectedAddress as any)?.longitude ??
        userLocation?.longitude ??
        DEFAULT_FALLBACK_COORDS.longitude;

      const [data, collectionsData] = await Promise.all([
        fetchCourierProducts(apiGender, pageNum, lat, lng),
        pageNum === 1 ? fetchCollectionsExplore(apiGender, lat, lng) : Promise.resolve(null),
      ]);

      const fetched = data?.products || [];

      if (append) {
        setProducts(prev => [...prev, ...fetched]);
      } else {
        setProducts(fetched);
        setMerchants(data?.merchants || []);
        if (collectionsData) {
          const parsed = Array.isArray(collectionsData) ? collectionsData : (collectionsData?.data || []);
          setCollections(parsed);
        }
      }

      setHasMore(pageNum < (data?.totalPages || 1));
      setPage(pageNum);
    } catch (error) {
      console.error('Error loading explore products:', error);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [
    apiGender,
    selectedAddress?._id,
    selectedAddress?.location?.coordinates,
    (selectedAddress as any)?.latitude,
    (selectedAddress as any)?.longitude,
    userLocation?.latitude,
    userLocation?.longitude,
  ]);

  useEffect(() => {
    loadData(1, false);
  }, [loadData, refreshKey]);

  const onRefresh = async () => {
    setRefreshing(true);
    setRefreshKey(prev => prev + 1);
    await loadData(1, false);
    setRefreshing(false);
  };

  const loadMore = () => {
    if (!loadingMore && hasMore && !loading && products.length > 0) {
      loadData(page + 1, true);
    }
  };

  const renderProduct = useCallback(({ item }: { item: any }) => (
    <View style={styles.cardWrapper}>
      <ProductCard
        product={item}
        width={CARD_WIDTH}
        containerStyle={styles.productCardExplore}
        fromExplore={true}
        isNearby={item.isNearby}
        isOnline={item.isOnline}
      />
    </View>
  ), [CARD_WIDTH]);

  const renderMerchant = useCallback(({ item }: { item: Merchant }) => {
    const distanceStr = getDistanceStr(item);
    return (
      <View key={item._id} style={{ marginRight: 10 }}>
        <CompactStoreCard
          merchant={item as any}
          onPress={() => {
            const isWh = (item as any).isWarehouse || item.shopName?.toLowerCase().includes('warehouse') || item.shopName?.toLowerCase().includes('mart');
            router.push({
              pathname: '/merchant/[id]',
              params: {
                id: item._id,
                fromExplore: 'true',
                shopName: item.shopName,
                isWarehouse: isWh ? 'true' : 'false',
              }
            } as any);
          }}
          subInfoText={distanceStr}
          subInfoIcon="pin"
        />
      </View>
    );
  }, [router, selectedAddress, userLocation]);

  return (
    <View style={styles.container}>
      <MainHeader scrollY={scrollY} onHeaderLayout={setHeaderHeight} refreshKey={refreshKey} />

      <PremiumRefreshWrapper
        scrollY={scrollY}
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        {selectedGender === 'Kids' ? (
          <Animated.ScrollView
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            contentContainerStyle={[styles.listContent, { paddingTop: headerHeight || 0 }]}
          >
            <KidsComingSoonSection tabType="explore" onRefresh={onRefresh} refreshing={refreshing} />
            <BrandFooter />
            <View style={{ height: 100 }} />
          </Animated.ScrollView>
        ) : (
          <Animated.FlatList
            data={products}
          renderItem={renderProduct}
          keyExtractor={(item: any, index: number) => item._id || String(index)}
          numColumns={2}
          columnWrapperStyle={styles.columnWrapper}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.listContent, { paddingTop: headerHeight || 0 }]}
          scrollEventThrottle={16}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          removeClippedSubviews={false}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={15}
          ListHeaderComponent={
            <View>
              {/* Slim Free Delivery & Referral Banner */}
              <SlimFreeDeliveryBanner breakoutPadding={12} style={{ marginTop: 4, marginBottom: 6 }} />

              {/* Courier Info Banner */}
              <View style={styles.infoBanner}>
                <View style={[styles.infoBannerIcon, { backgroundColor: tokens.brand.soft }]}>
                  {isSeasonal ? (
                    <SleighIcon size={28} />
                  ) : (
                    <Icon name="compass" variant="outline" size={28} color={tokens.brand.deep} />
                  )}
                </View>
                <View style={styles.infoBannerText}>
                  <Text style={styles.infoBannerTitle}>
                    {isSeasonal ? 'Send a gift anywhere in India' : 'Explore Curated Fits & Drops'}
                  </Text>
                  <Text style={styles.infoBannerSubtitle}>
                    {isSeasonal
                      ? 'Order early for Christmas delivery • Flat ₹40 delivery'
                      : 'Shop from anywhere • Flat ₹40 delivery • Delivery across Country'}
                  </Text>
                </View>
              </View>

              {/* ── Featured Collections Section ── */}
              {collections.length > 0 && (
                <FeaturedCollectionsSection collections={collections} fromExplore={true} />
              )}

              {/* Available Stores Section */}
              {merchants.length > 0 && (
                <View style={styles.merchantsSection}>
                  <TouchableOpacity
                    style={styles.sectionHeader}
                    activeOpacity={0.7}
                    onPress={() => router.push('/(app)/(tabs)/stores' as any)}
                  >
                    <View>
                      <Text style={styles.sectionTitle}>Available Stores</Text>
                      <Text style={styles.sectionSubtitle}>Shipping directly to your doorstep</Text>
                    </View>
                    <Icon name="fwd" size={20} color={tokens.text.faint} />
                  </TouchableOpacity>
                  <FlatList
                    data={merchants}
                    horizontal
                    nestedScrollEnabled={true}
                    removeClippedSubviews={false}
                    showsHorizontalScrollIndicator={false}
                    keyExtractor={(item: any) => item._id}
                    contentContainerStyle={styles.merchantsList}
                    renderItem={renderMerchant as any}
                  />
                </View>
              )}

              {/* All Drops Divider Title */}
              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <View style={styles.dividerBadge}>
                  <Icon name="grid" size={13} color={tokens.text.muted} style={{ marginRight: 6 }} />
                  <Text style={styles.dividerTitle}>All Nationwide Drops</Text>
                </View>
                <View style={styles.dividerLine} />
              </View>
            </View>
          }
          ListEmptyComponent={
            loading ? (
              <View style={styles.emptyContainer}>
                <ActivityIndicator size="large" color={tokens.cta.primary} />
                <Text style={styles.loadingText}>Loading explore products…</Text>
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                {isSeasonal ? (
                  <View style={{ marginBottom: 16 }}>
                    <HangerTree width={110} />
                  </View>
                ) : (
                  <View style={[styles.emptyIconContainer, { backgroundColor: tokens.brand.soft }]}>
                    <Icon name="compass" size={60} color={tokens.brand.deep} />
                  </View>
                )}
                <Text style={styles.emptyTitle}>No items to explore yet</Text>
                <Text style={styles.emptyText}>
                  Merchants haven&apos;t enabled courier delivery yet. Check back soon!
                </Text>
              </View>
            )
          }
          ListFooterComponent={
            <View>
              {loadingMore && (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color={tokens.cta.primary} />
                </View>
              )}
              {products.length > 0 && <BrandFooter />}
              <View style={{ height: 100 }} />
            </View>
          }
        />
        )}
      </PremiumRefreshWrapper>
    </View>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: t.bg,
  },
  listContent: {
    paddingHorizontal: 12,
    paddingBottom: 20,
  },
  cardWrapper: {
    width: CARD_WIDTH,
  },
  columnWrapper: {
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 12,
    padding: 16,
    backgroundColor: t.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: t.border,
    shadowColor: t.text.matte,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  infoBannerIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  infoBannerText: {
    flex: 1,
  },
  infoBannerTitle: {
    fontSize: 16,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '800',
    color: t.text.primary,
    marginBottom: 2,
  },
  infoBannerSubtitle: {
    fontSize: 12,
    color: t.text.muted,
    lineHeight: 18,
  },
  // Divider
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    paddingHorizontal: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: t.border,
  },
  dividerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.surfaceAlt,
    borderWidth: 1,
    borderColor: t.border,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginHorizontal: 10,
  },
  dividerTitle: {
    fontSize: 11,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '700',
    color: t.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 60,
    paddingHorizontal: 40,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '700',
    color: t.text.primary,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: t.text.muted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 30,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: t.text.muted,
  },
  footerLoader: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  merchantsSection: {
    marginBottom: 24,
    marginTop: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '800',
    color: t.text.primary,
    marginBottom: 2,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: t.text.faint,
    fontFamily: Typography.fontFamily.medium,
  },
  merchantsList: {
    paddingRight: 16,
  },
  productCardExplore: {
    marginRight: 0,
  },
});
