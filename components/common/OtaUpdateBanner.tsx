import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';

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
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);

  if (!visible) return null;

  const badgeIconColor = isSeasonal ? tokens.cta.secondary : tokens.brand.primary;

  return (
    <Animated.View
      entering={FadeInUp.duration(260)}
      exiting={FadeOutUp.duration(200)}
      style={[styles.wrapper, { top: Math.max(insets.top, 12) + 8 }]}
      pointerEvents="box-none"
    >
      <View style={styles.card}>
        <View style={[styles.iconBadge, { backgroundColor: badgeIconColor + '24' }]}>
          <Icon name="sparkles" size={16} color={badgeIconColor} />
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
          style={[styles.refreshBtn, { backgroundColor: badgeIconColor }]}
        >
          {isApplying ? (
            <ActivityIndicator size="small" color={tokens.text.matte} />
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
          <Icon name="close" size={16} color={tokens.text.faint} />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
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
      backgroundColor: t.text.matte,
      borderRadius: 14,
      paddingVertical: 10,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.22,
      shadowRadius: 12,
      elevation: 8,
      borderWidth: 1,
      borderColor: t.borderStrong,
    },
    iconBadge: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textContainer: {
      flex: 1,
    },
    title: {
      color: t.text.inverse,
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
    },
    subtitle: {
      color: t.borderStrong,
      fontSize: 11,
      fontFamily: Typography.fontFamily.regular,
      marginTop: 1,
    },
    refreshBtn: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 9,
      minWidth: 68,
      alignItems: 'center',
      justifyContent: 'center',
    },
    refreshBtnText: {
      color: t.text.matte,
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
    },
    closeBtn: {
      padding: 4,
    },
  });
