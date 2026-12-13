import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useOffers } from '../../context/OffersContext';
import { useCart } from '../../context/CartContext';
import { useCourierCart } from '../../context/CourierCartContext';
import CouponOffersModal, { OfferItem } from '../modals/CouponOffersModal';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import { GiftIcon } from '@/components/seasonal/SeasonalArt';

interface CouponInputProps {
  cartContext: any;
  themeColor?: string;
  orderType?: 'try_and_buy' | 'courier';
  appliedOffersData?: any;
  onOffersUpdated?: () => void;
}

/**
 * CouponInput / CouponOffersSection
 * Shows a compact input bar and "View all offers" trigger when unapplied,
 * or ONLY the applied coupons and offers with distinct badges when applied.
 */
export default function CouponInput({
  cartContext,
  themeColor,
  orderType = 'try_and_buy',
  appliedOffersData,
  onOffersUpdated,
}: CouponInputProps) {
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);
  const effectiveThemeColor = themeColor || tokens.cta.primary;
  const { refreshCart, applyOffer, removeOffer } = useCart();
  const { refreshCart: refreshCourierCart, applyOfferCourier, removeOfferCourier } = useCourierCart();

  const {
    offers,
    couponCode,
    couponLoading,
    couponError,
    applyCoupon,
    removeCoupon,
    computeBestOffers,
    setCouponCode,
  } = useOffers();

  const [inputCode, setInputCode] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [localLoading, setLocalLoading] = useState(false);

  const cartContextString = JSON.stringify(cartContext);

  useEffect(() => {
    if (couponCode) {
      computeBestOffers(cartContext, couponCode);
    }
  }, [couponCode, cartContextString, computeBestOffers]);

  // 1. Get current merchantId (if Try & Buy)
  const merchantId = orderType === 'try_and_buy'
    ? Object.keys(cartContext?.merchantTotals || {})[0]
    : undefined;

  // 2. Filter global offers matching scope & order type
  const applicableGlobalOffers = useMemo(() => {
    return offers.filter((offer) => {
      // Scope check
      if (offer.scope === 'merchant') {
        const offerMid = offer.merchantId?.toString() || (offer.merchantId as any)?._id?.toString();
        if (!offerMid || offerMid !== merchantId) {
          return false;
        }
      }

      // Order type check
      if (offer.applicableTo && offer.applicableTo !== 'both') {
        if (offer.applicableTo !== orderType) {
          return false;
        }
      }

      return true;
    });
  }, [offers, merchantId, orderType]);

  // 3. Combine with backend availableOffers
  const backendAvailableOffers = appliedOffersData?.availableOffers || [];

  // Applied list
  const appliedList = appliedOffersData?.appliedOffers || [];

  const isManualCouponOffer = (o: any) =>
    Boolean(o?.requiresCoupon === true || (o?.couponCode && !o?.autoApply && o?.type !== 'FREE_DELIVERY' && !o?.freeDelivery));

  const combinedOffers: OfferItem[] = useMemo(() => {
    const allMap = new Map<string, OfferItem>();

    applicableGlobalOffers.forEach((o: any) => {
      allMap.set(o._id.toString(), o);
    });

    backendAvailableOffers.forEach((o: any) => {
      allMap.set(o._id.toString(), o);
    });

    const activeAutoFreeDeliveryIds = new Set(
      appliedList
        .filter((o: any) => !isManualCouponOffer(o) && (o.freeDelivery || o.type === 'FREE_DELIVERY'))
        .map((o: any) => String(o.offerId || o._id || ''))
        .filter(Boolean)
    );

    return Array.from(allMap.values()).filter((o) => {
      if (
        o.reason === 'You have already used this offer' ||
        o.reason === 'This offer is for first-time users only' ||
        o.reason === 'Offer usage limit reached'
      ) {
        return false;
      }
      const isPureAutoFreeDel =
        !isManualCouponOffer(o) &&
        Boolean(o.freeDelivery || o.type === 'FREE_DELIVERY') &&
        Number(o.discountValue || 0) === 0;
      if (isPureAutoFreeDel && activeAutoFreeDeliveryIds.size > 0 && !activeAutoFreeDeliveryIds.has(String(o._id))) {
        return false;
      }
      return true;
    });
  }, [applicableGlobalOffers, backendAvailableOffers, appliedList]);

  // Detect if backend applied offers has an explicit manual coupon
  const backendAppliedCoupon = useMemo(() => {
    return appliedList.find((o: any) => isManualCouponOffer(o));
  }, [appliedList]);

  // Sync couponCode from backend cart if context doesn't have it
  useEffect(() => {
    if (!couponCode && backendAppliedCoupon?.couponCode) {
      setCouponCode(backendAppliedCoupon.couponCode.toUpperCase());
    }
  }, [couponCode, backendAppliedCoupon, setCouponCode]);

  const activeCouponCode = couponCode || backendAppliedCoupon?.couponCode;

  // Is the coupon actually qualified and active in this cart?
  const isCouponActive = useMemo(() => {
    if (!activeCouponCode) return false;
    return appliedList.some(
      (o: any) =>
        (o.couponCode?.toUpperCase() === activeCouponCode.toUpperCase() && (o.requiresCoupon !== false || !o.autoApply)) ||
        (o.requiresCoupon && (Number(o.discountApplied || o.discountAmount) > 0 || o.freeDelivery))
    );
  }, [appliedList, activeCouponCode]);

  const activeCouponOffer = useMemo(() => {
    if (!activeCouponCode || !isCouponActive) return null;
    return appliedList.find(
      (o: any) =>
        o.couponCode?.toUpperCase() === activeCouponCode.toUpperCase() ||
        o.requiresCoupon === true
    ) || null;
  }, [appliedList, activeCouponCode, isCouponActive]);

  // If coupon was entered, but conditions are not met for this cart:
  const ineligibleCouponReason = useMemo(() => {
    if (activeCouponCode && !isCouponActive && appliedList.length === 0) {
      const match = combinedOffers.find(
        (o: any) => o.couponCode?.toUpperCase() === activeCouponCode.toUpperCase()
      );
      return match?.reason || 'Conditions not met for this cart';
    }
    return null;
  }, [activeCouponCode, isCouponActive, appliedList.length, combinedOffers]);

  const hasAppliedOffers = appliedList.length > 0 || isCouponActive;
  const totalSavings = (appliedOffersData?.totalDiscount || 0);
  const hasFreeDeliveryApplied = Boolean(
    appliedOffersData?.freeDelivery ||
      appliedList.some((o: any) => o.freeDelivery || o.type === 'FREE_DELIVERY')
  );

  const handleApplyCode = async (codeOverride?: string): Promise<{ success: boolean; message?: string }> => {
    const code = (codeOverride || inputCode).trim().toUpperCase();
    if (!code) return { success: false, message: 'Please enter a coupon code' };

    setLocalLoading(true);
    try {
      const res = await applyCoupon(code, cartContext, orderType);
      const isSuccess = Boolean(res?.success ?? res);
      if (isSuccess) {
        setInputCode('');
        if (orderType === 'try_and_buy') {
          await refreshCart();
        } else {
          await refreshCourierCart();
        }
        if (onOffersUpdated) onOffersUpdated();
        return { success: true, message: res?.message || 'Coupon applied successfully' };
      }
      return { success: false, message: res?.message || couponError || 'Invalid coupon code' };
    } catch (err: any) {
      console.error('Failed to apply coupon:', err);
      return { success: false, message: err?.message || 'Failed to apply coupon' };
    } finally {
      setLocalLoading(false);
    }
  };

  const handleApplyOfferItem = async (offer: OfferItem) => {
    setLocalLoading(true);
    try {
      if (offer.requiresCoupon && offer.couponCode) {
        return await handleApplyCode(offer.couponCode);
      } else {
        if (orderType === 'try_and_buy') {
          await applyOffer(offer._id);
          await refreshCart();
        } else {
          await applyOfferCourier(offer._id);
          await refreshCourierCart();
        }
        if (onOffersUpdated) onOffersUpdated();
        return true;
      }
    } catch (err) {
      console.error('Failed to apply offer:', err);
      return false;
    } finally {
      setLocalLoading(false);
    }
  };

  const handleRemoveOfferItem = async (offerId: string) => {
    setLocalLoading(true);
    try {
      if (orderType === 'try_and_buy') {
        await removeOffer(offerId);
        await refreshCart();
      } else {
        await removeOfferCourier(offerId);
        await refreshCourierCart();
      }
      if (onOffersUpdated) onOffersUpdated();
    } catch (err) {
      console.error('Failed to remove offer:', err);
    } finally {
      setLocalLoading(false);
    }
  };

  const handleRemoveCouponCode = async () => {
    setLocalLoading(true);
    try {
      await removeCoupon();
      if (orderType === 'try_and_buy') {
        await refreshCart();
      } else {
        await refreshCourierCart();
      }
      if (onOffersUpdated) onOffersUpdated();
    } catch (err) {
      console.error('Failed to remove coupon:', err);
    } finally {
      setLocalLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* ─── WHEN OFFERS/COUPONS ARE APPLIED: SHOW ONLY APPLIED ITEMS ─── */}
      {hasAppliedOffers ? (
        <View style={styles.appliedCard}>
          <View style={styles.appliedHeader}>
            <View style={styles.appliedHeaderLeft}>
              <MaterialCommunityIcons name="tag-check" size={18} color={tokens.status.ok} />
              <Text style={styles.appliedHeaderTitle} numberOfLines={1}>Applied Discounts</Text>
            </View>
            {totalSavings > 0 ? (
              <View style={styles.savingsBadge}>
                <Text style={styles.savingsBadgeText}>Saved ₹{totalSavings}</Text>
              </View>
            ) : hasFreeDeliveryApplied ? (
              <View style={styles.savingsBadge}>
                <Text style={styles.savingsBadgeText}>Fees Waived</Text>
              </View>
            ) : null}
          </View>

          {/* List of Applied Items */}
          <View style={styles.appliedListContainer}>
            {/* Applied Coupon (if active) */}
            {activeCouponCode && isCouponActive && (
              <View style={styles.appliedItemRow}>
                <View style={styles.appliedItemLeft}>
                  <View style={styles.appliedMetaRow}>
                    <View style={[styles.typeBadge, styles.couponTypeBadge]}>
                      <Icon name="ticket-outline" size={10} color={tokens.accent.primary} />
                      <Text style={styles.couponTypeBadgeText}>COUPON</Text>
                    </View>
                  </View>
                  <Text style={styles.appliedCodeText} numberOfLines={1}>{activeCouponCode}</Text>
                  {(activeCouponOffer?.discountApplied || activeCouponOffer?.discountAmount) ? (
                    <Text style={styles.appliedDiscountSub}>
                      - ₹{activeCouponOffer?.discountApplied || activeCouponOffer?.discountAmount} off
                    </Text>
                  ) : activeCouponOffer?.title ? (
                    <Text style={styles.appliedDiscountSub} numberOfLines={1}>
                      {activeCouponOffer.title}
                    </Text>
                  ) : null}
                </View>
                <TouchableOpacity
                  onPress={handleRemoveCouponCode}
                  style={styles.inlineRemoveBtn}
                  disabled={localLoading || couponLoading}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove coupon ${activeCouponCode}`}
                  accessibilityState={{ disabled: localLoading || couponLoading }}
                >
                  <Text style={styles.inlineRemoveText}>Remove</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Applied Offers / Deals (auto-applied offers stay visible alongside coupon) */}
            {appliedList.map((appliedItem: any, idx: number) => {
              const id = appliedItem._id || appliedItem.offerId || idx;
              const isCouponItem = isManualCouponOffer(appliedItem);
              if (
                isCouponItem &&
                activeCouponCode &&
                isCouponActive &&
                (appliedItem.couponCode?.toUpperCase() === activeCouponCode.toUpperCase() || appliedItem.requiresCoupon)
              ) {
                // Already rendered above
                return null;
              }

              const isFreeDelItem = Boolean(appliedItem.freeDelivery || appliedItem.type === 'FREE_DELIVERY');
              const isAutoPlatformFreeDel = isFreeDelItem && !isCouponItem;
              const discountAmt = Number(appliedItem.discountApplied ?? appliedItem.discountAmount ?? 0);
              const badgeStyle = isCouponItem
                ? styles.couponTypeBadge
                : isFreeDelItem
                ? styles.freeDelTypeBadge
                : styles.offerTypeBadge;
              const badgeTextStyle = isCouponItem
                ? styles.couponTypeBadgeText
                : isFreeDelItem
                ? styles.freeDelTypeBadgeText
                : styles.offerTypeBadgeText;
              const badgeIconName = isCouponItem
                ? 'ticket-outline'
                : isFreeDelItem
                ? 'bicycle-outline'
                : 'pricetag-outline';
              const badgeIconColor = isCouponItem
                ? tokens.accent.primary
                : isFreeDelItem
                ? tokens.status.ok
                : tokens.status.warn;

              return (
                <View key={id} style={styles.appliedItemRow}>
                  <View style={styles.appliedItemLeft}>
                    <View style={styles.appliedMetaRow}>
                      <View style={[styles.typeBadge, badgeStyle]}>
                        <Icon name={badgeIconName} size={10} color={badgeIconColor} />
                        <Text style={badgeTextStyle}>
                          {isCouponItem ? 'COUPON' : isFreeDelItem ? 'FREE DELIVERY' : 'STORE OFFER'}
                        </Text>
                      </View>
                      {!isCouponItem && (
                        <Text style={styles.autoAppliedTag}>Auto-applied</Text>
                      )}
                    </View>
                    <Text style={styles.appliedTitleText} numberOfLines={1}>
                      {appliedItem.title || appliedItem.couponCode || (isFreeDelItem ? 'Free Delivery' : 'Offer')}
                    </Text>
                    {discountAmt > 0 ? (
                      <Text style={styles.appliedDiscountSub}>
                        - ₹{discountAmt} off
                      </Text>
                    ) : isFreeDelItem ? (
                      <Text style={styles.appliedDiscountSub} numberOfLines={1}>
                        Free delivery, returns & waiting
                      </Text>
                    ) : null}
                  </View>
                  {isAutoPlatformFreeDel ? (
                    <View style={styles.activeAutoBadge}>
                      <Icon name="checkmark-circle" size={13} color={tokens.status.ok} />
                      <Text style={styles.activeAutoBadgeText}>Active</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      onPress={() =>
                        isCouponItem
                          ? handleRemoveCouponCode()
                          : handleRemoveOfferItem(String(id))
                      }
                      style={styles.inlineRemoveBtn}
                      disabled={localLoading}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${appliedItem.title || appliedItem.couponCode || 'offer'}`}
                      accessibilityState={{ disabled: localLoading }}
                    >
                      <Text style={styles.inlineRemoveText}>Remove</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}

            {/* Fallback Free Delivery row if backend flagged freeDelivery=true without an offer item */}
            {Boolean(appliedOffersData?.freeDelivery) &&
              !appliedList.some((o: any) => o.freeDelivery || o.type === 'FREE_DELIVERY') && (
                <View style={styles.appliedItemRow}>
                  <View style={styles.appliedItemLeft}>
                    <View style={styles.appliedMetaRow}>
                      <View style={[styles.typeBadge, styles.freeDelTypeBadge]}>
                        <Icon name="bicycle-outline" size={10} color={tokens.status.ok} />
                        <Text style={styles.freeDelTypeBadgeText}>FREE DELIVERY</Text>
                      </View>
                      <Text style={styles.autoAppliedTag}>Auto-applied</Text>
                    </View>
                    <Text style={styles.appliedTitleText} numberOfLines={1}>
                      Free Delivery by FlashFits
                    </Text>
                    <Text style={styles.appliedDiscountSub} numberOfLines={1}>
                      Free delivery, returns & waiting
                    </Text>
                  </View>
                  <View style={styles.activeAutoBadge}>
                    <Icon name="checkmark-circle" size={13} color={tokens.status.ok} />
                    <Text style={styles.activeAutoBadgeText}>Active</Text>
                  </View>
                </View>
              )}
          </View>

          {/* Change or View Other Offers Button */}
          <TouchableOpacity
            style={styles.changeOffersBtn}
            onPress={() => setModalVisible(true)}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="View or change coupons and offers"
          >
            <Text style={[styles.changeOffersText, { color: effectiveThemeColor }]}>
              View or change coupons & offers
            </Text>
            <Icon name="chevron-forward" size={14} color={effectiveThemeColor} />
          </TouchableOpacity>
        </View>
      ) : (
        /* ─── WHEN NO COUPON/OFFER APPLIED: CLEAN INPUT + VIEW OFFERS POPUP TRIGGER ─── */
        <View style={styles.unappliedSection}>
          {/* Header */}
          <View style={styles.header}>
            <Icon name="pricetags" size={16} color={effectiveThemeColor} />
            <Text style={styles.headerTitle}>Coupons & Offers</Text>
          </View>

          {/* Ineligible Coupon Warning Banner */}
          {ineligibleCouponReason && activeCouponCode && (
            <View style={styles.ineligibleBanner}>
              <View style={styles.ineligibleLeft}>
                <Icon name="alert" size={16} color={tokens.status.warn} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.ineligibleTitle}>Coupon {activeCouponCode} not active</Text>
                  <Text style={styles.ineligibleReason}>{ineligibleCouponReason}</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={handleRemoveCouponCode}
                style={styles.ineligibleRemoveBtn}
                disabled={localLoading || couponLoading}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={`Remove ineligible coupon ${activeCouponCode}`}
                accessibilityState={{ disabled: localLoading || couponLoading }}
              >
                <Text style={styles.ineligibleRemoveText}>Remove</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Sleek Input Bar */}
          <View style={styles.inputRow}>
            <View style={styles.inputWrapper}>
              <Icon name="ticket-outline" size={16} color={tokens.text.muted} />
              <TextInput
                style={styles.input}
                placeholder="Enter coupon code"
                placeholderTextColor={tokens.text.muted}
                value={inputCode}
                onChangeText={(text) => setInputCode(text.toUpperCase())}
                autoCapitalize="characters"
                editable={!couponLoading && !localLoading}
                accessibilityLabel="Coupon code"
                accessibilityHint="Enter a promo or coupon code to apply"
              />
            </View>
            <TouchableOpacity
              style={[
                styles.applyBtn,
                { backgroundColor: inputCode.trim() ? effectiveThemeColor : tokens.border },
              ]}
              onPress={() => handleApplyCode()}
              disabled={!inputCode.trim() || couponLoading || localLoading}
              accessibilityRole="button"
              accessibilityLabel="Apply coupon code"
              accessibilityState={{ disabled: !inputCode.trim() || couponLoading || localLoading }}
            >
              {couponLoading || localLoading ? (
                <ActivityIndicator size="small" color={tokens.text.inverse} />
              ) : (
                <Text
                  style={[
                    styles.applyText,
                    { color: inputCode.trim() ? tokens.text.inverse : tokens.text.secondary },
                  ]}
                >
                  Apply
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Error Row */}
          {couponError && (
            <View style={styles.errorRow} accessibilityLiveRegion="polite">
              <Icon name="alert" variant="filled" size={14} color={tokens.status.err} />
              <Text style={styles.errorText}>{couponError}</Text>
            </View>
          )}

          {/* Pop-up Modal Trigger Banner */}
          <TouchableOpacity
            style={styles.viewOffersTrigger}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setModalVisible(true);
            }}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`View available offers and coupons. ${combinedOffers.length > 0 ? `${combinedOffers.length} offers available` : ''}`}
          >
            <View style={styles.triggerLeft}>
              <View style={[styles.triggerIconCircle, { backgroundColor: effectiveThemeColor + '15' }]}>
                {isSeasonal ? (
                  <GiftIcon size={17} color={effectiveThemeColor} />
                ) : (
                  <MaterialCommunityIcons name="ticket-percent" size={18} color={effectiveThemeColor} />
                )}
              </View>
              <View>
                <Text style={styles.triggerTitle}>View Available Offers & Coupons</Text>
                <Text style={styles.triggerSub}>
                  {combinedOffers.length > 0
                    ? `${combinedOffers.length} offers available to save more`
                    : 'Tap to browse exclusive discounts'}
                </Text>
              </View>
            </View>
            <View style={styles.triggerArrowCircle}>
              <Icon name="fwd" size={16} color={tokens.text.muted} />
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Pop-up Full Modal */}
      <CouponOffersModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        offers={combinedOffers}
        appliedOffers={appliedList}
        appliedCouponCode={activeCouponCode || null}
        onApplyCoupon={async (code) => {
          return await handleApplyCode(code);
        }}
        onApplyOffer={async (offer) => {
          return await handleApplyOfferItem(offer);
        }}
        onRemoveOffer={handleRemoveOfferItem}
        onRemoveCoupon={handleRemoveCouponCode}
        themeColor={effectiveThemeColor}
        orderType={orderType}
        cartTotal={cartContext?.subtotal || 0}
      />
    </View>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    container: {
      backgroundColor: t.surface,
      borderRadius: 20,
      padding: 14,
      borderWidth: 1,
      borderColor: t.border,
      marginBottom: 16,
    },
    unappliedSection: {},
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 10,
    },
    headerTitle: {
      fontSize: 14,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    inputRow: {
      flexDirection: 'row',
      gap: 8,
    },
    inputWrapper: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: t.surfaceAlt,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      paddingHorizontal: 12,
      height: 42,
    },
    input: {
      flex: 1,
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      letterSpacing: 0.5,
    },
    applyBtn: {
      paddingHorizontal: 16,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
      height: 42,
    },
    applyText: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
    },
    errorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 6,
    },
    errorText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.medium,
      color: t.status.err,
    },
    viewOffersTrigger: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: t.surfaceAlt,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      padding: 10,
      marginTop: 10,
    },
    triggerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    triggerIconCircle: {
      width: 32,
      height: 32,
      borderRadius: 8,
      justifyContent: 'center',
      alignItems: 'center',
    },
    triggerTitle: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    triggerSub: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.muted,
      marginTop: 1,
    },
    triggerArrowCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: t.surface,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: t.border,
    },
    // Applied State Styles
    appliedCard: {
      backgroundColor: t.status.okSoft,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: t.status.ok,
      padding: 12,
    },
    appliedHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: t.border,
      marginBottom: 10,
    },
    appliedHeaderLeft: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    appliedHeaderTitle: {
      fontSize: 13.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.ok,
    },
    savingsBadge: {
      flexShrink: 0,
      backgroundColor: t.status.ok,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    savingsBadgeText: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.inverse,
    },
    appliedListContainer: {
      gap: 8,
    },
    appliedItemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      backgroundColor: t.surface,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: t.border,
    },
    appliedItemLeft: {
      flex: 1,
      minWidth: 0,
      gap: 3,
    },
    appliedMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 1,
    },
    typeBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 5,
      borderWidth: 1,
    },
    autoAppliedTag: {
      fontSize: 10.5,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.text.muted,
    },
    couponTypeBadge: {
      backgroundColor: t.accent.soft,
      borderColor: t.accent.primary,
    },
    couponTypeBadgeText: {
      fontSize: 9.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.accent.primary,
      letterSpacing: 0.4,
    },
    offerTypeBadge: {
      backgroundColor: t.status.warnSoft,
      borderColor: t.status.warn,
    },
    offerTypeBadgeText: {
      fontSize: 9.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.warn,
      letterSpacing: 0.4,
    },
    freeDelTypeBadge: {
      backgroundColor: t.status.okSoft,
      borderColor: t.status.ok,
    },
    freeDelTypeBadgeText: {
      fontSize: 9.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.ok,
      letterSpacing: 0.4,
    },
    activeAutoBadge: {
      flexShrink: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: t.status.okSoft,
      borderWidth: 1,
      borderColor: t.status.ok,
    },
    activeAutoBadgeText: {
      fontSize: 11.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.ok,
    },
    appliedCodeText: {
      fontSize: 13.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      letterSpacing: 0.5,
    },
    appliedTitleText: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    appliedDiscountSub: {
      fontSize: 11.5,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.status.ok,
    },
    inlineRemoveBtn: {
      flexShrink: 0,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 8,
      backgroundColor: t.status.errSoft,
      borderWidth: 1,
      borderColor: t.status.err,
    },
    inlineRemoveText: {
      fontSize: 11.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.err,
    },
    changeOffersBtn: {
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: t.border,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    changeOffersText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
    },
    ineligibleBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: t.status.warnSoft,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.status.warn,
      padding: 10,
      marginBottom: 10,
      gap: 8,
    },
    ineligibleLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    ineligibleTitle: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.warn,
    },
    ineligibleReason: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.medium,
      color: t.status.warn,
      marginTop: 1,
    },
    ineligibleRemoveBtn: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
      backgroundColor: t.surface,
    },
    ineligibleRemoveText: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.warn,
    },
  });
