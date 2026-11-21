import React, { useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  BackHandler,
  Linking,
  Dimensions,
  Platform,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { BrandColors, Typography } from '@/constants/theme';
import { AppUpdateType } from '@/utils/versionCompare';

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

export interface AppUpdateModalProps {
  visible: boolean;
  type: AppUpdateType;
  currentVersion: string;
  latestVersion: string;
  storeUrl?: string;
  webUrl?: string;
  title?: string;
  message?: string;
  releaseNotes?: string[];
  onDismiss?: () => void;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  visible,
  type,
  currentVersion,
  latestVersion,
  storeUrl,
  webUrl,
  title,
  message,
  releaseNotes = [],
  onDismiss,
}) => {
  const isMandatory = type === 'MANDATORY';
  const isIos = Platform.OS === 'ios';

  // Sanitize store URLs so iOS doesn't try opening Android market:// schemes
  const effectiveStoreUrl = (isIos && storeUrl?.startsWith('market://')) 
    ? DEFAULT_STORE_URL 
    : (storeUrl || DEFAULT_STORE_URL);

  const effectiveWebUrl = (isIos && webUrl?.includes('play.google.com')) 
    ? DEFAULT_WEB_URL 
    : (webUrl || DEFAULT_WEB_URL);

  // Android Hardware Back Button trap for Mandatory updates
  useEffect(() => {
    if (!visible) return;

    const onBackPress = () => {
      if (isMandatory) {
        // Block hardware back button for mandatory updates
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        return true;
      }
      if (onDismiss) {
        onDismiss();
        return true;
      }
      return false;
    };

    const backSubscription = BackHandler.addEventListener(
      'hardwareBackPress',
      onBackPress
    );
    return () => backSubscription.remove();
  }, [visible, isMandatory, onDismiss]);

  const defaultHighlights = useMemo(
    () => [
      {
        icon: 'sparkles' as const,
        iconBg: '#F3E8FF',
        iconColor: '#9333EA',
        title: 'New Features & Enhancements',
        description: 'Refined shopping experience, faster catalog loading & upgraded visuals.',
      },
      {
        icon: 'flash' as const,
        iconBg: '#FEF08A',
        iconColor: '#CA8A04',
        title: 'Performance & Speed',
        description: 'Instant search response, swift checkout & smoother screen transitions.',
      },
      {
        icon: 'shield-checkmark' as const,
        iconBg: '#DCFCE7',
        iconColor: '#16A34A',
        title: 'Bug Fixes & Stability',
        description: 'Resolved checkout glitches, map accuracy improvements & stability boosts.',
      },
    ],
    []
  );

  if (!visible || type === 'UP_TO_DATE') {
    return null;
  }

  const handleUpdatePress = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      if (effectiveStoreUrl) {
        const canOpen = await Linking.canOpenURL(effectiveStoreUrl).catch(() => false);
        if (canOpen) {
          await Linking.openURL(effectiveStoreUrl);
          return;
        }
      }
      if (effectiveWebUrl) {
        await Linking.openURL(effectiveWebUrl);
      }
    } catch (error) {
      console.warn('Failed to open app store link:', error);
      if (effectiveWebUrl) {
        await Linking.openURL(effectiveWebUrl);
      }
    }
  };

  const handleDismissPress = () => {
    if (isMandatory) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onDismiss) onDismiss();
  };

  // Friendly title & friendly message
  const displayTitle = 'Update Available';
  const displaySubtitle = isMandatory
    ? 'A newer, faster version of FlashFits is ready. Please update to continue.'
    : (message || 'A fresh update is ready to give you the fastest shopping experience.');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={isMandatory ? () => {} : handleDismissPress}
    >
      <View style={styles.overlay}>
        <View style={styles.cardContainer}>
          {/* Top Header Badge & Icon */}
          <View style={styles.topIconBadgeWrapper}>
            <View style={styles.iconCircle}>
              <Ionicons name="sparkles" size={26} color="#0D9488" />
            </View>
            <View style={styles.badgePill}>
              <Text style={styles.badgeText}>
                {isMandatory ? 'UPDATE REQUIRED' : 'NEW RELEASE'}
              </Text>
            </View>
          </View>

          {/* Title & Subtitle */}
          <Text style={styles.titleText}>{displayTitle}</Text>
          <Text style={styles.subtitleText}>{displaySubtitle}</Text>

          {/* Version Comparison Pill */}
          <View style={styles.versionPill}>
            <View style={styles.versionItem}>
              <Text style={styles.versionLabel}>Current</Text>
              <Text style={styles.versionOld}>v{currentVersion || '1.0.0'}</Text>
            </View>
            <View style={styles.arrowCircle}>
              <Ionicons name="arrow-forward" size={13} color="#0D9488" />
            </View>
            <View style={styles.versionItem}>
              <Text style={styles.versionLabel}>Latest</Text>
              <Text style={styles.versionNew}>v{latestVersion || '1.1.0'}</Text>
            </View>
          </View>

          {/* New Features & Bug Fixes Section */}
          <View style={styles.highlightsContainer}>
            <Text style={styles.sectionHeader}>WHAT'S NEW IN THIS VERSION</Text>
            <ScrollView
              style={styles.highlightsScroll}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {releaseNotes && releaseNotes.length > 0 ? (
                releaseNotes.map((note, index) => {
                  const isBug = /fix|bug|issue|crash|resolved|error/i.test(note);
                  const isPerformance = /speed|perform|fast|optim/i.test(note);
                  const iconName = isBug
                    ? 'shield-checkmark'
                    : isPerformance
                    ? 'flash'
                    : 'sparkles';
                  const iconColor = isBug
                    ? '#16A34A'
                    : isPerformance
                    ? '#CA8A04'
                    : '#0D9488';
                  const iconBg = isBug
                    ? '#DCFCE7'
                    : isPerformance
                    ? '#FEF08A'
                    : '#E6FFFA';

                  return (
                    <View key={index} style={styles.highlightItem}>
                      <View style={[styles.highlightIconWrapper, { backgroundColor: iconBg }]}>
                        <Ionicons name={iconName} size={15} color={iconColor} />
                      </View>
                      <View style={styles.highlightContent}>
                        <Text style={styles.highlightTitle}>
                          {isBug ? 'Bug Fix' : isPerformance ? 'Performance' : 'New Feature'}
                        </Text>
                        <Text style={styles.highlightDesc}>{note}</Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                defaultHighlights.map((item, index) => (
                  <View key={index} style={styles.highlightItem}>
                    <View style={[styles.highlightIconWrapper, { backgroundColor: item.iconBg }]}>
                      <Ionicons name={item.icon} size={15} color={item.iconColor} />
                    </View>
                    <View style={styles.highlightContent}>
                      <Text style={styles.highlightTitle}>{item.title}</Text>
                      <Text style={styles.highlightDesc}>{item.description}</Text>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.primaryButton}
              onPress={handleUpdatePress}
            >
              <Text style={styles.primaryButtonText}>Update to Latest</Text>
              <Ionicons name="arrow-forward-circle" size={20} color="#FFFFFF" style={{ marginLeft: 6 }} />
            </TouchableOpacity>

            {!isMandatory && (
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.secondaryButton}
                onPress={handleDismissPress}
              >
                <Text style={styles.secondaryButtonText}>Later</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.70)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  cardContainer: {
    width: Math.min(SCREEN_WIDTH - 40, 390),
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingTop: 24,
    paddingBottom: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 12,
  },
  topIconBadgeWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  badgeText: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 10.5,
    color: '#0D9488',
    letterSpacing: 0.8,
  },
  titleText: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: 21,
    color: '#111827',
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitleText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 13,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
    paddingHorizontal: 6,
  },
  versionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    width: '100%',
    marginBottom: 16,
  },
  versionItem: {
    alignItems: 'center',
  },
  versionLabel: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: 10,
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  versionOld: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 13,
    color: '#6B7280',
  },
  arrowCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#E6FFFA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  versionNew: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: 13,
    color: '#0D9488',
  },
  highlightsContainer: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    marginBottom: 18,
  },
  sectionHeader: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 10.5,
    color: '#64748B',
    letterSpacing: 0.6,
    marginBottom: 10,
    marginLeft: 2,
  },
  highlightsScroll: {
    maxHeight: 170,
  },
  highlightItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  highlightIconWrapper: {
    width: 28,
    height: 28,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    marginTop: 1,
  },
  highlightContent: {
    flex: 1,
  },
  highlightTitle: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 12,
    color: '#1F2937',
    marginBottom: 1,
  },
  highlightDesc: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
    color: '#4B5563',
    lineHeight: 16,
  },
  actionsContainer: {
    width: '100%',
    alignItems: 'center',
  },
  primaryButton: {
    width: '100%',
    height: 48,
    backgroundColor: '#0F172A',
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryButtonText: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  secondaryButton: {
    width: '100%',
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 6,
  },
  secondaryButtonText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: 13.5,
    color: '#6B7280',
  },
});

