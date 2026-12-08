import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandColors, Typography } from '@/constants/theme';

interface OtaUpdateBannerProps {
  visible: boolean;
  isApplying: boolean;
  onRefresh: () => void;
  onDismiss: () => void;
}

export function OtaUpdateBanner({
  visible,
  isApplying,
  onRefresh,
  onDismiss,
}: OtaUpdateBannerProps) {
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  return (
    <Animated.View
      entering={FadeInUp.duration(260)}
      exiting={FadeOutUp.duration(200)}
      style={[styles.wrapper, { top: Math.max(insets.top, 12) + 8 }]}
      pointerEvents="box-none"
    >
      <View style={styles.card}>
        <View style={styles.iconBadge}>
          <Ionicons name="sparkles" size={16} color={BrandColors.primary} />
        </View>

        <View style={styles.textContainer}>
          <Text style={styles.title} numberOfLines={1}>
            App update ready
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            Refresh now for the latest fixes
          </Text>
        </View>

        <TouchableOpacity
          onPress={onRefresh}
          disabled={isApplying}
          activeOpacity={0.85}
          style={styles.refreshBtn}
        >
          {isApplying ? (
            <ActivityIndicator size="small" color={BrandColors.matteBlack} />
          ) : (
            <Text style={styles.refreshBtnText}>Refresh</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onDismiss}
          disabled={isApplying}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.closeBtn}
        >
          <Ionicons name="close" size={16} color="#94A3B8" />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 999,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: BrandColors.matteBlack,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 194, 232, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    flex: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: Typography.fontFamily.bold,
  },
  subtitle: {
    color: '#CBD5E1',
    fontSize: 11,
    fontFamily: Typography.fontFamily.regular,
    marginTop: 1,
  },
  refreshBtn: {
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    minWidth: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtnText: {
    color: BrandColors.matteBlack,
    fontSize: 12,
    fontFamily: Typography.fontFamily.bold,
  },
  closeBtn: {
    padding: 4,
  },
});
