import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Text,
} from 'react-native';
import { Image } from 'expo-image';
import { optimizeCloudinaryUrl } from '../../utils/cloudinary';
import { useOffers } from '../../context/OffersContext';
import { useRouter } from 'expo-router';
import { ThemeTokens } from '@/constants/themes';
import { useThemedStyles } from '@/context/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CAROUSEL_HEIGHT = 200;

export default function PromotionalCarousel() {
  const { promotionalBanners } = useOffers();
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const scrollRef = useRef<ScrollView>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  // Auto-scroll logic
  useEffect(() => {
    if (promotionalBanners.length <= 1) return;
    const timer = setInterval(() => {
      const nextIdx = (activeIndex + 1) % promotionalBanners.length;
      scrollRef.current?.scrollTo({ x: nextIdx * SCREEN_WIDTH, animated: true });
      setActiveIndex(nextIdx);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeIndex, promotionalBanners.length]);

  const handleBannerPress = (offer: any) => {
    // If it's a collection / campaign offer, navigate to search results page with collection filter
    if (offer.conditions?.collectionId) {
      router.push({
        pathname: '/(app)/search-results',
        params: { 
          collectionId: offer.conditions.collectionId,
          title: offer.title 
        }
      } as any);
    } else if (offer.scope === 'merchant' && offer.merchantId) {
      router.push(`/(app)/merchant/${offer.merchantId}`);
    }
  };

  if (promotionalBanners.length === 0) return null;

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
          setActiveIndex(idx);
        }}
      >
        {promotionalBanners.map((banner) => (
          <TouchableOpacity
            key={banner._id}
            activeOpacity={0.9}
            onPress={() => handleBannerPress(banner)}
            style={styles.bannerWrapper}
          >
            {banner.bannerImage?.url ? (
              <Image
                source={{ uri: optimizeCloudinaryUrl(banner.bannerImage.url, 'HERO') }}
                style={styles.bannerImage}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
            ) : (
              <View style={[styles.bannerImage, styles.placeholder]}>
                <Text style={styles.placeholderText}>{banner.title}</Text>
              </View>
            )}
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Indicators */}
      {promotionalBanners.length > 1 && (
        <View style={styles.indicatorContainer}>
          {promotionalBanners.map((_, idx) => (
            <View
              key={idx}
              style={[
                styles.indicator,
                idx === activeIndex && styles.activeIndicator,
              ]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    container: {
      width: SCREEN_WIDTH,
      height: CAROUSEL_HEIGHT,
      marginBottom: 20,
    },
    bannerWrapper: {
      width: SCREEN_WIDTH,
      height: CAROUSEL_HEIGHT,
    },
    bannerImage: {
      width: '100%',
      height: '100%',
    },
    placeholder: {
      backgroundColor: t.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    placeholderText: {
      color: t.text.muted,
      fontWeight: 'bold',
    },
    indicatorContainer: {
      flexDirection: 'row',
      position: 'absolute',
      bottom: 12,
      alignSelf: 'center',
      gap: 6,
    },
    indicator: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: t.borderStrong,
    },
    activeIndicator: {
      backgroundColor: t.surface,
      width: 16,
    },
  });
