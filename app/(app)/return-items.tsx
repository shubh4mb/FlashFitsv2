import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeTokens } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import { listenOrderUpdates } from '@/sockets/order.socket';

type Item = {
  _id: string;
  name: string;
  image?: string;
  size?: string;
  price: number;
  quantity: number;
  tryStatus?: string;
};

type OrderData = {
  _id?: string;
  orderStatus?: string;
  items?: Item[];
  otp?: string;
  finalBilling?: any;
  deliveryCharge?: number;
  totalAmount?: number;
  deliveryLocation?: any;
  createdAt?: string;
  [k: string]: any;
};

export default function ReturnItemsScreen() {
  const { items: itemsParam, otp, orderId, orderData: orderDataParam } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const accentColor = tokens.cta.primary;

  const parsedOrderData: OrderData | null = orderDataParam
    ? (typeof orderDataParam === 'string' ? JSON.parse(orderDataParam) : orderDataParam)
    : null;

  const returnItems: Item[] = itemsParam
    ? (typeof itemsParam === 'string' ? JSON.parse(itemsParam) : itemsParam)
    : [];

  const [showCompletion, setShowCompletion] = useState(false);

  // Listen for order completion via socket
  useEffect(() => {
    let unsub: (() => void) | undefined;
    const initListener = async () => {
      unsub = await listenOrderUpdates((data) => {
        const orderStatus = data?.orderStatus;
        if (orderStatus === 'return_in_progress' || orderStatus === 'completed') {
          setShowCompletion(true);
        }
      });
    };

    initListener();
    return () => {
      if (unsub) unsub();
    };
  }, [orderId]);

  // ─── Completion State ───
  if (showCompletion) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Icon name="back" size={24} color={tokens.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Return Complete</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.completionContainer}>
          <View style={styles.completionIcon}>
            <Icon name="checkmark-circle" size={80} color={tokens.status.okBright} />
          </View>
          <Text style={styles.completionTitle}>Return Processed!</Text>
          <Text style={styles.completionSub}>
            Your return has been verified by the delivery partner
          </Text>

          {/* Order Summary */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Order ID</Text>
              <Text style={styles.summaryValue}>#{(orderId as string)?.slice(-8).toUpperCase()}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Items Returned</Text>
              <Text style={styles.summaryValue}>{returnItems.length}</Text>
            </View>
            {parsedOrderData?.finalBilling?.totalPayable != null && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Amount Paid</Text>
                <Text style={[styles.summaryValue, { color: tokens.status.okBright }]}>
                  ₹{parsedOrderData.finalBilling.totalPayable}
                </Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: accentColor }]}
            onPress={() => router.replace('/(app)/(tabs)' as any)}
          >
            <Text style={styles.primaryBtnText}>Continue Shopping</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryBtn, { borderColor: accentColor }]}
            onPress={() => router.replace('/orders' as any)}
          >
            <Text style={[styles.secondaryBtnText, { color: accentColor }]}>Order History</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ─── Main Return Handover View ───
  const renderItem = ({ item }: { item: Item }) => (
    <View style={styles.itemCard}>
      <View style={styles.imageContainer}>
        {item.image ? (
          <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.image} />
        ) : (
          <View style={[styles.image, { backgroundColor: tokens.surfaceAlt, justifyContent: 'center', alignItems: 'center' }]}>
            <Icon name="shirt" size={24} color={tokens.borderStrong} />
          </View>
        )}
      </View>

      <View style={styles.itemDetails}>
        <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
        <View style={styles.metaRow}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Size {item.size}</Text>
          </View>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Qty {item.quantity}</Text>
          </View>
        </View>
        <Text style={styles.price}>₹{item.price}</Text>
      </View>

      <View style={styles.checkIcon}>
        <Icon name="checkmark-circle" size={24} color={tokens.status.okBright} />
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12, backgroundColor: tokens.hero.a }]}>
        <TouchableOpacity onPress={() => router.back()} style={[styles.backBtn, { backgroundColor: 'rgba(255,255,255,0.1)' }]}>
          <Icon name="back" size={24} color={tokens.hero.ink} />
        </TouchableOpacity>
        <View>
          <Text style={[styles.headerTitle, { color: tokens.hero.ink }]}>Return Order</Text>
          <Text style={{ fontSize: 12, color: tokens.hero.muted, marginTop: 2 }}>
            Order #{(orderId as string)?.slice(-6).toUpperCase()}
          </Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        {/* OTP Card */}
        <View style={styles.otpCard}>
          <View style={styles.otpHeader}>
            <View style={styles.otpIconCircle}>
              <Icon name="shield-checkmark" size={20} color={tokens.status.okBright} />
            </View>
            <Text style={styles.otpLabel}>Verification Code</Text>
          </View>
          <View style={styles.otpDisplay}>
            <Text style={styles.otpValue}>{otp || '----'}</Text>
          </View>
          <View style={styles.otpHintRow}>
            <Icon name="info" size={14} color={tokens.hero.muted} />
            <Text style={styles.otpHint}>Share this code with the delivery partner</Text>
          </View>
        </View>

        {/* Instructions */}
        <View style={styles.instructionsCard}>
          <View style={styles.instructionHeader}>
            <Icon name="flash" variant="filled" size={18} color={accentColor} />
            <Text style={styles.instructionTitle}>Handover Instructions</Text>
          </View>
          <Text style={styles.instructionText}>• Ensure all items are properly kept</Text>
          <Text style={styles.instructionText}>• Share the OTP before handing over</Text>
          <Text style={styles.instructionText}>• Keep items ready for pickup</Text>
        </View>

        {/* Delivery Fee Recovery Card (Scenario 2) */}
        {parsedOrderData?.deliveryFeeRecovery?.required && parsedOrderData?.deliveryFeeRecovery?.status === 'pending' && (
          <View style={[styles.instructionsCard, { backgroundColor: tokens.status.errSoft, borderColor: tokens.status.err }]}>
            <View style={styles.instructionHeader}>
              <Icon name="warning" variant="filled" size={18} color={tokens.status.err} />
              <Text style={[styles.instructionTitle, { color: tokens.status.err }]}>Delivery Fee Required</Text>
            </View>
            <Text style={styles.instructionText}>
              Your kept items did not meet the free delivery threshold.
            </Text>
            <Text style={[styles.instructionText, { fontWeight: '700', marginTop: 8 }]}>
              Please pay ₹{parsedOrderData.deliveryFeeRecovery.amount} to the rider via their QR code.
            </Text>
          </View>
        )}

        {/* Items Section */}
        <View style={styles.itemsSection}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionTitle}>Items to Return</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{returnItems.length}</Text>
            </View>
          </View>

          <FlatList
            data={returnItems}
            keyExtractor={(item) => item._id}
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 140 }}
          />
        </View>
      </View>

      {/* Bottom Actions */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.secondaryActions}>
          <TouchableOpacity style={styles.iconAction}>
            <View style={styles.iconCircle}>
              <Icon name="phone" variant="filled" size={18} color={tokens.cta.onPrimary} />
            </View>
            <Text style={styles.iconBtnText}>Call</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconAction}>
            <View style={styles.iconCircle}>
              <Icon name="chat" variant="filled" size={18} color={tokens.cta.onPrimary} />
            </View>
            <Text style={styles.iconBtnText}>Support</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.handoverBtn, { backgroundColor: accentColor, opacity: 0.6 }]}
          onPress={() => {
            alert("Please share the verification code with the delivery partner to complete the handover.");
          }}
          activeOpacity={0.8}
        >
          <Text style={styles.handoverText}>Waiting for Delivery Partner...</Text>
          <Icon name="clock" size={18} color={tokens.cta.onPrimary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: t.bg },

    // Header
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 16, paddingBottom: 16, backgroundColor: t.surface,
      borderBottomWidth: 1, borderBottomColor: t.border,
    },
    backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceAlt },
    headerTitle: { fontSize: 18, fontWeight: '800', color: t.text.primary },

    content: { flex: 1, padding: 20 },

    // OTP Card
    otpCard: {
      backgroundColor: t.hero.a, borderRadius: 20, padding: 24, marginBottom: 20,
      shadowColor: t.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 8,
    },
    otpHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
    otpIconCircle: {
      width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(16, 185, 129, 0.1)',
      alignItems: 'center', justifyContent: 'center', marginRight: 12,
    },
    otpLabel: { fontSize: 14, color: t.hero.ink, fontWeight: '600' },
    otpDisplay: {
      backgroundColor: 'rgba(255, 255, 255, 0.05)', borderRadius: 16, paddingVertical: 20,
      alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.1)', marginBottom: 16,
    },
    otpValue: { fontSize: 42, fontWeight: '900', letterSpacing: 10, color: t.status.okBright },
    otpHintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    otpHint: { fontSize: 12, color: t.hero.muted, marginLeft: 6 },

    // Instructions
    instructionsCard: {
      backgroundColor: t.surface, borderRadius: 16, padding: 16, marginBottom: 20,
      borderWidth: 1, borderColor: t.border,
    },
    instructionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    instructionTitle: { fontSize: 15, fontWeight: '700', color: t.text.primary, marginLeft: 10 },
    instructionText: { fontSize: 13, color: t.text.muted, lineHeight: 20, marginBottom: 2 },

    // Items Section
    itemsSection: { flex: 1 },
    sectionTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    sectionTitle: { fontSize: 18, fontWeight: '800', color: t.text.primary },
    countBadge: {
      backgroundColor: t.cta.primary, width: 24, height: 24, borderRadius: 12,
      alignItems: 'center', justifyContent: 'center', marginLeft: 10,
    },
    countBadgeText: { fontSize: 12, color: t.cta.onPrimary, fontWeight: '700' },

    // Item Card
    itemCard: {
      flexDirection: 'row', padding: 16, borderRadius: 16, backgroundColor: t.surface,
      marginBottom: 12, alignItems: 'center', borderWidth: 1, borderColor: t.border,
      shadowColor: t.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
    },
    imageContainer: { borderRadius: 12, overflow: 'hidden' },
    image: { width: 56, height: 70, borderRadius: 12 },
    itemDetails: { flex: 1, marginLeft: 16 },
    itemName: { fontSize: 14, fontWeight: '700', color: t.text.primary, marginBottom: 6 },
    metaRow: { flexDirection: 'row', gap: 8, marginBottom: 6 },
    badge: { backgroundColor: t.surfaceAlt, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    badgeText: { fontSize: 11, fontWeight: '600', color: t.text.muted },
    price: { fontSize: 15, fontWeight: '800', color: t.text.primary },
    checkIcon: { marginLeft: 12 },

    // Bottom Bar
    bottomBar: {
      position: 'absolute', bottom: 0, left: 0, right: 0,
      padding: 20, flexDirection: 'row', alignItems: 'center',
      backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, gap: 16,
    },
    secondaryActions: { flexDirection: 'row', gap: 12 },
    iconAction: { alignItems: 'center' },
    iconCircle: {
      backgroundColor: t.cta.primary, width: 44, height: 44, borderRadius: 12,
      alignItems: 'center', justifyContent: 'center',
    },
    iconBtnText: { color: t.text.muted, fontSize: 10, fontWeight: '600', marginTop: 4 },
    handoverBtn: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      paddingVertical: 16, borderRadius: 16, gap: 8,
      shadowColor: t.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 8, elevation: 4,
    },
    handoverText: { color: t.cta.onPrimary, fontSize: 15, fontWeight: '800' },

    // Completion
    completionContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    completionIcon: { marginBottom: 24 },
    completionTitle: { fontSize: 28, fontWeight: '900', color: t.text.primary, marginBottom: 8 },
    completionSub: { fontSize: 15, color: t.text.muted, textAlign: 'center', lineHeight: 22, marginBottom: 32 },
    summaryCard: {
      width: '100%', backgroundColor: t.surface, borderRadius: 20, padding: 20, marginBottom: 32,
      borderWidth: 1, borderColor: t.border,
    },
    summaryRow: {
      flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10,
      borderBottomWidth: 1, borderBottomColor: t.border,
    },
    summaryLabel: { fontSize: 14, color: t.text.muted },
    summaryValue: { fontSize: 14, fontWeight: '700', color: t.text.primary },
    primaryBtn: { width: '100%', paddingVertical: 18, borderRadius: 16, alignItems: 'center', marginBottom: 12 },
    primaryBtnText: { color: t.cta.onPrimary, fontSize: 16, fontWeight: '800' },
    secondaryBtn: { width: '100%', paddingVertical: 16, borderRadius: 16, alignItems: 'center', borderWidth: 1.5 },
    secondaryBtnText: { fontSize: 15, fontWeight: '700' },
  });
