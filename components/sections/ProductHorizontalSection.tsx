import { useRouter } from 'expo-router';
import React, { useCallback } from 'react';
import {
  Dimensions,
  FlatList,
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Image } from 'expo-image';
import { Typography } from '../../constants/theme';
import { ThemeTokens } from '../../constants/themes';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { optimizeCloudinaryUrl } from '../../utils/cloudinary';
import { Product } from '../../utils/recentlyViewed';
import ProductCard from '../common/ProductCard';
import Skeleton from '../common/Skeleton';
import ViewAllCard from '../common/ViewAllCard';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const BANNER_WIDTH = SCREEN_WIDTH; // Full width
const BANNER_HEIGHT = (BANNER_WIDTH * 7) / 27;

interface ProductHorizontalSectionProps {
  title: string;
  subtitle?: string;
  products: Product[];
  isLoading?: boolean;
  banner?: {
    imageUrl: string;
    actionUrl?: string;
  };
  collectionId?: string;
  slug?: string;
  campaignType?: string;
  badgeText?: string;
  theme?: any;
  sortBy?: 'relevance' | 'price_low' | 'price_high' | 'newest' | 'trending';
  refreshKey?: number;
  fromExplore?: boolean;
  onViewAllPress?: () => void;
}

const ProductSectionSkeleton = () => {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Skeleton width={150} height={24} style={{ marginBottom: 4 }} />
          <Skeleton width={120} height={14} />
        </View>
        <Skeleton width={50} height={16} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.listContent}>
        {[1, 2, 3].map((i) => (
          <View key={i} style={{ marginRight: 16 }}>
            <Skeleton width={155} height={250} borderRadius={12} style={{ marginBottom: 8 }} />
            <Skeleton width={120} height={16} style={{ marginBottom: 4 }} />
            <Skeleton width={80} height={14} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

const ProductHorizontalSection: React.FC<ProductHorizontalSectionProps> = ({
  title,
  subtitle,
  products,
  isLoading = false,
  banner,
  collectionId,
  slug,
  campaignType,
  badgeText,
  theme: customTheme,
  sortBy,
  fromExplore = false,
  onViewAllPress,
}) => {
  const router = useRouter();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);

  const primaryAccent = customTheme?.primaryColor || tokens.cta.primary;

  const handleNavigation = () => {
    if (onViewAllPress) {
      onViewAllPress();
      return;
    }
    if (slug || collectionId) {
      router.push({
        pathname: '/(app)/search-results',
        params: { 
          collectionId: collectionId || slug,
          title 
        }
      } as any);
    } else if (sortBy) {
      router.push({
        pathname: '/(app)/search-results',
        params: { sortBy, title }
      } as any);
    }
  };

  const renderItem = useCallback(({ item }: { item: Product }) => (
    <ProductCard
      product={item}
      width={155}
      fromExplore={fromExplore}
      isNearby={item.isInstantBuyable || item.isNearby}
      isOnline={item.isOnline !== false}
      onPress={() => {
        router.push({
          pathname: '/(app)/product/[id]' as any,
          params: { 
            id: item._id || item.id, 
            fromExplore: fromExplore ? 'true' : 'false',
            variantId: item.variantId || undefined
          },
        });
      }}
    />
  ), [router, fromExplore]);

  const displayProducts = React.useMemo(() => {
    return Array.isArray(products) ? products.slice(0, 10) : [];
  }, [products]);

  if (isLoading) {
    return <ProductSectionSkeleton />;
  }

  if (!isLoading && (!displayProducts || displayProducts.length === 0)) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          {badgeText ? (
            <View style={[styles.badgePill, { backgroundColor: customTheme?.primaryColor || tokens.accent.primary }]}>
              <Text style={styles.badgeText}>{badgeText}</Text>
            </View>
          ) : null}
          <Text style={styles.title}>{title}</Text>
          {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
        </View>
        <TouchableOpacity onPress={handleNavigation}>
          <Text style={styles.seeAll}>View All</Text>
        </TouchableOpacity>
      </View>


      {banner && banner.imageUrl && (
        <TouchableOpacity
          activeOpacity={0.9}
          style={styles.bannerContainer}
          onPress={() => {
            if (banner.actionUrl) {
              router.push(banner.actionUrl as any);
            } else {
              handleNavigation();
            }
          }}
        >
          <Image
            source={{ uri: optimizeCloudinaryUrl(banner.imageUrl, 'HERO') }}
            style={styles.bannerImage}
            contentFit="cover"
            transition={300}
          />
        </TouchableOpacity>
      )}

      <FlatList
        data={displayProducts}
        renderItem={renderItem}
        keyExtractor={(item: any, index: number) => item._id || item.id || String(index)}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        decelerationRate="normal"
        removeClippedSubviews={false}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={10}
        ListFooterComponent={
          slug || collectionId || sortBy || onViewAllPress ? (
            <ViewAllCard
              onPress={handleNavigation}
              accentColor={primaryAccent}
              subtitle={`All ${title.toLowerCase()}`}
            />
          ) : null
        }
      />
    </View>
  );
};

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  container: {
    marginVertical: 15,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  title: {
    fontSize: 15,
    fontFamily: Typography.fontFamily.extraBold,
    letterSpacing: -0.2,
    color: t.text.primary,
  },
  subtitle: {
    fontSize: 11,
    color: t.text.muted,
    marginTop: 2,
    fontFamily: Typography.fontFamily.medium,
    letterSpacing: 0.1,
  },
  seeAll: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.semiBold,
    letterSpacing: 0.1,
    color: t.cta.primary,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  badgePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  badgeText: {
    color: t.text.inverse,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  bannerContainer: {
    marginHorizontal: 0,
    marginBottom: 16,
    borderRadius: 0,
    overflow: 'hidden',
    backgroundColor: t.bg,
    height: BANNER_HEIGHT,
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
});

export default ProductHorizontalSection;

