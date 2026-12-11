import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AnimatedReanimated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useGender } from '@/context/GenderContext';
import { fetchCategories } from '@/api/categories';
import Icon from '@/components/common/Icon';
import { GiftIcon } from '@/components/seasonal/SeasonalArt';
import MainHeader from '@/components/layout/MainHeader';
import KidsComingSoonSection from '@/components/sections/KidsComingSoonSection';
import { ThemedView } from '@/components/common/themed-view';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import * as Haptics from 'expo-haptics';
import Skeleton from '@/components/common/Skeleton';
import CustomRefreshControl from '@/components/common/CustomRefreshControl';
import PremiumRefreshWrapper from '@/components/common/PremiumRefreshWrapper';
import { FlashList } from '@shopify/flash-list';
import { LinearGradient } from 'expo-linear-gradient';

const AnimatedFlashList = Animated.createAnimatedComponent(FlashList);

const CategoriesSkeleton = ({ headerHeight }: { headerHeight: number }) => {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.container}>
      <View style={[styles.mainContent, { paddingTop: headerHeight }]}>
        <View style={styles.sidebar}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <View key={i} style={styles.sidebarItem}>
              <Skeleton width={56} height={56} borderRadius={8} style={{ marginBottom: 6 }} />
              <Skeleton width={50} height={12} />
            </View>
          ))}
        </View>
        <View style={styles.productsContainer}>
          <Skeleton width={100} height={20} style={{ marginBottom: 16 }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[1, 2, 3, 4].map((i) => (
              <View key={i} style={{ marginBottom: 16 }}>
                <Skeleton width={cardSize} height={cardSize} borderRadius={12} style={{ marginBottom: 6 }} />
                <Skeleton width={cardSize * 0.8} height={12} />
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const productsAreaWidth = SCREEN_WIDTH * (2 / 3);
// Provide 24px container padding + 8px gap between 2 columns = 32px subtracted
const cardSize = (productsAreaWidth - 32) / 2; 

interface Category {
  _id: string;
  name: string;
  slug: string;
  parentId: string | null;
  level: number;
  allowedGenders: string[];
  allowedGender?: string[];
  logo?: { url: string };
  logos?: {
    MEN?: { url: string };
    WOMEN?: { url: string };
    KIDS?: { url: string };
  };
  image?: { url: string };
  isTriable?: boolean;
  hasProducts?: boolean;
  productGenders?: string[];
  productCount?: number;
}

export default function CategoriesScreen() {
  const { categoryId } = useLocalSearchParams<{ categoryId?: string }>();
  const { selectedGender, selectedSubGender } = useGender();
  const router = useRouter();
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);
  
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [selectedMainId, setSelectedMainId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const scrollY = React.useRef(new Animated.Value(0)).current;

  const onRefresh = async () => {
    setRefreshing(true);
    setRefreshKey(prev => prev + 1);
    await loadCategories();
    setRefreshing(false);
  };

  useEffect(() => {
    loadCategories();
  }, [refreshKey]);

  const loadCategories = async () => {
    try {
      setLoading(true);
      const response = await fetchCategories({ includeProductInfo: true });
      const categoriesList = response?.categories || response?.data?.categories || [];
      setAllCategories(categoriesList);

      const backendGender = selectedGender.toUpperCase();
      const initialMain = categoriesList.find(
        (c: Category) => c.level === 0 && (c.allowedGenders || (c as any).allowedGender || []).includes(backendGender)
      );
      if (initialMain) {
        setSelectedMainId(initialMain._id);
      }
    } catch (error) {
      console.error('Failed to load categories:', error);
    } finally {
      setLoading(false);
    }
  };

  const isMatchingGender = (gendersList?: string[]) => {
    if (!gendersList || gendersList.length === 0) return false;
    const backendGender = selectedGender.toUpperCase();
    if (backendGender === 'KIDS') {
      return gendersList.some(g => ['KIDS', 'BOYS', 'GIRLS'].includes(g.toUpperCase()));
    }
    return gendersList.includes(backendGender);
  };

  const hasMatchingProduct = (cat: Category) => {
    // If backend provided productGenders array, check if current gender has products in this category
    if (cat.productGenders && cat.productGenders.length > 0) {
      return isMatchingGender(cat.productGenders);
    }
    // If hasProducts is explicitly false, it is out of stock
    if (cat.hasProducts === false) {
      return false;
    }
    return true;
  };

  const mainCategories = useMemo(() => {
    const backendGender = selectedGender.toUpperCase();
    return allCategories.filter(
      c => c.level === 0 && (c.allowedGenders || (c as any).allowedGender || []).includes(backendGender)
    );
  }, [allCategories, selectedGender]);

  const subCategories = useMemo(() => {
    if (!selectedMainId) return [];
    return allCategories.filter(c => {
      if (c.parentId !== selectedMainId) return false;
      const allowed = c.allowedGenders || (c as any).allowedGender || [];
      return isMatchingGender(allowed);
    });
  }, [allCategories, selectedMainId, selectedGender]);

  useEffect(() => {
    if (categoryId && allCategories.length > 0) {
      const target = allCategories.find(c => c._id === categoryId);
      if (target) {
        if (target.level === 0) {
          setSelectedMainId(target._id);
          return;
        } else if (target.parentId) {
          setSelectedMainId(target.parentId);
          return;
        }
      }
    }

    const isCurrentValid = mainCategories.some(c => c._id === selectedMainId);
    if (!isCurrentValid && mainCategories.length > 0) {
      setSelectedMainId(mainCategories[0]._id);
    }
  }, [categoryId, selectedGender, mainCategories, allCategories]);

  const sidebarScrollRef = useRef<ScrollView>(null);
  const sidebarHeightRef = useRef(0);
  const itemLayoutsRef = useRef<Record<string, { y: number; height: number }>>({});
  const indicatorY = useSharedValue(0);
  const indicatorHeight = useSharedValue(0);
  const indicatorOpacity = useSharedValue(0);

  const animatedSidebarIndicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: indicatorY.value }],
    height: indicatorHeight.value,
    opacity: indicatorOpacity.value,
  }));

  const syncSidebarToCategory = useCallback((id: string | null) => {
    if (!id) return;
    const layout = itemLayoutsRef.current[id];
    if (!layout) return;
    indicatorY.value = withTiming(layout.y, { duration: 220 });
    indicatorHeight.value = withTiming(layout.height, { duration: 220 });
    indicatorOpacity.value = withTiming(1, { duration: 150 });

    if (sidebarHeightRef.current > 0) {
      const targetY = Math.max(0, layout.y - Math.max(0, (sidebarHeightRef.current - layout.height) / 2));
      sidebarScrollRef.current?.scrollTo({ y: targetY, animated: true });
    }
  }, []);

  useEffect(() => {
    syncSidebarToCategory(selectedMainId);
  }, [selectedMainId, syncSidebarToCategory]);

  const handleSidebarPress = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    scrollY.setValue(0);
    setSelectedMainId(id);
  };

  const getLogoUrl = (item: Category): string | null => {
    const backendGender = selectedGender.toUpperCase() as keyof NonNullable<Category['logos']>;
    const url = item.logos?.[backendGender]?.url || item.logo?.url || item.image?.url;
    if (typeof url === 'string' && url.trim().length > 0) {
      return url.trim();
    }
    return null;
  };

  const handleSubcategoryPress = (subCatName: string, subCategoryId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    let targetGender: string | undefined = undefined;
    if (selectedGender === 'Kids') {
      if (selectedSubGender === 'Boys') targetGender = 'BOYS';
      else if (selectedSubGender === 'Girls') targetGender = 'GIRLS';
      else targetGender = undefined;
    } else {
      targetGender = selectedGender.toUpperCase();
    }
    router.push({
      pathname: '/search-results' as any,
      params: {
        subCategoryId: subCategoryId,
        gender: targetGender,
      },
    });
  };

  if (loading) {
    return <CategoriesSkeleton headerHeight={headerHeight || 120} />;
  }

  return (
    <ThemedView style={styles.container}>
      <MainHeader hideCategories={true} onHeaderLayout={setHeaderHeight} refreshKey={refreshKey} />
      
      <CustomRefreshControl 
        scrollY={scrollY} 
        refreshing={refreshing} 
        onRefresh={onRefresh} 
      />

      <View style={[styles.mainContent, { paddingTop: headerHeight }]}>
        {selectedGender === 'Kids' ? (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingBottom: 100 }}>
            <KidsComingSoonSection tabType="categories" onRefresh={onRefresh} refreshing={refreshing} />
          </ScrollView>
        ) : (
          <>
            {/* Left Sidebar */}
            <ScrollView
              ref={sidebarScrollRef}
              style={styles.sidebar}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 150, position: 'relative' }}
              onLayout={(e) => {
                sidebarHeightRef.current = e.nativeEvent.layout.height;
                syncSidebarToCategory(selectedMainId);
              }}
            >
              <AnimatedReanimated.View
                pointerEvents="none"
                style={[styles.sidebarGlider, animatedSidebarIndicatorStyle]}
              />
          {mainCategories.map((cat) => {
            const isActive = selectedMainId === cat._id;
            return (
              <TouchableOpacity
                key={cat._id}
                style={styles.sidebarItem}
                onLayout={(e) => {
                  const { y, height } = e.nativeEvent.layout;
                  itemLayoutsRef.current[cat._id] = { y, height };
                  if (cat._id === selectedMainId) {
                    syncSidebarToCategory(cat._id);
                  }
                }}
                onPress={() => handleSidebarPress(cat._id)}
              >
                {getLogoUrl(cat) ? (
                  <Image
                    source={{ uri: optimizeCloudinaryUrl(getLogoUrl(cat)!, 'THUMB') }}
                    style={styles.sidebarImage}
                    contentFit="contain"
                    recyclingKey={cat._id}
                  />
                ) : (
                  <View style={[styles.sidebarImage, styles.placeholderImageContainer]}>
                    <Icon name="shirt" size={24} color={tokens.borderStrong} />
                  </View>
                )}
                <Text
                  style={[
                    styles.sidebarText,
                    isActive && { color: tokens.text.matte, fontFamily: Typography.fontFamily.bold, fontWeight: '700' }
                  ]}
                  numberOfLines={2}
                >
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Right Content - 2 Column Grid */}
        <View style={styles.productsContainer}>
        <PremiumRefreshWrapper
          scrollY={scrollY}
          refreshing={refreshing}
          onRefresh={onRefresh}
        >
          <AnimatedFlashList
            key={selectedMainId || 'subcat_grid'}
            extraData={selectedMainId}
            data={subCategories}
            keyExtractor={(item: any) => `${selectedMainId}_${item._id}`}
            numColumns={2}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            scrollEventThrottle={16}
            ListHeaderComponent={() => (
              <View style={{ marginBottom: 14 }}>
                <LinearGradient
                  colors={isSeasonal ? [tokens.hero.a, tokens.hero.b] : [tokens.brand.soft, tokens.brand.softLine]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.bannerCard}
                >
                  <View style={styles.bannerInnerRow}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.bannerTitle}>
                        {isSeasonal ? 'The Christmas gift guide' : 'Upgrade Your Everyday Style'}
                      </Text>
                      <TouchableOpacity
                        style={styles.bannerBtn}
                        activeOpacity={0.85}
                        onPress={() => {
                          const currentCat = mainCategories.find(c => c._id === selectedMainId);
                          if (currentCat) {
                            router.push({
                              pathname: '/search-results' as any,
                              params: { q: currentCat.name, gender: selectedGender.toUpperCase() },
                            });
                          }
                        }}
                      >
                        <Text style={styles.bannerBtnText}>EXPLORE NOW</Text>
                      </TouchableOpacity>
                    </View>
                    {isSeasonal ? <GiftIcon size={36} /> : null}
                  </View>
                </LinearGradient>

                <Text style={styles.sectionTitle}>
                  {mainCategories.find(c => c._id === selectedMainId)?.name || 'Categories'}
                </Text>
              </View>
            )}
            ListEmptyComponent={() => (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No subcategories found</Text>
              </View>
            )}
            renderItem={({ item, index }: { item: any, index: number }) => {
              const isAvailable = hasMatchingProduct(item);
              const logoUrl = getLogoUrl(item);

              return (
                <TouchableOpacity
                  style={[
                    styles.productCard, 
                    { 
                      width: cardSize, 
                      height: cardSize + 40,
                      marginBottom: 16,
                      marginLeft: index % 2 === 1 ? 8 : 0,
                      opacity: isAvailable ? 1 : 0.5,
                    }
                  ]}
                  disabled={!isAvailable}
                  onPress={() => handleSubcategoryPress(item.name, item._id)}
                  activeOpacity={0.8}
                >
                  <View style={{ position: 'relative' }}>
                    {logoUrl ? (
                      <Image 
                        source={{ uri: optimizeCloudinaryUrl(logoUrl, 'THUMB') }} 
                        recyclingKey={`${item._id}_${selectedGender}_${selectedMainId}`}
                        style={[styles.productImage, { height: cardSize }]} 
                        contentFit="cover"
                        transition={150}
                      />
                    ) : (
                      <View style={[styles.productImage, styles.placeholderImageContainer, { height: cardSize }]}>
                        <Icon name="shirt" size={cardSize * 0.35} color={tokens.borderStrong} />
                      </View>
                    )}
                    {!isAvailable && (
                      <View style={styles.disabledBadge}>
                        <Text style={styles.disabledBadgeText}>OUT OF STOCK</Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.productTitle,
                      !isAvailable && { color: tokens.text.faint }
                    ]}
                    numberOfLines={2}
                  >
                    {item.name}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        </PremiumRefreshWrapper>
        </View>
          </>
        )}
      </View>
    </ThemedView>
  );
}

const createStyles = (t: ThemeTokens, themeName: string) => {
  const isSeasonal = themeName !== 'default';
  return StyleSheet.create({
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
    mainContent: {
      flex: 1,
      flexDirection: 'row',
      backgroundColor: t.bg,
    },

    // Sidebar
    sidebar: {
      flex: 1,
      backgroundColor: t.surfaceAlt,
      borderRightWidth: 1,
      borderColor: t.border,
      paddingVertical: 10,
    },
    sidebarItem: {
      alignItems: 'center',
      paddingVertical: 12,
      paddingHorizontal: 10,
      zIndex: 1,
    },
    sidebarGlider: {
      position: 'absolute',
      top: 0,
      left: 6,
      right: 6,
      backgroundColor: t.brand.soft,
      borderWidth: 1,
      borderColor: t.brand.softLine,
      borderRadius: 12,
      zIndex: 0,
    },
    sidebarImage: {
      width: 56,
      height: 56,
      borderRadius: 8,
      marginBottom: 6,
    },
    sidebarText: {
      fontSize: 12,
      color: t.text.secondary,
      textAlign: 'center',
      paddingHorizontal: 4,
      fontFamily: Typography.fontFamily.serifMedium,
    },

    // Grid
    productsContainer: {
      flex: 2,
      padding: 12,
      backgroundColor: t.bg,
    },
    listContent: {
      paddingBottom: 150,
    },
    sectionTitle: {
      fontSize: 16,
      fontFamily: Typography.fontFamily.serifBold,
      marginBottom: 16,
      color: t.text.primary,
      paddingHorizontal: 4,
    },
    cardRow: {
      justifyContent: 'flex-start',
      gap: 8,
      marginBottom: 16,
    },
    productCard: {
      backgroundColor: t.surface,
      borderRadius: 12,
      overflow: 'hidden',
    },
    productImage: {
      width: '100%',
      backgroundColor: t.surfaceAlt,
      borderRadius: 12,
    },
    placeholderImageContainer: {
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: t.bg,
      borderWidth: 1,
      borderColor: t.border,
    },
    productTitle: {
      fontSize: 12,
      textAlign: 'center',
      paddingVertical: 6,
      paddingHorizontal: 4,
      color: t.text.secondary,
      fontFamily: Typography.fontFamily.serifSemiBold,
    },

    bannerCard: {
      padding: 16,
      borderRadius: 14,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: isSeasonal ? t.hero.b : t.brand.softLine,
    },
    bannerInnerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    bannerTitle: {
      fontSize: 14,
      fontFamily: Typography.fontFamily.extraBold,
      color: isSeasonal ? t.hero.ink : t.text.matte,
      marginBottom: 10,
      letterSpacing: -0.2,
    },
    bannerBtn: {
      backgroundColor: isSeasonal ? t.surface : t.cta.primary,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
      alignSelf: 'flex-start',
    },
    bannerBtnText: {
      color: isSeasonal ? t.text.primary : t.cta.onPrimary,
      fontSize: 10,
      fontFamily: Typography.fontFamily.bold,
      letterSpacing: 0.5,
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      marginTop: 40,
    },
    emptyText: {
      color: t.text.faint,
      fontSize: 14,
      fontFamily: Typography.fontFamily.medium,
    },
    disabledBadge: {
      position: 'absolute',
      bottom: 6,
      left: 4,
      right: 4,
      backgroundColor: 'rgba(15, 23, 42, 0.78)',
      paddingVertical: 3,
      paddingHorizontal: 4,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    disabledBadgeText: {
      color: t.text.inverse,
      fontSize: 8,
      fontFamily: Typography.fontFamily.bold,
      letterSpacing: 0.5,
    },
  });
};
