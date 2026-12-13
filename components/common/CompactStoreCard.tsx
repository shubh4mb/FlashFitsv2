import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import Icon, { IconName } from '@/components/common/Icon';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';

export interface CompactStoreCardMerchant {
  _id: string;
  shopName: string;
  logo: {
    url: string;
  };
  backgroundImage?: {
    url: string;
  };
  isOnline?: boolean;
  isWarehouse?: boolean;
  openingInfo?: {
    timeLabel?: string;
    isDefault?: boolean;
    displayText?: string;
  } | null;
  rating?: number;
  stats?: {
    totalProducts?: number;
  };
}

interface CompactStoreCardProps {
  merchant: CompactStoreCardMerchant;
  onPress: () => void;
  subInfoText?: string | null;
  subInfoIcon?: IconName;
  containerStyle?: object;
}

function CompactStoreCard({
  merchant,
  onPress,
  subInfoText,
  subInfoIcon = 'pin',
  containerStyle,
}: CompactStoreCardProps) {
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const ratingVal = merchant.rating && merchant.rating > 0 ? merchant.rating.toFixed(1) : '4.9';
  const hasSubInfo = !!subInfoText;
  const isWh = merchant.isWarehouse || merchant._id === 'ff-warehouse-hub';
  const isOffline = !isWh && merchant.isOnline === false;
  const offlineOpeningText = merchant.openingInfo?.displayText || 'Opens 10:00 AM (mostly)';

  return (
    <TouchableOpacity
      style={[styles.compactCard, isOffline && styles.compactCardOffline, containerStyle]}
      activeOpacity={0.85}
      onPress={onPress}
    >
      {/* Banner / Cover */}
      <View style={[styles.compactBannerContainer, isOffline && { opacity: 0.55 }]}>
        {merchant.backgroundImage?.url ? (
          <Image
            source={{ uri: optimizeCloudinaryUrl(merchant.backgroundImage.url, 'CARD') }}
            style={styles.compactBanner}
            contentFit="cover"
          />
        ) : (
          <View style={[styles.compactBanner, { backgroundColor: isWh ? tokens.hero.a : tokens.border, justifyContent: 'center', alignItems: 'center' }]}>
            {isWh && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="flash" variant="filled" size={14} color={tokens.brand.secondary} />
                <Text style={{ fontSize: 9, fontFamily: Typography.fontFamily.bold, color: tokens.brand.secondary, letterSpacing: 1 }}>FF HUB</Text>
              </View>
            )}
          </View>
        )}
        {(merchant.isOnline || isWh) ? (
          <View style={[styles.onlinePill, isWh && { backgroundColor: tokens.brand.soft }]}>
            <View style={[styles.onlineDot, isWh && { backgroundColor: tokens.brand.dark }]} />
            <Text style={[styles.onlineText, isWh && { color: tokens.brand.deep }]}>{isWh ? 'Warehouse' : 'Online'}</Text>
          </View>
        ) : (
          <View style={styles.offlinePill}>
            <View style={[styles.onlineDot, { backgroundColor: tokens.text.faint }]} />
            <Text style={[styles.onlineText, { color: tokens.border }]}>Closed</Text>
          </View>
        )}
        <View style={styles.bannerRatingPill}>
          <Icon name="star" variant="filled" size={9} color={tokens.deco.gold} />
          <Text style={styles.bannerRatingText}>{ratingVal}</Text>
        </View>
      </View>
      
      <View style={[styles.compactInfo, isOffline && { opacity: 0.72 }]}>
        {/* Overlapping Logo */}
        <View style={[styles.compactLogoContainer, isWh && { backgroundColor: tokens.hero.a, borderColor: tokens.brand.secondary }]}>
          {merchant.logo?.url ? (
            <Image
              source={{ uri: optimizeCloudinaryUrl(merchant.logo.url, 'THUMB') }}
              style={styles.compactLogo}
              contentFit="contain"
            />
          ) : (
            <Icon name="flash" variant="filled" size={18} color={isWh ? tokens.brand.secondary : tokens.text.primary} />
          )}
        </View>
        
        <View style={styles.compactNameRow}>
          <Text style={styles.compactName} numberOfLines={1}>
            {merchant.shopName}
          </Text>
        </View>

        <View style={styles.compactDistanceRow}>
          {isOffline ? (
            <Text style={styles.offlineOpeningText} numberOfLines={1}>
              {offlineOpeningText}
            </Text>
          ) : hasSubInfo ? (
            <View style={styles.compactSubInfoItem}>
              <Icon name={subInfoIcon} size={12} color={tokens.text.faint} />
              <Text style={styles.compactDistanceText} numberOfLines={1}>
                {subInfoText}
              </Text>
            </View>
          ) : (
            <Text style={styles.compactDistanceText} numberOfLines={1}>
              Open now
            </Text>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  compactCard: {
    width: 140,
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    marginRight: 12,
    overflow: 'hidden',
    shadowColor: t.text.matte,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: 4,
  },
  compactCardOffline: {
    backgroundColor: t.surfaceAlt,
    borderColor: t.border,
  },
  offlineOpeningText: {
    fontSize: 10,
    fontFamily: Typography.fontFamily.semiBold,
    color: t.text.muted,
    lineHeight: 14,
  },
  compactBannerContainer: {
    width: '100%',
    height: 60,
    position: 'relative',
  },
  compactBanner: {
    width: '100%',
    height: '100%',
  },
  onlinePill: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 4,
  },
  offlinePill: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 4,
  },
  onlineDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: t.status.okBright,
  },
  onlineText: {
    fontSize: 8,
    fontFamily: Typography.fontFamily.medium,
    color: t.text.inverse,
  },
  bannerRatingPill: {
    position: 'absolute',
    bottom: 6,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 10,
  },
  bannerRatingText: {
    fontSize: 8.5,
    fontFamily: Typography.fontFamily.bold,
    color: t.text.inverse,
  },
  compactInfo: {
    padding: 8,
    paddingTop: 22,
    position: 'relative',
  },
  compactLogoContainer: {
    position: 'absolute',
    top: -16,
    left: 8,
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: t.surface,
    padding: 2,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: t.surfaceAlt,
    shadowColor: t.text.matte,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  compactLogo: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  compactNameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  compactName: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.bold,
    color: t.text.primary,
    flex: 1,
  },
  compactDistanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 16,
    marginTop: 2,
  },
  compactSubInfoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 3,
  },
  compactDistanceText: {
    fontSize: 10,
    lineHeight: 14,
    fontFamily: Typography.fontFamily.medium,
    color: t.text.muted,
  },
});
 
export default React.memo(CompactStoreCard);
