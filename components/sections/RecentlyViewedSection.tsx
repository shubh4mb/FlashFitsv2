import { useRouter } from 'expo-router';
import React, { useEffect, useState, useCallback } from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
} from 'react-native';
import { Typography } from '../../constants/theme';
import { ThemeTokens } from '../../constants/themes';
import { useAddress, DEFAULT_FALLBACK_COORDS } from '../../context/AddressContext';
import { useThemedStyles } from '../../context/ThemeContext';
import { getRecentlyViewed, Product } from '../../utils/recentlyViewed';
import ProductCard from '../common/ProductCard';
import Skeleton from '../common/Skeleton';
import ViewAllCard from '../common/ViewAllCard';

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

const RecentlyViewedSection = ({ refreshKey = 0 }: { refreshKey?: number }) => {
  const router = useRouter();
  const { userLocation, selectedAddress } = useAddress();
  const styles = useThemedStyles(createStyles);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const targetLat = selectedAddress?.location?.coordinates?.[1] ?? (selectedAddress as any)?.latitude ?? userLocation?.latitude ?? DEFAULT_FALLBACK_COORDS.latitude;
  const targetLng = selectedAddress?.location?.coordinates?.[0] ?? (selectedAddress as any)?.longitude ?? userLocation?.longitude ?? DEFAULT_FALLBACK_COORDS.longitude;
  const addressId = selectedAddress?._id;

  useEffect(() => {
    const loadRecentlyViewed = async () => {
      try {
        setLoading(true);
        const data = await getRecentlyViewed(targetLat, targetLng);
        setProducts(data);
      } catch (error: any) {
        if (__DEV__ && error?.response?.status !== 401) {
          console.warn('Error loading recently viewed:', error?.message);
        }
      } finally {
        setLoading(false);
      }
    };

    loadRecentlyViewed();
  }, [refreshKey, targetLat, targetLng, addressId]);

  const renderItem = useCallback(({ item }: { item: Product }) => (
    <ProductCard
      product={item}
      width={155}
      onPress={() => {
        router.push({
          pathname: '/(app)/product/[id]' as any,
          params: {
            id: item._id || item.id,
            variantId: item.variantId || undefined
          },
        });
      }}
    />
  ), [router]);

  const displayProducts = React.useMemo(() => {
    return Array.isArray(products) ? products.slice(0, 10) : [];
  }, [products]);

  if (loading) {
    return <ProductSectionSkeleton />;
  }

  if (displayProducts.length === 0) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Recently Viewed</Text>
          <Text style={styles.subtitle}>Pick up where you left off</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push('/(app)/recently-viewed' as any)}
        >
          <Text style={styles.seeAll}>View All</Text>
        </TouchableOpacity>
      </View>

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
          <ViewAllCard
            onPress={() => router.push('/(app)/recently-viewed' as any)}
            subtitle="See your full history"
          />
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
});

export default RecentlyViewedSection;
