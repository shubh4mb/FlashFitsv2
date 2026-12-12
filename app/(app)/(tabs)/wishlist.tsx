import { getMyWishlist } from '@/api/wishlist';
import { fetchRecommendedProductsData, fetchTrendingProductsData, productDetailPage } from '@/api/products';
import Icon from '@/components/common/Icon';
import ProductCard from '@/components/common/ProductCard';
import { ThemedText } from '@/components/common/themed-text';
import { ThemedView } from '@/components/common/themed-view';
import MainHeader from '@/components/layout/MainHeader';
import { HangerTree, SnowflakeIcon } from '@/components/seasonal/SeasonalArt';
import { ThemeTokens } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useWishlist } from '@/context/WishlistContext';
import { useAddress } from '@/context/AddressContext';
import { useAuth } from '@/context/AuthContext';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Loader from '@/components/common/Loader';
import PremiumRefreshWrapper from '@/components/common/PremiumRefreshWrapper';
import {
  Dimensions,
  StyleSheet,
  View,
  Animated,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';

const { width } = Dimensions.get('window');
const COLUMN_WIDTH = (width - 48) / 2;

export default function WishlistTabScreen() {
  const router = useRouter();
  const { wishlistIds, toggleWishlist } = useWishlist();
  const { isAuthenticated } = useAuth();
  const { userLocation, selectedAddress } = useAddress();
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [headerHeight, setHeaderHeight] = useState(0);
  const [wishlistItems, setWishlistItems] = useState<any[]>([]);
  const [suggestedProducts, setSuggestedProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const scrollY = React.useRef(new Animated.Value(0)).current;

  // Identify items that are out of stock or have inactive merchants
  const unavailableItems = useMemo(() => {
    return wishlistItems.filter(
      (item) => item.isStoreInactive === true || item.isAvailable === false || item.inStock === false || item.stock === 0
    );
  }, [wishlistItems]);

  const handleRemoveUnavailable = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      for (const item of unavailableItems) {
        const pId = String(item._id || item.id);
        const vId = item.variantId;
        if (pId && vId) {
          await toggleWishlist(pId, vId);
        }
      }
    } catch (err) {
      console.warn('Failed to clean up unavailable wishlist items:', err);
    }
  };

  // ── Fetch Full Wishlist ──
  const fetchFullWishlist = async () => {
    try {
      const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude;
      const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude;

      if (!isAuthenticated) {
        if (!wishlistIds || wishlistIds.length === 0) {
          setWishlistItems([]);
          return;
        }
        // Fetch product details for guest items in parallel
        const fetchedItems = await Promise.all(
          wishlistIds.map(async (item) => {
            try {
              const res = await productDetailPage(String(item.productId), lat, lng);
              const p = res?.data || res;
              if (!p) return null;
              return {
                ...p,
                variantId: item.variantId,
                wishlistItemId: item.productId,
              };
            } catch (err) {
              return null;
            }
          })
        );
        setWishlistItems(fetchedItems.filter(Boolean));
        return;
      }

      const response = await getMyWishlist(lat, lng);
      const items = response?.wishlist || [];

      const seenPids = new Set<string>();
      const mappedProducts = items
        .map((item: any) => {
          if (!item.product) return null;
          const pId = String(item.product._id || item.product.id || '');
          if (!pId || seenPids.has(pId)) return null;
          seenPids.add(pId);
          return {
            ...item.product,
            wishlistItemId: item._id,
          };
        })
        .filter(Boolean);

      setWishlistItems(mappedProducts);
    } catch (error) {
      console.error('Failed to fetch wishlist items:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ── Fetch Suggested / Recommended Products (Gender-Free & Wishlist-Driven) ──
  const fetchSuggestions = async () => {
    try {
      setLoadingSuggestions(true);
      const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude;
      const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude;

      const currentWishlistIds = wishlistIds.map(item => String(item.productId || item));
      let list = await fetchRecommendedProductsData(undefined, lat, lng, currentWishlistIds);

      // Supplement with trending products if recommended list is small
      if (!Array.isArray(list) || list.length < 4) {
        const trending = await fetchTrendingProductsData(undefined, lat, lng);
        if (Array.isArray(trending) && trending.length > 0) {
          list = Array.isArray(list) ? [...list, ...trending] : trending;
        }
      }

      if (Array.isArray(list)) {
        const wishlistedSet = new Set(wishlistIds.map(item => String(item.productId || item)));
        const seen = new Set();
        const filtered = list.filter((p: any) => {
          const id = String(p._id);
          if (wishlistedSet.has(id) || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        setSuggestedProducts(filtered);
      }
    } catch (err) {
      console.warn('Failed to fetch wishlist suggestions:', err);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  useEffect(() => {
    fetchFullWishlist();
  }, [wishlistIds]);

  useEffect(() => {
    fetchSuggestions();
  }, [selectedAddress, userLocation, wishlistIds.length]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    Promise.all([fetchFullWishlist(), fetchSuggestions()]).finally(() => {
      setRefreshing(false);
    });
  }, [selectedAddress, userLocation, wishlistIds.length]);

  if (loading && !refreshing) {
    return (
      <View style={styles.loadingContainer}>
        <Loader size={60} />
      </View>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <MainHeader onHeaderLayout={setHeaderHeight} />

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

          {/* Header Bar */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {router.canGoBack() && (
                <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7} style={styles.backBtn}>
                  <Icon name="back" size={22} color={tokens.text.primary} />
                </TouchableOpacity>
              )}
              <ThemedText type="title" style={styles.title}>My Wishlist</ThemedText>
            </View>
            <ThemedText style={styles.count}>{wishlistItems.length} Items</ThemedText>
          </View>

          {/* Unavailable Items Alert Banner */}
          {unavailableItems.length > 0 && (
            <View style={styles.unavailableBanner}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, marginRight: 8 }}>
                <Icon name="alert" variant="filled" size={18} color={tokens.status.warn} />
                <ThemedText style={styles.unavailableBannerText} numberOfLines={1}>
                  {unavailableItems.length} {unavailableItems.length === 1 ? 'item is' : 'items are'} out of stock or unavailable
                </ThemedText>
              </View>
              <TouchableOpacity onPress={handleRemoveUnavailable} activeOpacity={0.7} style={styles.cleanBtn}>
                <ThemedText style={styles.cleanBtnText}>Remove All</ThemedText>
              </TouchableOpacity>
            </View>
          )}

          {/* Wishlist Items Grid or Empty Banner */}
          {wishlistItems.length === 0 ? (
            <View style={styles.emptyContainer}>
              {isSeasonal ? (
                <View style={{ marginBottom: 16 }}>
                  <HangerTree width={110} />
                </View>
              ) : (
                <View style={[styles.emptyIconContainer, { backgroundColor: tokens.brand.soft }]}>
                  <Icon name="heart" variant="outline" size={54} color={tokens.cta.primary} />
                </View>
              )}
              <ThemedText type="subtitle" style={styles.emptyTitle}>
                Your wishlist is empty
              </ThemedText>
              <ThemedText style={styles.emptyText}>
                {isSeasonal
                  ? 'Save the fits you would love to unwrap.'
                  : isAuthenticated
                    ? 'Explore suggested styles below and tap the heart icon to save your favorite fits!'
                    : 'Explore suggested styles below and tap the heart icon to save items. Sign in anytime to sync across devices.'}
              </ThemedText>
            </View>
          ) : (
            <View style={styles.grid}>
              {wishlistItems.map((product) => (
                <View key={`${product._id}_${product.variantId}`} style={styles.cardWrapper}>
                  <ProductCard
                    product={product}
                    width={COLUMN_WIDTH}
                    fromExplore={true}
                    isNearby={product.isInstantBuyable || product.isNearby}
                    isOnline={product.isOnline !== false}
                  />
                </View>
              ))}
            </View>
          )}

          {/* ─── SUGGESTIONS SECTION ─── */}
          {wishlistItems.length === 0 ? (
            <View style={styles.suggestionsContainer}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  {isSeasonal ? (
                    <SnowflakeIcon size={18} color={tokens.accent.primary} />
                  ) : (
                    <Icon name="sparkle" variant="filled" size={18} color={tokens.cta.primary} />
                  )}
                  <ThemedText style={styles.sectionTitle}>Recommended For You</ThemedText>
                </View>
                <ThemedText style={styles.sectionSubtitle}>
                  Trending fits curated for your style
                </ThemedText>
              </View>

              {loadingSuggestions ? (
                <View style={styles.suggestionsLoading}>
                  <ActivityIndicator size="small" color={tokens.cta.primary} />
                  <ThemedText style={styles.loadingText}>Curating suggestions...</ThemedText>
                </View>
              ) : (
                <View style={styles.grid}>
                  {suggestedProducts.map((product) => (
                    <View key={`sugg_${product._id}_${product.variantId || ''}`} style={styles.cardWrapper}>
                      <ProductCard
                        product={product}
                        width={COLUMN_WIDTH}
                        fromExplore={true}
                        isNearby={product.isInstantBuyable || product.isNearby}
                        isOnline={product.isOnline !== false}
                      />
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : (
            suggestedProducts.length > 0 && (
              <View style={styles.carouselContainer}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionTitleRow}>
                    {isSeasonal ? (
                      <SnowflakeIcon size={18} color={tokens.accent.primary} />
                    ) : (
                      <Icon name="sparkle" variant="filled" size={18} color={tokens.cta.primary} />
                    )}
                    <ThemedText style={styles.sectionTitle}>You May Also Like</ThemedText>
                  </View>
                  <ThemedText style={styles.sectionSubtitle}>
                    Similar pieces matching your wishlist
                  </ThemedText>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalScrollList}
                >
                  {suggestedProducts.map((product) => (
                    <View key={`sugg_h_${product._id}_${product.variantId || ''}`} style={styles.horizontalCardWrapper}>
                      <ProductCard
                        product={product}
                        width={160}
                        fromExplore={true}
                        isNearby={product.isInstantBuyable || product.isNearby}
                        isOnline={product.isOnline !== false}
                      />
                    </View>
                  ))}
                </ScrollView>
              </View>
            )
          )}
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
    padding: 16,
    paddingBottom: 110,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  backBtn: {
    padding: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: t.text.primary,
  },
  count: {
    fontSize: 14,
    color: t.text.muted,
    fontWeight: '600',
  },
  unavailableBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: t.status.warnSoft,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  unavailableBannerText: {
    fontSize: 12,
    fontWeight: '600',
    color: t.status.warn,
    flex: 1,
  },
  cleanBtn: {
    backgroundColor: t.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: t.status.warn,
  },
  cleanBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: t.status.warn,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  cardWrapper: {
    width: COLUMN_WIDTH,
    marginBottom: 8,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginBottom: 36,
    paddingHorizontal: 24,
  },
  emptyIconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: t.text.muted,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  suggestionsContainer: {
    marginTop: 10,
  },
  sectionHeader: {
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: t.text.primary,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: t.text.muted,
  },
  suggestionsLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 32,
  },
  loadingText: {
    fontSize: 13,
    color: t.text.muted,
  },
  carouselContainer: {
    marginTop: 28,
    paddingBottom: 20,
  },
  horizontalScrollList: {
    paddingHorizontal: 4,
    gap: 12,
  },
  horizontalCardWrapper: {
    width: 160,
  },
});

