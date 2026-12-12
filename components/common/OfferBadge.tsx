import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ThemeTokens } from '@/constants/themes';
import { useTheme } from '@/context/ThemeContext';
import Icon, { IconName } from '@/components/common/Icon';

interface OfferBadgeProps {
  type: string;
  badgeText?: string;
  discountType?: 'flat' | 'percentage';
  discountValue?: number;
  endDate?: string;
  isFlashSale?: boolean;
  compact?: boolean;
}

/**
 * OfferBadge — Shows offer labels on product cards, merchant pages, etc.
 */
export default function OfferBadge({
  type,
  badgeText,
  discountType,
  discountValue,
  endDate,
  isFlashSale,
  compact = false,
}: OfferBadgeProps) {
  const [timeLeft, setTimeLeft] = useState('');
  const { tokens } = useTheme();

  // Flash sale countdown
  useEffect(() => {
    if (!isFlashSale || !endDate) return;

    const timer = setInterval(() => {
      const diff = new Date(endDate).getTime() - Date.now();
      if (diff <= 0) {
        setTimeLeft('Ended');
        clearInterval(timer);
        return;
      }
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const secs = Math.floor((diff % (1000 * 60)) / 1000);
      setTimeLeft(`${hours}h ${mins}m ${secs}s`);
    }, 1000);

    return () => clearInterval(timer);
  }, [isFlashSale, endDate]);

  // Determine colors and icon based on type
  const config = getConfig(type, tokens);

  const displayText = badgeText || getDefaultText(type, discountType, discountValue);

  if (compact) {
    return (
      <View style={[styles.compactBadge, { backgroundColor: config.bg }]}>
        <Text style={[styles.compactText, { color: config.color }]}>{displayText}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.badge, { backgroundColor: config.bg, borderColor: config.border }]}>
      <Icon name={config.icon} size={12} color={config.color} />
      <Text style={[styles.badgeText, { color: config.color }]}>{displayText}</Text>
      {isFlashSale && timeLeft && (
        <View style={styles.countdown}>
          <Icon name="clock" variant="filled" size={10} color={config.color} />
          <Text style={[styles.countdownText, { color: config.color }]}>{timeLeft}</Text>
        </View>
      )}
    </View>
  );
}

function getConfig(type: string, tokens: ThemeTokens): { bg: string; border: string; color: string; icon: IconName } {
  switch (type) {
    case 'FLASH_SALE':
      return { bg: tokens.status.errSoft, border: tokens.status.err, color: tokens.status.err, icon: 'flash' };
    case 'FIRST_TIME_USER':
      return { bg: tokens.status.okSoft, border: tokens.status.ok, color: tokens.status.ok, icon: 'gift' };
    case 'CART_VALUE':
      return { bg: tokens.status.warnSoft, border: tokens.status.warn, color: tokens.status.warn, icon: 'cart' };
    case 'CATEGORY':
      return { bg: tokens.brand.soft, border: tokens.brand.softLine, color: tokens.brand.dark, icon: 'pricetag' };
    case 'VENDOR_DISCOUNT':
      return { bg: tokens.accent.soft, border: tokens.accent.primary, color: tokens.accent.primary, icon: 'storefront' };
    case 'VENDOR_MIN_ORDER':
      return { bg: tokens.status.okSoft, border: tokens.status.ok, color: tokens.status.ok, icon: 'bicycle' };
    case 'VENDOR_CLEARANCE':
      return { bg: tokens.status.warnSoft, border: tokens.status.warn, color: tokens.status.warn, icon: 'flame' };
    default:
      return { bg: tokens.surfaceAlt, border: tokens.border, color: tokens.text.secondary, icon: 'pricetags' };
  }
}

function getDefaultText(type: string, discountType?: string, discountValue?: number) {
  if (!discountType || !discountValue) return 'OFFER';
  const disc = discountType === 'flat' ? `₹${discountValue} OFF` : `${discountValue}% OFF`;
  return disc;
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  compactBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  compactText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  countdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginLeft: 4,
  },
  countdownText: {
    fontSize: 10,
    fontWeight: '600',
  },
});
