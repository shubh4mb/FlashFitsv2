import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
} from 'react-native';
import PremiumRefreshWrapper from '@/components/common/PremiumRefreshWrapper';
import Icon from '@/components/common/Icon';
import { BaubleIcon } from '@/components/seasonal/SeasonalArt';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeTokens } from '@/constants/themes';
import { useOffers } from '@/context/OffersContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import OfferBadge from '@/components/common/OfferBadge';
import { Offer } from '@/api/offers';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useToast } from '@/context/AlertContext';
import CouponDetailModal from '@/components/modals/CouponDetailModal';

export default function OffersScreen() {
  const insets = useSafeAreaInsets();
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { offers, flashSales, loading, refreshOffers, refreshFlashSales } = useOffers();
  const [refreshing, setRefreshing] = useState(false);
  const scrollY = React.useRef(new Animated.Value(0)).current;

  const [selectedOffer, setSelectedOffer] = useState<Offer | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  const handleOpenOfferDetail = (offer: Offer) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedOffer(offer);
    setDetailModalVisible(true);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshOffers(), refreshFlashSales()]);
    } catch (err) {
      console.error('Failed to refresh offers:', err);
    } finally {
      setRefreshing(false);
    }
  };

  // Exclude offers the user has already exhausted or is permanently ineligible for
  const visibleOffers = offers.filter(
    o =>
      o.reason !== 'You have already used this offer' &&
      o.reason !== 'This offer is for first-time users only' &&
      o.reason !== 'Offer usage limit reached'
  );

  // Categorize offers
  const activeFlashSales = flashSales.filter(o => new Date(o.endDate) > new Date());
  const adminOffers = visibleOffers.filter(o => o.scope === 'admin' && !o.isFlashSale);
  const merchantOffers = visibleOffers.filter(o => o.scope === 'merchant');
  const couponOffers = visibleOffers.filter(o => o.requiresCoupon && o.couponCode);

  const sections = [
    { title: '⚡ Flash Sales', data: activeFlashSales, empty: 'No active flash sales' },
    { title: '🎁 Special Offers', data: adminOffers, empty: 'No special offers right now' },
    { title: '🏪 Store Offers', data: merchantOffers, empty: 'No store offers available' },
    { title: '🎟️ Coupon Offers', data: couponOffers, empty: 'No coupon offers' },
  ].filter(s => s.data.length > 0);

  if (loading && offers.length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={tokens.cta.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12, backgroundColor: tokens.cta.primary }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Icon name="back" size={22} color={tokens.cta.onPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Offers &amp; Deals</Text>
        <View style={{ width: 40 }} />
      </View>

      <PremiumRefreshWrapper
        scrollY={scrollY}
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        <Animated.ScrollView
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          contentContainerStyle={styles.scrollContent}
        >
        {/* Stats Bar */}
        <View style={styles.statsBar}>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: tokens.cta.primary }]}>{visibleOffers.length}</Text>
            <Text style={styles.statLabel}>Active Offers</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: tokens.status.err }]}>{activeFlashSales.length}</Text>
            <Text style={styles.statLabel}>Flash Sales</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: tokens.accent.primary }]}>{couponOffers.length}</Text>
            <Text style={styles.statLabel}>Coupons</Text>
          </View>
        </View>

        {sections.length === 0 && (
          <View style={styles.emptyState}>
            <Icon name="tag" size={48} color={tokens.borderStrong} />
            <Text style={styles.emptyTitle}>No Offers Available</Text>
            <Text style={styles.emptyDesc}>Check back later for amazing deals!</Text>
          </View>
        )}

        {sections.map((section, idx) => (
          <View key={idx} style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              {isSeasonal ? <BaubleIcon size={17} /> : null}
              <Text style={styles.sectionTitle}>{section.title}</Text>
            </View>
            {section.data.map((offer) => (
              <OfferListItem
                key={offer._id}
                offer={offer}
                onPress={() => handleOpenOfferDetail(offer)}
              />
            ))}
          </View>
        ))}

        <View style={{ height: 40 }} />
      </Animated.ScrollView>
    </PremiumRefreshWrapper>

    {/* Detail Modal */}
    <CouponDetailModal
      visible={detailModalVisible}
      offer={selectedOffer}
      theme={{ primary: tokens.cta.primary }}
      onClose={() => setDetailModalVisible(false)}
    />
    </View>
  );
}

function OfferListItem({
  offer,
  onPress,
}: {
  offer: Offer;
  onPress: () => void;
}) {
  const showToast = useToast();
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [timeLeft, setTimeLeft] = useState('');
  const isNotEligible = offer.eligible === false;

  useEffect(() => {
    if (!offer.isFlashSale) return;
    const update = () => {
      const diff = new Date(offer.endDate).getTime() - Date.now();
      if (diff <= 0) { setTimeLeft('Expired'); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      setTimeLeft(`${h}h ${m}m left`);
    };
    update();
    const timer = setInterval(update, 60000);
    return () => clearInterval(timer);
  }, [offer]);

  const handleCopyCode = async (e: any) => {
    e?.stopPropagation?.();
    if (offer.couponCode) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      await Clipboard.setStringAsync(offer.couponCode);
      showToast({ message: `Coupon code "${offer.couponCode}" copied! 📋`, type: 'success' });
    }
  };

  const discountLabel = offer.discountType === 'flat'
    ? `₹${offer.discountValue} OFF`
    : `${offer.discountValue}% OFF`;

  const applicableLabel = offer.applicableTo === 'try_and_buy'
    ? 'Try & Buy Only'
    : offer.applicableTo === 'courier'
      ? 'Standard Cart Only'
      : 'All Orders';

  const applicableColor = offer.applicableTo === 'try_and_buy'
    ? tokens.status.ok
    : offer.applicableTo === 'courier'
      ? tokens.accent.primary
      : tokens.text.muted;

  const applicableBg = offer.applicableTo === 'try_and_buy'
    ? tokens.status.okSoft
    : offer.applicableTo === 'courier'
      ? tokens.accent.soft
      : tokens.surfaceAlt;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[styles.offerCard, isNotEligible && { opacity: 0.5 }]}
    >
      <View style={styles.offerLeft}>
        <View style={[styles.discountCircle, { backgroundColor: isNotEligible ? tokens.surfaceAlt : tokens.brand.soft }]}>
          {isSeasonal && !isNotEligible ? <BaubleIcon size={18} /> : null}
          <Text style={[styles.discountText, { color: isNotEligible ? tokens.text.faint : tokens.brand.deep }]}>{discountLabel}</Text>
        </View>
      </View>
      <View style={styles.offerCenter}>
        <Text style={[styles.offerTitle, isNotEligible && { color: tokens.text.faint }]} numberOfLines={2}>{offer.title}</Text>
        {offer.description ? (
          <Text style={styles.offerDesc} numberOfLines={1}>{offer.description}</Text>
        ) : null}
        <View style={styles.offerMeta}>
          <OfferBadge type={offer.type} compact />
          <View style={{ backgroundColor: applicableBg, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
            <Text style={{ fontSize: 9, fontWeight: '700', color: applicableColor }}>{applicableLabel}</Text>
          </View>
          {offer.conditions?.minCartValue ? (
            <Text style={styles.offerCondition}>Above ₹{offer.conditions.minCartValue}</Text>
          ) : null}
        </View>
        {isNotEligible && offer.reason ? (
          <Text style={{ fontSize: 10, color: tokens.status.err, fontWeight: '600', marginTop: 4 }}>{offer.reason}</Text>
        ) : null}
      </View>
      <View style={styles.offerRight}>
        {offer.couponCode ? (
          <TouchableOpacity
            style={styles.couponTag}
            onPress={handleCopyCode}
            activeOpacity={0.7}
          >
            <Ionicons name="copy-outline" size={11} color={tokens.text.secondary} style={{ marginRight: 3 }} />
            <Text style={styles.couponTagText}>{offer.couponCode}</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.autoTag}>
            <Text style={styles.autoTagText}>Auto</Text>
          </View>
        )}
        {offer.isFlashSale && timeLeft && (
          <Text style={styles.timerText}>{timeLeft}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: t.bg },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: t.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: t.cta.onPrimary,
  },
  scrollContent: {
    padding: 16,
  },
  statsBar: {
    flexDirection: 'row',
    backgroundColor: t.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: t.border,
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: t.text.faint,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    backgroundColor: t.border,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: t.text.muted,
    marginTop: 12,
  },
  emptyDesc: {
    fontSize: 13,
    color: t.text.faint,
    marginTop: 4,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: t.text.primary,
  },
  offerCard: {
    flexDirection: 'row',
    backgroundColor: t.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: t.border,
    alignItems: 'center',
  },
  offerLeft: {
    marginRight: 12,
  },
  discountCircle: {
    width: 60,
    height: 60,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
  },
  discountText: {
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 15,
  },
  offerCenter: {
    flex: 1,
  },
  offerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: t.text.primary,
    marginBottom: 2,
  },
  offerDesc: {
    fontSize: 12,
    color: t.text.muted,
    marginBottom: 6,
  },
  offerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  offerCondition: {
    fontSize: 11,
    fontWeight: '500',
    color: t.text.faint,
  },
  offerRight: {
    alignItems: 'flex-end',
    gap: 4,
    marginLeft: 8,
  },
  couponTag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: t.border,
    borderStyle: 'dashed',
    backgroundColor: t.bg,
  },
  couponTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: t.text.secondary,
    letterSpacing: 0.5,
  },
  autoTag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: t.status.okSoft,
  },
  autoTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: t.status.ok,
  },
  timerText: {
    fontSize: 10,
    fontWeight: '700',
    color: t.status.err,
  },
});
