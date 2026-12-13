import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Dimensions,
  ScrollView,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import { GiftIcon } from '@/components/seasonal/SeasonalArt';
import { useToast } from '@/context/AlertContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface CouponDetailModalProps {
  visible: boolean;
  offer: any | null;
  theme?: any;
  onClose: () => void;
  onApplyOffer?: (offerId: string) => void;
  isApplied?: boolean;
}

export default function CouponDetailModal({
  visible,
  offer,
  theme,
  onClose,
  onApplyOffer,
  isApplied = false,
}: CouponDetailModalProps) {
  const showToast = useToast();
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [copied, setCopied] = useState(false);

  if (!offer) return null;

  const primaryColor = theme?.primary || tokens.cta.primary;
  const code = offer.couponCode || offer.code;

  const handleCopyCode = async () => {
    if (!code) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await Clipboard.setStringAsync(code);
    showToast({ message: `Coupon code "${code}" copied!`, type: 'success' });
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleApply = () => {
    if (onApplyOffer && offer._id) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onApplyOffer(offer._id);
      onClose();
    } else if (code) {
      handleCopyCode();
    }
  };

  // Format valid dates if present
  const formatDate = (dateStr?: string) => {
    if (!dateStr) return null;
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return null;
      return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return null;
    }
  };

  const formattedEndDate = formatDate(offer.endDate);
  const minSpend = offer.conditions?.minCartValue || offer.conditions?.minOrderValue;

  const discountText =
    offer.discountType === 'percentage'
      ? `${offer.discountValue}% OFF${
          offer.maxDiscount ? ` (Up to ₹${offer.maxDiscount})` : ''
        }`
      : offer.discountValue
      ? `Flat ₹${offer.discountValue} OFF`
      : offer.discountAmount
      ? `Save ₹${offer.discountAmount}`
      : null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      accessibilityViewIsModal={true}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <TouchableWithoutFeedback onPress={onClose} accessible={false}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback accessible={false}>
            <View style={styles.modalCard} accessibilityViewIsModal={true}>
              {/* Top Accent Line */}
              <View style={[styles.topAccent, { backgroundColor: primaryColor }]} />

              {/* Close Button */}
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onClose();
                }}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close offer details"
              >
                <Icon name="close" size={20} color={tokens.text.primary} />
              </TouchableOpacity>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollBody}
              >
                {/* Header Badge & Title */}
                <View style={styles.headerArea}>
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: primaryColor + '18' },
                    ]}
                  >
                    {isSeasonal ? (
                      <GiftIcon size={24} color={primaryColor} />
                    ) : (
                      <Icon name="pricetag" size={24} color={primaryColor} />
                    )}
                  </View>
                  <Text style={styles.offerTitle} accessibilityRole="header">{offer.title}</Text>
                  {(offer.merchantName || offer.storeName || offer.merchantId?.shopName) ? (
                    <View style={styles.storeTagBadge}>
                      <Icon name="storefront" size={13} color={tokens.status.warn} />
                      <Text style={styles.storeTagText}>
                        {offer.merchantName || offer.storeName || offer.merchantId?.shopName}
                      </Text>
                    </View>
                  ) : offer.scope === 'admin' ? (
                    <View style={styles.platformTagBadge}>
                      <Icon name="shield-checkmark" size={13} color={tokens.brand.dark} />
                      <Text style={styles.platformTagText}>
                        FlashFits Platform Offer
                      </Text>
                    </View>
                  ) : null}
                  {!!discountText && (
                    <View
                      style={[
                        styles.discountBadge,
                        { backgroundColor: primaryColor + '15' },
                      ]}
                    >
                      <Text
                        style={[styles.discountBadgeText, { color: primaryColor }]}
                      >
                        {discountText}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Coupon Code Container */}
                {code ? (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={handleCopyCode}
                    accessibilityRole="button"
                    accessibilityLabel={`Copy coupon code ${code}`}
                    accessibilityState={{ selected: copied }}
                    style={[
                      styles.codeContainer,
                      { borderColor: primaryColor + '50' },
                    ]}
                  >
                    <View style={styles.codeLeft}>
                      <Text style={styles.codeLabel}>COUPON CODE</Text>
                      <Text style={styles.codeValue}>{code}</Text>
                    </View>

                    <View
                      style={[
                        styles.copyBtn,
                        { backgroundColor: copied ? tokens.status.ok : primaryColor },
                      ]}
                    >
                      <Icon
                        name={copied ? 'check' : 'copy-outline'}
                        size={14}
                        color={tokens.text.inverse}
                      />
                      <Text style={styles.copyBtnText}>
                        {copied ? 'COPIED' : 'COPY'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ) : null}

                {/* Full Description */}
                {!!offer.description && (
                  <View style={styles.descSection}>
                    <Text style={styles.sectionHeaderTitle}>ABOUT THIS OFFER</Text>
                    <Text style={styles.descriptionText}>{offer.description}</Text>
                  </View>
                )}

                {/* Terms & Rules List */}
                <View style={styles.termsSection}>
                  <Text style={styles.sectionHeaderTitle}>OFFER DETAILS & TERMS</Text>

                  {(offer.merchantName || offer.storeName || offer.merchantId?.shopName) ? (
                    <View style={styles.termRow}>
                      <Icon
                        name="storefront-outline"
                        size={16}
                        color={primaryColor}
                      />
                      <Text style={styles.termText}>
                        Store Offer from{' '}
                        <Text style={styles.boldText}>
                          {offer.merchantName || offer.storeName || offer.merchantId?.shopName}
                        </Text>
                      </Text>
                    </View>
                  ) : offer.scope === 'admin' ? (
                    <View style={styles.termRow}>
                      <Icon
                        name="shield-checkmark-outline"
                        size={16}
                        color={primaryColor}
                      />
                      <Text style={styles.termText}>
                        Official{' '}
                        <Text style={styles.boldText}>FlashFits Platform Promotion</Text>
                      </Text>
                    </View>
                  ) : null}

                  {minSpend ? (
                    <View style={styles.termRow}>
                      <Icon
                        name="checkmark-circle-outline"
                        size={16}
                        color={primaryColor}
                      />
                      <Text style={styles.termText}>
                        Minimum cart value of{' '}
                        <Text style={styles.boldText}>₹{minSpend}</Text> required.
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.termRow}>
                      <Icon
                        name="checkmark-circle-outline"
                        size={16}
                        color={primaryColor}
                      />
                      <Text style={styles.termText}>No minimum order value required.</Text>
                    </View>
                  )}

                  {formattedEndDate && (
                    <View style={styles.termRow}>
                      <Icon
                        name="calendar-outline"
                        size={16}
                        color={primaryColor}
                      />
                      <Text style={styles.termText}>
                        Valid till <Text style={styles.boldText}>{formattedEndDate}</Text>
                      </Text>
                    </View>
                  )}

                  {offer.applicableTo && (
                    <View style={styles.termRow}>
                      <Icon
                        name="flash-outline"
                        size={16}
                        color={primaryColor}
                      />
                      <Text style={styles.termText}>
                        Applicable on{' '}
                        <Text style={styles.boldText}>
                          {offer.applicableTo === 'try_and_buy'
                            ? 'Try & Buy Orders'
                            : offer.applicableTo === 'courier'
                            ? 'Courier Orders'
                            : 'All Delivery Options'}
                        </Text>
                      </Text>
                    </View>
                  )}

                  {offer.conditions?.firstTimeUserOnly && (
                    <View style={styles.termRow}>
                      <Icon
                        name="person-outline"
                        size={16}
                        color={primaryColor}
                      />
                      <Text style={styles.termText}>Valid for first-time customers only.</Text>
                    </View>
                  )}

                  {offer.freeDelivery && (
                    <View style={styles.termRow}>
                      <Icon
                        name="bicycle-outline"
                        size={16}
                        color={primaryColor}
                      />
                      <Text style={styles.termText}>Includes Free Delivery.</Text>
                    </View>
                  )}
                </View>
              </ScrollView>

              {/* Bottom Action CTA */}
              <View style={styles.bottomBar}>
                <TouchableOpacity
                  style={[
                    styles.primaryCta,
                    {
                      backgroundColor: isApplied
                        ? tokens.status.ok
                        : primaryColor,
                    },
                  ]}
                  activeOpacity={0.85}
                  onPress={handleApply}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isApplied
                      ? 'Coupon Applied'
                      : code
                      ? `Copy code ${code} and use`
                      : 'Apply Offer'
                  }
                >
                  <Icon
                    name={
                      isApplied
                        ? 'checkmark-circle'
                        : code
                        ? 'copy-outline'
                        : 'pricetag'
                    }
                    size={18}
                    color={tokens.text.inverse}
                  />
                  <Text style={styles.primaryCtaText}>
                    {isApplied
                      ? 'Coupon Applied'
                      : code
                      ? 'Copy Code & Use'
                      : 'Apply Offer'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: t.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 20,
    },
    modalCard: {
      width: Math.min(SCREEN_WIDTH - 40, 380),
      maxHeight: '80%',
      backgroundColor: t.surface,
      borderRadius: 24,
      overflow: 'hidden',
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.25,
      shadowRadius: 20,
      elevation: 12,
    },
    topAccent: {
      height: 5,
      width: '100%',
    },
    closeBtn: {
      position: 'absolute',
      top: 14,
      right: 14,
      zIndex: 10,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: t.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: t.border,
    },
    scrollBody: {
      padding: 24,
      paddingTop: 28,
    },
    headerArea: {
      alignItems: 'center',
      marginBottom: 20,
    },
    iconCircle: {
      width: 54,
      height: 54,
      borderRadius: 27,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },
    offerTitle: {
      fontSize: 18,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      textAlign: 'center',
      marginBottom: 6,
      letterSpacing: -0.3,
    },
    storeTagBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      backgroundColor: t.status.warnSoft,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: t.status.warn,
    },
    storeTagText: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.warn,
    },
    platformTagBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      backgroundColor: t.brand.soft,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: t.brand.softLine,
    },
    platformTagText: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.bold,
      color: t.brand.deep,
    },
    discountBadge: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 100,
      marginTop: 4,
    },
    discountBadgeText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.bold,
    },
    codeContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: t.surfaceAlt,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderRadius: 14,
      padding: 14,
      marginBottom: 20,
    },
    codeLeft: {
      flex: 1,
    },
    codeLabel: {
      fontSize: 9.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.muted,
      letterSpacing: 1.2,
      marginBottom: 2,
    },
    codeValue: {
      fontSize: 17,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
      letterSpacing: 1,
    },
    copyBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
    },
    copyBtnText: {
      color: t.text.inverse,
      fontSize: 11,
      fontFamily: Typography.fontFamily.bold,
      letterSpacing: 0.5,
    },
    descSection: {
      marginBottom: 20,
      backgroundColor: t.surfaceAlt,
      padding: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: t.border,
    },
    sectionHeaderTitle: {
      fontSize: 10,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.muted,
      letterSpacing: 1.2,
      marginBottom: 8,
    },
    descriptionText: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.primary,
      lineHeight: 19,
    },
    termsSection: {
      gap: 10,
    },
    termRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    termText: {
      fontSize: 12.5,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.secondary,
      flex: 1,
    },
    boldText: {
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    bottomBar: {
      padding: 16,
      borderTopWidth: 1,
      borderTopColor: t.border,
      backgroundColor: t.surface,
    },
    primaryCta: {
      height: 48,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    primaryCtaText: {
      color: t.text.inverse,
      fontSize: 14,
      fontFamily: Typography.fontFamily.bold,
    },
  });
