import { getAllOrders, getCourierOrders } from "@/api/orders";
import BrandFooter from "@/components/common/BrandFooter";
import Loader from "@/components/common/Loader";
import PremiumRefreshWrapper from "@/components/common/PremiumRefreshWrapper";
import { ThemeTokens, Typography } from "@/constants/themes";
import { useTheme, useThemedStyles } from "@/context/ThemeContext";
import Icon from "@/components/common/Icon";
import { useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import React, { useEffect, useState } from "react";
import {
  Animated,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Linking,
  Alert,
} from "react-native";
import CustomRefreshControl from "@/components/common/CustomRefreshControl";
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type FilterTab = 'All' | 'Processing' | 'Shipped' | 'Delivered' | 'Return' | 'Refunds';

const FILTER_TABS: FilterTab[] = ['All', 'Processing', 'Shipped', 'Delivered', 'Return', 'Refunds'];

const OrdersScreen = () => {
  const router = useRouter();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { isAuthenticated, setReturnUrl } = useAuth();
  const insets = useSafeAreaInsets();

  const [allOrders, setAllOrders] = useState<any[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fadeAnim] = useState(new Animated.Value(0));
  const scrollY = React.useRef(new Animated.Value(0)).current;
  const reduceMotion = useReduceMotion();

  const handleScrollEndDrag = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (event.nativeEvent.contentOffset.y < -80 && !refreshing) {
      onRefresh();
    }
  };

  const fetchOrders = async () => {
    if (!isAuthenticated) {
      setLoading(false);
      setAllOrders([]);
      return;
    }
    try {
      setLoading(true);
      const [tbRes, courierRes] = await Promise.allSettled([
        getAllOrders(),
        getCourierOrders(),
      ]);

      let tbList: any[] = [];
      let courierList: any[] = [];

      if (tbRes.status === 'fulfilled') {
        const data: any = tbRes.value;
        const list = Array.isArray(data) ? data : data?.orders || [];
        tbList = list.map((o: any) => ({
          ...o,
          _isCourier: Boolean(o.isCourier || o.deliveryMode === 'courier' || o.fulfillmentType === 'courier'),
        }));
      }
      if (courierRes.status === 'fulfilled') {
        const data: any = courierRes.value;
        const list = Array.isArray(data) ? data : data?.orders || [];
        courierList = list.map((o: any) => ({
          ...o,
          _isCourier: true,
        }));
      }

      const orderMap = new Map<string, any>();
      [...tbList, ...courierList].forEach(order => {
        if (order?._id) {
          orderMap.set(String(order._id), order);
        }
      });

      const combined = Array.from(orderMap.values()).sort((a, b) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA;
      });

      setAllOrders(combined);

      if (reduceMotion) {
        fadeAnim.setValue(1);
      } else {
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }).start();
      }
    } catch (err) {
      console.error("Error fetching orders:", err);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchOrders();
    setRefreshing(false);
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const getStatusColor = (status: string) => {
    const s = status?.toLowerCase() || '';
    if (s === 'completed' || s === 'delivered') return tokens.status.okBright;
    if (s === 'in_transit' || s === 'shipped' || s === 'accepted') return tokens.brand.deep;
    if (s === 'pending' || s === 'placed' || s === 'packed') return tokens.status.warn;
    if (s === 'return_in_progress' || s === 'returned') return tokens.accent.primary;
    if (s === 'cancelled' || s === 'rejected') return tokens.status.err;
    return tokens.text.muted;
  };

  const filteredOrders = allOrders.filter(order => {
    if (activeFilter === 'All') return true;
    const s = order.orderStatus?.toLowerCase() || '';
    if (activeFilter === 'Processing') return ['pending', 'placed', 'packed', 'accepted'].includes(s);
    if (activeFilter === 'Shipped') return ['in_transit', 'shipped', 'try_phase'].includes(s) || (s === 'selection_made' && order.paymentStatus !== 'paid');
    if (activeFilter === 'Delivered') return ['completed', 'delivered'].includes(s) || (s === 'selection_made' && order.paymentStatus === 'paid');
    if (activeFilter === 'Return') return ['return_in_progress', 'returned'].includes(s);
    if (activeFilter === 'Refunds') return Boolean(order.paymentStatus === 'refunded' || (Number(order.refundAmount) > 0));
    return true;
  });

  const openWhatsAppSupport = async (orderId: string, orderStatus: string) => {
    try {
      const shortId = orderId ? String(orderId).slice(-5).toUpperCase() : 'ORDER';
      const message = encodeURIComponent(
        `Hi FlashFits Support! 👋\n\nI need help regarding my order: #FF_${shortId}\nOrder Status: ${orderStatus?.toUpperCase()}\n\nMy concern is: `
      );
      const url = `whatsapp://send?phone=918383823813&text=${message}`;
      const canOpen = await Linking.canOpenURL(url);

      if (canOpen) {
        await Linking.openURL(url);
      } else {
        await Linking.openURL(`https://wa.me/918383823813?text=${message}`);
      }
    } catch (error) {
      Alert.alert('Error', 'Could not open WhatsApp.');
    }
  };

  const renderEmptyState = () => {
    if (!isAuthenticated) {
      return (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconContainer}>
            <Icon
              name="person-circle-outline"
              size={80}
              color={tokens.borderStrong}
            />
          </View>
          <Text style={styles.emptyTitle}>
            Sign In to View Orders
          </Text>
          <Text style={styles.emptySubtitle}>
            Please sign in or create an account to view and track your orders.
          </Text>
          <TouchableOpacity
            style={[styles.shopNowButton, { backgroundColor: tokens.cta.primary }]}
            accessibilityRole="button"
            accessibilityLabel="Sign In to view orders"
            onPress={() => {
              setReturnUrl('/(app)/orders');
              router.push({ pathname: '/(auth)', params: { returnUrl: '/(app)/orders' } });
            }}
          >
            <Text style={styles.shopNowText}>Sign In</Text>
            <Icon name="arrow" size={20} color={tokens.cta.onPrimary} />
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconContainer}>
          <Icon
            name="receipt-outline"
            size={80}
            color={tokens.borderStrong}
          />
        </View>
        <Text style={styles.emptyTitle}>
          No Orders Yet
        </Text>
        <Text style={styles.emptySubtitle}>
          Your past and current orders will appear here.
        </Text>
        <TouchableOpacity
          style={[styles.shopNowButton, { backgroundColor: tokens.cta.primary }]}
          onPress={() => router.push("/(app)/(tabs)" as any)}
          accessibilityRole="button"
          accessibilityLabel="Start Shopping"
        >
          <Text style={styles.shopNowText}>Start Shopping</Text>
          <Icon name="arrow" size={20} color={tokens.cta.onPrimary} />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.safeArea}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Icon name="back" size={24} color={tokens.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">My Orders</Text>
        <View style={{ width: 32 }} />
      </View>

      {/* Filter Tabs matching Design Mockup */}
      <View style={styles.filterTabsContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterTabsContent}
          accessibilityRole="tablist"
        >
          {FILTER_TABS.map((tab) => {
            const isActive = activeFilter === tab;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => setActiveFilter(tab)}
                style={[
                  styles.filterTab,
                  isActive && { backgroundColor: tokens.cta.primary, borderColor: tokens.cta.primary }
                ]}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityLabel={tab}
                accessibilityState={{ selected: isActive }}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    isActive && { color: tokens.cta.onPrimary, fontWeight: '700' }
                  ]}
                >
                  {tab}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <Loader size={60} />
          <Text style={styles.loadingText}>Loading your orders...</Text>
        </View>
      ) : filteredOrders.length === 0 ? (
        renderEmptyState()
      ) : (
        <PremiumRefreshWrapper
          scrollY={scrollY}
          refreshing={refreshing}
          onRefresh={onRefresh}
        >
          <Animated.ScrollView
            style={styles.container}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            scrollEventThrottle={16}
          >
            <Animated.View style={{ opacity: fadeAnim }}>
              {filteredOrders.map((order, index) => {
                const isCourier = Boolean(order._isCourier);
                const isWarehouseFulfilled = Boolean(order.isWarehouseOrder || order.fulfillmentSource === 'warehouse' || order.warehouseId);
                const brandLabel = order.merchantDetails?.name || order.merchantId?.shopName || (isWarehouseFulfilled ? 'FlashFits Brand' : 'Store');
                const hubLabel = order.warehouseDetails?.name || order.warehouseId?.name;
                const totalPayable = isCourier
                  ? ((order.totalAmount || 0) + (order.deliveryCharge || 40))
                  : (order.finalBilling?.totalPayable || order.totalAmount || 0);
                const isRefunded = Boolean(order.paymentStatus === 'refunded' || (Number(order.refundAmount) > 0));
                const refundedAmount = order.refundAmount || (isRefunded ? totalPayable : 0);

                return (
                  <TouchableOpacity
                    key={order._id || index}
                    style={styles.orderCard}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={`Order ${order?._id ? String(order._id).slice(-6).toUpperCase() : ''}, ${brandLabel}, status ${order.orderStatus}, total ₹${totalPayable}`}
                    accessibilityHint="Opens order tracking"
                    onPress={() => {
                      if (isCourier) {
                        router.push({ pathname: '/courier-tracking' as any, params: { orderId: order._id } });
                      } else {
                        router.push({ pathname: '/order-tracking' as any, params: { orderId: order._id } });
                      }
                    }}
                  >
                    <View style={styles.orderHeader}>
                      <View style={styles.orderIdSection}>
                        <Text style={styles.orderId} numberOfLines={1}>
                          Order ID #{order?._id ? String(order._id).slice(-6).toUpperCase() : '------'}
                        </Text>
                        <Text style={{ fontSize: 12, color: tokens.text.muted, marginTop: 2 }} numberOfLines={1}>
                          {brandLabel}{isWarehouseFulfilled && hubLabel && hubLabel !== brandLabel ? ` · Fulfilled by ${hubLabel}` : ''}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {isRefunded ? (
                          <View style={styles.refundBadge}>
                            <Icon name="checkmark-circle" size={11} color={tokens.status.ok} />
                            <Text style={styles.refundBadgeText}>REFUNDED</Text>
                          </View>
                        ) : null}
                        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(order.orderStatus) + '15' }]}>
                          <Text style={[styles.statusText, { color: getStatusColor(order.orderStatus) }]}>
                            {order.orderStatus?.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.orderMeta}>
                      <View style={styles.metaItem}>
                        <Icon name="calendar" size={14} color={tokens.text.faint} />
                        <Text style={styles.metaText}>
                          {new Date(order.createdAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </Text>
                      </View>
                      <View style={styles.metaDivider} />
                      <View style={styles.metaItem}>
                        <Icon name="box" size={14} color={tokens.text.faint} />
                        <Text style={styles.metaText}>
                          {order.items?.length || 0} {order.items?.length === 1 ? "Item" : "Items"}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.orderFooter}>
                      <View style={styles.priceContainer}>
                        <Text style={styles.totalLabel}>{isRefunded ? 'Original Total' : 'Total'}</Text>
                        <Text style={[styles.totalAmount, isRefunded && { textDecorationLine: 'line-through', color: tokens.text.muted, fontSize: 13 }]}>
                          ₹{totalPayable}
                        </Text>
                        {isRefunded ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                            <Icon name="wallet-outline" size={12} color={tokens.status.ok} />
                            <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                              ₹{refundedAmount} Refunded
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.footerActions}>
                        <TouchableOpacity
                          style={styles.reportIssueBtn}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel={`Report issue for order ${order?._id ? String(order._id).slice(-6).toUpperCase() : ''}`}
                          onPress={(e) => {
                            e.stopPropagation();
                            router.push({
                              pathname: '/help-center' as any,
                              params: {
                                orderId: order._id,
                                category: 'damaged_product',
                                itemsJson: JSON.stringify(
                                  (order.items || []).map((i: any) => ({
                                    _id: i._id,
                                    name: i.name,
                                    image: i.image,
                                    size: i.size,
                                    price: i.price,
                                    tryStatus: i.tryStatus,
                                  }))
                                ),
                              },
                            });
                          }}
                        >
                          <Icon name="camera" size={13} color={tokens.text.secondary} />
                          <Text style={styles.reportIssueBtnText}>Report Issue</Text>
                        </TouchableOpacity>
                        <View style={styles.trackArrow}>
                          <Text style={styles.trackText}>Track</Text>
                          <Icon name="fwd" size={16} color={tokens.brand.dark} />
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </Animated.View>
            <BrandFooter />
          </Animated.ScrollView>
        </PremiumRefreshWrapper>
      )}
    </View>
  );
};

export default OrdersScreen;

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: t.bg },
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 16, paddingBottom: 12, backgroundColor: t.surface,
      borderBottomWidth: 1, borderBottomColor: t.border,
    },
    backButton: { padding: 4 },
    headerTitle: {
      fontSize: 16,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    headerLogo: { width: 100, height: 30 },

    filterTabsContainer: {
      backgroundColor: t.surface,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: t.border,
    },
    filterTabsContent: {
      paddingHorizontal: 16,
      gap: 8,
    },
    filterTab: {
      paddingHorizontal: 16,
      paddingVertical: 6,
      borderRadius: 20,
      backgroundColor: t.surfaceAlt,
      borderWidth: 1,
      borderColor: t.border,
    },
    filterTabText: {
      fontSize: 12,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.text.secondary,
    },

    container: { flex: 1 },
    scrollContent: { paddingHorizontal: 16, paddingVertical: 16, paddingBottom: 32 },
    loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
    loadingText: {
      marginTop: 12, fontSize: 14, fontFamily: Typography.fontFamily.medium, color: t.text.muted,
    },
    orderCount: {
      fontSize: 14, fontFamily: Typography.fontFamily.bold, color: t.text.muted,
      marginTop: 10, marginBottom: 12, letterSpacing: 0.5,
    },
    orderCard: {
      backgroundColor: t.surface, borderRadius: 16, padding: 16, marginBottom: 14,
      borderWidth: 1, borderColor: t.border,
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
    },
    orderHeader: {
      flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12,
    },
    orderIdSection: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
    orderId: { fontSize: 14, fontFamily: Typography.fontFamily.bold, color: t.text.primary },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    statusText: { fontSize: 10, fontFamily: Typography.fontFamily.bold },
    refundBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: t.status.okSoft,
      borderWidth: 1,
      borderColor: t.status.ok,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    refundBadgeText: {
      fontSize: 10,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.ok,
      letterSpacing: 0.3,
    },
    orderMeta: {
      flexDirection: "row", alignItems: "center", marginBottom: 16,
      backgroundColor: t.surfaceAlt, padding: 10, borderRadius: 10,
    },
    metaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
    metaText: { fontSize: 13, fontFamily: Typography.fontFamily.medium, color: t.text.muted },
    metaDivider: {
      width: 4, height: 4, borderRadius: 2, backgroundColor: t.borderStrong, marginHorizontal: 10,
    },
    orderFooter: {
      flexDirection: "row", justifyContent: "space-between", alignItems: "center",
      paddingTop: 12, borderTopWidth: 1, borderTopColor: t.border,
    },
    priceContainer: { flex: 1 },
    totalLabel: {
      fontSize: 11, fontFamily: Typography.fontFamily.bold, color: t.text.muted, marginBottom: 2,
    },
    totalAmount: { fontSize: 18, fontFamily: Typography.fontFamily.extraBold, color: t.text.primary },
    footerActions: { flexDirection: "row", alignItems: "center", gap: 10 },
    reportIssueBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      backgroundColor: t.surfaceAlt,
      borderWidth: 1,
      borderColor: t.border,
    },
    reportIssueBtnText: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.semiBold,
      color: t.text.secondary,
    },
    trackArrow: { flexDirection: "row", alignItems: "center", gap: 4 },
    trackText: { fontSize: 13, fontFamily: Typography.fontFamily.semiBold, color: t.text.muted },
    emptyContainer: {
      flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 40,
    },
    emptyIconContainer: {
      width: 120, height: 120, borderRadius: 60, backgroundColor: t.surface,
      justifyContent: "center", alignItems: "center", marginBottom: 24,
      shadowColor: t.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05,
      shadowRadius: 10, elevation: 2,
    },
    emptyTitle: {
      fontSize: 20, fontFamily: Typography.fontFamily.bold, color: t.text.primary, marginBottom: 8,
    },
    emptySubtitle: {
      fontSize: 14, fontFamily: Typography.fontFamily.medium, color: t.text.muted,
      textAlign: "center", lineHeight: 20, marginBottom: 32,
    },
    shopNowButton: {
      flexDirection: "row", alignItems: "center", gap: 8,
      paddingHorizontal: 28, paddingVertical: 14, borderRadius: 30,
      shadowColor: t.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2,
      shadowRadius: 8, elevation: 5,
    },
    shopNowText: { color: t.cta.onPrimary, fontSize: 15, fontFamily: Typography.fontFamily.bold },
  });

