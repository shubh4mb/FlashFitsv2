import { cancelCourierOrder, getCourierOrderById, requestCourierOrderReturn, getCourierOrderReturnCharge } from '@/api/orders';
import { getMyReviews } from '@/api/reviews';
import Icon from '@/components/common/Icon';
import { ThemeTokens } from '@/constants/themes';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Modal,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAlert, useToast } from '@/context/AlertContext';

type OrderStep = { id: string; label: string; icon: string; completed: boolean };

type OrderData = {
  _id?: string;
  orderStatus?: string;
  items?: any[];
  totalAmount?: number;
  deliveryCharge?: number;
  totalPayable?: number;
  deliveryLocation?: any;
  merchantDetails?: { name?: string; phone?: string };
  trackingDetails?: {
    trackingId?: string;
    courierPartner?: string;
    trackingUrl?: string;
    estimatedDelivery?: string;
  };
  createdAt?: string;
  [k: string]: any;
};

const statusToSteps = (status?: string): OrderStep[] => {
  const steps: OrderStep[] = [
    { id: 'placed', label: 'Placed', icon: 'receipt-outline', completed: false },
    { id: 'confirmed', label: 'Confirmed', icon: 'checkmark-circle-outline', completed: false },
    { id: 'packed', label: 'Packed', icon: 'cube-outline', completed: false },
    { id: 'shipped', label: 'Shipped', icon: 'airplane-outline', completed: false },
    { id: 'delivered', label: 'Delivered', icon: 'home-outline', completed: false },
  ];

  const statusOrder = ['placed', 'confirmed', 'packed', 'shipped', 'delivered'];
  const idx = statusOrder.indexOf(status?.toLowerCase() || '');

  for (let i = 0; i <= idx; i++) {
    if (i < steps.length) steps[i].completed = true;
  }

  return steps;
};

const getReturnStatusColor = (status: string | undefined, t: ThemeTokens) => {
  switch (status?.toLowerCase()) {
    case 'pending':
      return t.status.warn;
    case 'picked':
      return t.brand.dark;
    case 'shipped':
      return t.accent.primary;
    case 'received':
      return t.status.ok;
    case 'rejected':
      return t.status.err;
    default:
      return t.text.secondary;
  }
};

export default function CourierTrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const showAlert = useAlert();
  const showToast = useToast();

  const [order, setOrder] = useState<OrderData | null>(null);
  const [steps, setSteps] = useState<OrderStep[]>(statusToSteps());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reviews, setReviews] = useState<any[]>([]);

  // Return request states
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [selectedReturnItems, setSelectedReturnItems] = useState<Record<string, { quantity: number; selected: boolean }>>({});
  const [faultType, setFaultType] = useState<'customer_choice' | 'merchant_fault'>('customer_choice');
  const [calculatedReturnCharge, setCalculatedReturnCharge] = useState<number | null>(null);
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const [loadingReturnCharge, setLoadingReturnCharge] = useState(false);
  const [returnImages, setReturnImages] = useState<string[]>([]);

  const isWithinReturnWindow = () => {
    if (!order) return false;
    const deliveryDate = order.deliveredAt || order.updatedAt;
    if (!deliveryDate) return true; // fallback
    const diffTime = Math.abs(new Date().getTime() - new Date(deliveryDate).getTime());
    const diffDays = diffTime / (1000 * 60 * 60 * 24);
    return diffDays <= 3;
  };

  const handlePickImage = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        Alert.alert('Permission Denied', 'Permission to access gallery is required.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        selectionLimit: 5 - returnImages.length,
        quality: 0.8,
      });

      if (!result.canceled && result.assets) {
        const newUris = result.assets.map(asset => asset.uri);
        setReturnImages(prev => [...prev, ...newUris].slice(0, 5));
      }
    } catch (err) {
      console.error('Pick image error:', err);
    }
  };

  const handleTakePhoto = async () => {
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      if (!permissionResult.granted) {
        Alert.alert('Permission Denied', 'Permission to access camera is required.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const newUri = result.assets[0].uri;
        setReturnImages(prev => [...prev, newUri].slice(0, 5));
      }
    } catch (err) {
      console.error('Take photo error:', err);
    }
  };

  const handleRemoveImage = (index: number) => {
    setReturnImages(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleOpenReturnModal = async () => {
    if (!order || !order.items) return;
    
    // Initialize selected items (default to unselected, qty 1)
    const initialSelection: Record<string, { quantity: number; selected: boolean }> = {};
    order.items.forEach((item) => {
      const key = `${item.productId}_${item.variantId}`;
      initialSelection[key] = { quantity: 1, selected: false };
    });
    setSelectedReturnItems(initialSelection);
    setReturnReason('');
    setFaultType('customer_choice');
    setReturnImages([]);
    setReturnModalVisible(true);

    // Fetch calculated return charge
    setLoadingReturnCharge(true);
    try {
      const res = await getCourierOrderReturnCharge(orderId!);
      if (res && res.success) {
        setCalculatedReturnCharge(res.returnCharge);
      }
    } catch (err) {
      console.error('Failed to get return charge:', err);
    } finally {
      setLoadingReturnCharge(false);
    }
  };

  const handleSubmitReturn = async () => {
    const itemsToReturn = Object.entries(selectedReturnItems)
      .filter(([_, value]) => value.selected)
      .map(([key, value]) => {
        const [productId, variantId] = key.split('_');
        return { productId, variantId, quantity: value.quantity };
      });

    if (itemsToReturn.length === 0) {
      Alert.alert('Error', 'Please select at least one item to return.');
      return;
    }
    if (!returnReason.trim()) {
      Alert.alert('Error', 'Please enter a reason for the return.');
      return;
    }

    setSubmittingReturn(true);
    try {
      await requestCourierOrderReturn(orderId!, itemsToReturn, returnReason, faultType, returnImages);
      setReturnModalVisible(false);
      showAlert({
        title: 'Return Requested',
        message: 'Your return request has been submitted successfully.',
        type: 'success',
        buttons: [{ text: 'OK', onPress: () => fetchOrder() }]
      });
    } catch (err: any) {
      showToast({ message: err.response?.data?.message || 'Failed to submit return request.', type: 'error' });
    } finally {
      setSubmittingReturn(false);
    }
  };

  const fetchOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await getCourierOrderById(orderId);
      const data = res?.order || res;
      if (!data) return;
      setOrder(data);
      setSteps(statusToSteps(data.orderStatus));

      if (['delivered', 'returned'].includes(data.orderStatus?.toLowerCase() || '')) {
        try {
          const revRes = await getMyReviews(orderId);
          setReviews(revRes.reviews || []);
        } catch (e) {
          console.error('Failed to fetch reviews:', e);
        }
      }
    } catch (err) {
      console.error('Failed to fetch courier order:', err);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    fetchOrder();
  }, [orderId]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchOrder();
    setRefreshing(false);
  };

  const handleCancel = () => {
    showAlert({
      title: 'Cancel Order',
      message: 'Are you sure you want to cancel this order?',
      type: 'warning',
      buttons: [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            setCancelling(true);
            try {
              await cancelCourierOrder(orderId!);
              showAlert({
                title: 'Order Cancelled',
                message: 'Your courier order has been cancelled.',
                type: 'success',
                buttons: [
                  { text: 'OK', onPress: () => router.replace('/orders' as any) },
                ]
              });
            } catch (err: any) {
              showToast({ message: err.response?.data?.message || 'Failed to cancel order.', type: 'error' });
            } finally {
              setCancelling(false);
            }
          },
        },
      ]
    });
  };

  const status = order?.orderStatus?.toLowerCase() || '';
  const canCancel = ['placed', 'confirmed'].includes(status);
  const isDelivered = status === 'delivered';
  const isCancelled = status === 'cancelled';
  const isReturned = status === 'returned';

  const getStatusColor = () => {
    if (isDelivered) return tokens.status.ok;
    if (isCancelled) return tokens.status.err;
    if (isReturned) return tokens.brand.dark;
    return tokens.brand.dark;
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={tokens.brand.dark} />
        <Text style={styles.loadingText}>Loading order…</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Icon name="back" size={24} color={tokens.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Courier #{orderId?.slice(-5).toUpperCase()}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.brand.dark} />}
      >
        {/* Status Banner */}
        <View style={[styles.statusBanner, { backgroundColor: getStatusColor() + '15' }]}>
          <View style={[styles.statusDot, { backgroundColor: getStatusColor() }]} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.statusLabel, { color: getStatusColor() }]}>
              {(order?.orderStatus || 'UNKNOWN').toUpperCase()}
            </Text>
            {order?.trackingDetails?.estimatedDelivery && !isDelivered && !isCancelled && (
              <Text style={styles.eta}>
                Est. delivery: {new Date(order.trackingDetails.estimatedDelivery).toLocaleDateString('en-IN', {
                  day: 'numeric', month: 'short',
                })}
              </Text>
            )}
          </View>
          <View style={[styles.typeBadge, { backgroundColor: tokens.brand.soft }]}>
            <Text style={{ color: tokens.brand.dark, fontSize: 10, fontWeight: '700' }}>COURIER</Text>
          </View>
        </View>

        {/* Progress Timeline */}
        {!isCancelled && !isReturned && (
          <View style={styles.timelineCard}>
            <Text style={styles.cardTitle}>Order Progress</Text>
            <View style={styles.timeline}>
              {steps.map((step, i) => (
                <View key={step.id} style={styles.timelineStep}>
                  <View style={styles.timelineLeft}>
                    <View style={[
                      styles.timelineCircle,
                      step.completed
                        ? { backgroundColor: tokens.status.ok, borderColor: tokens.status.ok }
                        : { backgroundColor: tokens.surfaceAlt, borderColor: tokens.border },
                    ]}>
                      {step.completed ? (
                        <Icon name="check" size={14} color={tokens.text.inverse} />
                      ) : (
                        <Icon name={step.icon as any} size={14} color={tokens.text.faint} />
                      )}
                    </View>
                    {i < steps.length - 1 && (
                      <View style={[
                        styles.timelineLine,
                        step.completed ? { backgroundColor: tokens.status.ok } : { backgroundColor: tokens.border },
                      ]} />
                    )}
                  </View>
                  <Text style={[
                    styles.timelineLabel,
                    step.completed ? { color: tokens.text.primary, fontWeight: '700' } : { color: tokens.text.faint },
                  ]}>
                    {step.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Return request tracking card */}
        {order?.returnRequest && order.returnRequest.status !== 'none' && (
          <View style={styles.returnCard}>
            <View style={styles.returnHeaderRow}>
              <View style={[styles.returnStatusBadge, { backgroundColor: getReturnStatusColor(order.returnRequest.status, tokens) + '15' }]}>
                <Text style={[styles.returnStatusText, { color: getReturnStatusColor(order.returnRequest.status, tokens) }]}>
                  RETURN: {order.returnRequest.status.toUpperCase()}
                </Text>
              </View>
              {order.returnRequest.processedAt && (
                <Text style={styles.returnProcessedDate}>
                  Processed on {new Date(order.returnRequest.processedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </Text>
              )}
            </View>

            <View style={styles.returnDetailsBox}>
              <Text style={styles.returnReasonText}>
                <Text style={{ fontWeight: '700' }}>Reason: </Text>
                {order.returnRequest.reason}
              </Text>
              <Text style={styles.returnTypeText}>
                <Text style={{ fontWeight: '700' }}>Type: </Text>
                {order.returnRequest.faultType === 'merchant_fault' ? 'Merchant Fault (Free return)' : 'Customer Preference (Charge deducted)'}
              </Text>
              {order.returnRequest.status === 'received' ? (
                <Text style={styles.returnRefundInfoText}>
                  Refund Processed: Return charge was {order.returnRequest.faultType === 'merchant_fault' ? '₹0 (Merchant fault)' : `₹${order.returnRequest.returnCharge}`}. Refund amount credited to your wallet.
                </Text>
              ) : (
                <Text style={styles.returnRefundInfoText}>
                  Return Charge: {order.returnRequest.faultType === 'merchant_fault' ? 'FREE' : `₹${order.returnRequest.returnCharge} (deducted from refund)`}
                </Text>
              )}
            </View>

            {/* Return Step Timeline (if not rejected) */}
            {order.returnRequest.status !== 'rejected' && (
              <View style={styles.returnTimeline}>
                {['pending', 'picked', 'shipped', 'received'].map((step, idx) => {
                  const currentIdx = ['pending', 'picked', 'shipped', 'received'].indexOf(order.returnRequest.status);
                  const isCompleted = currentIdx >= idx;
                  const isLast = idx === 3;
                  const stepLabels: Record<string, string> = {
                    pending: 'Requested',
                    picked: 'Picked Up',
                    shipped: 'Shipped',
                    received: 'Completed'
                  };

                  return (
                    <View key={step} style={styles.returnTimelineStep}>
                      <View style={styles.returnTimelineLeft}>
                        <View style={[
                          styles.returnTimelineCircle,
                          isCompleted
                            ? { backgroundColor: getReturnStatusColor(order.returnRequest.status, tokens), borderColor: getReturnStatusColor(order.returnRequest.status, tokens) }
                            : { backgroundColor: tokens.surfaceAlt, borderColor: tokens.border },
                        ]}>
                          {isCompleted ? (
                            <Icon name="check" size={10} color={tokens.text.inverse} />
                          ) : (
                            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tokens.text.faint }} />
                          )}
                        </View>
                        {!isLast && (
                          <View style={[
                            styles.returnTimelineLine,
                            isCompleted ? { backgroundColor: getReturnStatusColor(order.returnRequest.status, tokens) } : { backgroundColor: tokens.border },
                          ]} />
                        )}
                      </View>
                      <Text style={[
                        styles.returnTimelineLabel,
                        isCompleted ? { color: tokens.text.primary, fontWeight: '700' } : { color: tokens.text.faint }
                      ]}>
                        {stepLabels[step]}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Rejected State message */}
            {order.returnRequest.status === 'rejected' && (
              <View style={styles.rejectedMessageContainer}>
                <Icon name="alert" size={20} color={tokens.status.err} variant="filled" />
                <Text style={styles.rejectedMessageText}>
                  This return request has been rejected by the merchant. Please contact support if you have any questions.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Cancelled State */}
        {isCancelled && (
          <View style={styles.cancelledCard}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: tokens.status.errSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <Icon name="close" size={32} color={tokens.status.err} />
            </View>
            <Text style={styles.cancelledTitle}>Order Cancelled</Text>
            <Text style={styles.cancelledSub}>
              {order?.paymentStatus === 'refunded'
                ? 'This order has been cancelled and your refund has been processed.'
                : 'This order has been cancelled. If any payment was made, your refund will reflect within 2-4 business days.'}
            </Text>

            {(order?.paymentStatus === 'refunded' || Number((order as any)?.refundAmount) > 0) && (
              <View style={{ width: '100%', backgroundColor: tokens.status.okSoft, borderRadius: 12, padding: 14, marginTop: 14, borderWidth: 1, borderColor: tokens.status.okSoft }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name="checkmark-circle" size={16} color={tokens.status.ok} />
                    <Text style={{ fontSize: 13, fontWeight: '800', color: tokens.status.ok }}>
                      ₹{(order as any)?.refundAmount || order?.totalPayable || 0} REFUNDED
                    </Text>
                  </View>
                  <Text style={{ fontSize: 10, fontWeight: '700', color: tokens.status.ok, textTransform: 'uppercase' }}>
                    {(order as any).refundDetails?.method || 'ONLINE'}
                  </Text>
                </View>
                {Boolean((order as any).refundDetails?.referenceNumber) && (
                  <Text style={{ fontSize: 11, color: tokens.text.matte, fontFamily: 'monospace', marginTop: 2 }}>
                    Ref / UTR: {(order as any).refundDetails.referenceNumber}
                  </Text>
                )}
                {Boolean((order as any).refundDetails?.reason) && (
                  <Text style={{ fontSize: 11, color: tokens.text.secondary, marginTop: 4 }}>
                    {(order as any).refundDetails.reason}
                  </Text>
                )}
              </View>
            )}

            {(order?.reason || order?.cancellationRequestReason) && (
              <View style={{ width: '100%', backgroundColor: tokens.status.errSoft, borderRadius: 12, padding: 12, marginTop: 14, borderWidth: 1, borderColor: tokens.status.errSoft }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <Icon name="info" size={14} color={tokens.status.err} variant="filled" />
                  <Text style={{ fontSize: 11, fontWeight: '800', color: tokens.status.err, textTransform: 'uppercase' }}>Reason</Text>
                </View>
                <Text style={{ fontSize: 13, fontWeight: '600', color: tokens.status.err }}>
                  {order.reason || order.cancellationRequestReason}
                </Text>
                {order?.updatedAt && (
                  <Text style={{ fontSize: 11, color: tokens.status.err, marginTop: 4 }}>
                    Cancelled on {new Date(order.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </Text>
                )}
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, width: '100%' }}>
              <TouchableOpacity
                style={{ flex: 1, backgroundColor: tokens.cta.primary, paddingVertical: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
                onPress={() => router.replace('/(app)/(tabs)' as any)}
              >
                <Text style={{ color: tokens.cta.onPrimary, fontSize: 13, fontWeight: '700' }}>Continue Shopping</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ flex: 1, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, paddingVertical: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
                onPress={() => router.push({ pathname: '/(app)/help-center', params: { orderId: orderId || order?._id, category: 'refund_issue' } } as any)}
              >
                <Text style={{ color: tokens.text.primary, fontSize: 13, fontWeight: '700' }}>Need Help?</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Tracking Details */}
        {order?.trackingDetails?.trackingId && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Tracking Details</Text>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Courier Partner</Text>
              <Text style={styles.detailValue}>{order.trackingDetails.courierPartner || 'N/A'}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Tracking ID</Text>
              <Text style={[styles.detailValue, { color: tokens.brand.dark }]}>{order.trackingDetails.trackingId}</Text>
            </View>
            {order.trackingDetails.trackingUrl && (
              <TouchableOpacity
                style={[styles.trackBtn, { backgroundColor: tokens.brand.soft, borderColor: tokens.brand.dark }]}
                onPress={() => Linking.openURL(order!.trackingDetails!.trackingUrl!)}
              >
                <Icon name="open-outline" size={16} color={tokens.brand.dark} />
                <Text style={[styles.trackBtnText, { color: tokens.brand.dark }]}>Track on Courier Site</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* No tracking yet */}
        {!order?.trackingDetails?.trackingId && !isDelivered && !isCancelled && (
          <View style={styles.awaitingCard}>
            <Icon name="hourglass-outline" size={24} color={tokens.status.warn} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.awaitingTitle}>Awaiting Shipment</Text>
              <Text style={styles.awaitingText}>Tracking details will appear once the order is shipped</Text>
            </View>
          </View>
        )}

        {/* Delivered State */}
        {isDelivered && (
          <View style={styles.deliveredCard}>
            <View style={styles.deliveredIcon}>
              <Icon name="checkmark-circle" size={56} color={tokens.status.ok} />
            </View>
            <Text style={styles.deliveredTitle}>Order Delivered!</Text>
            <Text style={styles.deliveredSub}>Your order has been delivered successfully</Text>
          </View>
        )}

        {/* Items */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Items ({order?.items?.length || 0})</Text>
          {order?.items?.map((item, idx) => (
            <View key={item._id || idx} style={styles.itemRow}>
              {item.image ? (
                <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.itemImage} />
              ) : (
                <View style={[styles.itemImage, { backgroundColor: tokens.surfaceAlt, justifyContent: 'center', alignItems: 'center' }]}>
                  <Icon name="shirt" size={18} color={tokens.borderStrong} />
                </View>
              )}
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
                <Text style={styles.itemMeta}>Size: {item.size} • Qty: {item.quantity}</Text>
                <Text style={styles.itemPrice}>₹{item.price}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Order Info */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order Details</Text>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Order ID</Text>
            <Text style={styles.detailValue}>#{order?._id?.slice(-8).toUpperCase()}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Store</Text>
            <Text style={styles.detailValue}>{order?.merchantDetails?.name || 'Store'}</Text>
          </View>
          {order?.deliveryLocation && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Delivery To</Text>
              <Text style={styles.detailValue} numberOfLines={2}>
                {order.deliveryLocation.addressLine1}, {order.deliveryLocation.city}
              </Text>
            </View>
          )}
          {order?.createdAt && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Placed On</Text>
              <Text style={styles.detailValue}>
                {new Date(order.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric', month: 'short', year: 'numeric',
                })}
              </Text>
            </View>
          )}
        </View>

        {/* Billing */}
        <View style={[styles.card, { backgroundColor: tokens.hero.a, borderColor: tokens.hero.b }]}>
          <Text style={[styles.cardTitle, { color: tokens.hero.ink }]}>Payment Details</Text>
          <View style={styles.billRow}>
            <Text style={styles.billLabelDark}>Items Total</Text>
            <Text style={styles.billValueDark}>₹{order?.totalAmount || 0}</Text>
          </View>
          <View style={styles.billRow}>
            <Text style={styles.billLabelDark}>Delivery Charge</Text>
            <Text style={styles.billValueDark}>₹{order?.deliveryCharge || 40}</Text>
          </View>
          {order?.gst > 0 && (
            <View style={styles.billRow}>
              <Text style={styles.billLabelDark}>GST</Text>
              <Text style={styles.billValueDark}>₹{order?.gst}</Text>
            </View>
          )}
          <View style={[styles.billDivider, { backgroundColor: 'rgba(255,255,255,0.12)' }]} />
          <View style={styles.billRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: tokens.hero.ink }}>
                {order?.paymentStatus === 'paid'
                  ? 'Total Paid'
                  : order?.paymentStatus === 'refunded'
                    ? 'Total Paid (Refunded)'
                    : order?.paymentStatus === 'pending' && order?.paymentMethod !== 'cod'
                      ? 'Amount Payable'
                      : 'Order Total'}
              </Text>
              {order?.paymentStatus === 'pending' && order?.paymentMethod !== 'cod' && !isCancelled && (
                <View style={{ backgroundColor: tokens.status.warnSoft, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: tokens.status.warn }}>PENDING</Text>
                </View>
              )}
            </View>
            <Text style={{ fontSize: 20, fontWeight: '900', color: order?.paymentStatus === 'paid' ? tokens.status.okBright : tokens.hero.ink }}>
              ₹{order?.totalPayable || ((order?.totalAmount || 0) + (order?.deliveryCharge || 40))}
            </Text>
          </View>
        </View>

        {/* Refund Status Card (For delivered or completed orders with refund) */}
        {(order?.paymentStatus === 'refunded' || Number((order as any)?.refundAmount) > 0) && !isCancelled && (
          <View style={[styles.card, { backgroundColor: tokens.status.okSoft, borderColor: tokens.status.okSoft }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="wallet-outline" size={18} color={tokens.status.ok} />
                <Text style={[styles.cardTitle, { color: tokens.status.ok, marginBottom: 0 }]}>Refund Issued</Text>
              </View>
              <View style={{ backgroundColor: tokens.surface, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: tokens.status.okSoft }}>
                <Text style={{ fontSize: 10, fontWeight: '800', color: tokens.status.ok }}>REFUNDED</Text>
              </View>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Refund Amount</Text>
              <Text style={[styles.detailValue, { color: tokens.status.ok, fontWeight: '800' }]}>
                ₹{(order as any)?.refundAmount || order?.totalPayable || 0}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Refund Mode</Text>
              <Text style={[styles.detailValue, { textTransform: 'uppercase' }]}>
                {(order as any).refundDetails?.method || 'Original Payment Method / Wallet'}
              </Text>
            </View>
            {Boolean((order as any).refundDetails?.referenceNumber) && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Reference / UTR</Text>
                <Text style={[styles.detailValue, { fontFamily: 'monospace' }]}>
                  {(order as any).refundDetails.referenceNumber}
                </Text>
              </View>
            )}
            {Boolean((order as any).refundDetails?.refundedAt) && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Refund Date</Text>
                <Text style={styles.detailValue}>
                  {new Date((order as any).refundDetails.refundedAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </Text>
              </View>
            )}
            {Boolean((order as any).refundDetails?.reason) && (
              <View style={{ marginTop: 8, padding: 8, backgroundColor: tokens.surface, borderRadius: 8, borderWidth: 1, borderColor: tokens.status.okSoft }}>
                <Text style={{ fontSize: 11, color: tokens.text.matte }}>
                  {(order as any).refundDetails.reason}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Cancel Button */}
        {canCancel && (
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={handleCancel}
            disabled={cancelling}
          >
            {cancelling ? (
              <ActivityIndicator size="small" color={tokens.status.err} />
            ) : (
              <>
                <Icon name="close-circle-outline" size={18} color={tokens.status.err} />
                <Text style={styles.cancelBtnText}>Cancel Order</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {/* Return Button & Policy Banners */}
        {isDelivered && (!order?.returnRequest || order.returnRequest.status === 'none') && (
          isWithinReturnWindow() ? (
            <View style={{ marginBottom: 12 }}>
              <View style={styles.returnPolicyBanner}>
                <Icon name="shield-checkmark" size={16} color={tokens.status.ok} variant="filled" />
                <Text style={styles.returnPolicyBannerText}>
                  3-Day Return Window Active • Returns accepted within 3 days of delivery
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.returnBtn, { borderColor: tokens.brand.dark }]}
                onPress={handleOpenReturnModal}
              >
                <Icon name="refresh" size={18} color={tokens.brand.dark} />
                <Text style={[styles.returnBtnText, { color: tokens.brand.dark }]}>Return Items</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.returnExpiredBanner}>
              <Icon name="clock" size={16} color={tokens.text.secondary} />
              <Text style={styles.returnExpiredBannerText}>
                3-Day Return Window Closed • Returns must be initiated within 3 days of delivery. For damaged or defective items, reach out to Help Center.
              </Text>
            </View>
          )
        )}

        {/* Existing Ratings */}
        {isDelivered && reviews.length > 0 && (
          <View style={{ paddingHorizontal: 16, marginTop: 4 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: tokens.text.primary, marginBottom: 12 }}>Your Ratings</Text>
            {reviews.map((rev, idx) => (
              <View key={idx} style={{ backgroundColor: tokens.bg, padding: 12, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: tokens.border }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: tokens.text.primary, textTransform: 'capitalize' }}>
                    {rev.targetType}
                  </Text>
                  <View style={{ flexDirection: 'row' }}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Icon key={star} name="star" size={14} color={tokens.status.warn} variant={star <= rev.rating ? 'filled' : 'outline'} />
                    ))}
                  </View>
                </View>
                {rev.title && <Text style={{ fontSize: 13, fontWeight: '600', marginTop: 6, color: tokens.text.matte }}>{rev.title}</Text>}
                {rev.comment && <Text style={{ fontSize: 13, color: tokens.text.secondary, marginTop: 4 }}>{rev.comment}</Text>}
                {rev.images && rev.images.length > 0 && (
                  <View style={{ flexDirection: 'row', marginTop: 8, gap: 8 }}>
                    {rev.images.map((img: string, i: number) => (
                      <Image key={i} source={{ uri: optimizeCloudinaryUrl(img, 'THUMB') }} style={{ width: 40, height: 40, borderRadius: 8 }} />
                    ))}
                  </View>
                )}
              </View>
            ))}
          </View>
        )}

        {/* Rate Button */}
        {isDelivered && reviews.length === 0 && (
          <TouchableOpacity
            style={[styles.continueBtn, { backgroundColor: tokens.status.warn, marginBottom: 12 }]}
            onPress={() => router.push({ pathname: '/rate-order', params: { orderId: order?._id } } as any)}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="star" size={20} color={tokens.text.inverse} variant="filled" />
              <Text style={styles.continueBtnText}>Rate Your Experience</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Continue Shopping */}
        {isDelivered && (
          <TouchableOpacity
            style={[styles.continueBtn, { backgroundColor: tokens.cta.primary }]}
            onPress={() => router.replace('/(app)/(tabs)/explore' as any)}
          >
            <Text style={styles.continueBtnText}>Continue Shopping</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Return Modal */}
      <Modal
        visible={returnModalVisible}
        animationType="slide"
        onRequestClose={() => setReturnModalVisible(false)}
      >
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          {/* Modal Header */}
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setReturnModalVisible(false)} style={styles.modalCloseBtn}>
              <Icon name="close" size={24} color={tokens.text.primary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Request Return</Text>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView contentContainerStyle={styles.modalScrollContent} showsVerticalScrollIndicator={false}>
            <Text style={styles.modalSubtitle}>Order #{orderId?.slice(-5).toUpperCase()}</Text>

            <View style={styles.modalPolicyCard}>
              <Icon name="info" size={18} color={tokens.brand.dark} />
              <Text style={styles.modalPolicyCardText}>
                <Text style={{ fontWeight: '700' }}>FlashFits 3-Day Return Policy:</Text> You can return items within 3 days of delivery. Items must remain unused and unwashed with original brand tags attached. Free return pickup for defective or incorrect products.
              </Text>
            </View>

            <Text style={styles.sectionTitle}>Select items to return</Text>
            {order?.items?.map((item) => {
              const key = `${item.productId}_${item.variantId}`;
              const selection = selectedReturnItems[key] || { quantity: 1, selected: false };

              return (
                <View key={key} style={styles.modalItemRow}>
                  <TouchableOpacity
                    style={styles.checkboxContainer}
                    onPress={() => {
                      setSelectedReturnItems(prev => ({
                        ...prev,
                        [key]: { ...prev[key], selected: !prev[key].selected }
                      }));
                    }}
                  >
                    <Icon
                      name={selection.selected ? "checkbox" : "square-outline"}
                      size={24}
                      color={selection.selected ? tokens.cta.primary : tokens.text.faint}
                    />
                  </TouchableOpacity>

                  {item.image ? (
                    <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.modalItemImage} />
                  ) : (
                    <View style={[styles.modalItemImage, { backgroundColor: tokens.surfaceAlt, justifyContent: 'center', alignItems: 'center' }]}>
                      <Icon name="shirt" size={18} color={tokens.borderStrong} />
                    </View>
                  )}

                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.itemMeta}>Size: {item.size} • Price: ₹{item.price}</Text>

                    {/* Quantity Selector if selected */}
                    {selection.selected && (
                      <View style={styles.qtySelectorRow}>
                        <TouchableOpacity
                          style={styles.qtyBtn}
                          onPress={() => {
                            if (selection.quantity > 1) {
                              setSelectedReturnItems(prev => ({
                                ...prev,
                                [key]: { ...prev[key], quantity: prev[key].quantity - 1 }
                              }));
                            }
                          }}
                        >
                          <Icon name="minus" size={16} color={tokens.text.primary} />
                        </TouchableOpacity>
                        <Text style={styles.qtyVal}>{selection.quantity}</Text>
                        <TouchableOpacity
                          style={styles.qtyBtn}
                          onPress={() => {
                            if (selection.quantity < item.quantity) {
                              setSelectedReturnItems(prev => ({
                                ...prev,
                                [key]: { ...prev[key], quantity: prev[key].quantity + 1 }
                              }));
                            }
                          }}
                        >
                          <Icon name="plus" size={16} color={tokens.text.primary} />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}

            <Text style={styles.sectionTitle}>Why are you returning?</Text>
            
            {/* Quick Reason Pills */}
            <View style={styles.reasonsGrid}>
              {[
                { label: "Size doesn't fit", fault: 'customer_choice' },
                { label: "Didn't match expectation", fault: 'customer_choice' },
                { label: "Damaged product", fault: 'merchant_fault' },
                { label: "Incorrect item received", fault: 'merchant_fault' },
              ].map((r) => {
                const isSelected = returnReason === r.label && faultType === r.fault;
                return (
                  <TouchableOpacity
                    key={r.label}
                    style={[
                      styles.reasonPill,
                      isSelected ? { backgroundColor: tokens.cta.primary, borderColor: tokens.cta.primary } : { borderColor: tokens.border }
                    ]}
                    onPress={() => {
                      setReturnReason(r.label);
                      setFaultType(r.fault as any);
                    }}
                  >
                    <Text style={[styles.reasonPillText, isSelected ? { color: tokens.cta.onPrimary } : { color: tokens.text.matte }]}>
                      {r.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionTitle}>Additional details</Text>
            <TextInput
              style={styles.reasonInput}
              placeholder="Please describe the issue in detail..."
              placeholderTextColor={tokens.text.faint}
              multiline
              numberOfLines={4}
              value={returnReason}
              onChangeText={setReturnReason}
            />

            <Text style={styles.sectionTitle}>Evidence Photos (Optional)</Text>
            <Text style={styles.sectionSubtitle}>Please upload up to 5 photos showing the condition of the items.</Text>
            
            <View style={styles.imageUploadContainer}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imagePreviewScroll}>
                {returnImages.map((uri, index) => (
                  <View key={uri} style={styles.imagePreviewWrapper}>
                    <Image source={{ uri }} style={styles.imagePreview} />
                    <TouchableOpacity style={styles.removeImageBtn} onPress={() => handleRemoveImage(index)}>
                      <Icon name="close-circle" size={20} color={tokens.status.err} variant="filled" />
                    </TouchableOpacity>
                  </View>
                ))}
                {returnImages.length < 5 && (
                  <View style={styles.uploadButtonsRow}>
                    <TouchableOpacity style={styles.uploadBox} onPress={handlePickImage}>
                      <Icon name="images-outline" size={24} color={tokens.brand.dark} />
                      <Text style={[styles.uploadBoxText, { color: tokens.brand.dark }]}>Gallery</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.uploadBox} onPress={handleTakePhoto}>
                      <Icon name="camera" size={24} color={tokens.brand.dark} />
                      <Text style={[styles.uploadBoxText, { color: tokens.brand.dark }]}>Camera</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </ScrollView>
            </View>

            {/* Estimated Return Charge */}
            <View style={styles.chargePreviewCard}>
              <Text style={styles.chargePreviewTitle}>Estimated Refund Calculation</Text>
              
              {loadingReturnCharge ? (
                <ActivityIndicator size="small" color={tokens.brand.dark} style={{ marginVertical: 10 }} />
              ) : (
                <View style={{ marginTop: 8 }}>
                  <View style={styles.chargePreviewRow}>
                    <Text style={styles.chargePreviewLabel}>Return Shipping Charge</Text>
                    <Text style={styles.chargePreviewValue}>
                      {faultType === 'merchant_fault' ? '₹0 (FREE)' : `₹${calculatedReturnCharge || 120}`}
                    </Text>
                  </View>
                  <Text style={styles.chargePreviewSub}>
                    {faultType === 'merchant_fault'
                      ? 'The merchant will cover the return shipping fee because the item was damaged or incorrect.'
                      : `A return fee of ₹${calculatedReturnCharge || 120} will be deducted from your total refund amount.`}
                  </Text>
                </View>
              )}
            </View>

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.modalSubmitBtn, { backgroundColor: tokens.cta.primary }]}
              onPress={handleSubmitReturn}
              disabled={submittingReturn}
            >
              {submittingReturn ? (
                <ActivityIndicator size="small" color={tokens.cta.onPrimary} />
              ) : (
                <Text style={styles.modalSubmitBtnText}>Submit Return Request</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: t.bg },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: t.surface },
    loadingText: { marginTop: 12, fontSize: 14, color: t.text.secondary },

    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 16, paddingBottom: 12, backgroundColor: t.surface,
      borderBottomWidth: 1, borderBottomColor: t.border,
    },
    backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceAlt },
    headerTitle: { fontSize: 16, fontWeight: '800', color: t.text.primary },
    scrollContent: { padding: 16 },

    // Status Banner
    statusBanner: {
      flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, marginBottom: 16, gap: 12,
    },
    statusDot: { width: 10, height: 10, borderRadius: 5 },
    statusLabel: { fontSize: 14, fontWeight: '800' },
    eta: { fontSize: 12, color: t.text.secondary, marginTop: 2 },
    typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },

    // Timeline
    timelineCard: {
      backgroundColor: t.surface, borderRadius: 20, padding: 20, marginBottom: 16,
      borderWidth: 1, borderColor: t.border,
    },
    timeline: { marginTop: 12 },
    timelineStep: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 0 },
    timelineLeft: { alignItems: 'center', marginRight: 14, width: 28 },
    timelineCircle: {
      width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
      borderWidth: 2,
    },
    timelineLine: { width: 2, height: 24, marginVertical: 2 },
    timelineLabel: { fontSize: 14, fontWeight: '500', paddingTop: 4, paddingBottom: 20 },

    // Cards
    card: {
      backgroundColor: t.surface, borderRadius: 20, padding: 20, marginBottom: 16,
      borderWidth: 1, borderColor: t.border,
    },
    cardTitle: { fontSize: 16, fontWeight: '800', color: t.text.primary, marginBottom: 12 },

    // Items
    itemRow: {
      flexDirection: 'row', alignItems: 'center', paddingVertical: 10,
      borderBottomWidth: 1, borderBottomColor: t.border,
    },
    itemImage: { width: 48, height: 60, borderRadius: 10 },
    itemName: { fontSize: 14, fontWeight: '600', color: t.text.primary },
    itemMeta: { fontSize: 12, color: t.text.secondary, marginTop: 2 },
    itemPrice: { fontSize: 14, fontWeight: '800', color: t.text.primary, marginTop: 2 },

    // Details
    detailRow: {
      flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8,
      borderBottomWidth: 1, borderBottomColor: t.border,
    },
    detailLabel: { fontSize: 13, color: t.text.secondary },
    detailValue: { fontSize: 13, fontWeight: '600', color: t.text.primary, maxWidth: '60%', textAlign: 'right' },

    // Billing
    billRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
    billLabelDark: { fontSize: 14, color: t.hero.muted },
    billValueDark: { fontSize: 14, fontWeight: '600', color: t.hero.ink },
    billDivider: { height: 1, marginVertical: 10 },

    // Track Button
    trackBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      paddingVertical: 12, borderRadius: 12, marginTop: 12, borderWidth: 1,
    },
    trackBtnText: { fontSize: 14, fontWeight: '700' },

    // Awaiting
    awaitingCard: {
      flexDirection: 'row', alignItems: 'center', backgroundColor: t.status.warnSoft, borderRadius: 16,
      padding: 16, marginBottom: 16, borderWidth: 1, borderColor: t.status.warnSoft,
    },
    awaitingTitle: { fontSize: 14, fontWeight: '700', color: t.status.warn },
    awaitingText: { fontSize: 12, color: t.text.matte, marginTop: 2 },

    // Delivered
    deliveredCard: {
      backgroundColor: t.status.okSoft, borderRadius: 20, padding: 24, marginBottom: 16,
      alignItems: 'center', borderWidth: 1, borderColor: t.status.okSoft,
    },
    deliveredIcon: { marginBottom: 12 },
    deliveredTitle: { fontSize: 22, fontWeight: '800', color: t.status.ok, marginBottom: 4 },
    deliveredSub: { fontSize: 14, color: t.status.ok },

    // Cancelled
    cancelledCard: {
      backgroundColor: t.status.errSoft, borderRadius: 20, padding: 24, marginBottom: 16,
      alignItems: 'center', borderWidth: 1, borderColor: t.status.errSoft,
    },
    cancelledTitle: { fontSize: 20, fontWeight: '800', color: t.status.err, marginTop: 8, marginBottom: 4 },
    cancelledSub: { fontSize: 13, color: t.status.err, textAlign: 'center', lineHeight: 18 },

    // Cancel
    cancelBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      paddingVertical: 14, borderRadius: 14, borderWidth: 1.5, borderColor: t.status.err,
      backgroundColor: t.status.errSoft, marginBottom: 16,
    },
    cancelBtnText: { fontSize: 14, fontWeight: '700', color: t.status.err },

    // Continue
    continueBtn: {
      paddingVertical: 16, borderRadius: 16, alignItems: 'center', marginBottom: 16,
    },
    continueBtnText: { color: t.cta.onPrimary, fontSize: 15, fontWeight: '800' },

    // Return banners & button
    returnPolicyBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.status.okSoft,
      borderWidth: 1,
      borderColor: t.status.okSoft,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 8,
      marginBottom: 8,
    },
    returnPolicyBannerText: {
      fontSize: 12,
      fontWeight: '600',
      color: t.status.ok,
      flex: 1,
    },
    returnExpiredBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.bg,
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 8,
      marginBottom: 16,
    },
    returnExpiredBannerText: {
      fontSize: 12,
      fontWeight: '500',
      color: t.text.secondary,
      flex: 1,
      lineHeight: 16,
    },
    modalPolicyCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: t.brand.soft,
      borderWidth: 1,
      borderColor: t.brand.softLine,
      borderRadius: 12,
      padding: 12,
      gap: 8,
      marginBottom: 8,
    },
    modalPolicyCardText: {
      fontSize: 12,
      color: t.brand.dark,
      flex: 1,
      lineHeight: 17,
    },
    returnBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 16,
      borderRadius: 16,
      borderWidth: 1.5,
      backgroundColor: t.surface,
      marginBottom: 12,
    },
    returnBtnText: { fontSize: 15, fontWeight: '800' },

    // Return Card & Details
    returnCard: {
      backgroundColor: t.surface,
      borderRadius: 20,
      padding: 20,
      marginBottom: 16,
      borderWidth: 1.5,
      borderColor: t.border,
    },
    returnHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 14,
    },
    returnStatusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    returnStatusText: {
      fontSize: 11,
      fontWeight: '800',
    },
    returnProcessedDate: {
      fontSize: 11,
      color: t.text.faint,
      fontWeight: '600',
    },
    returnDetailsBox: {
      backgroundColor: t.bg,
      padding: 12,
      borderRadius: 12,
      gap: 6,
      marginBottom: 16,
    },
    returnReasonText: {
      fontSize: 13,
      color: t.text.matte,
    },
    returnTypeText: {
      fontSize: 13,
      color: t.text.matte,
    },
    returnRefundInfoText: {
      fontSize: 12,
      color: t.text.secondary,
      lineHeight: 16,
      borderTopWidth: 1,
      borderTopColor: t.border,
      paddingTop: 6,
      marginTop: 4,
    },
    
    // Return Timeline
    returnTimeline: {
      marginTop: 10,
      gap: 12,
    },
    returnTimelineStep: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    returnTimelineLeft: {
      alignItems: 'center',
      marginRight: 12,
      width: 20,
    },
    returnTimelineCircle: {
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
    },
    returnTimelineLine: {
      width: 1.5,
      height: 16,
      position: 'absolute',
      top: 20,
    },
    returnTimelineLabel: {
      fontSize: 13,
      fontWeight: '600',
    },
    rejectedMessageContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.status.errSoft,
      borderWidth: 1,
      borderColor: t.status.err,
      borderRadius: 12,
      padding: 12,
      gap: 8,
    },
    rejectedMessageText: {
      fontSize: 12,
      color: t.status.err,
      flex: 1,
      lineHeight: 16,
    },

    // Modal styling
    modalContainer: {
      flex: 1,
      backgroundColor: t.surface,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingBottom: 16,
      borderBottomWidth: 1,
      borderBottomColor: t.border,
    },
    modalCloseBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surfaceAlt,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: t.text.primary,
    },
    modalScrollContent: {
      padding: 20,
    },
    modalSubtitle: {
      fontSize: 14,
      color: t.text.secondary,
      fontWeight: '600',
      marginBottom: 20,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: t.text.primary,
      marginTop: 20,
      marginBottom: 12,
    },
    modalItemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: t.border,
    },
    checkboxContainer: {
      padding: 4,
      marginRight: 8,
    },
    modalItemImage: {
      width: 48,
      height: 60,
      borderRadius: 8,
    },
    qtySelectorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginTop: 8,
    },
    qtyBtn: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: t.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qtyVal: {
      fontSize: 14,
      fontWeight: '700',
      color: t.text.primary,
    },
    reasonsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      marginBottom: 10,
    },
    reasonPill: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      borderWidth: 1.5,
      backgroundColor: t.surface,
    },
    reasonPillText: {
      fontSize: 12,
      fontWeight: '700',
    },
    reasonInput: {
      borderWidth: 1.5,
      borderColor: t.border,
      borderRadius: 12,
      padding: 12,
      fontSize: 14,
      color: t.text.primary,
      textAlignVertical: 'top',
      minHeight: 80,
    },
    chargePreviewCard: {
      backgroundColor: t.bg,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: t.border,
      padding: 16,
      marginTop: 24,
    },
    chargePreviewTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: t.text.primary,
    },
    chargePreviewRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 8,
    },
    chargePreviewLabel: {
      fontSize: 13,
      color: t.text.secondary,
      fontWeight: '600',
    },
    chargePreviewValue: {
      fontSize: 14,
      fontWeight: '800',
      color: t.text.primary,
    },
    chargePreviewSub: {
      fontSize: 11,
      color: t.text.secondary,
      lineHeight: 15,
      marginTop: 4,
    },
    modalSubmitBtn: {
      paddingVertical: 16,
      borderRadius: 16,
      alignItems: 'center',
      marginTop: 32,
      marginBottom: 40,
    },
    modalSubmitBtnText: {
      color: t.cta.onPrimary,
      fontSize: 15,
      fontWeight: '800',
    },
    sectionSubtitle: {
      fontSize: 12,
      color: t.text.secondary,
      marginTop: -8,
      marginBottom: 12,
      fontWeight: '500',
    },
    imageUploadContainer: {
      marginTop: 8,
      marginBottom: 16,
    },
    imagePreviewScroll: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    imagePreviewWrapper: {
      position: 'relative',
      marginRight: 4,
    },
    imagePreview: {
      width: 80,
      height: 80,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
    },
    removeImageBtn: {
      position: 'absolute',
      top: -6,
      right: -6,
      backgroundColor: t.surface,
      borderRadius: 10,
    },
    uploadButtonsRow: {
      flexDirection: 'row',
      gap: 12,
    },
    uploadBox: {
      width: 80,
      height: 80,
      borderRadius: 12,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: t.borderStrong,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: t.bg,
    },
    uploadBoxText: {
      fontSize: 10,
      fontWeight: '700',
      marginTop: 4,
    },
  });
