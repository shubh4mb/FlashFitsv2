import { fetchHomeFeedData } from '@/api/home';
import BrandFooter from '@/components/common/BrandFooter';
import Icon from '@/components/common/Icon';
import PremiumRefreshWrapper from '@/components/common/PremiumRefreshWrapper';
import Skeleton from '@/components/common/Skeleton';
import MainHeader from '@/components/layout/MainHeader';
import { GiftIcon, HangerTree, Snowcap, Snowflakes } from '@/components/seasonal/SeasonalArt';
import FeaturedCollectionsSection from '@/components/sections/FeaturedCollectionsSection';
import MerchantLogosSection from '@/components/sections/MerchantLogosSection';
import WarehousePartnersSection from '@/components/sections/WarehousePartnersSection';
import OfferBanner from '@/components/sections/OfferBanner';
import ProductHorizontalSection from '@/components/sections/ProductHorizontalSection';
import PromotionalCarousel from '@/components/sections/PromotionalCarousel';
import RecentlyViewedSection from '@/components/sections/RecentlyViewedSection';
import KidsComingSoonSection from '@/components/sections/KidsComingSoonSection';
import TryComingSoonSection from '@/components/sections/TryComingSoonSection';
import TryGuaranteeBanner from '@/components/sections/TryGuaranteeBanner';
import SlimFreeDeliveryBanner from '@/components/common/SlimFreeDeliveryBanner';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useAddress, DEFAULT_FALLBACK_COORDS } from '@/context/AddressContext';
import { useCampaign } from '@/context/CampaignContext';
import { useGender } from '@/context/GenderContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { Product } from '@/utils/recentlyViewed';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export default function HomeScreen() {
  const router = useRouter();
  const { selectedGender, selectedSubGender } = useGender();
  const {
    userLocation,
    selectedAddress,
    tbAvailable,
    tbOffline,
    deliveryAvailable,
    openAddressModal,
    requestInitialLocation,
  } = useAddress();
  const { setCampaignFromCollections, activeCampaign, activeCampaigns } = useCampaign();
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);
  const scrollY = React.useRef(new Animated.Value(0)).current;
  const [headerHeight, setHeaderHeight] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [trendingProducts, setTrendingProducts] = useState<Product[]>([]);
  const [recommendedProducts, setRecommendedProducts] = useState<Product[]>([]);
  const [newArrivalsProducts, setNewArrivalsProducts] = useState<Product[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [banners, setBanners] = useState<any>({});
  const [merchants, setMerchants] = useState<any[]>([]);
  const [warehousePartners, setWarehousePartners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const isTryAndBuyUnavailable =
    selectedGender !== 'Kids' &&
    !tbOffline &&
    (tbAvailable === false || deliveryAvailable === false);

  const targetLat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude ?? DEFAULT_FALLBACK_COORDS.latitude;
  const targetLng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude ?? DEFAULT_FALLBACK_COORDS.longitude;
  const addressId = selectedAddress?._id;

  const loadData = useCallback(async () => {
    if (!tbOffline && (tbAvailable === false || deliveryAvailable === false)) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const apiGender = selectedGender === 'Kids' && selectedSubGender !== 'All'
        ? selectedSubGender.toUpperCase()
        : (selectedGender === 'Kids' ? 'KIDS' : selectedGender.toUpperCase());

      const feedData = await fetchHomeFeedData(apiGender, targetLat, targetLng);

      setTrendingProducts(Array.isArray(feedData?.trending) ? feedData.trending : (feedData?.trending?.products || feedData?.trending?.data || []));
      setRecommendedProducts(Array.isArray(feedData?.recommended) ? feedData.recommended : (feedData?.recommended?.products || feedData?.recommended?.data || []));
      setNewArrivalsProducts(Array.isArray(feedData?.newArrivals) ? feedData.newArrivals : (feedData?.newArrivals?.products || feedData?.newArrivals?.data || []));
      
      const parsedCollections = Array.isArray(feedData?.collections) ? feedData.collections : (feedData?.collections?.collections || feedData?.collections?.data || []);
      setCollections(parsedCollections);
      
      // Feed collections to CampaignContext so it picks the hero campaign
      setCampaignFromCollections(parsedCollections);

      setMerchants(feedData?.merchants?.merchants || feedData?.merchants?.data?.merchants || []);
      setWarehousePartners(feedData?.merchants?.warehousePartners || feedData?.merchants?.data?.warehousePartners || []);
      setBanners(feedData?.banners?.banners || feedData?.banners || {});
    } catch (error: any) {
      if (!error?.isAuthError) {
        console.error('Error loading home data:', error);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedGender, selectedSubGender, targetLat, targetLng, addressId, tbAvailable, tbOffline, deliveryAvailable]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  useEffect(() => {
    requestInitialLocation();
  }, [requestInitialLocation]);

  const seasonalCampaign =
    activeCampaigns.find((c) => c.campaignType === 'seasonal') ||
    (activeCampaign?.campaignType === 'seasonal' ? activeCampaign : null);

  const handleSeasonalHeroPress = () => {
    if (seasonalCampaign?.slug) {
      router.push({
        pathname: '/campaign/[slug]' as any,
        params: {
          slug: seasonalCampaign.slug,
          title: seasonalCampaign.name || 'Christmas Eve',
        },
      } as any);
      return;
    }
    router.push({
      pathname: '/campaign/[slug]' as any,
      params: {
        slug: 'christmas-eve',
        title: 'Christmas Eve',
      },
    } as any);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    setRefreshKey(prev => prev + 1);
    await loadData();
    setRefreshing(false);
  };

  return (
    <View style={styles.container}>
      <MainHeader
        scrollY={scrollY}
        onHeaderLayout={setHeaderHeight}
        refreshKey={refreshKey}
        hideCategories={isTryAndBuyUnavailable}
      />

      <PremiumRefreshWrapper
        scrollY={scrollY}
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        <Animated.ScrollView
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
        >
          {headerHeight > 0 && <View style={{ height: headerHeight }} />}

          {selectedGender === 'Kids' ? (
            <View>
              <KidsComingSoonSection tabType="tryAndBuy" onRefresh={onRefresh} refreshing={refreshing} />
              <BrandFooter />
            </View>
          ) : tbAvailable === null ? (
            <View style={styles.availabilitySkeleton}>
              <Skeleton width="100%" height={180} borderRadius={18} style={{ marginBottom: 20 }} />
              <Skeleton width="55%" height={22} borderRadius={8} style={{ marginBottom: 14 }} />
              <View style={styles.availabilitySkeletonRow}>
                <Skeleton width="48%" height={200} borderRadius={16} />
                <Skeleton width="48%" height={200} borderRadius={16} />
              </View>
            </View>
          ) : isTryAndBuyUnavailable ? (
            <TryComingSoonSection />
          ) : (
            <View>
              {/* Optional non-blocking delivery address pill if not selected */}
              {!selectedAddress && !userLocation && (
                <View style={styles.inlinePromptContainer}>
                  <Icon name="pin" variant="outline" size={18} color={tokens.text.primary} />
                  <View style={{ flex: 1, marginHorizontal: 8 }}>
                    <Text style={styles.inlinePromptTitle}>Location not set</Text>
                    <Text style={styles.inlinePromptSubtitle}>Set delivery address for 30-min Try at Home</Text>
                  </View>
                  <TouchableOpacity style={styles.inlinePromptButton} onPress={openAddressModal} activeOpacity={0.8}>
                    <Text style={styles.inlinePromptButtonText}>Set Location</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Slim Free Delivery & Referral Banner */}
              <SlimFreeDeliveryBanner style={{ marginTop: 2, marginBottom: 6 }} />

              {/* Seasonal Spruce "Christmas Eve" Hero */}
              {isSeasonal ? (
                <TouchableOpacity
                  activeOpacity={0.92}
                  onPress={handleSeasonalHeroPress}
                  style={styles.seasonalHeroWrap}
                >
                  <LinearGradient
                    colors={[tokens.hero.a, tokens.hero.b]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.seasonalHeroCard}
                  >
                    <Snowflakes style={styles.seasonalHeroFlakes} />
                    <View style={styles.seasonalTreePos}>
                      <HangerTree width={118} />
                    </View>
                    <View style={styles.seasonalHeroContent}>
                      <View style={styles.seasonalTag}>
                        <GiftIcon size={12} />
                        <Text style={styles.seasonalTagText}>CHRISTMAS EVE</Text>
                      </View>
                      <Text style={styles.seasonalHeroTitle}>
                        No outfit? No problem.
                      </Text>
                      <Text style={styles.seasonalHeroSub}>
                        Try holiday fits in 30 mins — and gift hassle-free with zero size or fit worries.
                      </Text>
                      <View style={styles.seasonalHeroBtn}>
                        <Text style={styles.seasonalHeroBtnText}>
                          Shop Holiday Fits
                        </Text>
                        <Icon name="arrow" size={13} color={tokens.text.primary} />
                      </View>
                    </View>
                    <View style={styles.seasonalSnowcapWrap}>
                      <Snowcap height={14} />
                    </View>
                  </LinearGradient>
                </TouchableOpacity>
              ) : null}

              {/* Promotional Carousel */}
              <PromotionalCarousel />

              {/* ═══ FEATURED COLLECTIONS SECTION (Explore-style UI/UX) ═══ */}
              <FeaturedCollectionsSection
                collections={
                  isSeasonal && seasonalCampaign
                    ? collections.filter((c) => c._id !== seasonalCampaign._id && c.slug !== seasonalCampaign.slug)
                    : collections
                }
              />

              {/* Verified Partner Stores Near You */}
              <MerchantLogosSection refreshKey={refreshKey} initialMerchants={merchants} />

              {/* Warehouse Partners (Consignment Boutiques at FlashFits Hub) */}
              <WarehousePartnersSection
                refreshKey={refreshKey}
                initialPartners={warehousePartners}
                warehouseStores={merchants}
              />

              {/* Offers & Flash Deals */}
              <OfferBanner />

              {/* Recently Viewed Fits */}
              <RecentlyViewedSection refreshKey={refreshKey} />

              {/* New Arrivals */}
              <ProductHorizontalSection
                title={isSeasonal ? 'Gift-ready new arrivals' : 'New Arrivals'}
                subtitle="Fresh styles just for you"
                products={newArrivalsProducts}
                isLoading={loading}
                banner={banners['new_arrivals_banner']?.[0]}
                sortBy="newest"
              />

              {/* Trending Now */}
              <ProductHorizontalSection
                title="Trending Now"
                subtitle="Top picks for you"
                products={trendingProducts}
                isLoading={loading}
                banner={banners['trending_banner']?.[0]}
                sortBy="trending"
              />

              {/* Curated Recommendations */}
              <ProductHorizontalSection
                title="You May Like"
                subtitle="Curated collection"
                products={recommendedProducts}
                isLoading={loading}
                banner={banners['recommended_banner']?.[0]}
                sortBy="trending"
              />

              {/* The Try & Buy Promise Card */}
              <TryGuaranteeBanner />

              {/* Brand Footer */}
              <BrandFooter />
            </View>
          )}

          <View style={{ height: 100 }} />
        </Animated.ScrollView>
      </PremiumRefreshWrapper>
    </View>
  );
}
const createStyles = (t: ThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: t.bg,
  },
  seasonalHeroWrap: {
    marginHorizontal: 16,
    marginTop: 6,
    marginBottom: 14,
    borderRadius: 18,
    overflow: 'hidden',
  },
  seasonalHeroCard: {
    minHeight: 192,
    padding: 18,
    paddingBottom: 24,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  seasonalHeroFlakes: {
    left: '52%',
  },
  seasonalTreePos: {
    position: 'absolute',
    right: 4,
    bottom: 4,
  },
  seasonalHeroContent: {
    maxWidth: '64%',
    gap: 8,
  },
  seasonalTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: t.accent.soft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  seasonalTagText: {
    fontSize: 10,
    fontFamily: Typography.fontFamily.extraBold,
    color: t.accent.primary,
    letterSpacing: 0.6,
  },
  seasonalHeroTitle: {
    fontSize: 22,
    lineHeight: 26,
    fontFamily: Typography.fontFamily.extraBold,
    color: t.hero.ink,
    letterSpacing: -0.3,
  },
  seasonalHeroSub: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: Typography.fontFamily.medium,
    color: t.hero.muted,
  },
  seasonalHeroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: t.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginTop: 2,
  },
  seasonalHeroBtnText: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.extraBold,
    color: t.text.primary,
  },
  seasonalSnowcapWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -1,
  },
  inlinePromptContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: t.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: t.border,
  },
  inlinePromptTitle: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.bold,
    color: t.text.primary,
  },
  inlinePromptSubtitle: {
    fontSize: 11,
    fontFamily: Typography.fontFamily.medium,
    color: t.text.muted,
    marginTop: 1,
  },
  inlinePromptButton: {
    backgroundColor: t.cta.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  inlinePromptButtonText: {
    color: t.cta.onPrimary,
    fontSize: 12,
    fontFamily: Typography.fontFamily.bold,
  },
  availabilitySkeleton: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  availabilitySkeletonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
