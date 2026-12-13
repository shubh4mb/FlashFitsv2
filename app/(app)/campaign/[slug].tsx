import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  Modal,
  NativeSyntheticEvent,
  NativeScrollEvent,
  ScrollView,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchCollectionDetails } from '@/api/collections';
import { fetchCategories } from '@/api/categories';
import { fetchFilteredProducts } from '@/api/products';
import Icon from '@/components/common/Icon';
import { GarlandLights, HangerTree, Snowcap, Snowflakes } from '@/components/seasonal/SeasonalArt';
import { useAddress } from '@/context/AddressContext';
import { useGender } from '@/context/GenderContext';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import ProductCard from '@/components/common/ProductCard';
import Skeleton from '@/components/common/Skeleton';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const COLUMN_WIDTH = (SCREEN_WIDTH - 44) / 2;

type SortOption = 'relevance' | 'price_low' | 'price_high' | 'newest' | 'trending';

const SORT_OPTIONS: { key: SortOption; label: string }[] = [
  { key: 'relevance', label: 'Featured' },
  { key: 'newest', label: 'Newest First' },
  { key: 'price_low', label: 'Price: Low to High' },
  { key: 'price_high', label: 'Price: High to Low' },
  { key: 'trending', label: 'Popular' },
];

const PRICE_RANGES: { key: string | null; label: string; min?: number; max?: number }[] = [
  { key: null, label: 'All Prices' },
  { key: 'under_999', label: 'Under ₹999', min: 0, max: 999 },
  { key: '1000_1999', label: '₹1,000 - ₹1,999', min: 1000, max: 1999 },
  { key: '2000_2999', label: '₹2,000 - ₹2,999', min: 2000, max: 2999 },
  { key: 'above_3000', label: 'Above ₹3,000', min: 3000, max: 999999 },
];

export default function CampaignScreen() {
  const { slug, title: initialTitle, subCurationId: initialSubCuration } = useLocalSearchParams<{ slug: string; title?: string; subCurationId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { selectedGender } = useGender();
  const { userLocation, selectedAddress, tbAvailable } = useAddress();
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [campaign, setCampaign] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [activeSubTab, setActiveSubTab] = useState(initialSubCuration || 'all');
  const [genderFilter, setGenderFilter] = useState<'Men' | 'Women'>(
    selectedGender === 'Women' ? 'Women' : 'Men'
  );
  const [sortBy, setSortBy] = useState<SortOption>('relevance');
  const [selectedPriceRange, setSelectedPriceRange] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedSubCategoryId, setSelectedSubCategoryId] = useState<string | null>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [isFallbackMode, setIsFallbackMode] = useState(false);
  const [isSortModalVisible, setIsSortModalVisible] = useState(false);
  const [isFilterModalVisible, setIsFilterModalVisible] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [copiedCoupon, setCopiedCoupon] = useState(false);

  // Time remaining countdown calculation
  const [timeLeft, setTimeLeft] = useState<string>('');
  const seasonalFallbackSlugRef = useRef<string | null>(null);
  const isFetchingMoreRef = useRef(false);

  const mergeUniqueProducts = useCallback((prev: any[], next: any[]) => {
    const seen = new Set(prev.map((p) => String(p._id || p.variantId || p.id || '')));
    const uniqueNext = next.filter((p) => {
      const id = String(p._id || p.variantId || p.id || '');
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return [...prev, ...uniqueNext];
  }, []);

  useEffect(() => {
    seasonalFallbackSlugRef.current = null;
    setIsFallbackMode(false);
    setSelectedCategoryId(null);
    setSelectedSubCategoryId(null);
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    fetchCategories()
      .then((res) => {
        if (cancelled) return;
        const all = res?.categories || res?.data?.categories || (Array.isArray(res) ? res : []);
        const active = all.filter((cat: any) => cat.isActive !== false);
        setCategories(active);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const matchesGender = useCallback((cat: any, gender: 'Men' | 'Women') => {
    const genderKey = gender.toUpperCase();
    const genders: string[] = cat.allowedGenders || cat.allowedGender || [];
    if (!Array.isArray(genders) || genders.length === 0) return true;
    return genders.some((g: string) => String(g).toUpperCase() === genderKey);
  }, []);

  const getParentCategoryId = useCallback((cat: any): string | null => {
    const raw = cat.parentId || cat.parentCategory || cat.parent || cat.category;
    if (!raw) return null;
    return typeof raw === 'object' ? String(raw._id || '') : String(raw);
  }, []);

  const visibleCategories = useMemo(() => {
    return categories.filter((cat) => cat.level === 0 && matchesGender(cat, genderFilter));
  }, [categories, genderFilter, matchesGender]);

  const visibleSubCategories = useMemo(() => {
    if (!selectedCategoryId) return [];
    return categories.filter((cat) => {
      if (cat.level !== 1 || !matchesGender(cat, genderFilter)) return false;
      return getParentCategoryId(cat) === String(selectedCategoryId);
    });
  }, [categories, genderFilter, selectedCategoryId, matchesGender, getParentCategoryId]);

  const activePriceObj = useMemo(
    () => PRICE_RANGES.find((p) => p.key === selectedPriceRange) || PRICE_RANGES[0],
    [selectedPriceRange]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedPriceRange) count++;
    if (selectedCategoryId) count++;
    if (selectedSubCategoryId) count++;
    if (activeSubTab !== 'all') count++;
    if (sortBy !== 'relevance') count++;
    return count;
  }, [selectedPriceRange, selectedCategoryId, selectedSubCategoryId, activeSubTab, sortBy]);

  const handleClearAllFilters = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedPriceRange(null);
    setSelectedCategoryId(null);
    setSelectedSubCategoryId(null);
    setActiveSubTab('all');
    setSortBy('relevance');
  };

  const loadSeasonalFallback = useCallback(
    async (pageNum: number, sort: SortOption, gender: 'Men' | 'Women', lat?: number, lng?: number) => {
      const priceRangeParam =
        activePriceObj.min !== undefined && activePriceObj.max !== undefined
          ? [activePriceObj.min, activePriceObj.max]
          : undefined;

      const res = await fetchFilteredProducts({
        page: pageNum,
        limit: 20,
        gender: gender.toUpperCase(),
        sortBy: sort === 'relevance' ? 'newest' : sort,
        priceRange: priceRangeParam,
        selectedCategoryIds: selectedCategoryId ? [selectedCategoryId] : undefined,
        subCategoryIds: selectedSubCategoryId ? [selectedSubCategoryId] : undefined,
        lat,
        lng,
      });

      setIsFallbackMode(true);
      setCampaign((prev: any) => prev || {
        name: initialTitle || 'Christmas Eve',
        slug,
        badgeText: 'CHRISTMAS EVE',
        tagline: 'Party-ready looks at your door in 30 minutes.',
        campaignType: 'seasonal',
      });
      setTotalCount(res?.totalCount || 0);
      setTotalPages(res?.totalPages || 1);
      setPage(res?.page || pageNum);

      const nextProducts = res?.products || [];
      if (pageNum === 1) {
        setProducts(nextProducts);
      } else {
        setProducts(prev => mergeUniqueProducts(prev, nextProducts));
      }
    },
    [initialTitle, slug, activePriceObj, selectedCategoryId, selectedSubCategoryId, mergeUniqueProducts]
  );

  const loadCampaignData = useCallback(async (isRefresh = false, pageNum = 1, subTab = activeSubTab, sort = sortBy, gender = genderFilter) => {
    if (!slug) return;
    try {
      if (pageNum === 1 && !isRefresh) setLoading(true);
      if (pageNum > 1) setLoadingMore(true);

      const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude;
      const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude;

      if (seasonalFallbackSlugRef.current === slug) {
        await loadSeasonalFallback(pageNum, sort, gender, lat, lng);
        return;
      }

      try {
        const res = await fetchCollectionDetails(slug, {
          subCurationId: subTab !== 'all' ? subTab : undefined,
          gender,
          sortBy: sort,
          priceMin: activePriceObj.min,
          priceMax: activePriceObj.max,
          page: pageNum,
          limit: 20,
          lat,
          lng
        });

        if (res) {
          setIsFallbackMode(false);
          setCampaign(res.collection);
          setTotalCount(res.totalCount || 0);
          setTotalPages(res.totalPages || 1);
          setPage(res.page || 1);

          if (pageNum === 1) {
            setProducts(res.products || []);
          } else {
            setProducts(prev => mergeUniqueProducts(prev, res.products || []));
          }
          return;
        }
      } catch (collError: any) {
        const isSeasonalRoute = isSeasonal || slug === 'christmas-eve' || slug === 'christmas-edit';
        if (!isSeasonalRoute) {
          throw collError;
        }
        seasonalFallbackSlugRef.current = slug;
        await loadSeasonalFallback(pageNum, sort, gender, lat, lng);
        return;
      }

      if (isSeasonal || slug === 'christmas-eve' || slug === 'christmas-edit') {
        seasonalFallbackSlugRef.current = slug;
        await loadSeasonalFallback(pageNum, sort, gender, lat, lng);
      }
    } catch (error) {
      console.error('Error loading campaign:', error);
    } finally {
      isFetchingMoreRef.current = false;
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, [slug, selectedAddress, userLocation, activeSubTab, sortBy, genderFilter, activePriceObj, isSeasonal, loadSeasonalFallback, mergeUniqueProducts]);

  useEffect(() => {
    loadCampaignData(false, 1, activeSubTab, sortBy, genderFilter);
  }, [loadCampaignData, activeSubTab, sortBy, genderFilter]);

  // Countdown timer effect
  useEffect(() => {
    if (!campaign?.schedule?.endDate) return;

    const interval = setInterval(() => {
      const end = new Date(campaign.schedule.endDate).getTime();
      const now = new Date().getTime();
      const diff = end - now;

      if (diff <= 0) {
        setTimeLeft('Sale Ended');
        clearInterval(interval);
      } else {
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        setTimeLeft(days > 0 ? `${days}d ${hours}h left` : `${hours}h ${mins}m left`);
      }
    }, 60000);

    return () => clearInterval(interval);
  }, [campaign?.schedule?.endDate]);

  const handleSubTabChange = (tabId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveSubTab(tabId);
  };

  const handleGenderChange = (gender: 'Men' | 'Women') => {
    if (gender === genderFilter) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedCategoryId(null);
    setSelectedSubCategoryId(null);
    setGenderFilter(gender);
  };

  const handleCopyCoupon = async (code: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await Clipboard.setStringAsync(code);
    setCopiedCoupon(true);
    setTimeout(() => setCopiedCoupon(false), 3000);
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadCampaignData(true, 1, activeSubTab, sortBy);
  };

  const handleLoadMore = () => {
    if (isFetchingMoreRef.current || loadingMore || page >= totalPages) return;
    isFetchingMoreRef.current = true;
    loadCampaignData(false, page + 1, activeSubTab, sortBy);
  };

  const campaignTheme = campaign?.theme || {};
  const primaryColor = campaignTheme.primaryColor || tokens.cta.primary;
  const gradientStart = campaignTheme.bgGradientStart || (isSeasonal ? tokens.hero.a : tokens.brand.soft);
  const gradientEnd = campaignTheme.bgGradientEnd || (isSeasonal ? tokens.hero.b : tokens.bg);
  const bannerUrl = campaign?.banner?.imageUrl || campaign?.heroBanner?.imageUrl;

  const subCurations = useMemo(() => {
    const list: { id: string; label: string; [key: string]: any }[] = [{ id: 'all', label: 'All Fits' }];
    if (campaign?.subCurations && Array.isArray(campaign.subCurations)) {
      // Exclude any subCuration that already has id === 'all' to avoid duplicates
      const filtered = campaign.subCurations.filter((s: any) => s && s.id !== 'all');
      list.push(...filtered);
    }
    return list;
  }, [campaign?.subCurations]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(app)/(tabs)' as any);
    }
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      <TouchableOpacity
        onPress={handleBack}
        style={[styles.backBtn, { top: insets.top + 8 }]}
        activeOpacity={0.8}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Icon name="back" size={24} color={tokens.text.primary} />
      </TouchableOpacity>

      <ScrollView
        showsVerticalScrollIndicator={false}
        onScroll={({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 200) {
            handleLoadMore();
          }
        }}
        scrollEventThrottle={16}
      >
        {/* Festive Header / Hero Section */}
        <LinearGradient
          colors={[gradientStart, gradientEnd, tokens.bg]}
          style={[styles.heroContainer, { paddingTop: insets.top + 48 }]}
        >
          {isSeasonal && !bannerUrl ? (
            <>
              <Snowflakes />
              <GarlandLights count={9} height={28} />
            </>
          ) : null}
          {bannerUrl ? (
            <View style={styles.bannerWrapper}>
              <Image 
                source={{ uri: optimizeCloudinaryUrl(bannerUrl, 'HERO') }} 
                style={styles.bannerImage} 
                contentFit="cover"
                transition={400}
              />
              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.6)']}
                style={styles.bannerOverlay}
              />
              <View style={styles.bannerContent}>
                {campaign?.badgeText ? (
                  <View style={[styles.badgePill, { backgroundColor: primaryColor }]}>
                    <Text style={styles.badgeText}>{campaign.badgeText}</Text>
                  </View>
                ) : null}
                <Text style={styles.bannerTitle}>{campaign?.name || initialTitle || 'Festive Collection'}</Text>
                {campaign?.tagline ? (
                  <Text style={styles.bannerSubtitle}>{campaign.tagline}</Text>
                ) : null}
              </View>
            </View>
          ) : (
            <View style={styles.plainHeader}>
              <View style={[styles.plainHeaderContent, isSeasonal && { alignItems: 'center' }]}>
                {isSeasonal ? (
                  <View style={{ marginBottom: 8 }}>
                    <HangerTree width={104} />
                  </View>
                ) : null}
                {campaign?.badgeText ? (
                  <View style={[styles.badgePill, { backgroundColor: primaryColor }]}>
                    <Text style={styles.badgeText}>{campaign.badgeText}</Text>
                  </View>
                ) : null}
                <Text style={[styles.plainTitle, isSeasonal && { color: tokens.hero.ink, textAlign: 'center' }]}>
                  {campaign?.name || initialTitle || (isSeasonal ? 'The Christmas Edit' : 'Festive Collection')}
                </Text>
                {campaign?.tagline ? (
                  <Text style={[styles.plainSubtitle, isSeasonal && { color: tokens.hero.muted, textAlign: 'center' }]}>
                    {campaign.tagline}
                  </Text>
                ) : null}
              </View>
            </View>
          )}
          {isSeasonal && !bannerUrl ? (
            <View style={{ marginTop: 8 }}>
              <Snowcap height={14} />
            </View>
          ) : null}

          {/* Countdown & Guarantee Strip */}
          <View style={styles.guaranteeStrip}>
            <View style={styles.guaranteeItem}>
              <Icon name="flash" variant="filled" size={14} color={tokens.status.warn} />
              <Text style={styles.guaranteeText}>
                {tbAvailable === false ? 'FlashFits Doorstep Delivery Available' : '30-Min Doorstep Try & Buy Available'}
              </Text>
            </View>
            {timeLeft ? (
              <View style={styles.timerBadge}>
                <Icon name="clock" size={12} color={tokens.status.warn} />
                <Text style={styles.timerText}>{timeLeft}</Text>
              </View>
            ) : null}
          </View>

          {/* Attached Coupon Banner */}
          {campaign?.attachedOffer && (
            <View style={styles.couponCard}>
              <View style={styles.couponLeft}>
                <View style={styles.couponIconCircle}>
                  <MaterialCommunityIcons name="ticket-percent" size={20} color={tokens.status.warn} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.couponTitle}>
                    {campaign.attachedOffer.discountType === 'percentage' 
                      ? `Flat ${campaign.attachedOffer.discountValue}% OFF`
                      : `₹${campaign.attachedOffer.discountValue} OFF`}
                  </Text>
                  <Text style={styles.couponSubtitle}>
                    Use code <Text style={{ fontWeight: '800', color: tokens.status.warn }}>{campaign.attachedOffer.couponCode}</Text> at checkout
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => handleCopyCoupon(campaign.attachedOffer.couponCode)}
                style={[styles.copyBtn, copiedCoupon && styles.copiedBtn]}
              >
                <Text style={[styles.copyBtnText, copiedCoupon && { color: tokens.status.ok }]}>
                  {copiedCoupon ? 'APPLIED ✓' : 'TAP TO COPY'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Sub-Curation Mood Tabs */}
          {subCurations.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.subTabsContainer}
            >
              {subCurations.map((tab, idx) => {
                const isSelected = activeSubTab === tab.id;
                return (
                  <TouchableOpacity
                    key={`${tab.id || 'tab'}-${idx}`}
                    onPress={() => handleSubTabChange(tab.id)}
                    style={[
                      styles.subTabPill,
                      isSelected && { backgroundColor: primaryColor, borderColor: primaryColor }
                    ]}
                  >
                    <Text
                      style={[
                        styles.subTabText,
                        isSelected && { color: tokens.cta.onPrimary, fontWeight: '800' }
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </LinearGradient>

        {/* Gender Filter (Men / Women) */}
        <View style={styles.genderToggleRow}>
          {(['Men', 'Women'] as const).map((g) => {
            const isSelected = genderFilter === g;
            return (
              <TouchableOpacity
                key={g}
                activeOpacity={0.8}
                onPress={() => handleGenderChange(g)}
                style={[
                  styles.genderPill,
                  isSelected && { backgroundColor: primaryColor, borderColor: primaryColor },
                ]}
              >
                <Text
                  style={[
                    styles.genderPillText,
                    isSelected && { color: tokens.cta.onPrimary, fontWeight: '800' },
                  ]}
                >
                  {g}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Results Bar */}
        <View style={styles.resultsBar}>
          <Text style={styles.resultsCountText}>
            {totalCount} {totalCount === 1 ? 'Fit Available' : 'Fits Available'}
          </Text>

          {/* Sort & Filter Actions */}
          <View style={styles.sortContainer}>
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setIsSortModalVisible(true);
              }}
              style={styles.sortButton}
              activeOpacity={0.75}
            >
              <Icon name="sort" size={14} color={tokens.text.secondary} />
              <Text style={styles.sortButtonText}>
                {SORT_OPTIONS.find((o) => o.key === sortBy)?.label || 'Sort'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setIsFilterModalVisible(true);
              }}
              style={[
                styles.sortButton,
                activeFilterCount > 0 && { backgroundColor: primaryColor },
              ]}
              activeOpacity={0.75}
            >
              <Icon
                name="options-outline"
                size={14}
                color={activeFilterCount > 0 ? tokens.cta.onPrimary : tokens.text.secondary}
              />
              <Text
                style={[
                  styles.sortButtonText,
                  activeFilterCount > 0 && { color: tokens.cta.onPrimary },
                ]}
              >
                Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Product Grid */}
        <View style={[styles.gridContainer, { paddingBottom: Math.max(96, insets.bottom + 76) }]}>
          {loading ? (
            <View style={styles.skeletonGrid}>
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <View key={i} style={{ width: COLUMN_WIDTH, marginBottom: 16 }}>
                  <Skeleton width={COLUMN_WIDTH} height={230} borderRadius={16} style={{ marginBottom: 8 }} />
                  <Skeleton width={COLUMN_WIDTH * 0.8} height={16} borderRadius={6} style={{ marginBottom: 4 }} />
                  <Skeleton width={COLUMN_WIDTH * 0.5} height={14} borderRadius={6} />
                </View>
              ))}
            </View>
          ) : products.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Icon name="shirt" size={48} color={tokens.borderStrong} />
              <Text style={styles.emptyTitle}>No fits found for this filter</Text>
              <Text style={styles.emptySubtitle}>Try adjusting your filters or check back shortly</Text>
              <TouchableOpacity
                onPress={handleClearAllFilters}
                style={[styles.resetBtn, { backgroundColor: primaryColor }]}
              >
                <Text style={styles.resetBtnText}>Reset Filters</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.productsWrap}>
              {products.map((item, idx) => (
                <View key={`${item._id || item.variantId || 'item'}-${idx}`} style={styles.productCardWrapper}>
                  <ProductCard
                    product={item}
                    width={COLUMN_WIDTH}
                    isNearby={item.isInstantBuyable || item.isNearby}
                    isOnline={item.isOnline !== false}
                    onPress={() => {
                      router.push({
                        pathname: '/(app)/product/[id]' as any,
                        params: { 
                          id: item._id || item.id, 
                          fromExplore: (item.isInstantBuyable || item.isNearby) ? 'false' : 'true',
                          variantId: item.variantId || undefined
                        },
                      });
                    }}
                  />
                </View>
              ))}
            </View>
          )}

          {loadingMore && (
            <View style={{ paddingVertical: 20, alignItems: 'center' }}>
              <ActivityIndicator size="small" color={primaryColor} />
            </View>
          )}
        </View>
      </ScrollView>

      {/* Fixed Floating Filter & Sort Button */}
      <TouchableOpacity
        style={[
          styles.floatingFilterBtn,
          { bottom: Math.max(24, insets.bottom + 16), backgroundColor: primaryColor },
        ]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setIsFilterModalVisible(true);
        }}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Filter and sort products"
      >
        <Icon name="options-outline" size={22} color={tokens.cta.onPrimary} />
        {activeFilterCount > 0 && (
          <View style={[styles.floatingFilterBadge, { backgroundColor: tokens.accent.primary }]}>
            <Text style={styles.floatingFilterBadgeText}>{activeFilterCount}</Text>
          </View>
        )}
      </TouchableOpacity>

      {/* Sort Modal */}
      <Modal
        visible={isSortModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsSortModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setIsSortModalVisible(false)}
        >
          <View
            style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 12) }]}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Sort By</Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setIsSortModalVisible(false)}
                activeOpacity={0.7}
              >
                <Icon name="close" size={18} color={tokens.text.primary} />
              </TouchableOpacity>
            </View>

            <View>
              {SORT_OPTIONS.map((opt) => {
                const isSelected = sortBy === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={styles.sortOption}
                    activeOpacity={0.7}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSortBy(opt.key);
                      setIsSortModalVisible(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.sortOptionText,
                        isSelected && { color: primaryColor, fontFamily: Typography.fontFamily.bold },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    {isSelected && <Icon name="checkmark-circle" size={20} color={primaryColor} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Filter & Sort Modal */}
      <Modal
        visible={isFilterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsFilterModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setIsFilterModalVisible(false)}
          />
          <View style={[styles.modalContent, { maxHeight: '84%', paddingBottom: Math.max(24, insets.bottom + 12) }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Filter &amp; Sort</Text>
                <Text style={styles.modalSubtitle}>
                  {totalCount} {totalCount === 1 ? 'fit' : 'fits'} available
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setIsFilterModalVisible(false)}
                activeOpacity={0.7}
              >
                <Icon name="close" size={18} color={tokens.text.primary} />
              </TouchableOpacity>
            </View>

            {/* Fixed Men / Women Switcher at top */}
            <View style={styles.modalFixedGenderWrap}>
              <View style={styles.modalGenderTrack}>
                {(['Men', 'Women'] as const).map((g) => {
                  const isSelected = genderFilter === g;
                  return (
                    <TouchableOpacity
                      key={g}
                      style={[
                        styles.modalGenderTab,
                        isSelected && { backgroundColor: primaryColor },
                      ]}
                      onPress={() => handleGenderChange(g)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.modalGenderTabText,
                          isSelected && { color: tokens.cta.onPrimary, fontFamily: Typography.fontFamily.bold },
                        ]}
                      >
                        {g}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <ScrollView style={styles.modalFilterScroll} showsVerticalScrollIndicator={false}>
              {/* Categories & Sub-Categories (Seasonal fallback, reactive to Men / Women) */}
              {isFallbackMode && visibleCategories.length > 0 && (
                <>
                  <Text style={styles.filterSectionHeading}>CATEGORIES ({genderFilter.toUpperCase()})</Text>
                  <View style={styles.filterTagsWrap}>
                    <TouchableOpacity
                      style={[
                        styles.filterChip,
                        !selectedCategoryId && { backgroundColor: primaryColor, borderColor: primaryColor },
                      ]}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSelectedCategoryId(null);
                        setSelectedSubCategoryId(null);
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.filterChipText, !selectedCategoryId && styles.filterChipTextActive]}>
                        All Categories
                      </Text>
                    </TouchableOpacity>
                    {visibleCategories.map((cat) => {
                      const isSelected = selectedCategoryId === cat._id;
                      return (
                        <TouchableOpacity
                          key={cat._id}
                          style={[
                            styles.filterChip,
                            isSelected && { backgroundColor: primaryColor, borderColor: primaryColor },
                          ]}
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            setSelectedCategoryId(isSelected ? null : cat._id);
                            setSelectedSubCategoryId(null);
                          }}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                            {cat.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              {isFallbackMode && visibleSubCategories.length > 0 && (
                <>
                  <Text style={[styles.filterSectionHeading, { marginTop: 22 }]}>SUB-CATEGORIES</Text>
                  <View style={styles.filterTagsWrap}>
                    <TouchableOpacity
                      style={[
                        styles.filterChip,
                        !selectedSubCategoryId && { backgroundColor: primaryColor, borderColor: primaryColor },
                      ]}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSelectedSubCategoryId(null);
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.filterChipText, !selectedSubCategoryId && styles.filterChipTextActive]}>
                        All Sub-Categories
                      </Text>
                    </TouchableOpacity>
                    {visibleSubCategories.map((sub) => {
                      const isSelected = selectedSubCategoryId === sub._id;
                      return (
                        <TouchableOpacity
                          key={sub._id}
                          style={[
                            styles.filterChip,
                            isSelected && { backgroundColor: primaryColor, borderColor: primaryColor },
                          ]}
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            setSelectedSubCategoryId(isSelected ? null : sub._id);
                          }}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                            {sub.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              {/* Sub-Curations (Server collection) */}
              {!isFallbackMode && subCurations.length > 1 && (
                <>
                  <Text style={styles.filterSectionHeading}>COLLECTIONS</Text>
                  <View style={styles.filterTagsWrap}>
                    {subCurations.map((tab, idx) => {
                      const isSelected = activeSubTab === tab.id;
                      return (
                        <TouchableOpacity
                          key={`${tab.id || 'tab'}-${idx}`}
                          style={[
                            styles.filterChip,
                            isSelected && { backgroundColor: primaryColor, borderColor: primaryColor },
                          ]}
                          onPress={() => handleSubTabChange(tab.id)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                            {tab.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              {/* Sort By */}
              <Text
                style={[
                  styles.filterSectionHeading,
                  ((isFallbackMode && (visibleCategories.length > 0 || visibleSubCategories.length > 0)) ||
                    (!isFallbackMode && subCurations.length > 1)) && { marginTop: 22 },
                ]}
              >
                SORT BY
              </Text>
              <View style={styles.filterTagsWrap}>
                {SORT_OPTIONS.map((opt) => {
                  const isSelected = sortBy === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[
                        styles.filterChip,
                        isSelected && { backgroundColor: primaryColor, borderColor: primaryColor },
                      ]}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSortBy(opt.key);
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Price Range */}
              <Text style={[styles.filterSectionHeading, { marginTop: 22 }]}>PRICE RANGE</Text>
              <View style={styles.filterTagsWrap}>
                {PRICE_RANGES.map((pr) => {
                  const isSelected = selectedPriceRange === pr.key;
                  return (
                    <TouchableOpacity
                      key={pr.label}
                      style={[
                        styles.filterChip,
                        isSelected && { backgroundColor: primaryColor, borderColor: primaryColor },
                      ]}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSelectedPriceRange(pr.key);
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                        {pr.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={{ height: 16 }} />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.modalResetBtn, activeFilterCount === 0 && { opacity: 0.5 }]}
                onPress={handleClearAllFilters}
                activeOpacity={0.7}
                disabled={activeFilterCount === 0}
              >
                <Text style={styles.modalResetBtnText}>Clear All</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalApplyBtn, { backgroundColor: primaryColor }]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setIsFilterModalVisible(false);
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.modalApplyBtnText}>
                  Show {totalCount} {totalCount === 1 ? 'Fit' : 'Fits'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: t.bg,
  },
  backBtn: {
    position: 'absolute',
    left: 16,
    zIndex: 50,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: t.text.matte,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 5,
  },
  heroContainer: {
    paddingBottom: 16,
  },
  bannerWrapper: {
    marginHorizontal: 16,
    borderRadius: 24,
    height: 200,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: t.text.matte,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  bannerOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  bannerContent: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
  },
  badgePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 6,
  },
  badgeText: {
    color: t.cta.onPrimary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  bannerTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: t.hero.ink,
    textTransform: 'uppercase',
    letterSpacing: -0.5,
  },
  bannerSubtitle: {
    fontSize: 12,
    color: t.hero.muted,
    fontWeight: '600',
    marginTop: 2,
  },
  plainHeader: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
  },
  plainHeaderContent: {
    alignItems: 'flex-start',
  },
  plainTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: t.text.primary,
    textTransform: 'uppercase',
    letterSpacing: -0.5,
  },
  plainSubtitle: {
    fontSize: 13,
    color: t.status.warn,
    fontWeight: '700',
    marginTop: 3,
  },
  guaranteeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 12,
  },
  guaranteeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  guaranteeText: {
    fontSize: 11,
    fontWeight: '700',
    color: t.text.secondary,
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: t.status.warnSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  timerText: {
    fontSize: 10,
    fontWeight: '800',
    color: t.status.warn,
  },
  couponCard: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: t.surface,
    borderRadius: 18,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: t.border,
    shadowColor: t.text.matte,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  couponLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  couponIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: t.status.warnSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: t.text.primary,
  },
  couponSubtitle: {
    fontSize: 10,
    color: t.text.muted,
    marginTop: 1,
  },
  copyBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: t.status.warnSoft,
  },
  copiedBtn: {
    backgroundColor: t.status.okSoft,
  },
  copyBtnText: {
    fontSize: 10,
    fontWeight: '900',
    color: t.status.warn,
    letterSpacing: 0.5,
  },
  subTabsContainer: {
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 8,
  },
  subTabPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
  },
  subTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: t.text.secondary,
  },
  genderToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  genderPill: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
  },
  genderPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: t.text.secondary,
  },
  resultsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  resultsCountText: {
    fontSize: 12,
    fontWeight: '800',
    color: t.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sortContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    backgroundColor: t.surfaceAlt,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: t.border,
  },
  sortButtonText: {
    fontSize: 11,
    fontWeight: '700',
    color: t.text.secondary,
  },
  gridContainer: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  productsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  productCardWrapper: {
    width: COLUMN_WIDTH,
    marginBottom: 16,
  },
  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  emptyContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: t.text.secondary,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 12,
    color: t.text.faint,
    marginTop: 4,
    textAlign: 'center',
  },
  resetBtn: {
    marginTop: 18,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 14,
  },
  resetBtnText: {
    color: t.cta.onPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  floatingFilterBtn: {
    position: 'absolute',
    right: 20,
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
    shadowColor: t.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 8,
  },
  floatingFilterBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderWidth: 2,
    borderColor: t.surface,
  },
  floatingFilterBadgeText: {
    color: t.cta.onPrimary,
    fontSize: 10,
    fontFamily: Typography.fontFamily.bold,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: t.overlay,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: t.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: t.borderStrong,
    alignSelf: 'center',
    marginBottom: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  modalTitle: {
    fontSize: 17,
    color: t.text.primary,
    fontFamily: Typography.fontFamily.bold,
  },
  modalSubtitle: {
    fontSize: 11.5,
    color: t.text.secondary,
    fontFamily: Typography.fontFamily.medium,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: t.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFilterScroll: {
    maxHeight: 400,
  },
  modalFixedGenderWrap: {
    paddingBottom: 14,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: t.border,
  },
  modalGenderTrack: {
    flexDirection: 'row',
    backgroundColor: t.surfaceAlt,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  modalGenderTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalGenderTabText: {
    fontSize: 13,
    color: t.text.secondary,
    fontFamily: Typography.fontFamily.semiBold,
  },
  sortOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: t.border,
  },
  sortOptionText: {
    fontSize: 13.5,
    color: t.text.secondary,
    fontFamily: Typography.fontFamily.medium,
  },
  filterSectionHeading: {
    fontSize: 11.5,
    letterSpacing: 0.8,
    color: t.text.secondary,
    fontFamily: Typography.fontFamily.bold,
    marginBottom: 10,
  },
  filterTagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 100,
    backgroundColor: t.bg,
    borderWidth: 1,
    borderColor: t.border,
  },
  filterChipText: {
    fontSize: 11.5,
    color: t.text.secondary,
    fontFamily: Typography.fontFamily.medium,
  },
  filterChipTextActive: {
    color: t.cta.onPrimary,
    fontFamily: Typography.fontFamily.bold,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: t.border,
    marginTop: 8,
  },
  modalResetBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: t.surfaceAlt,
    alignItems: 'center',
  },
  modalResetBtnText: {
    fontSize: 13,
    color: t.text.secondary,
    fontFamily: Typography.fontFamily.semiBold,
  },
  modalApplyBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalApplyBtnText: {
    fontSize: 13,
    color: t.cta.onPrimary,
    fontFamily: Typography.fontFamily.bold,
  },
});
