import React, { useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Dimensions,
  ActivityIndicator,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import BottomSheetModal from '@/components/common/BottomSheetModal';
import { GiftIcon, SnowflakeIcon } from '@/components/seasonal/SeasonalArt';
import CouponDetailModal from './CouponDetailModal';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface OfferItem {
  _id: string;
  title: string;
  description?: string;
  couponCode?: string;
  requiresCoupon?: boolean;
  scope?: 'admin' | 'merchant';
  merchantName?: string;
  storeName?: string;

  discountType?: 'percentage' | 'flat';
  discountValue?: number;
  discountAmount?: number;
  maxDiscount?: number;
  conditions?: {
    minCartValue?: number;
    minOrderValue?: number;
    [key: string]: any;
  };
  reason?: string;
  [key: string]: any;
}

interface CouponOffersModalProps {
  visible: boolean;
  onClose: () => void;
  offers: OfferItem[];
  appliedOffers: any[];
  appliedCouponCode?: string | null;
  onApplyCoupon: (code: string) => Promise<boolean | void | { success: boolean; message?: string }>;
  onApplyOffer: (offer: OfferItem) => Promise<boolean | void | { success: boolean; message?: string }>;
  onRemoveOffer?: (offerId: string) => Promise<void>;
  onRemoveCoupon?: () => Promise<void>;
  themeColor?: string;
  orderType?: 'try_and_buy' | 'courier';
  cartTotal?: number;
}

export default function CouponOffersModal({
  visible,
  onClose,
  offers = [],
  appliedOffers = [],
  appliedCouponCode,
  onApplyCoupon,
  onApplyOffer,
  onRemoveOffer,
  onRemoveCoupon,
  themeColor,
  orderType = 'try_and_buy',
  cartTotal = 0,
}: CouponOffersModalProps) {
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);
  const effectiveThemeColor = themeColor || tokens.cta.primary;
  const [inputCode, setInputCode] = useState('');
  const [loadingCode, setLoadingCode] = useState(false);
  const [loadingOfferId, setLoadingOfferId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedTab, setSelectedTab] = useState<'all' | 'coupons' | 'offers'>('all');
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedOfferForDetail, setSelectedOfferForDetail] = useState<OfferItem | null>(null);

  const isManualCoupon = (item: OfferItem) =>
    Boolean(item.requiresCoupon === true || (item.couponCode && !item.autoApply && item.type !== 'FREE_DELIVERY' && !item.freeDelivery));

  // Hide redundant unapplied pure auto/first-time free-delivery offers when another auto free-delivery offer is active
  const visibleOffers = useMemo(() => {
    const activeAutoFreeDelIds = new Set(
      appliedOffers
        .filter((o: any) => !isManualCoupon(o) && (o.freeDelivery || o.type === 'FREE_DELIVERY'))
        .map((o: any) => String(o.offerId || o._id || ''))
        .filter(Boolean)
    );
    if (activeAutoFreeDelIds.size === 0) return offers;
    return offers.filter((item) => {
      const isPureAutoFreeDel =
        !isManualCoupon(item) &&
        Boolean(item.freeDelivery || item.type === 'FREE_DELIVERY') &&
        Number(item.discountValue || 0) === 0;
      if (isPureAutoFreeDel && !activeAutoFreeDelIds.has(String(item._id))) {
        return false;
      }
      return true;
    });
  }, [offers, appliedOffers]);

  // Separate coupons vs store offers
  const { couponList, offerList } = useMemo(() => {
    const coupons: OfferItem[] = [];
    const deals: OfferItem[] = [];

    visibleOffers.forEach((item) => {
      if (isManualCoupon(item)) {
        coupons.push(item);
      } else {
        deals.push(item);
      }
    });

    return { couponList: coupons, offerList: deals };
  }, [visibleOffers]);

  const filteredList = useMemo(() => {
    if (selectedTab === 'coupons') return couponList;
    if (selectedTab === 'offers') return offerList;
    return [...couponList, ...offerList];
  }, [selectedTab, couponList, offerList]);

  const handleApplyInputCode = async () => {
    if (!inputCode.trim()) return;
    setLoadingCode(true);
    setErrorMessage(null);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const res: any = await onApplyCoupon(inputCode.trim().toUpperCase());
      const isSuccess = res === true || res?.success === true;
      if (isSuccess) {
        setInputCode('');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onClose();
      } else {
        const errorMsg = res?.message || 'Invalid or inapplicable coupon code';
        setErrorMessage(errorMsg);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to apply coupon');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoadingCode(false);
    }
  };

  const handleApplyItem = async (item: OfferItem) => {
    if (loadingOfferId) return;
    setLoadingOfferId(item._id);
    setErrorMessage(null);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (item.couponCode || item.requiresCoupon) {
        const codeToApply = item.couponCode || item.title;
        const res: any = await onApplyCoupon(codeToApply);
        const isSuccess = res === true || res?.success === true;
        if (isSuccess) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onClose();
        } else {
          const errorMsg = res?.message || item.reason || 'Coupon could not be applied to this cart';
          setErrorMessage(errorMsg);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
      } else {
        const res: any = await onApplyOffer(item);
        const isSuccess = res !== false && res?.success !== false;
        if (isSuccess) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onClose();
        } else {
          const errorMsg = res?.message || item.reason || 'Offer could not be applied';
          setErrorMessage(errorMsg);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to apply offer');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoadingOfferId(null);
    }
  };

  const handleRemoveItem = async (item: OfferItem) => {
    if (loadingOfferId) return;
    setLoadingOfferId(item._id);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if ((item.couponCode && item.couponCode === appliedCouponCode) || item.requiresCoupon) {
        if (onRemoveCoupon) await onRemoveCoupon();
      } else if (onRemoveOffer) {
        await onRemoveOffer(item._id);
      }
    } catch (err) {
      console.error('Error removing offer/coupon:', err);
    } finally {
      setLoadingOfferId(null);
    }
  };

  const hasActiveAutoFreeDelivery = useMemo(() => {
    return appliedOffers.some(
      (o: any) =>
        (o.freeDelivery || o.type === 'FREE_DELIVERY') &&
        o.requiresCoupon !== true &&
        (!appliedCouponCode || o.couponCode?.toUpperCase() !== appliedCouponCode.toUpperCase())
    );
  }, [appliedOffers, appliedCouponCode]);

  const isItemApplied = (item: OfferItem) => {
    if (appliedCouponCode && item.couponCode && item.couponCode.toUpperCase() === appliedCouponCode.toUpperCase()) {
      return true;
    }
    return appliedOffers.some(
      (o: any) => (o._id?.toString() || o.offerId?.toString()) === item._id.toString()
    );
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose} backdropColor={tokens.overlay}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ width: '100%' }}
      >
        <View style={styles.sheetContainer}>
          {/* Handle bar */}
          <View style={styles.dragHandle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {isSeasonal ? (
                  <GiftIcon size={20} color={effectiveThemeColor} />
                ) : (
                  <Icon name="ticket" size={22} color={effectiveThemeColor} />
                )}
                <Text style={styles.headerTitle} accessibilityRole="header">Coupons & Offers</Text>
              </View>
              <Text style={styles.headerSubtitle}>
                Apply best discount for your order {cartTotal > 0 ? `(Cart: ₹${cartTotal})` : ''}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Close coupons and offers"
            >
              <Icon name="close" size={20} color={tokens.text.muted} />
            </TouchableOpacity>
          </View>

          {/* Coupon Input Row */}
          <View style={styles.inputContainer}>
            <View style={styles.inputWrapper}>
              <Icon name="pricetag-outline" size={18} color={tokens.text.faint} />
              <TextInput
                style={styles.input}
                placeholder="Enter coupon code"
                placeholderTextColor={tokens.text.muted}
                accessibilityLabel="Coupon code"
                value={inputCode}
                onChangeText={(t) => {
                  setInputCode(t.toUpperCase());
                  if (errorMessage) setErrorMessage(null);
                }}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              {inputCode.length > 0 && (
                <TouchableOpacity
                  onPress={() => setInputCode('')}
                  style={{ padding: 4 }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Clear coupon code"
                >
                  <Icon name="close-circle" size={16} color={tokens.text.faint} />
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity
              style={[
                styles.applyInputBtn,
                { backgroundColor: inputCode.trim() ? effectiveThemeColor : tokens.border },
              ]}
              onPress={handleApplyInputCode}
              disabled={!inputCode.trim() || loadingCode}
              accessibilityRole="button"
              accessibilityLabel="Apply entered coupon code"
              accessibilityState={{ disabled: !inputCode.trim() || loadingCode, busy: loadingCode }}
            >
              {loadingCode ? (
                <ActivityIndicator size="small" color={tokens.text.inverse} />
              ) : (
                <Text
                  style={[
                    styles.applyInputBtnText,
                    { color: inputCode.trim() ? tokens.text.inverse : tokens.text.muted },
                  ]}
                >
                  APPLY
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Error message */}
          {errorMessage && (
            <View style={styles.errorBanner} accessibilityLiveRegion="polite">
              <Icon name="alert" variant="filled" size={16} color={tokens.status.err} />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          {/* Filter Tabs */}
          <View style={styles.tabsRow} accessibilityRole="tablist">
            <TouchableOpacity
              style={[styles.tabBtn, selectedTab === 'all' && [styles.activeTabBtn, { borderColor: effectiveThemeColor, backgroundColor: effectiveThemeColor + '10' }]]}
              onPress={() => setSelectedTab('all')}
              accessibilityRole="tab"
              accessibilityLabel={`All offers, ${visibleOffers.length}`}
              accessibilityState={{ selected: selectedTab === 'all' }}
            >
              <Text style={[styles.tabText, selectedTab === 'all' && [styles.activeTabText, { color: effectiveThemeColor }]]}>
                All ({visibleOffers.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, selectedTab === 'coupons' && [styles.activeTabBtn, { borderColor: effectiveThemeColor, backgroundColor: effectiveThemeColor + '10' }]]}
              onPress={() => setSelectedTab('coupons')}
              accessibilityRole="tab"
              accessibilityLabel={`Coupons, ${couponList.length}`}
              accessibilityState={{ selected: selectedTab === 'coupons' }}
            >
              <Icon name="ticket-outline" size={13} color={selectedTab === 'coupons' ? effectiveThemeColor : tokens.text.muted} />
              <Text style={[styles.tabText, selectedTab === 'coupons' && [styles.activeTabText, { color: effectiveThemeColor }]]}>
                Coupons ({couponList.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, selectedTab === 'offers' && [styles.activeTabBtn, { borderColor: effectiveThemeColor, backgroundColor: effectiveThemeColor + '10' }]]}
              onPress={() => setSelectedTab('offers')}
              accessibilityRole="tab"
              accessibilityLabel={`Offers, ${offerList.length}`}
              accessibilityState={{ selected: selectedTab === 'offers' }}
            >
              <Icon name="pricetag-outline" size={13} color={selectedTab === 'offers' ? effectiveThemeColor : tokens.text.muted} />
              <Text style={[styles.tabText, selectedTab === 'offers' && [styles.activeTabText, { color: effectiveThemeColor }]]}>
                Offers ({offerList.length})
              </Text>
            </TouchableOpacity>
          </View>

          {/* Stacking reassurance banner when Free Delivery auto-offer is active */}
          {hasActiveAutoFreeDelivery && (
            <View style={styles.stackingBanner}>
              <Icon name="checkmark-circle" size={16} color={tokens.status.ok} />
              <Text style={styles.stackingBannerText}>
                Free Delivery is auto-applied and stays active when you apply a coupon!
              </Text>
            </View>
          )}

          {/* Offers / Coupons Scrollable List */}
          <ScrollView
            style={styles.listContainer}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {filteredList.length === 0 ? (
              <View style={styles.emptyState}>
                {isSeasonal ? (
                  <SnowflakeIcon size={44} color={tokens.borderStrong} />
                ) : (
                  <Icon name="ticket-outline" size={48} color={tokens.borderStrong} />
                )}
                <Text style={styles.emptyStateTitle}>No offers available in this category</Text>
                <Text style={styles.emptyStateSub}>You can still enter a valid promo code above.</Text>
              </View>
            ) : (
              filteredList.map((item) => {
                const isApplied = isItemApplied(item);
                const isIneligible = !isApplied && item.eligible === false;
                const isThisLoading = loadingOfferId === item._id;
                const isCoupon = isManualCoupon(item);
                const isFreeDel = Boolean(item.freeDelivery || item.type === 'FREE_DELIVERY');

                const minCartValue = item.conditions?.minCartValue || 0;
                const minOrderValue = item.conditions?.minOrderValue || 0;
                const threshold = Math.max(minCartValue, minOrderValue);
                const showTryAndBuyWarning = orderType === 'try_and_buy' && threshold > 0;

                return (
                  <View key={item._id} style={styles.cardWrapper}>
                    <View
                      style={[
                        styles.offerCard,
                        isCoupon ? styles.couponBorder : styles.dealBorder,
                        isApplied && { borderColor: tokens.status.ok, backgroundColor: tokens.status.okSoft },
                        isIneligible && { opacity: 0.6, backgroundColor: tokens.surfaceAlt },
                        showTryAndBuyWarning && styles.cardNoBottomRadius,
                      ]}
                    >
                      {/* Left Badge Indicator */}
                      <View style={styles.cardHeaderRow}>
                        <View style={styles.cardBadgeGroup}>
                          <View
                            style={[
                              styles.categoryBadge,
                              isFreeDel
                                ? { backgroundColor: tokens.status.okSoft, borderColor: tokens.status.ok }
                                : isCoupon
                                ? { backgroundColor: tokens.accent.soft, borderColor: tokens.accent.primary }
                                : { backgroundColor: tokens.status.warnSoft, borderColor: tokens.status.warn },
                            ]}
                          >
                            <Icon
                              name={isFreeDel ? 'bicycle-outline' : isCoupon ? 'ticket-outline' : 'pricetag-outline'}
                              size={11}
                              color={isFreeDel ? tokens.status.ok : isCoupon ? tokens.accent.primary : tokens.status.warn}
                            />
                            <Text
                              style={[
                                styles.categoryBadgeText,
                                isFreeDel
                                  ? { color: tokens.status.ok }
                                  : isCoupon ? { color: tokens.accent.primary } : { color: tokens.status.warn },
                              ]}
                            >
                              {isFreeDel ? 'FREE DELIVERY' : isCoupon ? 'COUPON CODE' : 'STORE OFFER'}
                            </Text>
                          </View>

                          {(item.merchantName || item.storeName) ? (
                            <View style={styles.merchantChip}>
                              <Icon name="storefront" size={10} color={tokens.status.warn} />
                              <Text style={styles.merchantChipText} numberOfLines={1}>
                                {item.merchantName || item.storeName}
                              </Text>
                            </View>
                          ) : item.scope === 'admin' ? (
                            <View style={styles.platformChip}>
                              <Icon name="shield-checkmark" size={10} color={tokens.brand.dark} />
                              <Text style={styles.platformChipText}>
                                FlashFits
                              </Text>
                            </View>
                          ) : null}

                          {isApplied && (
                            <View style={styles.appliedPill}>
                              <Icon name="checkmark-circle" size={11} color={tokens.status.ok} />
                              <Text style={styles.appliedPillText}>
                                {isCoupon ? 'APPLIED' : 'AUTO-APPLIED'}
                              </Text>
                            </View>
                          )}
                        </View>

                        {/* Save amount pill */}
                        {!!item.discountAmount ? (
                          <View style={styles.savingsPill}>
                            <Text style={styles.savingsTag} numberOfLines={1}>
                              Save ₹{item.discountAmount}
                            </Text>
                          </View>
                        ) : isFreeDel ? (
                          <View style={styles.savingsPill}>
                            <Text style={styles.savingsTag} numberOfLines={1}>
                              Free Fees
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {/* Main Card Body */}
                      <View style={styles.cardMain}>
                        <TouchableOpacity
                          style={styles.cardLeft}
                          activeOpacity={0.75}
                          onPress={() => {
                            setSelectedOfferForDetail(item);
                            setDetailModalVisible(true);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`${isCoupon && item.couponCode ? item.couponCode : item.title}, View Details and Terms`}
                        >
                          {isCoupon && item.couponCode ? (
                            <View style={styles.dashedCodeBox}>
                              <Text style={[styles.codeText, { color: effectiveThemeColor }]}>
                                {item.couponCode}
                              </Text>
                            </View>
                          ) : (
                            <Text style={styles.offerTitle}>{item.title}</Text>
                          )}

                          <Text style={styles.offerDesc} numberOfLines={2}>
                            {item.description || (item.freeDelivery ? '100% Free Delivery, Free Doorstep Returns & Free Waiting Time' : (item.discountValue ? `Get ${item.discountValue}${item.discountType === 'percentage' ? '%' : '₹'} off` : 'Special discount on your order'))}
                          </Text>

                          {threshold > 0 && (
                            <Text style={styles.thresholdText}>
                              • Applicable on orders above ₹{threshold}
                            </Text>
                          )}

                          {isIneligible && item.reason ? (
                            <Text style={styles.ineligibleText}>
                              {item.reason}
                            </Text>
                          ) : null}

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 4 }}>
                            <Text style={{ fontSize: 10.5, fontFamily: Typography.fontFamily.bold, color: effectiveThemeColor }}>
                              View Details & Terms
                            </Text>
                            <Icon name="fwd" size={11} color={effectiveThemeColor} />
                          </View>
                        </TouchableOpacity>

                        {/* Action Button */}
                        <View style={styles.cardRight}>
                          {isApplied ? (
                            !isCoupon && (item.autoApply || item.freeDelivery || item.type === 'FREE_DELIVERY' || !onRemoveOffer) ? (
                              <View style={styles.activeAutoBtn}>
                                <Icon name="checkmark-circle" size={14} color={tokens.status.ok} />
                                <Text style={styles.activeAutoBtnText}>Active</Text>
                              </View>
                            ) : (
                              <TouchableOpacity
                                style={styles.removeBtn}
                                onPress={() => handleRemoveItem(item)}
                                disabled={isThisLoading}
                                accessibilityRole="button"
                                accessibilityLabel={`Remove ${item.couponCode || item.title}`}
                                accessibilityState={{ disabled: isThisLoading, busy: isThisLoading }}
                              >
                                {isThisLoading ? (
                                  <ActivityIndicator size="small" color={tokens.status.err} />
                                ) : (
                                  <Text style={styles.removeBtnText}>Remove</Text>
                                )}
                              </TouchableOpacity>
                            )
                          ) : (
                            <TouchableOpacity
                              style={[
                                styles.applyCardBtn,
                                { backgroundColor: isIneligible ? tokens.borderStrong : effectiveThemeColor },
                              ]}
                              onPress={() => handleApplyItem(item)}
                              disabled={isThisLoading || isIneligible}
                              accessibilityRole="button"
                              accessibilityLabel={isIneligible ? `${item.couponCode || item.title} unavailable` : `Apply ${item.couponCode || item.title}`}
                              accessibilityState={{ disabled: isThisLoading || isIneligible, busy: isThisLoading }}
                            >
                              {isThisLoading ? (
                                <ActivityIndicator size="small" color={tokens.text.inverse} />
                              ) : (
                                <Text style={styles.applyCardBtnText}>
                                  {isIneligible ? 'UNAVAILABLE' : 'APPLY'}
                                </Text>
                              )}
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    </View>

                    {/* Try & Buy Warning Banner */}
                    {showTryAndBuyWarning && (
                      <View style={styles.tryNotice}>
                        <Icon name="info" variant="filled" size={14} color={tokens.status.warn} />
                        <Text style={styles.tryNoticeText}>
                          Try & Buy: Must keep items worth at least ₹{threshold} after trial.
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      {/* Offer / Coupon Details Modal */}
      <CouponDetailModal
        visible={detailModalVisible}
        offer={selectedOfferForDetail}
        theme={{ primary: effectiveThemeColor }}
        onClose={() => {
          setDetailModalVisible(false);
          setSelectedOfferForDetail(null);
        }}
        onApplyOffer={
          selectedOfferForDetail &&
          (selectedOfferForDetail.eligible !== false || isItemApplied(selectedOfferForDetail))
            ? () => {
                if (selectedOfferForDetail) {
                  handleApplyItem(selectedOfferForDetail);
                }
              }
            : undefined
        }
        isApplied={selectedOfferForDetail ? isItemApplied(selectedOfferForDetail) : false}
      />
    </BottomSheetModal>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: t.overlay,
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
    },
    sheetContainer: {
      backgroundColor: t.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      height: SCREEN_HEIGHT * 0.82,
      maxHeight: SCREEN_HEIGHT * 0.88,
      paddingTop: 8,
      paddingHorizontal: 20,
      paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    },
    dragHandle: {
      width: 40,
      height: 4,
      backgroundColor: t.borderStrong,
      borderRadius: 2,
      alignSelf: 'center',
      marginBottom: 12,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    headerTitle: {
      fontSize: 18,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    headerSubtitle: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
      marginTop: 2,
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: t.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    inputContainer: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 12,
    },
    inputWrapper: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.surfaceAlt,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      paddingHorizontal: 12,
      height: 46,
      gap: 8,
    },
    input: {
      flex: 1,
      fontSize: 14,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      letterSpacing: 0.5,
    },
    applyInputBtn: {
      paddingHorizontal: 18,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
      height: 46,
    },
    applyInputBtnText: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
      letterSpacing: 0.5,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: t.status.errSoft,
      borderColor: t.status.err,
      borderWidth: 1,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 12,
    },
    errorText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.medium,
      color: t.status.err,
      flex: 1,
    },
    tabsRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 14,
    },
    tabBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingVertical: 7,
      paddingHorizontal: 12,
      borderRadius: 20,
      backgroundColor: t.surfaceAlt,
      borderWidth: 1,
      borderColor: t.border,
    },
    activeTabBtn: {
      borderWidth: 1,
    },
    tabText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.text.muted,
    },
    activeTabText: {
      fontFamily: Typography.fontFamily.bold,
    },
    listContainer: {
      flex: 1,
    },
    listContent: {
      paddingBottom: 24,
      gap: 12,
    },
    cardWrapper: {
      marginBottom: 4,
    },
    offerCard: {
      backgroundColor: t.surfaceAlt,
      borderRadius: 16,
      padding: 14,
    },
    couponBorder: {
      borderWidth: 1.5,
      borderColor: t.brand.softLine,
      borderStyle: 'dashed',
    },
    dealBorder: {
      borderWidth: 1.5,
      borderColor: t.border,
    },
    cardNoBottomRadius: {
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      borderBottomWidth: 0,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 8,
      marginBottom: 10,
    },
    cardBadgeGroup: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    categoryBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1,
      borderRadius: 6,
      paddingHorizontal: 7,
      paddingVertical: 3,
    },
    categoryBadgeText: {
      fontSize: 10,
      fontFamily: Typography.fontFamily.bold,
      letterSpacing: 0.4,
    },
    merchantChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: t.status.warnSoft,
      borderColor: t.status.warn,
      borderWidth: 1,
      paddingHorizontal: 6,
      paddingVertical: 2.5,
      borderRadius: 6,
      maxWidth: 150,
    },
    merchantChipText: {
      fontSize: 10,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.warn,
    },
    platformChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: t.brand.soft,
      borderColor: t.brand.softLine,
      borderWidth: 1,
      paddingHorizontal: 6,
      paddingVertical: 2.5,
      borderRadius: 6,
    },
    platformChipText: {
      fontSize: 10,
      fontFamily: Typography.fontFamily.bold,
      color: t.brand.deep,
    },
    appliedPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: t.status.okSoft,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 6,
    },
    appliedPillText: {
      fontSize: 10,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.ok,
    },
    savingsPill: {
      flexShrink: 0,
      backgroundColor: t.status.okSoft,
      borderWidth: 1,
      borderColor: t.status.ok,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    savingsTag: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.ok,
    },
    cardMain: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    cardLeft: {
      flex: 1,
      minWidth: 0,
    },
    dashedCodeBox: {
      alignSelf: 'flex-start',
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.borderStrong,
      borderStyle: 'dashed',
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 3,
      marginBottom: 4,
    },
    codeText: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
      letterSpacing: 1,
    },
    offerTitle: {
      fontSize: 14,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      marginBottom: 2,
    },
    offerDesc: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.regular,
      color: t.text.muted,
      lineHeight: 16,
    },
    thresholdText: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
      marginTop: 4,
    },
    ineligibleText: {
      fontSize: 10.5,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.status.err,
      marginTop: 3,
    },
    cardRight: {
      justifyContent: 'center',
      alignItems: 'flex-end',
    },
    applyCardBtn: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 10,
      minWidth: 70,
      alignItems: 'center',
    },
    applyCardBtnText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.inverse,
    },
    removeBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: t.status.errSoft,
      borderWidth: 1,
      borderColor: t.status.err,
      minWidth: 70,
      alignItems: 'center',
    },
    removeBtnText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.err,
    },
    activeAutoBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 10,
      backgroundColor: t.status.okSoft,
      borderWidth: 1,
      borderColor: t.status.ok,
    },
    activeAutoBtnText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.ok,
    },
    stackingBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: t.status.okSoft,
      borderWidth: 1,
      borderColor: t.status.ok,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginBottom: 12,
    },
    stackingBannerText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.status.ok,
      flex: 1,
    },
    tryNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: t.status.warnSoft,
      borderBottomLeftRadius: 16,
      borderBottomRightRadius: 16,
      borderWidth: 1.5,
      borderColor: t.status.warn,
      borderStyle: 'dashed',
      borderTopWidth: 0,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    tryNoticeText: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.medium,
      color: t.status.warn,
      flex: 1,
    },
    emptyState: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 40,
    },
    emptyStateTitle: {
      fontSize: 14,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.text.muted,
      marginTop: 10,
    },
    emptyStateSub: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.regular,
      color: t.text.muted,
      marginTop: 4,
    },
  });
