import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Dimensions,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const DEFAULT_STORE_URL = Platform.select({
  ios: 'itms-apps://itunes.apple.com/app/com.flashfits.app',
  android: 'market://details?id=com.flashfits.app',
  default: 'https://theflashfits.com',
});

const DEFAULT_WEB_URL = Platform.select({
  ios: 'https://apps.apple.com/app/com.flashfits.app',
  android: 'https://play.google.com/store/apps/details?id=com.flashfits.app',
  default: 'https://theflashfits.com',
});

export interface RateAppModalProps {
  visible: boolean;
  onClose: () => void;
  onRateSuccess?: () => void;
  storeUrl?: string;
  webUrl?: string;
}

export const RateAppModal: React.FC<RateAppModalProps> = ({
  visible,
  onClose,
  onRateSuccess,
  storeUrl,
  webUrl,
}) => {
  const [selectedRating, setSelectedRating] = useState<number>(0);
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const isIos = Platform.OS === 'ios';
  const storeName = isIos ? 'App Store' : 'Google Play';

  const effectiveStoreUrl = (isIos && storeUrl?.startsWith('market://')) 
    ? DEFAULT_STORE_URL 
    : (storeUrl || DEFAULT_STORE_URL);

  const effectiveWebUrl = (isIos && webUrl?.includes('play.google.com')) 
    ? DEFAULT_WEB_URL 
    : (webUrl || DEFAULT_WEB_URL);

  if (!visible) return null;

  const handleStarPress = (rating: number) => {
    setSelectedRating(rating);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handleOpenStore = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    try {
      if (effectiveStoreUrl) {
        const canOpen = await Linking.canOpenURL(effectiveStoreUrl).catch(() => false);
        if (canOpen) {
          await Linking.openURL(effectiveStoreUrl);
          onRateSuccess?.();
          onClose();
          return;
        }
      }
      if (effectiveWebUrl) {
        await Linking.openURL(effectiveWebUrl);
      }
    } catch (error) {
      console.warn('Failed to open store for rating:', error);
      if (effectiveWebUrl) {
        await Linking.openURL(effectiveWebUrl);
      }
    }
    onRateSuccess?.();
    onClose();
  };

  const handleFeedbackPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
    router.push('/(app)/help-center' as any);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.cardContainer}>
          {/* Close button */}
          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Icon name="close" size={20} color={tokens.text.muted} />
          </TouchableOpacity>

          {/* Top Emoji/Icon */}
          <View style={styles.iconCircle}>
            <Icon
              name="star"
              variant="filled"
              size={32}
              color={tokens.status.warn}
            />
          </View>

          {/* Title */}
          <Text style={styles.titleText}>
            Enjoying FlashFits?
          </Text>

          {/* Subtitle / Description */}
          <Text style={styles.subtitleText}>
            {`Your rating on the ${storeName} helps shoppers discover lightning-fast fashion and supports our local stores.`}
          </Text>

          {/* 5 Star Rating Row */}
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => {
              const isFilled = star <= selectedRating;
              return (
                <TouchableOpacity
                  key={star}
                  activeOpacity={0.7}
                  onPress={() => handleStarPress(star)}
                  style={styles.starTouchable}
                >
                  <Icon
                    name="star"
                    variant={isFilled ? 'filled' : 'outline'}
                    size={36}
                    color={isFilled ? tokens.status.warn : tokens.borderStrong}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Actions - Direct rating without gating */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.primaryButton}
              onPress={handleOpenStore}
            >
              <Text style={styles.primaryButtonText}>
                {`Rate on ${storeName}`}
              </Text>
              <Icon name="open-outline" size={16} color={tokens.cta.onPrimary} style={{ marginLeft: 6 }} />
            </TouchableOpacity>

            <View style={styles.secondaryRow}>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.feedbackButton}
                onPress={handleFeedbackPress}
              >
                <Icon name="chatbubble-ellipses-outline" size={14} color={tokens.text.muted} style={{ marginRight: 4 }} />
                <Text style={styles.feedbackButtonText}>Need help? Contact Support</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.dismissButton}
              onPress={onClose}
            >
              <Text style={styles.dismissButtonText}>Maybe Later</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: t.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 24,
    },
    cardContainer: {
      width: Math.min(SCREEN_WIDTH - 48, 370),
      backgroundColor: t.surface,
      borderRadius: 24,
      paddingTop: 28,
      paddingBottom: 22,
      paddingHorizontal: 22,
      alignItems: 'center',
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.22,
      shadowRadius: 18,
      elevation: 10,
      position: 'relative',
    },
    closeButton: {
      position: 'absolute',
      top: 16,
      right: 16,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: t.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 10,
    },
    iconCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: t.status.warnSoft,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 14,
    },
    titleText: {
      fontFamily: Typography.fontFamily.bold,
      fontSize: 20,
      color: t.text.primary,
      textAlign: 'center',
      marginBottom: 6,
    },
    subtitleText: {
      fontFamily: Typography.fontFamily.regular,
      fontSize: 13.5,
      color: t.text.secondary,
      textAlign: 'center',
      lineHeight: 19,
      marginBottom: 20,
      paddingHorizontal: 6,
    },
    starsRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 24,
      gap: 8,
    },
    starTouchable: {
      padding: 4,
    },
    actionsContainer: {
      width: '100%',
      alignItems: 'center',
    },
    primaryButton: {
      width: '100%',
      height: 48,
      backgroundColor: t.cta.primary,
      borderRadius: 14,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.18,
      shadowRadius: 8,
      elevation: 4,
    },
    primaryButtonText: {
      fontFamily: Typography.fontFamily.semiBold,
      fontSize: 15,
      color: t.cta.onPrimary,
    },
    secondaryRow: {
      width: '100%',
      alignItems: 'center',
      marginTop: 12,
    },
    feedbackButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 6,
      paddingHorizontal: 12,
    },
    feedbackButtonText: {
      fontFamily: Typography.fontFamily.medium,
      fontSize: 13,
      color: t.text.muted,
    },
    dismissButton: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      marginTop: 4,
    },
    dismissButtonText: {
      fontFamily: Typography.fontFamily.regular,
      fontSize: 13,
      color: t.text.faint,
    },
  });
