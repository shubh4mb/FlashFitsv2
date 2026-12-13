import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  ScrollView,
  TouchableOpacity,
  FlatList,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Icon from '@/components/common/Icon';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import ProductCard from '@/components/common/ProductCard';
import ViewAllCard from '@/components/common/ViewAllCard';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface FeaturedCollectionsSectionProps {
  collections: any[];
  fromExplore?: boolean;
  horizontalMargin?: number;
  containerMarginHorizontal?: number;
}

export default function FeaturedCollectionsSection({
  collections = [],
  fromExplore = false,
  horizontalMargin = 16,
  containerMarginHorizontal,
}: FeaturedCollectionsSectionProps) {
  const router = useRouter();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);

  const cardWidth = fromExplore ? SCREEN_WIDTH - 24 : SCREEN_WIDTH - horizontalMargin * 2;
  const containerMargin = containerMarginHorizontal !== undefined
    ? containerMarginHorizontal
    : (fromExplore ? 0 : horizontalMargin);

  const [activeCollectionIdx, setActiveCollectionIdx] = useState(0);
  const collectionScrollRef = useRef<ScrollView>(null);
  const isTouchingRef = useRef(false);
  const shelfOffsetRef = useRef(0);
  const hasInteractedWithShelfRef = useRef(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const clearAutoScrollTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const scheduleNextAutoScroll = useCallback(
    (delay = 7000) => {
      clearAutoScrollTimer();
      if (collections.length <= 1) return;

      timerRef.current = setTimeout(() => {
        // If user is currently touching/dragging, or has browsed/scrolled the products catalogue, DO NOT switch!
        if (isTouchingRef.current || shelfOffsetRef.current > 5 || hasInteractedWithShelfRef.current) {
          return;
        }

        setActiveCollectionIdx((prev) => {
          const next = (prev + 1) % collections.length;
          collectionScrollRef.current?.scrollTo({ x: next * cardWidth, animated: true });
          return next;
        });

        // Continue showcase rotation if untouched
        scheduleNextAutoScroll(7000);
      }, delay);
    },
    [collections.length, cardWidth, clearAutoScrollTimer]
  );

  useEffect(() => {
    scheduleNextAutoScroll(7000);
    return () => {
      clearAutoScrollTimer();
    };
  }, [scheduleNextAutoScroll, clearAutoScrollTimer]);

  const handleSelectCollection = (idx: number) => {
    shelfOffsetRef.current = 0;
    hasInteractedWithShelfRef.current = false;
    setActiveCollectionIdx(idx);
    collectionScrollRef.current?.scrollTo({
      x: idx * cardWidth,
      animated: true,
    });
    scheduleNextAutoScroll(8000);
  };

  const handleShelfInteractionStart = () => {
    isTouchingRef.current = true;
    hasInteractedWithShelfRef.current = true;
    clearAutoScrollTimer();
  };

  const handleShelfInteractionEnd = (currentOffset?: number) => {
    isTouchingRef.current = false;
    if (currentOffset !== undefined) {
      shelfOffsetRef.current = currentOffset;
    }
    clearAutoScrollTimer();

    // If user has scrolled past product #1 (offset > 5), never auto-switch! They are browsing items.
    if (shelfOffsetRef.current > 5) {
      return;
    }

    // If they are at the beginning, allow a generous 20-second cooldown so removing finger for a few seconds never triggers auto-change
    scheduleNextAutoScroll(20000);
  };

  if (!collections || collections.length === 0) {
    return null;
  }

  const safeActiveIdx = activeCollectionIdx < collections.length ? activeCollectionIdx : 0;
  const activeColl = collections[safeActiveIdx] || collections[0];

  return (
    <View style={[styles.collectionContainer, { marginHorizontal: containerMargin }]}>
      {collections.length > 1 ? (
        <View>
          {/* Horizontal Carousel of Hero Drop Cards */}
          <ScrollView
            ref={collectionScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled={true}
            onScrollBeginDrag={() => {
              isTouchingRef.current = true;
              clearAutoScrollTimer();
            }}
            onScrollEndDrag={() => {
              isTouchingRef.current = false;
            }}
            onMomentumScrollEnd={(e) => {
              isTouchingRef.current = false;
              const offset = e.nativeEvent.contentOffset.x;
              const idx = Math.round(offset / cardWidth);
              if (idx >= 0 && idx < collections.length) {
                shelfOffsetRef.current = 0;
                hasInteractedWithShelfRef.current = false;
                setActiveCollectionIdx(idx);
                scheduleNextAutoScroll(8000);
              }
            }}
          >
            {collections.map((coll, idx) => {
              const bgImg =
                coll.heroBanner?.imageUrl ||
                coll.banner?.imageUrl ||
                coll.bannerImage?.url ||
                coll.heroBannerImage?.url ||
                'https://images.unsplash.com/photo-1552374196-1ab2a1c593e8?auto=format&fit=crop&w=1200&q=80';

              return (
                <TouchableOpacity
                  key={`collection-card-${coll._id || coll.slug || idx}`}
                  activeOpacity={0.92}
                  style={[styles.collectionHeroCard, { width: cardWidth }]}
                  onPress={() => router.push(`/campaign/${coll.slug}` as any)}
                >
                  <Image
                    source={{ uri: optimizeCloudinaryUrl(bgImg, 'HERO') }}
                    style={StyleSheet.absoluteFillObject}
                    contentFit="cover"
                    transition={200}
                    cachePolicy="memory-disk"
                  />
                  <LinearGradient
                    colors={['transparent', 'rgba(15, 23, 42, 0.38)', 'rgba(15, 23, 42, 0.94)']}
                    locations={[0.1, 0.45, 0.95]}
                    style={StyleSheet.absoluteFillObject}
                  />
                  <View style={styles.collectionHeroContent}>
                    <View style={styles.collectionBadge}>
                      <Text style={styles.collectionBadgeText}>
                        {coll.badgeText || '🔥 CURATED DROP'}
                      </Text>
                    </View>
                    <Text style={styles.collectionHeroTitle} numberOfLines={1}>
                      {coll.name}
                    </Text>
                    <Text style={styles.collectionHeroSubtitle} numberOfLines={2}>
                      {coll.tagline || coll.description || 'Exclusive curated collection'}
                    </Text>
                    <View style={styles.collectionActionRow}>
                      <View style={styles.collectionActionBtn}>
                        <Text style={styles.collectionActionText}>Explore Drop</Text>
                        <Icon name="arrow" size={13} color={tokens.text.primary} />
                      </View>
                      {coll.products?.length > 0 && (
                        <Text style={styles.collectionProductCount}>
                          {coll.products.length}+ Styles
                        </Text>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Carousel Dot Indicators */}
          <View style={styles.carouselDotsRow}>
            {collections.map((coll, idx) => (
              <TouchableOpacity
                key={`dot-${coll._id || coll.slug || idx}`}
                onPress={() => handleSelectCollection(idx)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={[
                  styles.carouselDot,
                  idx === safeActiveIdx && [
                    styles.carouselDotActive,
                    { backgroundColor: tokens.cta.primary },
                  ],
                ]}
              />
            ))}
          </View>

          {/* Quick Collection Switcher Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.collectionTabsContainer}
          >
            {collections.map((coll, idx) => {
              const isSelected = idx === safeActiveIdx;
              return (
                <TouchableOpacity
                  key={`coll-tab-${coll._id || coll.slug || idx}`}
                  onPress={() => handleSelectCollection(idx)}
                  style={[
                    styles.collectionTabChip,
                    isSelected && [
                      styles.collectionTabChipActive,
                      { backgroundColor: tokens.cta.primary },
                    ],
                  ]}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.collectionTabText,
                      isSelected && styles.collectionTabTextActive,
                    ]}
                  >
                    {coll.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : (
        /* Single Collection Card */
        (() => {
          const coll = collections[0];
          const bgImg =
            coll.heroBanner?.imageUrl ||
            coll.banner?.imageUrl ||
            coll.bannerImage?.url ||
            coll.heroBannerImage?.url ||
            'https://images.unsplash.com/photo-1552374196-1ab2a1c593e8?auto=format&fit=crop&w=1200&q=80';
          return (
            <TouchableOpacity
              activeOpacity={0.92}
              style={[styles.collectionHeroCard, { width: cardWidth }]}
              onPress={() => router.push(`/campaign/${coll.slug}` as any)}
            >
              <Image
                source={{ uri: optimizeCloudinaryUrl(bgImg, 'HERO') }}
                style={StyleSheet.absoluteFillObject}
                contentFit="cover"
                transition={150}
                cachePolicy="memory-disk"
              />
              <LinearGradient
                colors={['transparent', 'rgba(15, 23, 42, 0.38)', 'rgba(15, 23, 42, 0.94)']}
                locations={[0.1, 0.45, 0.95]}
                style={StyleSheet.absoluteFillObject}
              />
              <View style={styles.collectionHeroContent}>
                <View style={styles.collectionBadge}>
                  <Text style={styles.collectionBadgeText}>{coll.badgeText || '🔥 CURATED DROP'}</Text>
                </View>
                <Text style={styles.collectionHeroTitle} numberOfLines={1}>{coll.name}</Text>
                <Text style={styles.collectionHeroSubtitle} numberOfLines={2}>
                  {coll.tagline || coll.description || 'Exclusive curated collection'}
                </Text>
                <View style={styles.collectionActionRow}>
                  <View style={styles.collectionActionBtn}>
                    <Text style={styles.collectionActionText}>Explore Drop</Text>
                    <Icon name="arrow" size={13} color={tokens.text.primary} />
                  </View>
                  {coll.products?.length > 0 && (
                    <Text style={styles.collectionProductCount}>
                      {coll.products.length}+ Styles
                    </Text>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          );
        })()
      )}

      {/* Horizontal Product Shelf for the active collection */}
      {activeColl?.products && activeColl.products.length > 0 && (
        <View
          style={styles.shelfWrapper}
          onTouchStart={handleShelfInteractionStart}
          onTouchEnd={() => handleShelfInteractionEnd()}
          onTouchCancel={() => handleShelfInteractionEnd()}
        >
          <View style={styles.shelfHeaderRow}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.shelfTitle}>{activeColl.name} Highlights</Text>
              <Text style={styles.shelfSubtitle} numberOfLines={1}>
                {activeColl.tagline || 'Top picks from this drop'}
              </Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.seeAllBtn}
              onPress={() => router.push(`/campaign/${activeColl.slug}` as any)}
            >
              <Text style={[styles.seeAllText, { color: tokens.cta.primary }]}>See All</Text>
              <Icon name="fwd" size={15} color={tokens.cta.primary} />
            </TouchableOpacity>
          </View>

          {/* FlatList of Products */}
          <FlatList
            key={`collection-products-${activeColl._id || activeColl.slug || safeActiveIdx}`}
            data={activeColl.products}
            horizontal
            nestedScrollEnabled={true}
            removeClippedSubviews={false}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={10}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalListPadding}
            keyExtractor={(prod: any) => prod._id || prod.styleGroupId || prod.id}
            scrollEventThrottle={16}
            onScrollBeginDrag={handleShelfInteractionStart}
            onScroll={(e) => {
              shelfOffsetRef.current = e.nativeEvent.contentOffset.x;
            }}
            onScrollEndDrag={(e) => {
              handleShelfInteractionEnd(e.nativeEvent.contentOffset.x);
            }}
            onMomentumScrollBegin={handleShelfInteractionStart}
            onMomentumScrollEnd={(e) => {
              handleShelfInteractionEnd(e.nativeEvent.contentOffset.x);
            }}
            renderItem={({ item: prod }) => (
              <View style={{ width: 155, marginRight: 12 }}>
                <ProductCard
                  product={prod}
                  width={155}
                  containerStyle={{ marginRight: 0 }}
                  fromExplore={fromExplore}
                  isNearby={prod.isNearby}
                  isOnline={prod.isOnline}
                />
              </View>
            )}
            ListFooterComponent={
              activeColl?.slug ? (
                <ViewAllCard
                  onPress={() => router.push(`/campaign/${activeColl.slug}` as any)}
                  accentColor={tokens.cta.primary}
                  subtitle={activeColl.name}
                  containerStyle={{ marginRight: 0 }}
                />
              ) : null
            }
          />
        </View>
      )}
    </View>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  collectionContainer: {
    marginTop: 6,
    marginBottom: 20,
  },
  collectionHeroCard: {
    height: 185,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: t.hero.a,
    marginBottom: 14,
    ...Platform.select({
      ios: {
        shadowColor: t.text.matte,
        shadowOpacity: 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: {
        elevation: 4,
      },
    }),
  },
  carouselDotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: -2,
    marginBottom: 12,
    gap: 6,
  },
  carouselDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: t.borderStrong,
  },
  carouselDotActive: {
    width: 18,
    height: 6,
    borderRadius: 3,
  },
  collectionTabsContainer: {
    paddingHorizontal: 2,
    paddingBottom: 14,
    gap: 8,
  },
  collectionTabChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: t.surfaceAlt,
    borderWidth: 1,
    borderColor: t.border,
  },
  collectionTabChipActive: {
    borderColor: 'transparent',
  },
  collectionTabText: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '700',
    color: t.text.secondary,
  },
  collectionTabTextActive: {
    color: t.cta.onPrimary,
  },
  collectionHeroContent: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 16,
  },
  collectionBadge: {
    alignSelf: 'flex-start',
    backgroundColor: t.accent.primary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  collectionBadgeText: {
    color: t.accent.onAccent,
    fontSize: 10,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  collectionHeroTitle: {
    color: t.hero.ink,
    fontSize: 20,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '800',
    marginBottom: 2,
  },
  collectionHeroSubtitle: {
    color: t.hero.muted,
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 10,
  },
  collectionActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  collectionActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.surface,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 5,
  },
  collectionActionText: {
    color: t.text.primary,
    fontSize: 12,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '700',
  },
  collectionProductCount: {
    color: t.hero.muted,
    fontSize: 11,
    fontFamily: Typography.fontFamily.medium,
  },
  shelfWrapper: {
    marginTop: 2,
    marginBottom: 6,
  },
  shelfHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
    marginBottom: 10,
  },
  shelfTitle: {
    fontSize: 16,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '800',
    color: t.text.primary,
    marginBottom: 2,
  },
  shelfSubtitle: {
    fontSize: 12,
    color: t.text.muted,
    lineHeight: 16,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  seeAllText: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.bold,
    fontWeight: '700',
  },
  horizontalListPadding: {
    paddingHorizontal: 2,
    paddingBottom: 4,
  },
});
