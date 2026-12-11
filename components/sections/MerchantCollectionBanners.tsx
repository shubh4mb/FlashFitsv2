import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { optimizeCloudinaryUrl } from '../../utils/cloudinary';
import { useOffers } from '../../context/OffersContext';
import { ThemeTokens } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface Props {
  merchantId: string;
  theme?: any;
}

export default function MerchantCollectionBanners({ merchantId, theme }: Props) {
  const { promotionalBanners } = useOffers();
  const router = useRouter();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const accentColor = theme?.primary || tokens.cta.primary;

  // Filter banners that link to collections
  // Ideally, we'd also check if the merchant has products in this collection,
  // but for now we'll show banners and let the click handle empty results if any.
  const collectionBanners = promotionalBanners.filter(b => b.conditions?.collectionId);

  if (collectionBanners.length === 0) return null;

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        snapToInterval={SCREEN_WIDTH - 60}
        disableIntervalMomentum={true}
        decelerationRate="fast"
      >
        {collectionBanners.map((banner) => (
          <TouchableOpacity
            key={banner._id}
            activeOpacity={0.9}
            onPress={() => {
              router.push({
                pathname: '/(app)/search-results',
                params: { 
                  collectionId: banner.conditions.collectionId,
                  selectedStores: [merchantId],
                  title: `${banner.title} in Store`
                }
              });
            }}
            style={styles.bannerCard}
          >
            <Image
              source={{ uri: optimizeCloudinaryUrl(banner.bannerImage?.url, 'HERO') }}
              style={styles.bannerImage}
              contentFit="cover"
            />
            <View style={styles.bannerOverlay}>
              <Text style={styles.bannerTitle}>{banner.title}</Text>
              <View style={[styles.shopNowBadge, { backgroundColor: accentColor }]}>
                <Text style={styles.shopNowText}>Shop the Collection</Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    container: {
      marginTop: 24,
      marginBottom: 8,
    },
    scrollContent: {
      paddingHorizontal: 20,
      gap: 16,
    },
    bannerCard: {
      width: SCREEN_WIDTH - 80,
      height: 140,
      borderRadius: 20,
      overflow: 'hidden',
      backgroundColor: t.surfaceAlt,
    },
    bannerImage: {
      width: '100%',
      height: '100%',
    },
    bannerOverlay: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      padding: 16,
      backgroundColor: t.overlay,
      justifyContent: 'flex-end',
    },
    bannerTitle: {
      color: t.hero.ink,
      fontSize: 16,
      fontWeight: '900',
      marginBottom: 8,
    },
    shopNowBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
    },
    shopNowText: {
      color: t.cta.onPrimary,
      fontSize: 11,
      fontWeight: '800',
    },
  });
