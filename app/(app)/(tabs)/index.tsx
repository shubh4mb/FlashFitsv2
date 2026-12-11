import { fetchHomeFeedData } from '@/api/home';
import BrandFooter from '@/components/common/BrandFooter';
import Icon from '@/components/common/Icon';
import PremiumRefreshWrapper from '@/components/common/PremiumRefreshWrapper';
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
import TryGuaranteeBanner from '@/components/sections/TryGuaranteeBanner';
import SlimFreeDeliveryBanner from '@/components/common/SlimFreeDeliveryBanner';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useAddress, DEFAULT_FALLBACK_COORDS } from '@/context/AddressContext';
import { useAuth } from '@/context/AuthContext';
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
  const { isAuthenticated } = useAuth();
  const { selectedGender, selectedSubGender } = useGender();
  const {
    userLocation,
    selectedAddress,
    tbAvailable,
    openAddressModal,
    requestInitialLocation,
  } = useAddress();
  const { setCampaignFromCollections, activeCampaign } = useCampaign();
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

  const targetLat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude ?? DEFAULT_FALLBACK_COORDS.latitude;
  const targetLng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude ?? DEFAULT_FALLBACK_COORDS.longitude;
  const addressId = selectedAddress?._id;

  const loadData = useCallback(async () => {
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
  }, [selectedGender, selectedSubGender, targetLat, targetLng, addressId]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  useEffect(() => {
    requestInitialLocation();
  }, [requestInitialLocation]);


  const handleSeasonalHeroPress = () => {
    if (activeCampaign?.slug) {
      router.push(`/campaign/${activeCampaign.slug}` as any);
      return;
    }
    router.push({
      pathname: '/(app)/search-results',
      params: { sortBy: 'newest', title: 'Christmas Edit' },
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
      <MainHeader scrollY={scrollY} onHeaderLayout={setHeaderHeight} refreshKey={refreshKey} />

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

              {/* Optional non-blocking notice pill if out of service area (only show for unauthenticated / guest users) */}
              {!isAuthenticated && tbAvailable === false && (
                <View style={styles.serviceNoticeContainer}>
                  <Icon name="info" variant="outline" size={18} color={tokens.brand.deep} />
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.serviceNoticeTitle}>Browsing Catalog</Text>
                    <Text style={styles.serviceNoticeSubtitle}>30-min doorstep try-on is active in select zones. Feel free to browse our full collection!</Text>
                  </View>
                </View>
              )}

              {/* Slim Free Delivery & Referral Banner */}
              <SlimFreeDeliveryBanner style={{ marginTop: 2, marginBottom: 6 }} />

              {/* Seasonal Spruce "Christmas Edit" Hero */}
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
                        <Text style={styles.seasonalTagText}>CHRISTMAS EDIT</Text>
                      </View>
                      <Text style={styles.seasonalHeroTitle}>Gifts they can try on first</Text>
                      <Text style={styles.seasonalHeroSub}>
                        At the door in 30 minutes. Keep only what fits.
                      </Text>
                      <View style={styles.seasonalHeroBtn}>
                        <Text style={styles.seasonalHeroBtnText}>Shop the edit</Text>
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
              <FeaturedCollectionsSection collections={collections} />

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
  serviceNoticeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: t.brand.soft,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: t.brand.softLine,
  },
  serviceNoticeTitle: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.bold,
    color: t.brand.deep,
  },
  serviceNoticeSubtitle: {
    fontSize: 11,
    fontFamily: Typography.fontFamily.medium,
    color: t.brand.dark,
    marginTop: 1,
  },
});
