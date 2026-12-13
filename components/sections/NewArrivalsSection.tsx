import { useRouter } from 'expo-router';
import React, { useEffect, useState, useCallback } from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  ScrollView,
  StyleSheet,
  FlatList,
} from 'react-native';
import { fetchnewArrivalsProductsData } from '../../api/products';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useGender } from '../../context/GenderContext';
import { Product } from '../../utils/recentlyViewed';
import ProductCard from '../common/ProductCard';
import Skeleton from '../common/Skeleton';

const ProductSectionSkeleton = ({ styles }: { styles: ReturnType<typeof createStyles> }) => (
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

const NewArrivalsSection = ({ refreshKey = 0 }: { refreshKey?: number }) => {
  const router = useRouter();
  const { selectedGender, selectedSubGender } = useGender();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadNewArrivals = async () => {
      try {
        setLoading(true);
        const apiGender = selectedGender === 'Kids' && selectedSubGender !== 'All'
          ? selectedSubGender.toUpperCase()
          : (selectedGender === 'Kids' ? 'KIDS' : selectedGender.toUpperCase());
        const data = await fetchnewArrivalsProductsData(apiGender);
        setProducts(data);
      } catch (error) {
        console.error('Error loading new arrivals:', error);
      } finally {
        setLoading(false);
      }
    };

    loadNewArrivals();
  }, [selectedGender, selectedSubGender, refreshKey]);

  const renderItem = useCallback(({ item }: { item: Product }) => (
    <ProductCard
      product={item}
      width={155}
      isNearby={item.isInstantBuyable || item.isNearby}
      isOnline={item.isOnline !== false}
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
    return <ProductSectionSkeleton styles={styles} />;
  }

  if (displayProducts.length === 0) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>New Arrivals</Text>
          <Text style={styles.subtitle}>Fresh styles just for you</Text>
        </View>
        <TouchableOpacity>
          <Text style={[styles.seeAll, { color: tokens.text.primary }]}>See All</Text>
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
      />
    </View>
  );
};

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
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
      fontSize: 20,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.text.primary,
      letterSpacing: -0.8,
    },
    subtitle: {
      fontSize: 12,
      color: t.text.muted,
      marginTop: 2,
      fontFamily: Typography.fontFamily.serif,
    },
    seeAll: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.serif,
    },
    listContent: {
      paddingHorizontal: 16,
      paddingBottom: 10,
    },
  });

export default NewArrivalsSection;
