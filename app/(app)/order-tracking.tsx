import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  TextInput,
  Alert,
  ActivityIndicator,
  Linking,
  FlatList,
  Modal,
  Dimensions,
  TouchableWithoutFeedback,
  Platform,
  AppState,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { Image } from 'expo-image';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import Icon from '@/components/common/Icon';
import BottomSheetModal from '@/components/common/BottomSheetModal';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import { getOrderById, finalpaymentInitiate, confirmCodSelection, reportUnresponsiveRider, confirmClothSelection, updateOrderCoupon, cancelOrder } from '@/api/orders';
import { CustomerOrderChatModal } from '@/components/orders/CustomerOrderChatModal';
import { getMyReviews } from '@/api/reviews';
import { joinOrderRoom, listenOrderUpdates, removeOrderListeners, leaveOrderRoom } from '@/sockets/order.socket';
import { getSocket } from '@/config/socket';
import { calculateFinalBilling } from '@/utils/ItemSelectionCalculation';
import { payFinal } from '@/utils/upfrontPayment';
import { useAlert, useToast } from '@/context/AlertContext';
import { useAuth } from '@/context/AuthContext';
import { applyCoupon as applyCouponApi, getAvailableOffers } from '@/api/offers';
import CouponOffersModal from '@/components/modals/CouponOffersModal';
import CouponDetailModal from '@/components/modals/CouponDetailModal';
import LiveOrderMap from '@/components/common/LiveOrderMap';

// ── Types ──
type OrderStep = { id: string; label: string; completed: boolean };

type Item = {
  _id: string;
  name: string;
  image?: string;
  size?: string;
  price: number;
  quantity: number;
  tryStatus?: 'pending' | 'keep' | 'returned' | 'accepted' | 'return';
  returnReason?: string | null;
  status?: 'available' | 'out_of_stock' | 'cancelled';
  outOfStockReason?: string | null;
};

type OrderData = {
  _id?: string;
  orderStatus?: string;
  estimatedTime?: string | number;
  customerDeliveryStatus?: string;
  otp?: string;
  items?: Item[];
  hasUnavailableItems?: boolean;
  customerCancellationAllowed?: boolean;
  unavailableItemsCount?: number;
  trialPhaseStart?: string | number | null;
  trialPhaseDuration?: number;
  deliveryRiderDetails?: { name?: string; phone?: string; location?: { coordinates?: [number, number] } };
  deliveryLocation?: any;
  pickupLocation?: any;
  deliveryCharge?: number;
  returnCharge?: number;
  totalAmount?: number;
  totalPayable?: number;
  finalBilling?: any;
  merchantDetails?: { name?: string };
  createdAt?: string;
  [k: string]: any;
};

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

// ── Helpers ──
const formatTime = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const formatOrderDateTime = (dateStr?: string | Date) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
};

const statusToSteps = (status?: string, deliveryRiderStatus?: string): OrderStep[] => {
  const steps: OrderStep[] = [
    { id: 'picked', label: 'Picked', completed: false },
    { id: 'in-transit', label: 'In Transit', completed: false },
    { id: 'arrived', label: 'Arrived', completed: false },
  ];
  switch (status) {
    case 'packed':
      steps[0].completed = true;
      break;
    case 'in_transit':
      steps[0].completed = true;
      steps[1].completed = true;
      if (deliveryRiderStatus === 'at_delivery') {
        steps[2].completed = true;
      }
      break;
    case 'try_phase':
    case 'selection_made':
    case 'return_in_progress':
    case 'completed':
      steps[0].completed = true;
      steps[1].completed = true;
      steps[2].completed = true;
      break;
  }
  return steps;
};

const isCustomerOtpStage = (ord: any): boolean => {
  if (!ord) return false;
  const st = ord.orderStatus || '';
  if (['completed', 'cancelled', 'rejected', 'return_in_progress'].includes(st)) {
    return false;
  }
  if (ord.customerDeliveryStatus === 'cancelled' || ord.deliveryRiderStatus === 'cancelled') {
    return false;
  }
  if (st === 'in_transit' && ord.deliveryRiderStatus === 'at_delivery') {
    return true;
  }
  if (st === 'selection_made' && !ord.trialPhaseEnd) {
    return true;
  }
  return false;
};

const mapServerTryStatus = (raw?: string): 'keep' | 'returned' | 'pending' => {
  if (raw === 'accepted' || raw === 'keep' || raw === 'not-triable') return 'keep';
  if (raw === 'returned' || raw === 'return') return 'returned';
  return 'pending';
};

// ── Trial Timer Component ──
const FREE_TRIAL_MINUTES = 10;

const TrialTimer = ({
  start,
  duration,
  isFreeWaiting = false,
}: {
  start: string | number | null;
  duration: number;
  isFreeWaiting?: boolean;
}) => {
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const effectiveDuration = Math.min(duration || FREE_TRIAL_MINUTES, FREE_TRIAL_MINUTES);
  const [secondsLeft, setSecondsLeft] = useState(effectiveDuration * 60);
  const [overtimeMinutes, setOvertimeMinutes] = useState(0);
  const [startTimeFormatted, setStartTimeFormatted] = useState('');

  useEffect(() => {
    if (!start) return;
    const startTime = new Date(start as string);
    if (isNaN(startTime.getTime())) return;

    const formatted = startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setStartTimeFormatted(formatted);

    const updateCalculations = () => {
      const elapsedSec = Math.max(0, Math.floor((Date.now() - startTime.getTime()) / 1000));
      const totalFreeSec = effectiveDuration * 60;
      setSecondsLeft(Math.max(0, totalFreeSec - elapsedSec));
      const elapsedMins = Math.floor(elapsedSec / 60);
      setOvertimeMinutes(Math.max(0, elapsedMins - FREE_TRIAL_MINUTES));
    };

    updateCalculations();
    const id = setInterval(updateCalculations, 1000);
    return () => clearInterval(id);
  }, [start, effectiveDuration]);

  const totalFreeSec = effectiveDuration * 60;
  const isOvertime = secondsLeft <= 0;
  const progress = totalFreeSec > 0 ? Math.min(1, (totalFreeSec - secondsLeft) / totalFreeSec) : 1;
  const isUrgent = secondsLeft < 180;

  return (
    <View
      style={[styles.timerCard, (isUrgent || isOvertime) && { borderColor: tokens.status.err }]}
      accessibilityLiveRegion={isUrgent || isOvertime ? 'polite' : 'none'}
    >
      <View style={styles.timerHeader}>
        <Icon name="time-outline" size={20} color={isUrgent || isOvertime ? tokens.status.err : tokens.status.warn} />
        <Text style={[styles.timerLabel, (isUrgent || isOvertime) && { color: tokens.status.err }]} accessibilityRole="header">
          {isOvertime ? 'Free Trial Window Ended' : 'Free Trial Period Active'}
        </Text>
      </View>
      <Text style={[styles.timerValue, { fontSize: 22, marginVertical: 4 }, (isUrgent || isOvertime) && { color: tokens.status.err }]}>
        {isOvertime
          ? isFreeWaiting
            ? 'Free Waiting Applied'
            : `+₹${overtimeMinutes * 2} Waiting Fee (${overtimeMinutes}m over)`
          : `${formatTime(secondsLeft)} left`}
      </Text>
      <View
        style={styles.timerBar}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
      >
        <View
          style={[
            styles.timerBarFill,
            {
              width: `${progress * 100}%`,
              backgroundColor: isUrgent || isOvertime ? tokens.status.err : tokens.status.warn,
            },
          ]}
        />
      </View>
      <Text style={styles.timerHint}>
        Started at {startTimeFormatted || '...'} • {isOvertime ? (isFreeWaiting ? 'No extra charge with your offer' : '₹2/min while rider waits at doorstep') : `${FREE_TRIAL_MINUTES} mins free trial included`}
      </Text>
    </View>
  );
};

// ── Estimated Bill Component ──
interface EstimatedBillSectionProps {
  summary: {
    baseAmount: number;
    itemsAccepted: number;
    itemsReturned: number;
    effectiveReturnCharge: number;
    totalPayable: number;
    [key: string]: any;
  };
  isFreeDelivery: boolean;
  isFreeReturn?: boolean;
  originalDeliveryCharge: number;
  effectiveDeliveryCharge: number;
  overtimeFee: number;
  discountAmount: number;
  themeColor: string;
  title?: string;
  showNotice?: boolean;
  appliedCouponCode?: string | null;
}

const EstimatedBillSection: React.FC<EstimatedBillSectionProps> = ({
  summary,
  isFreeDelivery,
  isFreeReturn = isFreeDelivery,
  originalDeliveryCharge,
  effectiveDeliveryCharge,
  overtimeFee,
  discountAmount,
  themeColor,
  title = "Estimated Bill",
  showNotice = true,
  appliedCouponCode = null,
}) => {
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.estimateCard}>
      <View style={styles.estimateHeader}>
        <View style={styles.estimateTitleContainer}>
          <Icon name="receipt-outline" size={18} color={themeColor} />
          <Text style={styles.estimateTitle} numberOfLines={1} ellipsizeMode="tail">{title}</Text>
        </View>
        <View style={styles.estimateBadge}>
          <Text style={styles.estimateBadgeText}>ESTIMATE</Text>
        </View>
      </View>

      {/* Items Kept */}
      <View style={styles.estimateRow}>
        <Text style={styles.estimateLabel}>
          Items Kept ({summary.itemsAccepted} {summary.itemsAccepted === 1 ? 'item' : 'items'})
        </Text>
        <Text style={styles.estimateValue}>₹{summary.baseAmount}</Text>
      </View>

      {/* Delivery Fee */}
      <View style={styles.estimateRow}>
        <Text style={styles.estimateLabel}>Delivery Fee</Text>
        {isFreeDelivery ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {originalDeliveryCharge > 0 && (
              <Text style={styles.estimateStrikethrough}>₹{originalDeliveryCharge}</Text>
            )}
            <Text style={[styles.estimateValue, { color: tokens.status.ok, fontWeight: '800' }]}>FREE</Text>
          </View>
        ) : (
          <Text style={styles.estimateValue}>₹{effectiveDeliveryCharge}</Text>
        )}
      </View>

      {/* Return Fee */}
      {summary.itemsReturned > 0 ? (
        <View style={styles.estimateRow}>
          <Text style={styles.estimateLabel}>
            Return Fee ({summary.itemsReturned} {summary.itemsReturned === 1 ? 'item' : 'items'})
          </Text>
          {isFreeReturn || summary.effectiveReturnCharge === 0 ? (
            <View style={{ backgroundColor: tokens.status.okSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
              <Text style={{ color: tokens.status.ok, fontSize: 12, fontWeight: '800' }}>FREE</Text>
            </View>
          ) : (
            <Text style={styles.estimateValue}>₹{summary.effectiveReturnCharge}</Text>
          )}
        </View>
      ) : (
        <View style={styles.estimateRow}>
          <Text style={styles.estimateLabel}>Return Fee</Text>
          <Text style={[styles.estimateValue, { color: tokens.status.ok }]}>₹0</Text>
        </View>
      )}

      {/* Rider Waiting Charge */}
      <View style={styles.estimateRow}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={styles.estimateLabel}>Rider Waiting Charge</Text>
          <Text style={styles.estimateSubLabel}>
            {overtimeFee > 0 ? 'Extra trial time beyond 10 mins (₹2/min)' : '10 mins trial time included free'}
          </Text>
        </View>
        <Text style={[styles.estimateValue, overtimeFee > 0 ? { color: tokens.text.primary, fontWeight: '700' } : { color: tokens.status.ok, fontWeight: '700' }]}>
          {overtimeFee > 0 ? `₹${overtimeFee}` : 'FREE'}
        </Text>
      </View>

      {/* Discounts (if any) */}
      {discountAmount > 0 && (
        <View style={styles.estimateRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            <Icon name="pricetag" size={13} color={tokens.status.ok} />
            <Text style={[styles.estimateLabel, { color: tokens.status.ok, fontWeight: '700' }]} numberOfLines={1}>
              {appliedCouponCode ? `Coupon (${appliedCouponCode}) & Offers` : 'Discounts & Offers'}
            </Text>
          </View>
          <Text style={[styles.estimateValue, { color: tokens.status.ok, fontWeight: '800' }]}>- ₹{discountAmount}</Text>
        </View>
      )}

      <View style={styles.estimateDivider} />

      {/* Estimated Total */}
      <View style={styles.estimateTotalRow}>
        <View>
          <Text style={styles.estimateTotalLabel}>Estimated Total</Text>
          <Text style={styles.estimateTotalHint}>Final bill calculated upon return handover</Text>
        </View>
        <Text style={[styles.estimateTotalValue, { color: themeColor }]}>
          ₹{summary.totalPayable}
        </Text>
      </View>

      {/* Handover Notice */}
      {showNotice && (
        <View style={styles.estimateNoticeBox}>
          <Icon name="time-outline" size={18} color={tokens.brand.dark} style={{ marginTop: 1 }} />
          <Text style={styles.estimateNoticeText}>
            Trial period ends when handover is done and your delivery partner verifies the OTP.
          </Text>
        </View>
      )}
    </View>
  );
};

// ══════════════════════════════════════════════════
//   Main Screen
// ══════════════════════════════════════════════════

export default function OrderTrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const cleanOrderId = useMemo(() => orderId ? String(orderId).replace(/^["']|["']$/g, '').trim() : '', [orderId]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const showAlert = useAlert();
  const showToast = useToast();
  const { requestPushPermissions } = useAuth();

  useEffect(() => {
    // Request push notifications contextually on order tracking so customer gets live delivery and trial alerts
    requestPushPermissions().catch(() => {});
  }, []);

  const [order, setOrder] = useState<OrderData | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [steps, setSteps] = useState<OrderStep[]>(statusToSteps());
  const [otp, setOtp] = useState('');
  const [rider, setRider] = useState<{ name: string; phone?: string } | null>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const hasNotifiedArrival = useRef(false);
  const userSwitchedToOnlineRef = useRef(false);
  const orderRef = useRef<OrderData | null>(null);
  const localItemDraftsRef = useRef<Record<string, { tryStatus: 'keep' | 'returned'; returnReason: string | null }>>({});
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [trialActive, setTrialActive] = useState(false);
  const [trialStart, setTrialStart] = useState<string | number | null>(null);
  const [trialDuration, setTrialDuration] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingSelection, setConfirmingSelection] = useState(false);
  const [isSelectionSubmitted, setIsSelectionSubmitted] = useState(false);
  const [packageOpen, setPackageOpen] = useState(false);
  const [finalPaymentMethod, setFinalPaymentMethod] = useState<'online' | 'cod'>('online');
  const [selectedStarRating, setSelectedStarRating] = useState<number>(5);
  const [offersModalVisible, setOffersModalVisible] = useState(false);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedOfferForDetails, setSelectedOfferForDetails] = useState<any | null>(null);
  const [mapInteracting, setMapInteracting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [helpModalVisible, setHelpModalVisible] = useState(false);
  const [chatModalVisible, setChatModalVisible] = useState(false);
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discount: number;
    title?: string;
    description?: string;
    discountType?: 'percentage' | 'flat';
    discountValue?: number;
    maxDiscount?: number;
    minCartValue?: number;
    freeDelivery?: boolean;
    freeReturn?: boolean;
    freeWaiting?: boolean;
    merchantName?: string;
    scope?: string;
    conditions?: any;
    rawOffer?: any;
  } | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [dismissedOOS, setDismissedOOS] = useState(false);
  const [cancellingOOS, setCancellingOOS] = useState(false);
  const [oosAlertDetails, setOosAlertDetails] = useState<{ visible: boolean; itemName?: string; newTotal?: number; remainingCount?: number } | null>(null);
  const [isCouponRemovedByUser, setIsCouponRemovedByUser] = useState(false);
  const [availableOffers, setAvailableOffers] = useState<any[]>([]);
  const [billingSummary, setBillingSummary] = useState({
    baseAmount: 0,
    gst: 0,
    overtimePenalty: 0,
    deliveryCharge: 0,
    deliveryTip: 0,
    returnCharge: 0,
    effectiveReturnCharge: 0,
    returnChargeDeduction: 0,
    discountApplied: 0,
    totalPayable: 0,
    itemsAccepted: 0,
    itemsReturned: 0,
    allItemsKept: true,
  });

  // Razorpay WebView State





  const mergeServerItemsWithDrafts = useCallback((serverItems: any[], orderData?: any): Item[] => {
    const st = orderData?.orderStatus || '';
    const serverFinalized =
      ['selection_made', 'return_in_progress', 'completed'].includes(st) ||
      orderData?.paymentStatus === 'paid';

    return serverItems.map((i: any) => {
      const mapped = mapServerTryStatus(i.tryStatus);
      const itemIdStr = i?._id ? String(i._id) : '';
      const isOos = i.status === 'out_of_stock';

      if (isOos || serverFinalized || mapped !== 'pending') {
        if (itemIdStr && localItemDraftsRef.current[itemIdStr]) {
          delete localItemDraftsRef.current[itemIdStr];
        }
        return {
          ...i,
          tryStatus: mapped,
          returnReason: i.returnReason || null,
          status: i.status || 'available',
          outOfStockReason: i.outOfStockReason || null,
        };
      }

      const draft = itemIdStr ? localItemDraftsRef.current[itemIdStr] : undefined;
      return {
        ...i,
        tryStatus: draft ? draft.tryStatus : mapped,
        returnReason: draft ? draft.returnReason : (i.returnReason || null),
        status: i.status || 'available',
        outOfStockReason: i.outOfStockReason || null,
      };
    });
  }, []);

  // ── Fetch order ──
  const fetchOrder = useCallback(async () => {
    if (!cleanOrderId) return null;
    try {
      const res = await getOrderById(cleanOrderId);
      const data: OrderData = res?.order || res?.data || res;
      if (!data || !data._id) return null;

      if (data.deliveryRiderStatus === 'at_delivery' || data.orderStatus === 'try_phase') {
        hasNotifiedArrival.current = true;
      }

      const nextOrder = (userSwitchedToOnlineRef.current && data.paymentStatus !== 'paid')
        ? {
            ...data,
            paymentMethod: 'online',
            deliveryRiderStatus: data.deliveryRiderStatus === 'collecting_cash' ? 'try_phase' : data.deliveryRiderStatus,
          }
        : data;
      orderRef.current = nextOrder;
      setOrder(nextOrder);
      setOtp(isCustomerOtpStage(nextOrder) ? String(nextOrder.otp || '') : '');
      setSteps(statusToSteps(data.orderStatus, data.deliveryRiderStatus));

      if (data.deliveryRiderDetails?.name) {
        setRider({ name: data.deliveryRiderDetails.name, phone: data.deliveryRiderDetails.phone });
      } else if ((data as any).deliveryRiderId?.name) {
        setRider({ name: (data as any).deliveryRiderId.name, phone: (data as any).deliveryRiderId.phone });
      }

      if (data.items) {
        setItems(mergeServerItemsWithDrafts(data.items, data));
        const avail = data.items.filter((i: any) => i.status !== 'out_of_stock');
        const alreadySubmitted =
          ['selection_made', 'return_in_progress', 'completed'].includes(data.orderStatus || '') ||
          (avail.length > 0 && avail.every((i: any) => ['accepted', 'keep', 'returned', 'return', 'not-triable'].includes(i.tryStatus as string)));
        if (alreadySubmitted) {
          setIsSelectionSubmitted(true);
        }
      }

      if (data.trialPhaseStart && data.trialPhaseDuration && !data.trialPhaseEnd) {
        setTrialActive(true);
        setTrialStart(data.trialPhaseStart);
        setTrialDuration(data.trialPhaseDuration);
      } else if (data.trialPhaseEnd) {
        setTrialActive(false);
      }

      if (['completed', 'return_in_progress'].includes(data.orderStatus || '')) {
        try {
          const revRes = await getMyReviews(cleanOrderId);
          setReviews(revRes.reviews || []);
        } catch (e) {
          console.error('Failed to fetch reviews:', e);
        }
      }

      return data.orderStatus;
    } catch (err) {
      console.error('Failed to fetch order:', err);
      return null;
    } finally {
      setLoading(false);
    }
  }, [cleanOrderId]);

  // ── Connect socket ──
  useEffect(() => {
    if (!cleanOrderId) return;

    let socketJoined = false;
    let unsubscribeUpdates: (() => void) | null = null;

    const setupSocket = async () => {
      await joinOrderRoom(cleanOrderId);
      socketJoined = true;

      listenOrderUpdates((update: any) => {
        console.log('📦 Order update:', update);

        const isUpdateForThisOrder =
          !update._id && !update.orderId
            ? true
            : String(update._id || update.orderId).replace(/^["']|["']$/g, '').trim() === cleanOrderId;

        if (!isUpdateForThisOrder) return;

        if ((update.deliveryRiderStatus === 'at_delivery' || update.orderStatus === 'try_phase') && !hasNotifiedArrival.current) {
          hasNotifiedArrival.current = true;
          Notifications.scheduleNotificationAsync({
            content: {
              title: 'Rider Arrived! 🏠',
              body: 'Your rider has reached your location. Please meet them to receive your order.',
              data: { orderId: cleanOrderId },
            },
            trigger: null,
          });
          showToast({ message: 'Your rider has reached your location!', type: 'info' });
        }

        const mergedForOtp: OrderData = {
          ...(orderRef.current || {}),
          ...update,
          orderStatus: update.orderStatus || orderRef.current?.orderStatus,
          deliveryRiderStatus: update.deliveryRiderStatus || orderRef.current?.deliveryRiderStatus,
          customerDeliveryStatus: update.customerDeliveryStatus || orderRef.current?.customerDeliveryStatus,
          trialPhaseEnd: update.trialPhaseEnd ?? orderRef.current?.trialPhaseEnd,
        };
        orderRef.current = mergedForOtp;

        if (update.orderStatus || update.deliveryRiderStatus || update.customerDeliveryStatus) {
          setSteps(prev => {
            const newSteps = statusToSteps(update.orderStatus, update.deliveryRiderStatus);
            return prev.map((step, i) => ({
              ...step,
              completed: step.completed || (newSteps[i]?.completed ?? false),
            }));
          });
          setOrder(prev => prev ? {
            ...prev,
            orderStatus: update.orderStatus || prev.orderStatus,
            deliveryRiderStatus: update.deliveryRiderStatus || prev.deliveryRiderStatus,
            customerDeliveryStatus: update.customerDeliveryStatus || prev.customerDeliveryStatus,
            reason: update.reason || prev.reason,
            cancelledBy: update.cancelledBy || prev.cancelledBy,
            cancelledAt: update.cancelledAt || prev.cancelledAt,
          } : prev);
        }
        if (update.otp !== undefined) {
          setOtp(isCustomerOtpStage(mergedForOtp) ? String(update.otp || '') : '');
        } else if (!isCustomerOtpStage(mergedForOtp)) {
          setOtp('');
        }
        if (update.paymentStatus) {
          setOrder(prev => prev ? { ...prev, paymentStatus: update.paymentStatus } : prev);
        }
        if (update.estimatedTime) {
          setOrder(prev => prev ? { ...prev, estimatedTime: update.estimatedTime } : prev);
        }
        if (update.deliveryRiderDetails?.name) {
          setRider({ name: update.deliveryRiderDetails.name, phone: update.deliveryRiderDetails.phone });
        } else if (update.deliveryRiderId?.name) {
          setRider({ name: update.deliveryRiderId.name, phone: update.deliveryRiderId.phone });
        }
        if (update.photoVerified !== undefined) {
          setOrder(prev => prev ? { ...prev, photoVerified: update.photoVerified } : prev);
        }
        if (update.returnPhotos) {
          setOrder(prev => prev ? { ...prev, returnPhotos: update.returnPhotos } : prev);
        }
        if (update.items) {
          setItems(mergeServerItemsWithDrafts(update.items, mergedForOtp));
          const avail = update.items.filter((i: any) => i.status !== 'out_of_stock');
          const serverSubmitted =
            ['selection_made', 'return_in_progress', 'completed'].includes(mergedForOtp.orderStatus || '') ||
            (avail.length > 0 && avail.every((i: any) => ['accepted', 'keep', 'returned', 'return', 'not-triable'].includes(i.tryStatus)));
          if (serverSubmitted) {
            setIsSelectionSubmitted(true);
          }
        }
        if (update.totalAmount !== undefined) {
          setOrder(prev => prev ? { ...prev, totalAmount: update.totalAmount } : prev);
        }
        if (update.hasUnavailableItems !== undefined) {
          setOrder(prev => prev ? {
            ...prev,
            hasUnavailableItems: update.hasUnavailableItems,
            customerCancellationAllowed: update.customerCancellationAllowed,
            unavailableItemsCount: update.unavailableItemsCount,
          } : prev);
        }
        if (update.trialPhaseDuration && update.trialPhaseStart && !update.trialPhaseEnd) {
          setTrialActive(true);
          setTrialStart(update.trialPhaseStart);
          setTrialDuration(update.trialPhaseDuration);
        }
        if (update.trialPhaseEnd) {
          setTrialActive(false);
          setOtp('');
          setOrder(prev => prev ? {
            ...prev,
            trialPhaseEnd: update.trialPhaseEnd,
            trialPhaseDuration: update.trialPhaseDuration ?? prev.trialPhaseDuration,
            overtimePenalty: update.overtimePenalty ?? prev.overtimePenalty,
            finalBilling: update.finalBilling ?? prev.finalBilling,
          } : prev);
          showToast({ message: 'Trial ended! Amount calculated.', type: 'info' });
        }
      }).then((unsub) => {
        unsubscribeUpdates = unsub;
      });

      const socket = getSocket();
      if (socket) {
        socket.on('trialPhaseStart', (data: any) => {
          const matches = !data.orderId || String(data.orderId).replace(/^["']|["']$/g, '') === cleanOrderId;
          if (matches) {
            setTrialActive(true);
            setTrialStart(data.trialPhaseStart);
            setTrialDuration(data.trialPhaseDuration);
            setOtp('');
          }
        });

        socket.on('photoVerified', (data: any) => {
          const matches = !data.orderId || String(data.orderId).replace(/^["']|["']$/g, '') === cleanOrderId;
          if (matches) {
            setOrder(prev => prev ? { ...prev, photoVerified: true, returnPhotos: data.returnPhotos } : prev);
            showToast({ message: 'Verification photo recorded by delivery partner!', type: 'info' });
          }
        });

        socket.on('trialPhaseEnded', (data: any) => {
          const matches = !data.orderId || String(data.orderId).replace(/^["']|["']$/g, '') === cleanOrderId;
          if (matches) {
            setTrialActive(false);
            setOtp('');
            setOrder(prev => prev ? {
              ...prev,
              trialPhaseEnd: data.trialPhaseEnd,
              trialPhaseDuration: data.durationMinutes ?? data.trialPhaseDuration ?? prev.trialPhaseDuration,
              overtimePenalty: data.overtimePenalty ?? prev.overtimePenalty,
              finalBilling: data.finalBilling ?? prev.finalBilling,
            } : prev);
            fetchOrder();

            showAlert({
              title: '⏰ OTP Verified',
              message: `OTP verified! Please review your bill summary and complete payment.${data.overtimePenalty > 0 ? `\nRider waiting charge: ₹${data.overtimePenalty}` : ''}`,
              type: 'success',
            });
          }
        });

        socket.on('cashCollected', (data: any) => {
          const matches = !data.orderId || String(data.orderId).replace(/^["']|["']$/g, '') === cleanOrderId;
          if (matches) {
            setOrder(prev => prev ? {
              ...prev,
              paymentStatus: 'paid',
              orderStatus: data.orderStatus || 'selection_made',
              customerDeliveryStatus: 'completed',
            } : prev);

            if (data.hasReturns) {
              showAlert({
                title: '💵 Cash Received!',
                message: `Payment of ₹${data.amountCollected} confirmed. Your return items have been recorded and handed over.`,
                type: 'success',
                buttons: [
                  { text: 'Order Details', onPress: () => {} },
                  { text: 'View All Orders', onPress: () => router.replace('/orders' as any) }
                ]
              });
            } else {
              showAlert({
                title: '✅ Order Complete!',
                message: `Payment of ₹${data.amountCollected} has been confirmed by your delivery partner.\nThank you for shopping with FlashFits!`,
                type: 'success',
                buttons: [
                  { text: 'Order Details', onPress: () => {} },
                  { text: 'View All Orders', onPress: () => router.replace('/orders' as any) }
                ]
              });
            }
          }
        });

        socket.on('orderItemUnavailable', (data: any) => {
          const matches = !data.orderId || String(data.orderId).replace(/^["']|["']$/g, '') === cleanOrderId;
          if (matches) {
            setOosAlertDetails({
              visible: true,
              itemName: data.item?.name,
              newTotal: data.newTotal,
              remainingCount: data.remainingItemsCount,
            });
            setDismissedOOS(false);
            if (data.newTotal !== undefined) {
              setOrder(prev => prev ? { 
                ...prev, 
                totalAmount: data.newTotal, 
                hasUnavailableItems: true, 
                customerCancellationAllowed: true 
              } : prev);
            }
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            showToast({ message: data.message || 'An item in your order is out of stock.', type: 'info' });
          }
        });
      }
    };

    fetchOrder().then((status) => {
      // Only join room if order is active
      const activeStates = ['placed', 'accepted', 'packed', 'in_transit', 'try_phase', 'selection_made'];
      if (status && activeStates.includes(status)) {
        setupSocket();
      }
    });

    return () => {
      const socket = getSocket();
      if (socket) {
        socket.off('trialPhaseStart');
        socket.off('photoVerified');
        socket.off('trialPhaseEnded');
        socket.off('cashCollected');
        socket.off('orderItemUnavailable');
      }
      if (unsubscribeUpdates) {
        unsubscribeUpdates();
      }
      if (socketJoined) {
        leaveOrderRoom(cleanOrderId);
      }
    };
  }, [cleanOrderId]);

  // ── Auto-poll fallback during active delivery, trial, OTP, and cash/payment sync ──
  useEffect(() => {
    if (!cleanOrderId) return;
    const statusVal = order?.orderStatus || '';
    if (['completed', 'cancelled', 'rejected'].includes(statusVal) && order?.paymentStatus === 'paid') {
      return;
    }

    const isPostHandover =
      ['try_phase', 'selection_made'].includes(statusVal) ||
      order?.deliveryRiderStatus === 'collecting_cash';
    const activePollingStatuses = ['in_transit', 'packed', 'accepted', 'placed'];
    const riderAtDelivery = order?.deliveryRiderStatus === 'at_delivery';

    if (isPostHandover) {
      const pollInterval = setInterval(() => {
        fetchOrder();
      }, 4000);
      return () => clearInterval(pollInterval);
    }

    if (!statusVal || activePollingStatuses.includes(statusVal) || riderAtDelivery) {
      const pollInterval = setInterval(() => {
        fetchOrder();
      }, 6000);
      return () => clearInterval(pollInterval);
    }
  }, [cleanOrderId, order?.orderStatus, order?.deliveryRiderStatus, order?.paymentStatus, fetchOrder]);

  // Live clock tick while trial is active (keeps estimated overtime & bill accurate)
  useEffect(() => {
    if (!trialActive || order?.trialPhaseEnd) return;
    const interval = setInterval(() => setNowTick(Date.now()), 5000);
    return () => clearInterval(interval);
  }, [trialActive, order?.trialPhaseEnd]);

  // Immediately re-sync order when returning to foreground (e.g. after UPI app switch or backgrounding)
  useEffect(() => {
    if (!cleanOrderId) return;
    let prevState = AppState.currentState;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (prevState.match(/inactive|background/) && nextState === 'active') {
        fetchOrder();
      }
      prevState = nextState;
    });
    return () => sub.remove();
  }, [cleanOrderId, fetchOrder]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchOrder().finally(() => setRefreshing(false));
  }, [fetchOrder]);


  const handleReportRider = async () => {
    if (order?.riderUnresponsiveReport?.status === 'pending') {
      showToast({ message: 'You have already reported the rider. An admin is reviewing it.', type: 'info' });
      return;
    }
    
    showAlert({
      title: 'Report Rider Unresponsive',
      message: 'Are you sure you want to report the rider? An admin will review this and may cancel your order if the rider cannot be reached.',
      type: 'warning',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Report',
          style: 'destructive',
          onPress: async () => {
            try {
              if (!orderId) return;
              await reportUnresponsiveRider(orderId as string);
              showToast({ message: 'Rider reported successfully. Admin will review.', type: 'success' });
              fetchOrder();
            } catch (err: any) {
              showToast({ message: err.response?.data?.message || 'Failed to report rider.', type: 'error' });
            }
          },
        },
      ],
    });
  };

  // ── Item Status Predicates ──
  const availableItems = items.filter(i => i.status !== 'out_of_stock');
  const isItemKept = (item: any) => item.status !== 'out_of_stock' && (item.tryStatus === 'keep' || item.tryStatus === 'accepted');
  const isItemReturned = (item: any) => item.status !== 'out_of_stock' && (item.tryStatus === 'returned' || item.tryStatus === 'return');
  const isItemDecided = (item: any) => item.status === 'out_of_stock' || isItemKept(item) || isItemReturned(item);
  const isAllReturned = availableItems.length > 0 && availableItems.every(isItemReturned);

  // ── Order Status Predicates ──
  const status = order?.orderStatus || '';
  const isCancelled =
    status === 'cancelled' ||
    status === 'rejected' ||
    order?.customerDeliveryStatus === 'cancelled' ||
    order?.deliveryRiderStatus === 'cancelled';
  const isCompleted =
    !isCancelled &&
    (status === 'completed' ||
      (order?.paymentStatus === 'paid' && (['completed', 'return_in_progress', 'selection_made'].includes(status))) ||
      (status === 'return_in_progress' && (order?.paymentStatus === 'paid' || order?.customerDeliveryStatus === 'completed')) ||
      (order?.customerDeliveryStatus === 'completed' && order?.paymentStatus === 'paid'));
  const isTryPhase = !isCancelled && !isCompleted && ['try_phase', 'selection_made'].includes(status);
  const isTracking = !isCancelled && ['placed', 'accepted', 'packed', 'in_transit'].includes(status);
  const isRiderVerified = Boolean(order?.trialPhaseEnd || order?.photoVerified || (order as any)?.isPhotoVerified);
  const serverHasSelection = Boolean(
    ['selection_made', 'return_in_progress', 'completed'].includes(status) ||
    (Array.isArray(order?.items) &&
      order.items.filter((i: any) => i.status !== 'out_of_stock').length > 0 &&
      order.items
        .filter((i: any) => i.status !== 'out_of_stock')
        .every((i: any) => ['accepted', 'keep', 'returned', 'return', 'not-triable'].includes(i.tryStatus)))
  );
  const hasSubmittedSelection = isSelectionSubmitted || serverHasSelection;
  const showFixedOtpBar = Boolean(
    isCustomerOtpStage(order) &&
    !isCancelled &&
    !isCompleted &&
    !isRiderVerified &&
    (otp || order?.otp)
  );

  // ── Cancelled Order Calculations & Labels ──
  const cancellationReason =
    order?.reason ||
    order?.cancellationRequestReason ||
    order?.cancellationReason ||
    (status === 'rejected'
      ? 'Store partner was unable to accept or fulfill this order at this time.'
      : order?.cancelledBy === 'user'
        ? 'Cancelled by you'
        : order?.cancelledBy === 'merchant'
          ? 'Cancelled by store partner'
          : order?.cancelledBy === 'admin'
            ? 'Cancelled by FlashFits customer support'
            : 'Order cancelled upon request');

  const cancelledByTitle =
    status === 'rejected'
      ? 'Order Declined by Store'
      : order?.cancelledBy === 'user'
        ? 'Order Cancelled by You'
        : order?.cancelledBy === 'merchant'
          ? 'Order Cancelled by Store'
          : order?.cancelledBy === 'admin'
            ? 'Cancelled by Support'
            : 'Order Cancelled';

  const isUpfrontPaid =
    order?.paymentStatus === 'paid' ||
    order?.paymentStatus === 'delivery_fee_paid';

  const isRefunded = order?.paymentStatus === 'refunded';

  const refundAmount =
    (order as any)?.refundAmount ||
    (isUpfrontPaid || isRefunded
      ? order?.totalPayable || ((order?.deliveryCharge ?? 40) + (order?.finalBilling?.deliveryTip || 0))
      : 0);
  const isWaitingForRiderCash =
    (order?.paymentMethod === 'cod' || order?.deliveryRiderStatus === 'collecting_cash') &&
    order?.paymentStatus !== 'paid' &&
    billingSummary.totalPayable > 0;
  const showStickyConfirmBar = Boolean(isTryPhase && !isRiderVerified && !hasSubmittedSelection);
  const showStickyPayBar = Boolean(!isCancelled && isRiderVerified && !isCompleted && !isWaitingForRiderCash);
  // Show the live map only after the rider has picked up the items from the merchant
  const isItemPickedUp =
    status === 'in_transit' ||
    ['picked_up', 'en_route_delivery', 'at_delivery'].includes(order?.deliveryRiderStatus) ||
    order?.customerDeliveryStatus === 'on_the_way';

  const isOutOfStockOccurred = Boolean(order?.hasUnavailableItems || items.some(i => i.status === 'out_of_stock'));
  const canCancelOOS = Boolean(
    isOutOfStockOccurred && 
    ['placed', 'accepted', 'packed'].includes(status) && 
    !isItemPickedUp
  );
  const showOOSBanner = Boolean(!dismissedOOS && isOutOfStockOccurred && !isCancelled && !isCompleted);
  const availableItemsCount = items.filter(i => i.status !== 'out_of_stock').length;

  const storeName = useMemo(() => {
    return (
      order?.merchantDetails?.name ||
      (order?.merchantId as any)?.shopName ||
      order?.warehouseDetails?.name ||
      'FlashFits Partner Store'
    );
  }, [order?.merchantDetails, order?.merchantId, order?.warehouseDetails]);

  // ── Sync active manual coupon from order if available ──
  // Auto-applied offers (such as First 2 Free Deliveries) are tracked separately in
  // autoAppliedOffers so applying a coupon (e.g. ₹100 cash) never hides or replaces them.
  useEffect(() => {
    if (isCouponRemovedByUser || appliedCoupon) return;

    if (order?.couponCode) {
      const matchedOffer = order.appliedOffers?.find((o: any) => o.couponCode?.toUpperCase() === order.couponCode?.toUpperCase());
      // Never treat an auto-applied offer (e.g. Welcome Gift Free Delivery with couponCode="FREEDELIVERY")
      // as a manual coupon, otherwise applying FREE100 later would overwrite it in UI state.
      if (matchedOffer && (matchedOffer.requiresCoupon === false || matchedOffer.autoApply === true)) {
        return;
      }
      const sName = matchedOffer?.merchantName || (matchedOffer?.scope === 'merchant' ? storeName : (matchedOffer?.scope === 'admin' ? undefined : storeName));
      setAppliedCoupon({
        code: order.couponCode,
        discount: matchedOffer?.discountApplied || 0,
        title: matchedOffer?.title || order.couponCode,
        description: matchedOffer?.description,
        discountType: matchedOffer?.discountType,
        discountValue: matchedOffer?.discountValue,
        maxDiscount: (matchedOffer as any)?.maxDiscount,
        minCartValue: (matchedOffer as any)?.conditions?.minCartValue,
        freeDelivery: Boolean(matchedOffer?.freeDelivery || matchedOffer?.type === 'FREE_DELIVERY'),
        freeReturn: Boolean((matchedOffer as any)?.freeReturn || matchedOffer?.freeDelivery || matchedOffer?.type === 'FREE_DELIVERY'),
        freeWaiting: Boolean((matchedOffer as any)?.freeWaiting || matchedOffer?.freeDelivery || matchedOffer?.type === 'FREE_DELIVERY'),
        merchantName: sName,
        scope: (matchedOffer as any)?.scope,
        conditions: (matchedOffer as any)?.conditions,
        rawOffer: matchedOffer,
      });
    }
  }, [order?.couponCode, order?.appliedOffers, storeName, isCouponRemovedByUser, appliedCoupon]);

  // ── Calculate discount on kept items ──
  const appliedOffersList = order?.appliedOffers || [];
  const keptItems = items.filter(isItemKept);
  const returnedItems = items.filter(isItemReturned);
  const outOfStockItems = items.filter(i => i.status === 'out_of_stock');
  const keptSubtotal = keptItems.reduce((sum, item) => sum + (item.price * (item.quantity || 1)), 0);
  const isCodPayment = order?.paymentMethod === 'cod' || (typeof order?.razorpayPaymentId === 'string' && order.razorpayPaymentId.startsWith('cod_'));
  const totalPaid = order?.finalBilling?.totalPayable ?? order?.totalPayable ?? billingSummary.totalPayable ?? 0;

  // ── Fetch available offers for final stage & try phase ──
  useEffect(() => {
    if (!order || isCompleted || isCancelled) return;
    const mid = order.merchantId?._id ? order.merchantId._id.toString() : (order.merchantId?.toString() || undefined);
    const subtotalToPass = keptSubtotal > 0 ? keptSubtotal : (order.totalAmount || undefined);
    getAvailableOffers(subtotalToPass, mid, 'try_and_buy')
      .then((offers) => {
        const usableOffers = (offers || []).filter(
          (o: any) =>
            o.reason !== 'You have already used this offer' &&
            o.reason !== 'This offer is for first-time users only' &&
            o.reason !== 'Offer usage limit reached'
        );
        setAvailableOffers(usableOffers);
      })
      .catch((err) => {
        console.error('Failed to load available offers for order:', err);
      });
  }, [cleanOrderId, order?.merchantId, order?.totalAmount, keptSubtotal, isCompleted, isCancelled]);

  // ── Apply Coupon Code Handler ──
  const handleApplyCouponCode = async (codeToApply?: string) => {
    const code = (codeToApply || couponCodeInput).trim().toUpperCase();
    if (!code) {
      showToast({ message: 'Please enter a coupon code', type: 'warning' });
      return false;
    }

    if (items.length === 0) {
      showToast({ message: 'No items found in this order.', type: 'warning' });
      return false;
    }

    setApplyingCoupon(true);
    try {
      const mid = order?.merchantId?._id ? order.merchantId._id.toString() : (order?.merchantId?.toString() || undefined);
      const candidateItems = keptItems.length > 0 ? keptItems : items;
      const totalOrderSubtotal = items.reduce((sum, item) => sum + (item.price * (item.quantity || 1)), 0);
      const effectiveSubtotal = Math.max(keptSubtotal, totalOrderSubtotal);

      const cartContext = {
        items: candidateItems.map(item => {
          const itemMid = (item as any).merchantId?._id
            ? String((item as any).merchantId._id)
            : ((item as any).merchantId ? String((item as any).merchantId) : mid);
          return {
            ...item,
            productId: (item as any).productId || item._id,
            categoryId: (item as any).categoryId,
            price: item.price,
            quantity: item.quantity || 1,
            merchantId: itemMid,
          };
        }),
        subtotal: effectiveSubtotal,
        merchantTotals: candidateItems.reduce((acc: Record<string, number>, item: any) => {
          const itemMid = item.merchantId?._id
            ? String(item.merchantId._id)
            : (item.merchantId ? String(item.merchantId) : mid);
          if (itemMid) {
            acc[itemMid] = (acc[itemMid] || 0) + ((item.price || 0) * (item.quantity || 1));
          }
          return acc;
        }, {}),
      };

      const inActiveOrderSync = ['try_phase', 'selection_made'].includes(order?.orderStatus || '') && order?.paymentStatus !== 'paid' && Boolean(cleanOrderId);
      let res: any = null;
      if (inActiveOrderSync) {
        const orderRes = await updateOrderCoupon({
          orderId: cleanOrderId,
          couponCode: code,
        });
        if (orderRes?.success && orderRes.order) {
          setOrder((prev) => ({ ...(prev || {}), ...orderRes.order }));
          const matched = orderRes.order.appliedOffers?.find(
            (o: any) => o.couponCode?.toUpperCase() === code
          ) || {};
          res = {
            success: true,
            offer: {
              ...matched,
              title: matched.title || code,
              conditions: matched.conditions || {},
            },
            discountAmount: matched.discountApplied || 0,
          };
        }
      } else {
        res = await applyCouponApi(code, cartContext, 'try_and_buy');
      }
      if (res && res.success) {
        const offer = res.offer || {};
        const minCartVal = offer.conditions?.minCartValue;
        const isFree = Boolean(offer.freeDelivery);

        // Calculate initial dynamic discount on kept items
        let initialDiscount = 0;
        if (keptSubtotal > 0 && (!minCartVal || keptSubtotal >= minCartVal)) {
          if (offer.discountType === 'percentage' && offer.discountValue) {
            let d = (keptSubtotal * offer.discountValue) / 100;
            if (offer.maxDiscount) d = Math.min(d, offer.maxDiscount);
            initialDiscount = Math.round(d);
          } else if (offer.discountType === 'flat' && offer.discountValue) {
            initialDiscount = Math.min(offer.discountValue, keptSubtotal);
          } else if (res.discountAmount) {
            initialDiscount = Math.min(Number(res.discountAmount) || 0, keptSubtotal);
          }
        }

        const sName = offer.merchantName || (offer.scope === 'merchant' ? storeName : (offer.scope === 'admin' ? undefined : storeName));
        setAppliedCoupon({
          code,
          discount: initialDiscount,
          title: offer.title || code,
          description: offer.description,
          discountType: offer.discountType,
          discountValue: offer.discountValue,
          maxDiscount: offer.maxDiscount,
          minCartValue: minCartVal,
          freeDelivery: isFree,
          freeReturn: Boolean(offer.freeReturn || isFree),
          freeWaiting: Boolean(offer.freeWaiting || isFree),
          merchantName: sName,
          scope: offer.scope,
          conditions: offer.conditions,
          rawOffer: offer,
        });
        setCouponCodeInput('');
        setOffersModalVisible(false);
        setIsCouponRemovedByUser(false);

        if (minCartVal && keptSubtotal < minCartVal) {
          showToast({
            message: `Coupon ${code} applied! Keep at least ₹${minCartVal} worth of items to unlock savings.`,
            type: 'info',
          });
        } else {
          showToast({
            message: isFree && initialDiscount === 0
              ? `Coupon ${code} applied! Free Delivery, Returns & Waiting unlocked 🎉`
              : `Coupon ${code} applied! Saved ₹${initialDiscount}`,
            type: 'success',
          });
        }
        return true;
      } else {
        showToast({
          message: res?.message || 'Invalid coupon code',
          type: 'error',
        });
        return false;
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to apply coupon';
      showToast({ message: msg, type: 'error' });
      return false;
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    setAppliedCoupon(null);
    setCouponCodeInput('');
    setIsCouponRemovedByUser(true);
    if (['try_phase', 'selection_made'].includes(order?.orderStatus || '') && order?.paymentStatus !== 'paid' && cleanOrderId) {
      try {
        const res = await updateOrderCoupon({ orderId: cleanOrderId, removeCoupon: true });
        if (res?.order) {
          setOrder((prev) => ({ ...(prev || {}), ...res.order }));
        }
      } catch (err) {
        console.warn('Could not sync coupon removal to order:', err);
      }
    }
    showToast({ message: 'Coupon removed', type: 'info' });
  };

  const handleApplyOffer = async (offer: any) => {
    const code = offer.couponCode || offer.code;
    if (code) {
      return await handleApplyCouponCode(code);
    }
    showToast({ message: 'Store offers are automatically applied to qualifying items', type: 'info' });
    return false;
  };

  const handleOpenOfferDetails = (item: any) => {
    if (!item) return;
    const offerStore = item.merchantName || (item.scope === 'merchant' ? storeName : (item.scope === 'admin' ? undefined : storeName));
    const normalized = {
      _id: item._id || item.offerId || item.code || Math.random().toString(),
      title: item.title || item.code || 'Special Promotion',
      description: item.description || (item.couponCode ? `Coupon code ${item.couponCode}` : `Special discount promotion from ${offerStore || 'Store'}`),
      code: item.code || item.couponCode,
      couponCode: item.couponCode || item.code,
      discountType: item.discountType,
      discountValue: item.discountValue,
      discountAmount: item.discountApplied || item.discount,
      maxDiscount: item.maxDiscount,
      merchantName: offerStore,
      scope: item.scope || (offerStore ? 'merchant' : undefined),
      conditions: item.conditions || (item.minCartValue ? { minCartValue: item.minCartValue } : {}),
      freeDelivery: item.freeDelivery,
      freeReturn: item.freeReturn,
      freeWaiting: item.freeWaiting,
      endDate: item.endDate || item.validUntil,
      terms: item.terms || [
        `Valid on Try & Buy items from ${offerStore || 'this store'}`,
        item.conditions?.minCartValue || item.minCartValue
          ? `Requires a minimum kept purchase of ₹${item.conditions?.minCartValue || item.minCartValue}`
          : 'No minimum order value required',
        'Discount dynamically updates based on items chosen to keep',
      ],
      ...item.rawOffer,
    };
    setSelectedOfferForDetails(normalized);
    setDetailModalVisible(true);
  };

  // ── Auto-applied & stacked non-coupon offers (always visible alongside manual coupons) ──
  const autoAppliedOffers = useMemo(() => {
    const isSameAsAppliedCoupon = (o: any) => {
      if (!appliedCoupon) return false;
      const couponCodeUpper = appliedCoupon.code?.toUpperCase();
      if (o.couponCode && couponCodeUpper && o.couponCode.toUpperCase() === couponCodeUpper) {
        return true;
      }
      const rawId = appliedCoupon.rawOffer?._id?.toString() || appliedCoupon.rawOffer?.offerId?.toString();
      const itemId = o.offerId?.toString() || o._id?.toString();
      if (rawId && itemId && rawId === itemId) {
        return true;
      }
      return false;
    };

    const result: any[] = [];
    const seenKeys = new Set<string>();

    // 1. Keep all auto-applied / non-manual offers from order.appliedOffers
    appliedOffersList.forEach((o: any) => {
      if (isSameAsAppliedCoupon(o)) return;
      // Skip an unapplied/replaced explicit coupon from the original order
      if (o.requiresCoupon === true) return;
      const key = o.offerId?.toString() || o._id?.toString() || o.title || 'applied';
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        result.push(o);
      }
    });

    // 2. Include eligible auto-applied Free Delivery offer from availableOffers if order has free delivery
    //    or user qualifies, and it isn't already represented in result or appliedCoupon.
    const hasFreeDelInResult = result.some((o: any) => o.freeDelivery || o.type === 'FREE_DELIVERY');
    const appliedCouponCoversFreeDel = Boolean(appliedCoupon?.freeDelivery);
    if (!hasFreeDelInResult) {
      const availAutoFreeDel = availableOffers.find((o: any) =>
        o.eligible !== false &&
        (o.autoApply || o.requiresCoupon === false || o.type === 'FREE_DELIVERY') &&
        o.requiresCoupon !== true &&
        (o.freeDelivery || o.type === 'FREE_DELIVERY') &&
        !isSameAsAppliedCoupon(o)
      );
      const inherentlyFree = !order?.couponCode && (order?.deliveryCharge === 0 || order?.originalDeliveryCharge === 0);

      if (availAutoFreeDel && (order?.deliveryCharge === 0 || order?.originalDeliveryCharge === 0 || !order?.appliedOffers?.length)) {
        result.push({
          ...availAutoFreeDel,
          offerId: availAutoFreeDel._id,
          autoApply: true,
        });
      } else if (inherentlyFree && !appliedCouponCoversFreeDel) {
        result.push({
          _id: 'platform_free_delivery',
          title: 'Free Delivery by FlashFits',
          description: 'Free delivery, doorstep returns & waiting time applied on your order',
          scope: 'admin',
          freeDelivery: true,
          freeReturn: true,
          freeWaiting: true,
          autoApply: true,
          requiresCoupon: false,
        });
      }
    }

    return result;
  }, [appliedOffersList, availableOffers, appliedCoupon, order?.couponCode, order?.deliveryCharge, order?.originalDeliveryCharge, order?.appliedOffers?.length]);

  const effectiveAppliedOffersForModal = useMemo(() => {
    const map = new Map<string, any>();
    [...appliedOffersList, ...autoAppliedOffers].forEach((o: any) => {
      if (o.requiresCoupon === true && appliedCoupon && o.couponCode?.toUpperCase() !== appliedCoupon.code?.toUpperCase()) {
        return;
      }
      const key = o.offerId?.toString() || o._id?.toString() || o.couponCode;
      if (key && !map.has(key)) {
        map.set(key, o);
      }
    });
    return Array.from(map.values());
  }, [appliedOffersList, autoAppliedOffers, appliedCoupon]);

  const combinedOffersForModal = useMemo(() => {
    const map = new Map<string, any>();
    availableOffers
      .filter(
        (o: any) =>
          o.reason !== 'You have already used this offer' &&
          o.reason !== 'This offer is for first-time users only' &&
          o.reason !== 'Offer usage limit reached'
      )
      .forEach((o: any) => {
        const key = o._id?.toString() || o.couponCode || Math.random().toString();
        map.set(key, {
          ...o,
          merchantName: o.merchantName || (o.scope === 'merchant' ? storeName : undefined),
        });
      });
    appliedOffersList.forEach((o: any) => {
      const key = o._id?.toString() || o.offerId?.toString() || o.couponCode || 'applied';
      if (!map.has(key)) {
        map.set(key, {
          _id: key,
          title: o.title || o.couponCode || 'Applied Discount',
          couponCode: o.couponCode,
          requiresCoupon: !!o.requiresCoupon,
          discountAmount: o.discountApplied,
          discountType: o.discountType,
          discountValue: o.discountValue,
          conditions: o.conditions,
          description:
            o.description ||
            (o.couponCode
              ? `Coupon code ${o.couponCode}`
              : o.scope === 'admin'
              ? 'Applied FlashFits platform promotion'
              : `Applied store promotion from ${o.merchantName || storeName}`),
          merchantName: o.merchantName || (o.scope === 'merchant' ? storeName : undefined),
          scope: o.scope,
          freeDelivery: o.freeDelivery,
          freeReturn: o.freeReturn,
          freeWaiting: o.freeWaiting,
        });
      }
    });
    return Array.from(map.values());
  }, [availableOffers, appliedOffersList, storeName]);

  // ── Auto-applied Store promotions (excluding manual coupon code offers) ──
  let storeOffersDiscount = 0;
  if (autoAppliedOffers.length > 0 && keptSubtotal > 0) {
    for (const appliedOffer of autoAppliedOffers) {
      if (appliedOffer.requiresCoupon) {
        continue;
      }
      const minSpend = (appliedOffer as any).conditions?.minCartValue || (appliedOffer as any).conditions?.minOrderValue || 0;
      if (minSpend > 0 && keptSubtotal < minSpend) {
        continue;
      }
      if (appliedOffer.discountType === 'percentage' && appliedOffer.discountValue) {
        let d = (keptSubtotal * appliedOffer.discountValue) / 100;
        if ((appliedOffer as any).maxDiscount) d = Math.min(d, (appliedOffer as any).maxDiscount);
        storeOffersDiscount += d;
      } else if (appliedOffer.discountType === 'flat' && appliedOffer.discountValue) {
        storeOffersDiscount += Math.min(appliedOffer.discountValue, keptSubtotal);
      } else if (appliedOffer.discountApplied) {
        storeOffersDiscount += appliedOffer.discountApplied;
      }
    }
  }
  storeOffersDiscount = Math.round(storeOffersDiscount);

  // ── Dynamic Coupon Discount Calculation ──
  let couponDiscount = 0;
  if (appliedCoupon && keptSubtotal > 0) {
    const minSpend = appliedCoupon.minCartValue || 0;
    if (minSpend === 0 || keptSubtotal >= minSpend) {
      if (appliedCoupon.discountType === 'percentage' && appliedCoupon.discountValue) {
        let d = (keptSubtotal * appliedCoupon.discountValue) / 100;
        if (appliedCoupon.maxDiscount) d = Math.min(d, appliedCoupon.maxDiscount);
        couponDiscount = d;
      } else if (appliedCoupon.discountType === 'flat' && appliedCoupon.discountValue) {
        couponDiscount = Math.min(appliedCoupon.discountValue, keptSubtotal);
      } else if (appliedCoupon.discount) {
        couponDiscount = Math.min(appliedCoupon.discount, keptSubtotal);
      }
    }
  }
  couponDiscount = Math.round(couponDiscount);

  // Combined discount to deduct from kept items total
  const discountToApply = storeOffersDiscount + couponDiscount;

  // ── Free Logistics Status & Charges ──
  const couponThresholdMet = !appliedCoupon?.minCartValue || keptSubtotal >= appliedCoupon.minCartValue;
  const hasAutoFreeDeliveryOffer = autoAppliedOffers.some((o: any) => o.freeDelivery || o.type === 'FREE_DELIVERY');
  const hasAutoFreeReturnOffer = autoAppliedOffers.some((o: any) => o.freeReturn || o.freeDelivery || o.type === 'FREE_DELIVERY');
  const hasAutoFreeWaitingOffer = autoAppliedOffers.some((o: any) => o.freeWaiting || o.freeDelivery || o.type === 'FREE_DELIVERY');

  const isFreeDelivery = Boolean(
    (appliedCoupon?.freeDelivery && couponThresholdMet) ||
    hasAutoFreeDeliveryOffer ||
    (!order?.couponCode && order?.deliveryCharge === 0) ||
    (order?.couponCode && !isCouponRemovedByUser && order?.deliveryCharge === 0) ||
    order?.originalDeliveryCharge === 0
  );

  const isFreeReturn = Boolean(
    isFreeDelivery ||
    (appliedCoupon?.freeReturn && couponThresholdMet) ||
    hasAutoFreeReturnOffer ||
    (!order?.couponCode && order?.returnCharge === 0) ||
    (order?.couponCode && !isCouponRemovedByUser && order?.returnCharge === 0) ||
    order?.originalReturnCharge === 0
  );

  const isFreeWaiting = Boolean(
    isFreeDelivery ||
    (appliedCoupon?.freeWaiting && couponThresholdMet) ||
    hasAutoFreeWaitingOffer
  );

  const originalDeliveryCharge = Number(order?.originalDeliveryCharge ?? order?.deliveryCharge ?? 0);
  const effectiveDeliveryCharge = isFreeDelivery ? 0 : originalDeliveryCharge;
  const originalReturnCharge = Number(order?.originalReturnCharge ?? order?.returnCharge ?? 0);
  const effectiveReturnCharge = isFreeReturn ? 0 : originalReturnCharge;

  // ── Estimated Trial Overtime Penalty (waived if isFreeWaiting) ──
  const estimatedOvertimePenalty = useMemo(() => {
    if (isFreeWaiting) return 0;
    if (order?.finalBilling?.overtimePenalty !== undefined && order.finalBilling.overtimePenalty > 0) {
      return order.finalBilling.overtimePenalty;
    }
    if (order?.overtimePenalty !== undefined && order.overtimePenalty > 0) {
      return order.overtimePenalty;
    }
    const start = order?.trialPhaseStart || trialStart;
    if (!start) return 0;
    const startTime = new Date(start as string).getTime();
    const endTime = order?.trialPhaseEnd ? new Date(order.trialPhaseEnd).getTime() : nowTick;
    const elapsedMins = Math.max(0, Math.floor((endTime - startTime) / 60000));
    return elapsedMins > 10 ? (elapsedMins - 10) * 2 : 0;
  }, [isFreeWaiting, order?.finalBilling?.overtimePenalty, order?.overtimePenalty, order?.trialPhaseStart, order?.trialPhaseEnd, trialStart, nowTick]);

  useEffect(() => {
    if (items.length > 0) {
      const summary = calculateFinalBilling({
        orderItems: [...items],
        deliveryCharge: effectiveDeliveryCharge,
        returnCharge: effectiveReturnCharge,
        deliveryTip: order?.finalBilling?.deliveryTip ?? order?.deliveryTip ?? 0,
        discountToApply,
        overtimePenalty: estimatedOvertimePenalty,
      });
      setBillingSummary(summary);
    }
  }, [items, effectiveDeliveryCharge, effectiveReturnCharge, order?.finalBilling?.deliveryTip, order?.deliveryTip, estimatedOvertimePenalty, discountToApply]);

  // ── Item keep/return ──
  const handleItemUpdate = (itemId: string, tryStatus: 'keep' | 'returned', reason: string | null) => {
    const idStr = String(itemId || '');
    if (idStr) {
      localItemDraftsRef.current[idStr] = { tryStatus, returnReason: reason };
    }
    setItems(prev =>
      prev.map(it =>
        String(it._id) === idStr
          ? { ...it, tryStatus, returnReason: reason }
          : it
      )
    );
  };

  const allSelected = availableItems.length > 0 && availableItems.every(isItemDecided);
  const hasReturns = items.some(isItemReturned);

  useEffect(() => {
    if (!isAllReturned && finalPaymentMethod !== 'online') {
      setFinalPaymentMethod('online');
    }
  }, [isAllReturned, finalPaymentMethod]);

  // ── Confirm cloth selection without charging (waits for rider OTP & photo verification) ──
  const handleConfirmSelectionOnly = async () => {
    if (!allSelected) {
      showToast({ message: 'Please mark each item as Keep or Return.', type: 'warning' });
      return;
    }

    setConfirmingSelection(true);
    try {
      const activeCoupon = appliedCoupon ? appliedCoupon.code : (isCouponRemovedByUser ? '' : (order?.couponCode || undefined));
      const payload = {
        orderId: orderId!,
        items: items.filter(i => i.status !== 'out_of_stock').map(i => ({
          itemId: i._id,
          tryStatus: isItemReturned(i) ? 'return' : 'keep',
          returnReason: isItemReturned(i) ? (i.returnReason?.trim() || null) : null,
        })),
        couponCode: activeCoupon,
        removeCoupon: isCouponRemovedByUser,
      };

      const res = await confirmClothSelection(payload);
      if (res?.order) {
        localItemDraftsRef.current = {};
        orderRef.current = { ...(orderRef.current || {}), ...res.order };
        setOrder((prev) => ({ ...(prev || {}), ...res.order }));
        if (Array.isArray(res.order.items)) {
          setItems(mergeServerItemsWithDrafts(res.order.items, res.order));
        }
        if (res.order.otp && !res.order.trialPhaseEnd) {
          setOtp(String(res.order.otp));
        }
      }
      setShowConfirmModal(false);
      setIsSelectionSubmitted(true);
      showToast({ message: 'Selection saved! Please share your OTP with your delivery partner.', type: 'success' });
    } catch (err: any) {
      console.error('Confirm selection error:', err);
      showToast({ message: err?.response?.data?.message || 'Failed to save selection. Please try again.', type: 'error' });
    } finally {
      setConfirmingSelection(false);
    }
  };

  // ── Submit selection & Pay (Triggered from Bill Summary Screen after rider verifies OTP & photo) ──
  const handleSubmitSelection = async () => {
    if (!allSelected) {
      showToast({ message: 'Please mark every item as Keep or Return before paying.', type: 'warning' });
      return;
    }

    setSubmitting(true);
    try {
      const finalizedItems = items.filter(i => i.status !== 'out_of_stock').map(i => {
        const isRet = isItemReturned(i);
        return {
          itemId: i._id,
          tryStatus: isRet ? 'returned' : 'keep',
          returnReason: isRet ? (i.returnReason?.trim() || null) : null,
        };
      });

      // Update state so UI stays in complete sync
      setItems(prev => prev.map(i => {
        if (i.status === 'out_of_stock') return i;
        return {
          ...i,
          tryStatus: isItemReturned(i) ? 'returned' : 'keep',
        };
      }));

      // If nothing is payable (₹0 due e.g. free delivery coupon or waived fees)
      if (billingSummary.totalPayable === 0) {
        try {
          const activeCoupon = appliedCoupon ? appliedCoupon.code : (isCouponRemovedByUser ? '' : (order?.couponCode || undefined));
          await confirmCodSelection({
            orderId: orderId!,
            items: finalizedItems,
            finalPaymentMethod: 'cod',
            couponCode: activeCoupon,
            removeCoupon: isCouponRemovedByUser,
          });
        } catch (e) {
          console.warn('0 due confirmation fallback attempt:', e);
        }

        setOrder(prev => prev ? {
          ...prev,
          orderStatus: hasReturns ? 'return_in_progress' : 'completed',
          customerDeliveryStatus: 'completed',
          deliveryRiderStatus: hasReturns ? 'returning' : 'completed',
          paymentStatus: 'paid',
          finalBilling: {
            ...prev.finalBilling,
            baseAmount: billingSummary.baseAmount,
            totalPayable: 0,
            deliveryCharge: 0,
            discount: billingSummary.discountApplied,
          }
        } : null);
        await fetchOrder();

        showAlert({
          title: hasReturns ? '✅ Return Complete!' : '✅ Order Confirmed!',
          message: hasReturns
            ? 'All items returned with ₹0 fee due. Package handed over to delivery partner.'
            : 'All items kept with ₹0 due. Thank you for shopping with FlashFits!',
          type: 'success',
          buttons: [
            { text: 'Order Details', onPress: () => {} },
            { text: 'View All Orders', onPress: () => router.replace('/orders' as any) }
          ]
        });
        setSubmitting(false);
        return;
      }

      // If customer returned all items and fee > 0: Customer MUST pay directly to rider (Cash / UPI)
      if (isAllReturned && billingSummary.totalPayable > 0) {
        userSwitchedToOnlineRef.current = false;
        const activeCoupon = appliedCoupon ? appliedCoupon.code : (isCouponRemovedByUser ? '' : (order?.couponCode || undefined));
        const codRes = await confirmCodSelection({
          orderId: orderId!,
          items: finalizedItems,
          finalPaymentMethod: 'cod',
          couponCode: activeCoupon,
          removeCoupon: isCouponRemovedByUser,
        });

        if (codRes && (codRes.success || codRes.orderId)) {
          setOrder(prev => prev ? {
            ...prev,
            orderStatus: 'selection_made',
            customerDeliveryStatus: 'in_progress',
            deliveryRiderStatus: 'collecting_cash',
            paymentMethod: 'cod',
            paymentStatus: 'pending',
            finalBilling: {
              ...prev.finalBilling,
              baseAmount: 0,
              totalPayable: billingSummary.totalPayable,
              deliveryCharge: billingSummary.deliveryCharge,
              discount: billingSummary.discountApplied,
            }
          } : null);
          await fetchOrder();

          showAlert({
            title: '💵 Pay Directly to Delivery Partner',
            message: `Please hand over ₹${billingSummary.totalPayable} directly to ${rider?.name || 'your delivery partner'} (Cash or UPI QR).\n\nYour order will automatically complete once your delivery partner confirms receipt on their phone.`,
            type: 'info',
            buttons: [
              { text: 'Got it', onPress: () => {} }
            ]
          });
        }
        setSubmitting(false);
        return;
      }

      // Online Razorpay payment for final payment (when keeping items)
      const activeCoupon = appliedCoupon ? appliedCoupon.code : (isCouponRemovedByUser ? '' : (order?.couponCode || undefined));
      const payload = {
        orderId: orderId!,
        items: finalizedItems,
        couponCode: activeCoupon,
        removeCoupon: isCouponRemovedByUser,
        finalPaymentMethod: 'online',
      };

      // initiate final payment order (this creates Razorpay order on backend)
      const res = await finalpaymentInitiate(payload);

      if (!res) {
        setSubmitting(false);
        return;
      }

      // === REAL RAZORPAY PAYMENT FLOW ===
      const {
        amount,
        key_id,
        razorpayOrder,
        orderId: internalOrderId,
        contact,
        name: customerName,
        email,
      } = res;

      // Open Razorpay Checkout WebView
      const options = {
        description: 'FlashFits - Final Payment',
        currency: 'INR',
        key: key_id,
        amount: amount,
        name: 'FlashFits',
        order_id: razorpayOrder?.id || razorpayOrder,
        prefill: {
          contact: contact,
          name: customerName,
          email: email,
        },
        theme: { color: tokens.cta.primary },
      };

      try {
        const verifyResult = await payFinal(options, internalOrderId);

        if (verifyResult.success) {
          setOrder(prev => prev ? {
            ...prev,
            orderStatus: hasReturns ? 'return_in_progress' : 'completed',
            paymentStatus: 'paid',
            finalBilling: {
              ...prev.finalBilling,
              baseAmount: billingSummary.baseAmount,
              totalPayable: billingSummary.totalPayable,
              deliveryCharge: billingSummary.deliveryCharge,
              discount: billingSummary.discountApplied,
            }
          } : null);
          await fetchOrder();

          showAlert({
            title: '✅ Payment Successful!',
            message: hasReturns
              ? `Payment of ₹${billingSummary.totalPayable} confirmed. Your return items have been recorded and handed over.`
              : `Payment of ₹${billingSummary.totalPayable} confirmed! Thank you for shopping with FlashFits.`,
            type: 'success',
            buttons: [
              { text: 'Order Details', onPress: () => {} },
              { text: 'View All Orders', onPress: () => router.replace('/orders' as any) }
            ]
          });
        }
      } catch (paymentErr: any) {
        // Razorpay dismissal (user cancelled)
        if (paymentErr?.code === 'PAYMENT_CANCELLED') {
          // User cancelled — do nothing
        } else {
          showToast({ message: paymentErr?.description || paymentErr?.message || 'Payment could not be completed. Please try again.', type: 'error' });
        }
      } finally {
        setSubmitting(false);
      }
    } catch (err: any) {
      console.error('Submit selection error:', err);
      showToast({ message: err.response?.data?.message || 'Failed to process. Please try again.', type: 'error' });
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={tokens.cta.primary} />
        <Text style={styles.loadingText}>Loading order…</Text>
      </View>
    );
  }

  const handleCancelOrderDueToOOS = () => {
    Alert.alert(
      "Cancel Order?",
      "Since an item in your order is out of stock, you can cancel this order at no charge. Are you sure you want to cancel the entire order?",
      [
        { text: "Keep Order", style: "cancel" },
        {
          text: "Cancel Entire Order",
          style: "destructive",
          onPress: async () => {
            try {
              setCancellingOOS(true);
              await cancelOrder(cleanOrderId, "Cancelled by customer due to out-of-stock item");
              showToast({ message: "Order cancelled successfully.", type: "info" });
              await fetchOrder();
            } catch (err: any) {
              Alert.alert(
                "Cancellation Failed",
                err.response?.data?.message || err.message || "Failed to cancel order."
              );
            } finally {
              setCancellingOOS(false);
            }
          },
        },
      ]
    );
  };

  const handleHelp = () => {
    setHelpModalVisible(true);
  };

  const navigateHelpCategory = (category?: string, includeItems = false) => {
    setHelpModalVisible(false);
    const params: Record<string, string> = { orderId: cleanOrderId };
    if (category) params.category = category;
    if (includeItems) {
      params.itemsJson = JSON.stringify(
        items
          .filter((i) => i.status !== 'out_of_stock')
          .map((i) => ({
            _id: i._id,
            name: i.name,
            image: i.image,
            size: i.size,
            price: i.price,
            tryStatus: i.tryStatus,
          }))
      );
    }
    router.push({
      pathname: '/(app)/help-center' as any,
      params,
    });
  };

  // ── Render Coupons & Offers Section (Used in both Selection stage and Post-try billing) ──
  // ── Render Coupons & Offers Section (Used in both Selection stage and Post-try billing) ──
  const renderCouponsAndOffersCard = () => {
    return (
      <View style={[styles.billingCard, { backgroundColor: tokens.surfaceAlt, borderColor: tokens.border, borderWidth: 1, marginBottom: 14, marginTop: 8, padding: 14, borderRadius: 14 }]}>
        {/* Section Title */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MaterialCommunityIcons name="ticket-percent-outline" size={20} color={tokens.cta.primary} />
            <Text style={{ fontSize: 14, fontFamily: Typography.fontFamily.bold, color: tokens.text.primary }}>
              Coupons & Offers
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setOffersModalVisible(true)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="View all coupons and offers"
          >
            <Text style={{ fontSize: 12, fontFamily: Typography.fontFamily.bold, color: tokens.brand.deep }}>
              View All Offers ›
            </Text>
          </TouchableOpacity>
        </View>

        {/* Active Applied Coupon Card (if a coupon is applied) */}
        {appliedCoupon ? (
          <View
            style={{
              backgroundColor: tokens.status.okSoft,
              borderColor: tokens.status.ok,
              borderWidth: 1.5,
              borderRadius: 12,
              padding: 12,
              marginBottom: 10,
            }}
          >
            {/* Top row with Coupon Pill, Store Badge, and Remove Button */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1, marginRight: 8 }}>
                <View
                  style={{
                    backgroundColor: tokens.surface,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: tokens.status.ok,
                  }}
                >
                  <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok, letterSpacing: 0.5 }}>
                    {appliedCoupon.code}
                  </Text>
                </View>

                {/* Store Name Badge */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 7,
                    paddingVertical: 3,
                    borderRadius: 6,
                    backgroundColor: appliedCoupon.scope === 'admin' ? tokens.brand.soft : tokens.status.warnSoft,
                    borderWidth: 1,
                    borderColor: appliedCoupon.scope === 'admin' ? tokens.brand.softLine : tokens.status.warn,
                  }}
                >
                  <Icon
                    name={appliedCoupon.scope === 'admin' ? "shield-checkmark" : "storefront"}
                    size={11}
                    color={appliedCoupon.scope === 'admin' ? tokens.brand.dark : tokens.status.warn}
                  />
                  <Text
                    style={{
                      fontSize: 10,
                      fontFamily: Typography.fontFamily.bold,
                      color: appliedCoupon.scope === 'admin' ? tokens.brand.dark : tokens.status.warn,
                    }}
                  >
                    {appliedCoupon.merchantName || (appliedCoupon.scope === 'admin' ? 'FlashFits Platform' : storeName)}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={handleRemoveCoupon}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={`Remove coupon ${appliedCoupon.code}`}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 7,
                  backgroundColor: tokens.status.errSoft,
                  borderWidth: 1,
                  borderColor: tokens.status.err,
                }}
              >
                <Text style={{ fontSize: 11, fontFamily: Typography.fontFamily.bold, color: tokens.status.err }}>
                  Remove
                </Text>
              </TouchableOpacity>
            </View>

            {/* Title & Description */}
            <View style={{ marginBottom: 4 }}>
              <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                {appliedCoupon.title && appliedCoupon.title !== appliedCoupon.code ? appliedCoupon.title : 'Coupon Applied!'}
              </Text>
              {appliedCoupon.description ? (
                <Text style={{ fontSize: 11, color: tokens.status.ok, marginTop: 2 }}>
                  {appliedCoupon.description}
                </Text>
              ) : null}
            </View>

            {/* Min spend condition banner */}
            {appliedCoupon.minCartValue ? (
              keptSubtotal < appliedCoupon.minCartValue ? (
                <View style={{ marginTop: 6, backgroundColor: tokens.status.warnSoft, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: tokens.status.warn }}>
                  <Text style={{ fontSize: 11, fontFamily: Typography.fontFamily.bold, color: tokens.status.warn }}>
                    ⚠️ Min. kept spend ₹{appliedCoupon.minCartValue} required
                  </Text>
                  <Text style={{ fontSize: 10.5, fontFamily: Typography.fontFamily.medium, color: tokens.status.warn, marginTop: 2 }}>
                    Keep items worth ₹{appliedCoupon.minCartValue - keptSubtotal} more from {appliedCoupon.merchantName || storeName} to unlock this discount! (Current kept: ₹{keptSubtotal})
                  </Text>
                </View>
              ) : (
                <View style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icon name="checkmark-circle" size={13} color={tokens.status.ok} />
                  <Text style={{ fontSize: 11, fontFamily: Typography.fontFamily.medium, color: tokens.status.ok }}>
                    Min. spend requirement of ₹{appliedCoupon.minCartValue} met on kept items (₹{keptSubtotal})
                  </Text>
                </View>
              )
            ) : null}

            {/* Delivery Fee Waived */}
            {appliedCoupon.freeDelivery && (
              <View style={{ marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: tokens.status.okSoft, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 11, fontFamily: Typography.fontFamily.medium, color: tokens.status.ok }}>
                  Delivery Fee Waived:
                </Text>
                <Text style={{ fontSize: 12.5, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                  {originalDeliveryCharge > 0 ? `FREE (Saved ₹${originalDeliveryCharge})` : 'FREE (₹0)'}
                </Text>
              </View>
            )}

            {/* Discount deduction */}
            {(!appliedCoupon.minCartValue || keptSubtotal >= appliedCoupon.minCartValue) && couponDiscount > 0 && (
              <View style={{ marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: tokens.status.okSoft, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 11, fontFamily: Typography.fontFamily.medium, color: tokens.status.ok }}>
                  Discount deduction on bill:
                </Text>
                <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                  - ₹{couponDiscount}
                </Text>
              </View>
            )}

            {/* Tap to View Details & Terms */}
            <TouchableOpacity
              onPress={() => handleOpenOfferDetails({ ...appliedCoupon, merchantName: appliedCoupon.merchantName || (appliedCoupon.scope === 'admin' ? undefined : storeName) })}
              accessibilityRole="button"
              accessibilityLabel={`View offer details and terms for ${appliedCoupon.code}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'flex-end',
                marginTop: 8,
                paddingTop: 6,
                borderTopWidth: 1,
                borderTopColor: tokens.status.okSoft,
                gap: 3,
              }}
            >
              <Text style={{ fontSize: 11, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                View Offer Details & Terms ›
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* Coupon Input Field when no coupon is applied */
          <View style={{ marginBottom: 8 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: tokens.surface,
                borderRadius: 12,
                borderWidth: 1.5,
                borderColor: tokens.border,
                paddingHorizontal: 12,
                paddingVertical: 4,
              }}
            >
              <MaterialCommunityIcons name="ticket-outline" size={20} color={tokens.text.secondary} style={{ marginRight: 8 }} />
              <TextInput
                style={{
                  flex: 1,
                  fontSize: 13,
                  fontFamily: Typography.fontFamily.bold,
                  color: tokens.text.primary,
                  paddingVertical: 8,
                  letterSpacing: 0.5,
                }}
                placeholder="Enter coupon code"
                placeholderTextColor={tokens.text.muted}
                accessibilityLabel="Coupon code"
                value={couponCodeInput}
                onChangeText={(text) => setCouponCodeInput(text.toUpperCase())}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={{
                  backgroundColor: couponCodeInput.trim() ? tokens.cta.primary : tokens.border,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 8,
                }}
                onPress={() => handleApplyCouponCode()}
                disabled={!couponCodeInput.trim() || applyingCoupon}
                accessibilityRole="button"
                accessibilityLabel="Apply coupon code"
                accessibilityState={{ disabled: !couponCodeInput.trim() || applyingCoupon, busy: applyingCoupon }}
              >
                {applyingCoupon ? (
                  <ActivityIndicator size="small" color={tokens.cta.onPrimary} />
                ) : (
                  <Text
                    style={{
                      fontSize: 12,
                      fontFamily: Typography.fontFamily.bold,
                      color: couponCodeInput.trim() ? tokens.cta.onPrimary : tokens.text.muted,
                    }}
                  >
                    Apply
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Quick Offer Trigger */}
            <TouchableOpacity
              onPress={() => setOffersModalVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Select from available coupons and offers"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                marginTop: 8,
                paddingVertical: 4,
              }}
            >
              <MaterialCommunityIcons name="tag-outline" size={14} color={tokens.brand.dark} />
              <Text style={{ fontSize: 12, fontFamily: Typography.fontFamily.bold, color: tokens.brand.deep }}>
                Tap to select from available coupons & offers ›
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Auto-applied platform / store offers (stay active alongside any applied coupon) */}
        {autoAppliedOffers.map((appliedItem: any, idx: number) => {
            const minSpend = appliedItem.conditions?.minCartValue || appliedItem.conditions?.minOrderValue || 0;
            const thresholdMet = minSpend === 0 || keptSubtotal >= minSpend;
            const offerStoreName = appliedItem.merchantName || (appliedItem.scope === 'merchant' ? storeName : 'FlashFits Platform');
            const isFreeDeliveryOffer = Boolean(appliedItem.freeDelivery || appliedItem.type === 'FREE_DELIVERY');

            const discountTag = appliedItem.discountType === 'percentage' && appliedItem.discountValue
              ? `${appliedItem.discountValue}% OFF${appliedItem.maxDiscount ? ` (Up to ₹${appliedItem.maxDiscount})` : ''}`
              : appliedItem.discountType === 'flat' && appliedItem.discountValue
              ? `Flat ₹${appliedItem.discountValue} OFF`
              : isFreeDeliveryOffer
              ? 'Free Delivery'
              : null;

            return (
              <TouchableOpacity
                key={appliedItem._id || appliedItem.offerId || idx}
                activeOpacity={0.85}
                onPress={() => handleOpenOfferDetails({ ...appliedItem, merchantName: offerStoreName })}
                accessibilityRole="button"
                accessibilityLabel={`View details for ${appliedItem.title || offerStoreName}`}
                style={{
                  backgroundColor: tokens.surface,
                  borderRadius: 12,
                  padding: 12,
                  marginTop: 8,
                  borderWidth: 1.5,
                  borderColor: thresholdMet ? tokens.status.ok : tokens.status.warn,
                  shadowColor: tokens.shadow,
                  shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.04,
                  shadowRadius: 2,
                  elevation: 1,
                }}
              >
                {/* Store Header Row */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1, marginRight: 8 }}>
                    {/* Store Badge */}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 7,
                        paddingVertical: 2.5,
                        borderRadius: 6,
                        backgroundColor: appliedItem.scope === 'admin' ? tokens.brand.soft : tokens.status.warnSoft,
                        borderWidth: 1,
                        borderColor: appliedItem.scope === 'admin' ? tokens.brand.softLine : tokens.status.warn,
                      }}
                    >
                      <Icon
                        name={appliedItem.scope === 'admin' ? "shield-checkmark" : "storefront"}
                        size={11.5}
                        color={appliedItem.scope === 'admin' ? tokens.brand.dark : tokens.status.warn}
                      />
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontFamily: Typography.fontFamily.bold,
                          color: appliedItem.scope === 'admin' ? tokens.brand.dark : tokens.status.warn,
                        }}
                      >
                        {offerStoreName}
                      </Text>
                    </View>

                    {/* Auto-applied Pill */}
                    <View
                      style={{
                        paddingHorizontal: 5,
                        paddingVertical: 2,
                        borderRadius: 5,
                        backgroundColor: tokens.status.okSoft,
                        borderWidth: 1,
                        borderColor: tokens.status.ok,
                      }}
                    >
                      <Text style={{ fontSize: 9.5, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                        ⚡ AUTO-APPLIED
                      </Text>
                    </View>

                    {discountTag && (
                      <View
                        style={{
                          paddingHorizontal: 6,
                          paddingVertical: 2,
                          borderRadius: 5,
                          backgroundColor: tokens.status.okSoft,
                          borderWidth: 1,
                          borderColor: tokens.status.ok,
                        }}
                      >
                        <Text style={{ fontSize: 10, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                          {discountTag}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                    <Text style={{ fontSize: 11, fontFamily: Typography.fontFamily.bold, color: tokens.brand.dark }}>
                      Details ›
                    </Text>
                  </View>
                </View>

                {/* Offer Title & Discount Amount */}
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 2 }}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: tokens.text.primary }}>
                      {appliedItem.title || (isFreeDeliveryOffer ? 'Free Delivery by FlashFits' : 'Store promotion')}
                    </Text>
                    {appliedItem.description ? (
                      <Text style={{ fontSize: 11, color: tokens.text.secondary, marginTop: 2 }} numberOfLines={2}>
                        {appliedItem.description}
                      </Text>
                    ) : null}
                  </View>

                  {thresholdMet && (appliedItem.discountApplied || 0) > 0 ? (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontSize: 13.5, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                        - ₹{appliedItem.discountApplied}
                      </Text>
                      <Text style={{ fontSize: 9.5, color: tokens.status.ok, fontFamily: Typography.fontFamily.medium }}>
                        Applied on bill
                      </Text>
                    </View>
                  ) : thresholdMet && isFreeDeliveryOffer ? (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                        FREE
                      </Text>
                      <Text style={{ fontSize: 9.5, color: tokens.status.ok, fontFamily: Typography.fontFamily.medium }}>
                        {originalDeliveryCharge > 0 ? `Saved ₹${originalDeliveryCharge}` : 'Active on order'}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* Spend Threshold status */}
                {minSpend > 0 && (
                  <View
                    style={{
                      marginTop: 6,
                      paddingTop: 6,
                      borderTopWidth: 1,
                      borderTopColor: tokens.border,
                    }}
                  >
                    {thresholdMet ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Icon name="checkmark-circle" size={13} color={tokens.status.ok} />
                        <Text style={{ fontSize: 10.5, fontFamily: Typography.fontFamily.medium, color: tokens.status.ok }}>
                          Min. spend of ₹{minSpend} met on kept items (Kept: ₹{keptSubtotal})
                        </Text>
                      </View>
                    ) : (
                      <View>
                        <Text style={{ fontSize: 10.5, fontFamily: Typography.fontFamily.bold, color: tokens.status.warn }}>
                          ⚠️ Keep items worth ₹{minSpend - keptSubtotal} more from {offerStoreName} to unlock
                        </Text>
                        <Text style={{ fontSize: 10, color: tokens.status.warn, marginTop: 1 }}>
                          Requires kept items worth at least ₹{minSpend} (Current kept: ₹{keptSubtotal})
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                {/* Card footer with View Details hint */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: 6,
                    paddingTop: 5,
                    borderTopWidth: 1,
                    borderTopColor: tokens.surfaceAlt,
                  }}
                >
                  <Text style={{ fontSize: 10, color: tokens.text.muted }}>
                    Tap card to see full offer terms & conditions
                  </Text>
                  <Icon name="chevron-forward" size={12} color={tokens.text.muted} />
                </View>
              </TouchableOpacity>
            );
          })}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Icon name="chevron-back" size={24} color={tokens.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">Order #{orderId?.slice(-5).toUpperCase()}</Text>
        <TouchableOpacity
          onPress={handleHelp}
          style={styles.helpBtn}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="Help and support"
        >
          <Text style={{ fontSize: 13.5, fontWeight: '700', color: tokens.brand.deep }}>Help</Text>
        </TouchableOpacity>
      </View>

      {/* Fixed OTP Bar — shown at top during Handover (at_delivery) and Trial Completion (selection_made) */}
      {showFixedOtpBar && (
        <View
          style={styles.fixedOtpBar}
          accessible={true}
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${isTryPhase ? 'Trial Completion OTP' : 'Handover OTP'}: ${(otp || order?.otp || '').toString().split('').join(' ')}`}
        >
          <View style={styles.fixedOtpLeft}>
            <Icon name="key-outline" size={18} color={tokens.brand.dark} />
            <Text style={styles.fixedOtpLabel}>
              {isTryPhase ? 'Trial Completion OTP' : 'Handover OTP'}
            </Text>
          </View>
          <View style={styles.fixedOtpPill}>
            <Text style={styles.fixedOtpValue}>{otp || order?.otp}</Text>
          </View>
        </View>
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        scrollEnabled={!mapInteracting}
        nestedScrollEnabled={true}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.cta.primary} />}
      >
        {/* ─── Out of Stock / Partial Fulfillment Alert Banner ─── */}
        {!isCancelled && !isCompleted && showOOSBanner && (
          <View style={styles.oosBannerContainer}>
            <View style={styles.oosBannerHeader}>
              <View style={styles.oosIconWrap}>
                <Icon name="alert-circle" size={22} color={tokens.status.err} />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.oosTitle}>Item Unavailable at Store</Text>
                <Text style={styles.oosSubtitle}>
                  {oosAlertDetails?.itemName 
                    ? `"${oosAlertDetails.itemName}" was out of stock.`
                    : 'An item in your order was out of stock.'}
                  {' '}Your order is continuing with the remaining item{availableItemsCount !== 1 ? 's' : ''}.
                </Text>
              </View>
            </View>

            {/* Quick Summary Chips */}
            <View style={styles.oosSummaryRow}>
              <View style={styles.oosSummaryChip}>
                <Icon name="shirt-outline" size={13} color={tokens.text.secondary} />
                <Text style={styles.oosSummaryChipText}>
                  {availableItemsCount} item{availableItemsCount !== 1 ? 's' : ''} in package
                </Text>
              </View>
              {order?.totalAmount !== undefined && (
                <View style={styles.oosSummaryChip}>
                  <Text style={styles.oosSummaryChipText}>
                    Updated Est: ₹{order.totalAmount}
                  </Text>
                </View>
              )}
            </View>

            {/* Decision Actions (allowed pre-pickup) */}
            {canCancelOOS ? (
              <View style={styles.oosActionsRow}>
                <TouchableOpacity
                  style={styles.oosDismissBtn}
                  onPress={() => setDismissedOOS(true)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Keep available items and proceed"
                >
                  <Text style={styles.oosDismissBtnText}>Keep & Proceed</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.oosCancelBtn}
                  onPress={handleCancelOrderDueToOOS}
                  disabled={cancellingOOS}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel order due to out of stock items"
                  accessibilityState={{ disabled: cancellingOOS, busy: cancellingOOS }}
                >
                  {cancellingOOS ? (
                    <ActivityIndicator size="small" color={tokens.status.err} />
                  ) : (
                    <>
                      <Icon name="close-circle-outline" size={15} color={tokens.status.err} style={{ marginRight: 4 }} />
                      <Text style={styles.oosCancelBtnText}>Cancel Order</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ marginTop: 8 }}>
                <Text style={{ fontSize: 11, color: tokens.text.secondary }}>
                  Package is with rider • You can return any unwanted items during your 10-min free trial.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ─── Status Banner (shown during tracking & try phase) ─── */}
        {!isCompleted && !isCancelled && (
          <View style={[styles.statusBanner, { backgroundColor: tokens.brand.soft, borderWidth: 1, borderColor: tokens.brand.softLine }]}>
            <View style={[styles.statusDot, { backgroundColor: tokens.brand.dark }]} />
            <View style={{ flex: 1 }}>
              {isTracking && (
                <>
                  <Text style={[styles.statusLabel, { color: tokens.brand.dark }]}>
                    {order?.deliveryRiderStatus === 'at_delivery'
                      ? 'ARRIVED'
                      : status === 'placed'
                        ? 'ORDER PLACED'
                        : status === 'accepted'
                          ? 'ORDER CONFIRMED'
                          : status.replace(/_/g, ' ').toUpperCase()}
                  </Text>
                  {order?.deliveryRiderStatus === 'at_delivery' ? (
                    <Text style={styles.eta}>
                      Rider has reached your location!
                    </Text>
                  ) : (
                    order?.estimatedTime && (
                      <Text style={styles.eta}>
                        {order.estimatedTime === 'Calculating...' ? 'Estimating arrival...' : `Arriving in ${order.estimatedTime} mins`}
                      </Text>
                    )
                  )}
                </>
              )}
              {isTryPhase && (
                <Text style={[styles.statusLabel, { color: tokens.brand.dark }]}>TRY YOUR FITS ⚡</Text>
              )}
            </View>
            <View style={[styles.tbBadge, { backgroundColor: tokens.status.okSoft }]}>
              <Text style={{ color: tokens.status.ok, fontSize: 10, fontWeight: '700' }}>TRY & BUY</Text>
            </View>
          </View>
        )}

        {/* ─── Live Delivery Map (OpenStreetMap) ─── */}
        {isTracking && isItemPickedUp && (
          <LiveOrderMap
            orderId={orderId}
            orderStatus={status}
            deliveryRiderStatus={order?.deliveryRiderStatus}
            pickupCoordinates={order?.pickupLocation?.coordinates}
            deliveryCoordinates={order?.deliveryLocation?.coordinates}
            initialRiderCoordinates={order?.deliveryRiderDetails?.location?.coordinates}
            merchantName={order?.merchantDetails?.name || 'Store'}
            riderName={rider?.name || 'Rider'}
            estimatedMinutes={order?.estimatedTime}
            onInteractionStart={() => setMapInteracting(true)}
            onInteractionEnd={() => setMapInteracting(false)}
          />
        )}

        {/* ─── Delivery Steps ─── */}
        {(isTracking || isTryPhase) && (
          <View style={styles.stepsCard}>
            <Text style={styles.cardTitle}>Delivery Progress</Text>
            <View style={styles.stepsRow}>
              {steps.map((step, i) => (
                <React.Fragment key={step.id}>
                  <View style={styles.stepContainer}>
                    <View style={[styles.stepCircle, step.completed ? styles.stepDone : styles.stepPending]}>
                      {step.completed ? (
                        <Icon name="checkmark" size={14} color={tokens.cta.onPrimary} />
                      ) : (
                        <Icon name="time-outline" size={14} color={tokens.text.muted} />
                      )}
                    </View>
                    <Text style={[styles.stepLabel, step.completed && { color: tokens.text.primary, fontWeight: '700' }]}>
                      {step.label}
                    </Text>
                  </View>
                  {i < steps.length - 1 && (
                    <View style={[styles.stepLine, step.completed && styles.lineActive]} />
                  )}
                </React.Fragment>
              ))}
            </View>
          </View>
        )}

        {/* ─── Rider Info ─── */}
        {rider && (isTracking || isTryPhase) && (
          <View style={[styles.riderCard, { flexDirection: 'column', gap: 12 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={[styles.riderAvatar, { backgroundColor: tokens.brand.soft }]}>
                <Text style={[styles.avatarText, { color: tokens.brand.dark }]}>{rider.name?.charAt(0) || 'R'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.riderName}>{rider.name}</Text>
                <Text style={styles.riderRole}>Delivery Partner</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TouchableOpacity
                  style={[styles.callBtn, { backgroundColor: tokens.brand.soft }]}
                  onPress={() => setChatModalVisible(true)}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Message delivery partner ${rider.name}`}
                >
                  <Icon name="chatbubble-ellipses" size={18} color={tokens.brand.dark} />
                </TouchableOpacity>
                {rider.phone && rider.phone !== 'N/A' && (
                  <TouchableOpacity
                    style={[styles.callBtn, { backgroundColor: tokens.cta.primary }]}
                    onPress={() => Linking.openURL(`tel:${rider.phone}`)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Call delivery partner ${rider.name}`}
                  >
                    <Icon name="call" size={18} color={tokens.cta.onPrimary} />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        )}

        <CustomerOrderChatModal
          visible={chatModalVisible}
          orderId={String(order?._id || orderId || '')}
          riderName={rider?.name || 'Delivery Partner'}
          initialInstructions={(order as any)?.riderInstructions || ''}
          onClose={() => setChatModalVisible(false)}
          onInstructionsSaved={(txt) =>
            setOrder((prev: any) => (prev ? { ...prev, riderInstructions: txt } : prev))
          }
        />

        {/* ─── Try Phase Section ─── */}
        {isTryPhase && (
          <>
            {/* STAGE 1: Customer Item Selection (Before customer confirms selection) */}
            {!isRiderVerified && !hasSubmittedSelection && (
              <>
                {/* Active Trial Timer */}
                {trialActive && !order?.trialPhaseEnd && (
                  <TrialTimer start={trialStart} duration={trialDuration} isFreeWaiting={isFreeWaiting} />
                )}

                {/* Item Selection Card */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle} accessibilityRole="header">Select Items to Keep or Return</Text>
                  <Text style={styles.cardSubtitle}>Try your clothes and decide what to keep</Text>

                  {items.map((item, idx) => {
                    const isOos = item.status === 'out_of_stock';
                    if (isOos) {
                      return (
                        <View key={item._id || idx} style={[styles.itemCard, { opacity: 0.65, backgroundColor: tokens.surfaceAlt }]}>
                          <View style={styles.itemRow}>
                            {item.image ? (
                              <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.itemImage} contentFit="cover" accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
                            ) : (
                              <View style={[styles.itemImage, { backgroundColor: tokens.surfaceAlt, justifyContent: 'center', alignItems: 'center' }]}>
                                <Icon name="shirt-outline" size={24} color={tokens.text.muted} />
                              </View>
                            )}
                            <View style={{ flex: 1, marginLeft: 12 }}>
                              <Text style={[styles.itemName, { textDecorationLine: 'line-through', color: tokens.text.muted }]} numberOfLines={2}>
                                {item.name}
                              </Text>
                              <Text style={styles.itemMeta}>Size: {item.size} • Excluded from package</Text>
                              <View style={{ backgroundColor: tokens.status.errSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start', marginTop: 4 }}>
                                <Text style={{ fontSize: 10, fontWeight: '700', color: tokens.status.err }}>
                                  OUT OF STOCK ({item.outOfStockReason || 'Store unavailable'})
                                </Text>
                              </View>
                            </View>
                          </View>
                        </View>
                      );
                    }

                    return (
                      <View key={item._id} style={styles.itemCard}>
                        <View style={styles.itemRow}>
                          {item.image ? (
                            <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.itemImage} contentFit="cover" accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
                          ) : (
                            <View style={[styles.itemImage, { backgroundColor: tokens.surfaceAlt, justifyContent: 'center', alignItems: 'center' }]}>
                              <Icon name="shirt-outline" size={24} color={tokens.text.muted} />
                            </View>
                          )}
                          <View style={{ flex: 1, marginLeft: 12 }}>
                            <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
                            <Text style={styles.itemMeta}>Size: {item.size} • ₹{item.price} × {item.quantity}</Text>
                          </View>
                        </View>

                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={[styles.actionBtn, isItemKept(item) && { backgroundColor: tokens.status.okSoft, borderColor: tokens.status.ok }]}
                            onPress={() => handleItemUpdate(item._id, 'keep', null)}
                            accessibilityRole="button"
                            accessibilityLabel={`Keep ${item.name}`}
                            accessibilityState={{ selected: isItemKept(item) }}
                          >
                            <Icon name={isItemKept(item) ? 'checkmark-circle' : 'checkmark-circle-outline'} size={18} color={isItemKept(item) ? tokens.status.ok : tokens.text.muted} />
                            <Text style={[styles.actionText, isItemKept(item) && { color: tokens.status.ok, fontWeight: '800' }]}>
                              Keep
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.actionBtn, isItemReturned(item) && { backgroundColor: tokens.status.errSoft, borderColor: tokens.status.err }]}
                            onPress={() => handleItemUpdate(item._id, 'returned', item.returnReason || '')}
                            accessibilityRole="button"
                            accessibilityLabel={`Return ${item.name}`}
                            accessibilityState={{ selected: isItemReturned(item) }}
                          >
                            <Icon name={isItemReturned(item) ? 'arrow-undo-circle' : 'arrow-undo-circle-outline'} size={18} color={isItemReturned(item) ? tokens.status.err : tokens.text.muted} />
                            <Text style={[styles.actionText, isItemReturned(item) && { color: tokens.status.err, fontWeight: '800' }]}>
                              Return
                            </Text>
                          </TouchableOpacity>
                        </View>

                        {isItemReturned(item) && (
                          <TextInput
                            style={[styles.reasonInput, { backgroundColor: tokens.surfaceAlt, borderColor: tokens.border }]}
                            placeholder="Feel free to add feedback (Optional)"
                            placeholderTextColor={tokens.text.muted}
                            accessibilityLabel={`Return feedback for ${item.name}`}
                            value={item.returnReason || ''}
                            onChangeText={text => handleItemUpdate(item._id, 'returned', text)}
                            multiline
                          />
                        )}
                      </View>
                    );
                  })}

                  {/* Coupons & Offers Section (Live selection for Try & Buy) */}
                  {renderCouponsAndOffersCard()}

                  {/* Estimated Bill (Live Selection) */}
                  <EstimatedBillSection
                    summary={billingSummary}
                    isFreeDelivery={isFreeDelivery}
                    isFreeReturn={isFreeReturn}
                    originalDeliveryCharge={originalDeliveryCharge}
                    effectiveDeliveryCharge={effectiveDeliveryCharge}
                    overtimeFee={estimatedOvertimePenalty}
                    discountAmount={discountToApply}
                    themeColor={tokens.brand.dark}
                    title="Estimated Bill"
                    showNotice={true}
                    appliedCouponCode={appliedCoupon?.code || null}
                  />
                </View>
              </>
            )}

            {/* STAGE 2: Waiting for Delivery Partner Verification (OTP & Photo) */}
            {!isRiderVerified && hasSubmittedSelection && (
              <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.border, borderWidth: 1, padding: 20 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: tokens.status.okSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="shield-checkmark" size={24} color={tokens.status.ok} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: tokens.text.primary }}>Selection Recorded</Text>
                    <Text style={{ fontSize: 12, color: tokens.text.secondary }}>
                      {keptItems.length} kept • {returnedItems.length} returned{outOfStockItems.length > 0 ? ` • ${outOfStockItems.length} out of stock` : ''}
                    </Text>
                  </View>
                </View>

                {/* Big OTP Card */}
                <View
                  accessible={true}
                  accessibilityLiveRegion="polite"
                  accessibilityLabel={`Trial Completion OTP: ${otp || order?.otp ? String(otp || order?.otp).split('').join(' ') : 'pending'}. Share this OTP with your delivery partner to conclude the trial period.`}
                  style={{
                    backgroundColor: tokens.surfaceAlt,
                    borderRadius: 14,
                    padding: 16,
                    marginVertical: 10,
                    borderWidth: 1.5,
                    borderColor: tokens.border,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: tokens.text.secondary, textTransform: 'uppercase', letterSpacing: 1 }}>
                    Share Completion OTP with Delivery Partner
                  </Text>
                  <Text style={{ fontSize: 36, fontWeight: '900', color: tokens.brand.dark, letterSpacing: 8, marginVertical: 6 }}>
                    {otp || order?.otp || '••••'}
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.text.secondary, textAlign: 'center' }}>
                    Your delivery partner will enter this OTP on their app to conclude the trial period.
                  </Text>
                </View>

                {/* Estimated Bill in Stage 2 */}
                <EstimatedBillSection
                  summary={billingSummary}
                  isFreeDelivery={isFreeDelivery}
                  isFreeReturn={isFreeReturn}
                  originalDeliveryCharge={originalDeliveryCharge}
                  effectiveDeliveryCharge={effectiveDeliveryCharge}
                  overtimeFee={estimatedOvertimePenalty}
                  discountAmount={discountToApply}
                  themeColor={tokens.brand.dark}
                  title="Estimated Bill"
                  showNotice={true}
                  appliedCouponCode={appliedCoupon?.code || null}
                />

                {/* Live Step Progress Checklist */}
                <View style={{ gap: 10, marginTop: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: tokens.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon name="checkmark-circle" size={20} color={tokens.status.ok} />
                    <Text style={{ fontSize: 13, fontWeight: '700', color: tokens.status.ok }}>1. Your Selection Confirmed</Text>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {order?.trialPhaseEnd ? (
                      <Icon name="checkmark-circle" size={20} color={tokens.status.ok} />
                    ) : (
                      <ActivityIndicator size="small" color={tokens.status.warn} />
                    )}
                    <Text style={{ fontSize: 13, fontWeight: '600', color: order?.trialPhaseEnd ? tokens.status.ok : tokens.status.warn }}>
                      {order?.trialPhaseEnd ? "2. Rider OTP Verified (Trial Ended)" : "2. Awaiting Rider OTP Entry..."}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon name="card-outline" size={20} color={tokens.brand.dark} />
                    <Text style={{ fontSize: 13, fontWeight: '600', color: tokens.brand.dark }}>
                      3. Bill & payment screen unlocks upon OTP verification
                    </Text>
                  </View>
                </View>

                <View style={{ backgroundColor: tokens.brand.soft, borderRadius: 10, padding: 12, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: tokens.brand.softLine }}>
                  <Icon name="information-circle" size={18} color={tokens.brand.dark} />
                  <Text style={{ flex: 1, fontSize: 12, color: tokens.brand.deep, lineHeight: 16 }}>
                    Your bill summary, coupon options, and final payment screen will unlock as soon as your delivery partner enters this OTP.
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={onRefresh}
                  disabled={refreshing}
                  accessibilityRole="button"
                  accessibilityLabel="Already shared OTP? Tap to sync status"
                  accessibilityState={{ disabled: refreshing, busy: refreshing }}
                  style={{
                    marginTop: 12,
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    borderRadius: 10,
                    backgroundColor: tokens.surfaceAlt,
                    borderWidth: 1,
                    borderColor: tokens.borderStrong,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  {refreshing ? (
                    <ActivityIndicator size="small" color={tokens.brand.dark} />
                  ) : (
                    <Icon name="refresh" size={16} color={tokens.brand.dark} />
                  )}
                  <Text style={{ fontSize: 12, fontWeight: '700', color: tokens.text.primary }}>
                    Already shared OTP? Tap to sync status
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* STAGE 3: Bill Summary & Final Payment (UNLOCKED ONLY AFTER RIDER VERIFICATION) */}
            {isRiderVerified && (
              <View style={styles.card}>
                {/* Header Badge */}
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  backgroundColor: tokens.status.okSoft,
                  padding: 14,
                  borderRadius: 14,
                  borderWidth: 1.5,
                  borderColor: tokens.status.ok,
                  marginBottom: 16,
                }}>
                  <Icon name="checkmark-circle" size={26} color={tokens.status.ok} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: tokens.status.ok }}>
                      Trial Verified! Bill Summary
                    </Text>
                    <Text style={{ fontSize: 12, color: tokens.status.ok, marginTop: 2 }}>
                      {order?.trialPhaseDuration !== undefined && order?.trialPhaseDuration !== null
                        ? `Trial duration: ${order.trialPhaseDuration} mins.`
                        : 'Trial verified by delivery partner.'}{' '}
                      Please review your bill, apply coupons if any, and complete payment.
                    </Text>
                    {order?.photoVerified && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                        <Icon name="shield-checkmark" size={14} color={tokens.status.ok} />
                        <Text style={{ fontSize: 11, color: tokens.status.ok, fontWeight: '600' }}>
                          Return photo evidence recorded
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Items Summary */}
                <View style={{ marginBottom: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: tokens.text.primary }}>
                      Items Breakdown ({items.filter(isItemKept).length} kept, {items.filter(isItemReturned).length} returned)
                    </Text>
                    {Boolean(order?.trialPhaseEnd && hasSubmittedSelection && allSelected) && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: tokens.surfaceAlt, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                        <Icon name="lock-closed" size={11} color={tokens.text.secondary} />
                        <Text style={{ fontSize: 10, fontWeight: '700', color: tokens.text.secondary }}>LOCKED</Text>
                      </View>
                    )}
                  </View>
                  {items.filter(item => item.status !== 'out_of_stock').map((item) => {
                    const kept = isItemKept(item);
                    const returned = isItemReturned(item);
                    const selectionLocked = Boolean(order?.trialPhaseEnd && hasSubmittedSelection && allSelected);
                    const statusLabel = kept ? 'KEPT' : returned ? 'RETURNED' : 'PENDING';
                    const statusColor = kept ? tokens.status.ok : returned ? tokens.status.err : tokens.status.warn;
                    return (
                      <View key={item._id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tokens.border }}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                          <Text style={{ fontSize: 13, fontWeight: '600', color: tokens.text.matte }}>{item.name}</Text>
                          <Text style={{ fontSize: 11, color: tokens.text.secondary, marginTop: 2 }}>
                            Size: {item.size} • Status: <Text style={{ fontWeight: '700', color: statusColor }}>{statusLabel}</Text>
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', gap: 4 }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: tokens.text.primary }}>
                            {kept ? `₹${item.price * (item.quantity || 1)}` : '₹0'}
                          </Text>
                          {!selectionLocked ? (
                            <View style={{ flexDirection: 'row', gap: 6 }}>
                              <TouchableOpacity
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 3,
                                  borderRadius: 6,
                                  backgroundColor: kept ? tokens.status.ok : tokens.status.okSoft,
                                  borderWidth: 1,
                                  borderColor: tokens.status.ok,
                                }}
                                onPress={() => handleItemUpdate(item._id, 'keep', null)}
                                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                                accessibilityRole="button"
                                accessibilityLabel={`Keep ${item.name}`}
                                accessibilityState={{ selected: kept }}
                              >
                                <Text style={{ fontSize: 10, fontWeight: '700', color: kept ? tokens.cta.onPrimary : tokens.status.ok }}>
                                  Keep
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 3,
                                  borderRadius: 6,
                                  backgroundColor: returned ? tokens.status.err : tokens.status.errSoft,
                                  borderWidth: 1,
                                  borderColor: tokens.status.err,
                                }}
                                onPress={() => handleItemUpdate(item._id, 'returned', item.returnReason || '')}
                                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                                accessibilityRole="button"
                                accessibilityLabel={`Return ${item.name}`}
                                accessibilityState={{ selected: returned }}
                              >
                                <Text style={{ fontSize: 10, fontWeight: '700', color: returned ? tokens.cta.onPrimary : tokens.status.err }}>
                                  Return
                                </Text>
                              </TouchableOpacity>
                            </View>
                          ) : (
                            <View
                              style={{
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                                borderRadius: 6,
                                backgroundColor: kept ? tokens.status.okSoft : returned ? tokens.status.errSoft : tokens.status.warnSoft,
                              }}
                            >
                              <Text style={{ fontSize: 10, fontWeight: '700', color: kept ? tokens.status.ok : returned ? tokens.status.err : tokens.status.warn }}>
                                {statusLabel}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    );
                  })}
                  {items.filter(item => item.status === 'out_of_stock').map((item) => (
                    <View key={item._id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tokens.border, opacity: 0.6 }}>
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={{ fontSize: 13, fontWeight: '600', color: tokens.text.muted, textDecorationLine: 'line-through' }}>{item.name}</Text>
                        <Text style={{ fontSize: 11, color: tokens.status.err, marginTop: 2, fontWeight: '600' }}>
                          Size: {item.size} • OUT OF STOCK ({item.outOfStockReason || 'Excluded'})
                        </Text>
                      </View>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: tokens.text.muted }}>₹0</Text>
                    </View>
                  ))}
                </View>

                {/* Coupons & Offers Section (Post-Try Phase) */}
                {renderCouponsAndOffersCard()}

                {/* Detailed Billing Summary */}
                <View style={styles.billingCard}>
                  <Text style={styles.billingTitle}>Billing Summary</Text>

                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>
                      Items Kept ({billingSummary.itemsAccepted})
                    </Text>
                    <Text style={styles.billValue}>₹{billingSummary.baseAmount}</Text>
                  </View>

                  {/* Active Applied Coupon in Billing Summary */}
                  {appliedCoupon && (couponDiscount > 0 || appliedCoupon.freeDelivery) && (
                    <View style={[styles.billRow, { backgroundColor: tokens.status.okSoft, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, marginVertical: 4, borderWidth: 1, borderColor: tokens.status.ok }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                        <Icon name="pricetag" size={15} color={tokens.status.ok} />
                        <View>
                          <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                            Coupon ({appliedCoupon.code})
                          </Text>
                          {appliedCoupon.freeDelivery && (
                            <Text style={{ fontSize: 11, color: tokens.status.ok, fontFamily: Typography.fontFamily.medium }}>
                              Free Delivery Applied
                            </Text>
                          )}
                        </View>
                      </View>
                      <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                        {couponDiscount > 0 ? `- ₹${couponDiscount}` : 'FREE DEL'}
                      </Text>
                    </View>
                  )}

                  {/* Store Offers Discount (auto-applied promotions) */}
                  {storeOffersDiscount > 0 && (
                    <View style={styles.billRow}>
                      <Text style={[styles.billLabel, { color: tokens.status.ok, fontFamily: Typography.fontFamily.bold }]}>
                        Store Offers Discount ({storeName})
                      </Text>
                      <Text style={[styles.billValue, { color: tokens.status.ok, fontFamily: Typography.fontFamily.bold }]}>
                        - ₹{storeOffersDiscount}
                      </Text>
                    </View>
                  )}

                  {billingSummary.returnChargeDeduction > 0 && (
                    <View style={styles.billRow}>
                      <Text style={[styles.billLabel, { color: tokens.status.ok }]}>Return Charge Saved</Text>
                      <Text style={[styles.billValue, { color: tokens.status.ok }]}>- ₹{billingSummary.returnChargeDeduction}</Text>
                    </View>
                  )}

                  {billingSummary.itemsReturned > 0 && (
                    <View style={styles.billRow}>
                      <Text style={styles.billLabelSmall}>
                        Return Charge ({billingSummary.itemsReturned} items)
                      </Text>
                      {isFreeReturn || billingSummary.effectiveReturnCharge === 0 ? (
                        <View style={{ backgroundColor: tokens.status.okSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                          <Text style={{ color: tokens.status.ok, fontSize: 12, fontWeight: '800' }}>FREE</Text>
                        </View>
                      ) : (
                        <Text style={styles.billValueSmall}>₹{billingSummary.effectiveReturnCharge}</Text>
                      )}
                    </View>
                  )}

                  {/* RIDER WAITING CHARGE */}
                  {!isFreeWaiting && (order?.finalBilling?.overtimePenalty || order?.overtimePenalty || billingSummary.overtimePenalty) > 0 ? (
                    <View style={styles.billRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, marginRight: 8 }}>
                        <Icon name="time-outline" size={15} color={tokens.text.secondary} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.billLabel} numberOfLines={1}>
                            Rider Waiting Charge
                          </Text>
                          <Text style={styles.billLabelSmall} numberOfLines={1}>
                            {order?.trialPhaseDuration !== undefined && order?.trialPhaseDuration !== null
                              ? `Trial time: ${order.trialPhaseDuration}m (10m free)`
                              : 'Extra trial time beyond 10 mins'}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.billValue, { color: tokens.text.primary, fontWeight: '700' }]}>
                        ₹{order?.finalBilling?.overtimePenalty || order?.overtimePenalty || billingSummary.overtimePenalty}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.billRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, marginRight: 8 }}>
                        <Icon name="time-outline" size={15} color={tokens.text.secondary} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.billLabel}>Rider Waiting Charge</Text>
                          <Text style={styles.billLabelSmall}>
                            {isFreeWaiting ? 'Free trial waiting included with coupon' : '10 mins trial time included'}
                          </Text>
                        </View>
                      </View>
                      <View style={{ backgroundColor: tokens.status.okSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                        <Text style={{ color: tokens.status.ok, fontSize: 12, fontWeight: '800' }}>FREE</Text>
                      </View>
                    </View>
                  )}

                  {/* Delivery Charge */}
                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>Delivery Charge</Text>
                    {isFreeDelivery ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {originalDeliveryCharge > 0 && (
                          <Text style={{ fontSize: 13, color: tokens.text.muted, textDecorationLine: 'line-through' }}>
                            ₹{originalDeliveryCharge}
                          </Text>
                        )}
                        <View style={{ backgroundColor: tokens.status.okSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                          <Text style={{ color: tokens.status.ok, fontSize: 12, fontWeight: '800' }}>FREE</Text>
                        </View>
                      </View>
                    ) : (
                      <Text style={styles.billValue}>₹{originalDeliveryCharge}</Text>
                    )}
                  </View>

                  {(billingSummary.deliveryTip ?? 0) > 0 && (
                    <View style={styles.billRow}>
                      <Text style={styles.billLabel}>Delivery Tip</Text>
                      <Text style={styles.billValue}>₹{billingSummary.deliveryTip}</Text>
                    </View>
                  )}

                  <View style={styles.billDivider} />

                  <View style={styles.billRow}>
                    <Text style={styles.billTotal}>Total Payable</Text>
                    <Text style={[styles.billTotal, { color: tokens.brand.dark }]}>₹{billingSummary.totalPayable}</Text>
                  </View>
                </View>

                {/* 2-WAY HANDSHAKE: Waiting for Rider Payment Confirmation */}
                {isWaitingForRiderCash ? (
                  <View style={{
                    backgroundColor: tokens.status.okSoft,
                    borderRadius: 16,
                    borderWidth: 1.5,
                    borderColor: tokens.status.ok,
                    padding: 16,
                    marginTop: 14,
                  }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                      <View style={{
                        width: 48,
                        height: 48,
                        borderRadius: 24,
                        backgroundColor: tokens.surface,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                        <Icon name="cash" size={26} color={tokens.status.ok} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 17, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                          Pay ₹{billingSummary.totalPayable} to Delivery Partner
                        </Text>
                        <Text style={{ fontSize: 12, fontFamily: Typography.fontFamily.medium, color: tokens.status.ok, marginTop: 2 }}>
                          Hand over cash or scan delivery partner&apos;s UPI QR
                        </Text>
                      </View>
                    </View>

                    <View style={{
                      backgroundColor: tokens.surface,
                      borderRadius: 12,
                      padding: 14,
                      borderWidth: 1,
                      borderColor: tokens.status.ok,
                      marginBottom: 14,
                    }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <ActivityIndicator size="small" color={tokens.status.ok} />
                        <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: tokens.status.ok }}>
                          Waiting for Delivery Partner to Confirm...
                        </Text>
                      </View>
                      <Text style={{ fontSize: 12, color: tokens.text.secondary, lineHeight: 18 }}>
                        Please hand over ₹{billingSummary.totalPayable} to {rider?.name || 'your delivery partner'}. Once they confirm payment on their device, your order will complete automatically.
                      </Text>

                      {rider?.phone && (
                        <TouchableOpacity
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            marginTop: 10,
                            paddingVertical: 6,
                            paddingHorizontal: 10,
                            backgroundColor: tokens.surfaceAlt,
                            borderRadius: 8,
                            alignSelf: 'flex-start',
                          }}
                          onPress={() => Linking.openURL(`tel:${rider.phone}`)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel={`Call ${rider.name || 'Rider'} at ${rider.phone}`}
                        >
                          <Icon name="call" size={13} color={tokens.text.matte} />
                          <Text style={{ fontSize: 12, fontFamily: Typography.fontFamily.bold, color: tokens.text.matte }}>
                            Call {rider.name || 'Rider'}: {rider.phone}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {/* Secondary option to switch to Razorpay online payment (only if kept items) */}
                    {!isAllReturned && (
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          paddingVertical: 12,
                          backgroundColor: tokens.surface,
                          borderRadius: 10,
                          borderWidth: 1.5,
                          borderColor: tokens.brand.softLine,
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Switch to Pay Online instead (UPI or Cards)"
                        onPress={() => {
                          userSwitchedToOnlineRef.current = true;
                          setFinalPaymentMethod('online');
                          setOrder(prev => prev ? {
                            ...prev,
                            paymentMethod: 'online',
                            deliveryRiderStatus: prev.deliveryRiderStatus === 'collecting_cash' ? 'try_phase' : prev.deliveryRiderStatus,
                          } : prev);
                        }}
                        activeOpacity={0.8}
                      >
                        <Icon name="card-outline" size={16} color={tokens.brand.dark} />
                        <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: tokens.brand.dark }}>
                          Change to Pay Online via Razorpay
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  <>
                    {/* Payment Option Notice — ONLY when all items are returned (no items kept) and amount > 0 */}
                    {isAllReturned && billingSummary.totalPayable > 0 && (
                      <View style={styles.paymentOptionContainer}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <Icon name="cash" size={20} color={tokens.status.ok} />
                          <Text style={styles.paymentOptionHeader}>
                            Pay Directly to Delivery Partner
                          </Text>
                        </View>
                        <Text style={styles.paymentOptionSubtext}>
                          All items are being returned. Please hand over the remaining charges (₹{billingSummary.totalPayable}) directly to {rider?.name || 'your delivery partner'} in Cash or UPI QR.
                        </Text>
                      </View>
                    )}

                    {!isAllReturned && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 14 }}>
                        <Icon name="shield-checkmark" size={14} color={tokens.status.ok} />
                        <Text style={{ fontSize: 12, color: tokens.text.secondary, fontWeight: '500' }}>
                          Secured by Razorpay • UPI, Cards, NetBanking
                        </Text>
                      </View>
                    )}
                  </>
                )}
              </View>
            )}
          </>
        )}

        {/* ─── Completed State (Revamped Luxury Experience) ─── */}
        {isCompleted && (
          <View style={styles.completedContainer}>
            {/* 1. Celebratory Hero Card */}
            <View style={styles.premiumHeroCard}>
              <View style={styles.heroHaloOuter}>
                <View style={[styles.heroHaloInner, { backgroundColor: isAllReturned ? tokens.surfaceAlt : tokens.status.okSoft }]}>
                  <Icon
                    name={isAllReturned ? 'sparkles' : 'checkmark-done-circle'}
                    size={38}
                    color={isAllReturned ? tokens.text.primary : tokens.status.ok}
                  />
                </View>
              </View>

              <View style={[styles.heroPill, { backgroundColor: isAllReturned ? tokens.surfaceAlt : tokens.status.okSoft }]}>
                <Icon
                  name={isAllReturned ? 'cube-outline' : 'flash'}
                  size={12}
                  color={isAllReturned ? tokens.text.secondary : tokens.status.ok}
                />
                <Text style={[styles.heroPillText, { color: isAllReturned ? tokens.text.secondary : tokens.status.ok }]}>
                  {isAllReturned ? 'RETURN COMPLETED & SETTLED' : 'TRY & BUY COMPLETED'}
                </Text>
              </View>

              <Text style={styles.heroTitle}>
                {isAllReturned
                  ? 'All Done! Return Handed Over'
                  : keptItems.length === items.length
                    ? 'FlashFits in Your Closet! ✨'
                    : 'Your Selection is Finalized! ✨'}
              </Text>

              <Text style={styles.heroSubtitle}>
                {isAllReturned
                  ? 'Your return items have been verified and handed over to your delivery partner. Thank you for trying FlashFits!'
                  : `You kept ${keptItems.length} ${keptItems.length === 1 ? 'item' : 'items'}${returnedItems.length > 0 ? ` and returned ${returnedItems.length}` : ''}. We hope you love your new fits!`}
              </Text>

              <View style={styles.heroOrderMetaRow}>
                <View style={styles.metaChip}>
                  <Icon name="receipt-outline" size={13} color={tokens.text.secondary} />
                  <Text style={styles.metaChipText}>Order #{orderId?.slice(-5).toUpperCase()}</Text>
                </View>
                <View style={styles.metaDot} />
                <View style={styles.metaChip}>
                  <Icon name="time-outline" size={13} color={tokens.text.secondary} />
                  <Text style={styles.metaChipText}>
                    {order?.trialPhaseDuration !== undefined && order?.trialPhaseDuration !== null
                      ? `${order.trialPhaseDuration}m trial`
                      : 'Instant Delivery'}
                  </Text>
                </View>
                <View style={styles.metaDot} />
                <View style={styles.metaChip}>
                  <Icon name="shield-checkmark" size={13} color={tokens.status.ok} />
                  <Text style={[styles.metaChipText, { color: tokens.status.ok, fontWeight: '700' }]}>Verified</Text>
                </View>
              </View>
            </View>

            {/* 2. Visual Outcome Highlights (Kept vs Returned) */}
            <View style={styles.statsStripRow}>
              <View style={[styles.statBox, { backgroundColor: tokens.status.okSoft, borderColor: tokens.status.ok }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <Icon name="shirt" size={16} color={tokens.status.ok} />
                  <Text style={[styles.statBoxLabel, { color: tokens.status.ok }]}>Kept Items</Text>
                </View>
                <Text style={[styles.statBoxValue, { color: tokens.status.ok }]}>{keptItems.length}</Text>
                <Text style={styles.statBoxSub}>₹{keptSubtotal} in wardrobe</Text>
              </View>

              <View style={[styles.statBox, { backgroundColor: tokens.surfaceAlt, borderColor: tokens.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <Icon name="arrow-undo" size={16} color={tokens.text.secondary} />
                  <Text style={[styles.statBoxLabel, { color: tokens.text.secondary }]}>Returned</Text>
                </View>
                <Text style={[styles.statBoxValue, { color: tokens.text.primary }]}>{returnedItems.length}</Text>
                <Text style={styles.statBoxSub}>Handed to rider</Text>
              </View>
            </View>

            {/* 3. SHOWSTOPPER: Rate Your Experience Card */}
            {reviews.length === 0 ? (
              <LinearGradient
                colors={[tokens.surface, tokens.surfaceAlt]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.rateExperienceCard}
              >
                <View style={styles.rateBadgeRow}>
                  <View style={styles.rateBadge}>
                    <Icon name="sparkles" size={13} color={tokens.brand.dark} />
                    <Text style={styles.rateBadgeText}>YOUR FEEDBACK MATTERS</Text>
                  </View>
                </View>

                <Text style={styles.rateCardTitle}>How Did Your Fit Feel?</Text>
                <Text style={styles.rateCardSubtitle}>
                  Rate your delivery speed, rider, and trial experience in seconds.
                </Text>

                {/* Interactive 5-Star Rating Bar */}
                <View style={styles.rateStarsContainer}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity
                      key={star}
                      activeOpacity={0.7}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        setSelectedStarRating(star);
                        router.push({
                          pathname: '/rate-order',
                          params: { orderId: order?._id, initialRating: star.toString() }
                        } as any);
                      }}
                      style={styles.starTouchable}
                      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Rate ${star} ${star === 1 ? 'star' : 'stars'}`}
                      accessibilityState={{ selected: selectedStarRating >= star }}
                    >
                      <Icon
                        name={selectedStarRating >= star ? 'star' : 'star-outline'}
                        size={36}
                        color={selectedStarRating >= star ? tokens.status.warn : tokens.borderStrong}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.rateTapHint}>Tap a star to rate directly</Text>

                {/* Quick Feedback Feature Tags */}
                <View style={styles.ratePillsRow}>
                  <TouchableOpacity
                    style={styles.rateQuickChip}
                    accessibilityRole="button"
                    accessibilityLabel="Rate 5 stars for 30-Min Delivery"
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push({ pathname: '/rate-order', params: { orderId: order?._id, initialRating: '5' } } as any);
                    }}
                  >
                    <Icon name="flash" size={12} color={tokens.brand.dark} />
                    <Text style={styles.rateQuickChipText}>30-Min Delivery</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.rateQuickChip}
                    accessibilityRole="button"
                    accessibilityLabel="Rate 5 stars for Fit and Quality"
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push({ pathname: '/rate-order', params: { orderId: order?._id, initialRating: '5' } } as any);
                    }}
                  >
                    <Icon name="shirt" size={12} color={tokens.brand.dark} />
                    <Text style={styles.rateQuickChipText}>Fit & Quality</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.rateQuickChip}
                    accessibilityRole="button"
                    accessibilityLabel="Rate 5 stars for Rider Service"
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push({ pathname: '/rate-order', params: { orderId: order?._id, initialRating: '5' } } as any);
                    }}
                  >
                    <Icon name="bicycle" size={12} color={tokens.brand.dark} />
                    <Text style={styles.rateQuickChipText}>Rider Service</Text>
                  </TouchableOpacity>
                </View>

                {/* Luxury CTA Button */}
                <TouchableOpacity
                  style={styles.rateCtaBtn}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    router.push({
                      pathname: '/rate-order',
                      params: { orderId: order?._id, initialRating: (selectedStarRating || 5).toString() }
                    } as any);
                  }}
                  activeOpacity={0.88}
                  accessibilityRole="button"
                  accessibilityLabel="Rate Your Experience"
                >
                  <View style={styles.rateCtaIconWrap}>
                    <Icon name="star" size={14} color={tokens.cta.onPrimary} />
                  </View>
                  <Text style={styles.rateCtaBtnText}>Rate Your Experience</Text>
                  <Icon name="arrow-forward" size={16} color={tokens.cta.onPrimary} />
                </TouchableOpacity>
              </LinearGradient>
            ) : (
              /* If already rated: Elegant Verified Rating Showcase */
              <View style={styles.reviewedCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={styles.verifiedCheckBadge}>
                      <Icon name="checkmark-circle" size={20} color={tokens.status.ok} />
                    </View>
                    <View>
                      <Text style={styles.reviewedTitle}>Thank You for Your Review!</Text>
                      <Text style={styles.reviewedSub}>Your feedback helps improve FlashFits</Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/rate-order', params: { orderId: order?._id } } as any)}
                    style={styles.updateRatingBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel="Edit your review"
                  >
                    <Text style={styles.updateRatingText}>Edit</Text>
                  </TouchableOpacity>
                </View>

                {reviews.map((rev, idx) => (
                  <View key={idx} style={styles.reviewItemCard}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.reviewTargetType}>{rev.targetType}</Text>
                      <View style={{ flexDirection: 'row', gap: 2 }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Icon
                            key={star}
                            name={star <= rev.rating ? "star" : "star-outline"}
                            size={14}
                            color={tokens.status.warn}
                          />
                        ))}
                      </View>
                    </View>
                    {rev.title ? <Text style={styles.reviewItemTitle}>{rev.title}</Text> : null}
                    {rev.comment ? <Text style={styles.reviewItemComment}>{rev.comment}</Text> : null}
                  </View>
                ))}
              </View>
            )}

            {/* 4. Items Showcase */}
            <View style={styles.premiumSectionCard}>
              <View style={styles.cardHeaderWithCount}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon name="bag-handle-outline" size={18} color={tokens.text.primary} />
                  <Text style={styles.premiumCardTitle}>Items Breakdown</Text>
                </View>
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{items.length} {items.length === 1 ? 'item' : 'items'}</Text>
                </View>
              </View>

              <View style={{ gap: 10 }}>
                {items.map((item) => {
                  const isOos = item.status === 'out_of_stock';
                  const kept = isItemKept(item);
                  return (
                    <View key={item._id} style={[styles.itemLuxuryRow, isOos && { opacity: 0.7 }]}>
                      {item.image ? (
                        <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.itemLuxuryImage} contentFit="cover" accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
                      ) : (
                        <View style={[styles.itemLuxuryImage, styles.placeholderImage]}>
                          <Icon name="shirt-outline" size={20} color={tokens.text.muted} />
                        </View>
                      )}
                      <View style={{ flex: 1, marginHorizontal: 12 }}>
                        <Text style={[styles.itemLuxuryName, isOos && { textDecorationLine: 'line-through', color: tokens.text.muted }]} numberOfLines={1}>{item.name}</Text>
                        <Text style={styles.itemLuxuryMeta}>
                          Size: {item.size} • Qty: {item.quantity || 1}
                        </Text>
                        {isOos ? (
                          <Text style={[styles.itemLuxuryReason, { color: tokens.status.err }]} numberOfLines={1}>
                            Out of stock: {item.outOfStockReason || 'Excluded by store'}
                          </Text>
                        ) : item.returnReason ? (
                          <Text style={styles.itemLuxuryReason} numberOfLines={1}>
                            Feedback: {item.returnReason}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <Text style={[styles.itemLuxuryPrice, (!kept || isOos) && styles.itemPriceStrike]}>
                          ₹{item.price * (item.quantity || 1)}
                        </Text>
                        <View style={[
                          styles.luxuryStatusPill,
                          isOos
                            ? { backgroundColor: tokens.status.errSoft, borderColor: tokens.status.err }
                            : kept
                            ? styles.keptPill
                            : styles.returnedPill
                        ]}>
                          <Icon
                            name={isOos ? 'alert-circle' : kept ? 'checkmark' : 'arrow-undo'}
                            size={11}
                            color={isOos ? tokens.status.err : kept ? tokens.status.ok : tokens.text.secondary}
                          />
                          <Text style={[
                            styles.luxuryStatusText,
                            isOos ? { color: tokens.status.err } : kept ? styles.keptText : styles.returnedText
                          ]}>
                            {isOos ? 'OUT OF STOCK' : kept ? 'KEPT' : 'RETURNED'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* 5. Luxury Receipt Card */}
            <View style={styles.receiptCard}>
              <View style={styles.receiptHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon name="receipt-outline" size={18} color={tokens.text.primary} />
                  <Text style={styles.receiptTitle}>Payment Summary</Text>
                </View>
                <View style={[
                  styles.paymentMethodPill,
                  isCodPayment ? styles.codPill : styles.onlinePill
                ]}>
                  <Icon
                    name={isCodPayment ? 'cash-outline' : 'card-outline'}
                    size={12}
                    color={isCodPayment ? tokens.status.ok : tokens.brand.dark}
                  />
                  <Text style={[
                    styles.paymentMethodPillText,
                    { color: isCodPayment ? tokens.status.ok : tokens.brand.dark }
                  ]}>
                    {totalPaid === 0 ? '₹0 DUE' : isCodPayment ? 'PAID TO RIDER' : 'PAID ONLINE'}
                  </Text>
                </View>
              </View>

              <View style={styles.receiptDividerSolid} />

              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Items Total ({keptItems.length} kept)</Text>
                <Text style={styles.receiptValue}>₹{order?.finalBilling?.baseAmount ?? keptSubtotal}</Text>
              </View>

              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Delivery Fee</Text>
                <Text style={[styles.receiptValue, (order?.finalBilling?.deliveryCharge === 0 || isFreeDelivery) && { color: tokens.status.ok, fontWeight: '800' }]}>
                  {(order?.finalBilling?.deliveryCharge === 0 || isFreeDelivery) ? 'FREE' : `₹${originalDeliveryCharge || order?.deliveryCharge || 0}`}
                </Text>
              </View>

              {returnedItems.length > 0 && (
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Return Fee ({returnedItems.length} items)</Text>
                  <Text style={[styles.receiptValue, (order?.finalBilling?.returnCharge === 0 || isFreeReturn) && { color: tokens.status.ok, fontWeight: '800' }]}>
                    {(order?.finalBilling?.returnCharge === 0 || isFreeReturn) ? 'FREE' : `₹${order?.finalBilling?.returnCharge ?? order?.returnCharge ?? 0}`}
                  </Text>
                </View>
              )}

              {!isFreeWaiting && (order?.finalBilling?.overtimePenalty || order?.overtimePenalty || 0) > 0 ? (
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Rider Waiting Charge</Text>
                  <Text style={styles.receiptValue}>
                    ₹{order?.finalBilling?.overtimePenalty || order?.overtimePenalty}
                  </Text>
                </View>
              ) : (
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Rider Waiting Charge</Text>
                  <Text style={[styles.receiptValue, { color: tokens.status.ok, fontWeight: '800' }]}>FREE</Text>
                </View>
              )}

              {(order?.finalBilling?.deliveryTip || order?.deliveryTip || 0) > 0 && (
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Delivery Tip</Text>
                  <Text style={styles.receiptValue}>₹{order?.finalBilling?.deliveryTip || order?.deliveryTip}</Text>
                </View>
              )}

              {(order?.finalBilling?.discount || 0) > 0 && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptLabel, { color: tokens.status.ok, fontWeight: '700' }]}>Discounts & Offers</Text>
                  <Text style={[styles.receiptValue, { color: tokens.status.ok, fontWeight: '800' }]}>
                    - ₹{order?.finalBilling?.discount}
                  </Text>
                </View>
              )}

              <View style={styles.receiptDividerSolid} />

              <View style={styles.receiptTotalRow}>
                <View>
                  <Text style={styles.receiptTotalLabel}>Total Paid</Text>
                  <Text style={styles.receiptTotalHint}>
                    {isCodPayment ? 'Collected by delivery partner' : 'Verified via Razorpay'}
                  </Text>
                </View>
                <Text style={[styles.receiptTotalValue, { color: tokens.brand.dark }]}>
                  ₹{totalPaid}
                </Text>
              </View>
            </View>

            {/* 5b. Refund Processed Card (For completed orders with refund) */}
            {(isRefunded || ((order as any)?.refundAmount || 0) > 0) && (
              <View style={[styles.cancelledSectionCard, { borderColor: tokens.status.ok, backgroundColor: tokens.status.okSoft }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon name="wallet-outline" size={18} color={tokens.status.ok} />
                    <Text style={[styles.premiumCardTitle, { color: tokens.status.ok }]}>Refund Issued</Text>
                  </View>
                  <View style={[styles.paymentMethodPill, { backgroundColor: tokens.surface, borderColor: tokens.status.ok, borderWidth: 1 }]}>
                    <Icon name="checkmark-circle" size={12} color={tokens.status.ok} />
                    <Text style={[styles.paymentMethodPillText, { color: tokens.status.ok }]}>REFUNDED</Text>
                  </View>
                </View>

                <View style={{ backgroundColor: tokens.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: tokens.status.okSoft }}>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: tokens.status.ok, marginBottom: 4 }}>
                    ₹{(order as any)?.refundAmount || refundAmount} Refunded Successfully
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.text.secondary, lineHeight: 18 }}>
                    {(order as any)?.refundDetails?.reason || 'A refund was processed for this order (damaged/returned items or dispute resolution).'}
                  </Text>
                </View>

                <View style={{ marginTop: 12 }}>
                  <View style={styles.receiptRow}>
                    <Text style={styles.receiptLabel}>Refund Mode</Text>
                    <Text style={[styles.receiptValue, { textTransform: 'uppercase' }]}>
                      {(order as any)?.refundDetails?.method || 'Original Payment Method / Wallet'}
                    </Text>
                  </View>
                  {Boolean((order as any)?.refundDetails?.referenceNumber) && (
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Reference / UTR</Text>
                      <Text style={[styles.receiptValue, { fontFamily: 'monospace', fontWeight: '700' }]}>
                        {(order as any)?.refundDetails?.referenceNumber}
                      </Text>
                    </View>
                  )}
                  {Boolean((order as any)?.refundDetails?.refundedAt) && (
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Refund Date</Text>
                      <Text style={styles.receiptValue}>
                        {new Date((order as any)?.refundDetails?.refundedAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* 6. Delivery Partner Appreciation Card */}
            {rider && (
              <View style={styles.riderThankCard}>
                <View style={[styles.riderThankAvatar, { backgroundColor: tokens.brand.soft }]}>
                  <Icon name="bicycle" size={20} color={tokens.brand.dark} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.riderThankName}>{rider.name}</Text>
                  <Text style={styles.riderThankSub}>FlashFits Delivery Partner</Text>
                </View>
                <TouchableOpacity
                  style={styles.riderRateChip}
                  accessibilityRole="button"
                  accessibilityLabel={`Rate delivery partner ${rider.name}`}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    router.push({ pathname: '/rate-order', params: { orderId: order?._id, initialRating: '5' } } as any);
                  }}
                >
                  <Icon name="star" size={13} color={tokens.status.warn} />
                  <Text style={styles.riderRateChipText}>Rate Rider</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* 7. Post-Purchase Actions */}
            <View style={styles.completedActions}>
              <TouchableOpacity
                style={[styles.primaryActionBtn, { backgroundColor: tokens.cta.primary }]}
                onPress={() => router.replace('/(app)/(tabs)' as any)}
                activeOpacity={0.88}
                accessibilityRole="button"
                accessibilityLabel="Continue Shopping"
              >
                <Icon name="bag-handle" size={18} color={tokens.cta.onPrimary} />
                <Text style={styles.primaryActionText}>Continue Shopping</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryActionBtn}
                onPress={() => router.replace('/orders' as any)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="View All Orders"
              >
                <Icon name="list" size={18} color={tokens.text.primary} />
                <Text style={styles.secondaryActionText}>View All Orders</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.helpLinkBtn}
                onPress={handleHelp}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Need help with this order? Contact Support"
              >
                <Icon name="help-circle-outline" size={16} color={tokens.text.secondary} />
                <Text style={styles.helpLinkText}>Need help with this order? Contact Support</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ─── Cancelled State (Live-Worthy Rich Experience) ─── */}
        {isCancelled && (
          <View style={styles.cancelledContainer}>
            {/* 1. Hero Card */}
            <View style={styles.cancelledHeroCard}>
              <View style={styles.cancelledHeroHaloOuter}>
                <View style={styles.cancelledHeroHaloInner}>
                  <Icon name="close" size={32} color={tokens.status.err} />
                </View>
              </View>

              <View style={styles.cancelledHeroPill}>
                <Icon name="alert-circle" size={12} color={tokens.status.err} />
                <Text style={styles.cancelledHeroPillText}>
                  {status === 'rejected' ? 'ORDER DECLINED' : 'ORDER CANCELLED'}
                </Text>
              </View>

              <Text style={styles.cancelledHeroTitle}>{cancelledByTitle}</Text>

              <Text style={styles.cancelledHeroSubtitle}>
                {status === 'rejected'
                  ? 'The store partner is unable to dispatch these items right now. We sincerely apologize for the inconvenience.'
                  : order?.cancelledBy === 'user'
                    ? (isRefunded ? 'You have cancelled this order. Your refund has been credited.' : 'You have cancelled this order. No charges were applied.')
                    : 'This order has been cancelled and closed. No further steps are needed from your side.'}
              </Text>

              <View style={styles.cancelledReasonBox}>
                <View style={styles.cancelledReasonHeader}>
                  <Icon name="information-circle" size={14} color={tokens.status.err} />
                  <Text style={styles.cancelledReasonLabel}>Reason for Cancellation</Text>
                </View>
                <Text style={styles.cancelledReasonText}>{cancellationReason}</Text>
                <Text style={styles.cancelledReasonMeta}>
                  Cancelled on {formatOrderDateTime(order?.updatedAt || order?.cancelledAt || order?.createdAt) || 'Recent'}
                </Text>
              </View>
            </View>

            {/* 2. Refund & Payment Status Card */}
            <View style={styles.cancelledSectionCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon name="wallet-outline" size={18} color={tokens.text.primary} />
                  <Text style={styles.premiumCardTitle}>Payment & Refund</Text>
                </View>
                <View style={[
                  styles.paymentMethodPill,
                  isRefunded
                    ? { backgroundColor: tokens.status.okSoft, borderColor: tokens.status.ok, borderWidth: 1 }
                    : isUpfrontPaid
                      ? { backgroundColor: tokens.status.warnSoft, borderColor: tokens.status.warn, borderWidth: 1 }
                      : { backgroundColor: tokens.brand.soft, borderColor: tokens.brand.softLine, borderWidth: 1 }
                ]}>
                  <Icon
                    name={isRefunded ? 'checkmark-circle' : isUpfrontPaid ? 'time' : 'shield-checkmark'}
                    size={12}
                    color={isRefunded ? tokens.status.ok : isUpfrontPaid ? tokens.status.warn : tokens.brand.dark}
                  />
                  <Text style={[
                    styles.paymentMethodPillText,
                    { color: isRefunded ? tokens.status.ok : isUpfrontPaid ? tokens.status.warn : tokens.brand.dark }
                  ]}>
                    {isRefunded ? 'REFUNDED' : isUpfrontPaid ? 'IN PROGRESS' : '₹0 CHARGED'}
                  </Text>
                </View>
              </View>

              <View style={{ backgroundColor: tokens.surfaceAlt, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: tokens.border }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: tokens.text.primary, marginBottom: 4 }}>
                  {isRefunded
                    ? `₹${refundAmount} Refunded to Wallet`
                    : isUpfrontPaid
                      ? `₹${refundAmount} Refund Processing`
                      : 'No Payment Deducted'}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.text.secondary, lineHeight: 18 }}>
                  {isRefunded
                    ? 'The full amount was credited back to your FlashFits Wallet. You can use it immediately on any upcoming order.'
                    : isUpfrontPaid
                      ? 'The refund has been initiated to your original payment method and will reflect within 2-4 business days.'
                      : 'This was a Try & Buy order with payment due upon keeping items. Since the order was cancelled, zero charges were applied.'}
                </Text>
              </View>

              <View style={{ marginTop: 12 }}>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Payment Mode</Text>
                  <Text style={styles.receiptValue}>
                    {isCodPayment ? 'Cash on Delivery (Pay After Trial)' : order?.paymentMethod?.toUpperCase() || 'ONLINE / TRY & BUY'}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Total Order Value</Text>
                  <Text style={styles.receiptValue}>
                    ₹{order?.totalAmount || items.reduce((sum, i) => sum + (i.price * (i.quantity || 1)), 0)}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Final Amount Charged</Text>
                  <Text style={[styles.receiptValue, { color: isRefunded || !isUpfrontPaid ? tokens.status.ok : tokens.status.err, fontWeight: '800' }]}>
                    {isRefunded ? '₹0 (Refunded)' : isUpfrontPaid ? `₹${refundAmount} (Refunding)` : '₹0'}
                  </Text>
                </View>
                {Boolean((order as any)?.refundDetails?.referenceNumber) && (
                  <View style={styles.receiptRow}>
                    <Text style={styles.receiptLabel}>Refund UTR / Ref</Text>
                    <Text style={[styles.receiptValue, { color: tokens.status.ok, fontWeight: '800', fontFamily: 'monospace' }]}>
                      {(order as any).refundDetails.referenceNumber}
                    </Text>
                  </View>
                )}
                {Boolean((order as any)?.refundDetails?.refundedAt) && (
                  <View style={styles.receiptRow}>
                    <Text style={styles.receiptLabel}>Refund Settled At</Text>
                    <Text style={styles.receiptValue}>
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
              </View>
            </View>

            {/* 3. Milestones Timeline */}
            <View style={styles.cancelledSectionCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                <Icon name="git-commit-outline" size={18} color={tokens.text.primary} />
                <Text style={styles.premiumCardTitle}>Order Timeline</Text>
              </View>

              <View style={styles.timelineContainer}>
                {/* Placed */}
                <View style={styles.timelineRow}>
                  <View style={styles.timelineColLeft}>
                    <View style={[styles.timelineNode, { backgroundColor: tokens.status.ok }]}>
                      <Icon name="checkmark" size={12} color={tokens.cta.onPrimary} />
                    </View>
                    <View style={styles.timelineLine} />
                  </View>
                  <View style={styles.timelineColRight}>
                    <Text style={styles.timelineTitle}>Order Placed</Text>
                    <Text style={styles.timelineSub}>Order received and registered with merchant</Text>
                    <Text style={styles.timelineTime}>
                      {formatOrderDateTime(order?.createdAt) || 'Initial checkout'}
                    </Text>
                  </View>
                </View>

                {/* Cancelled */}
                <View style={styles.timelineRow}>
                  <View style={styles.timelineColLeft}>
                    <View style={[styles.timelineNode, { backgroundColor: tokens.status.err }]}>
                      <Icon name="close" size={12} color={tokens.cta.onPrimary} />
                    </View>
                    <View style={styles.timelineLine} />
                  </View>
                  <View style={styles.timelineColRight}>
                    <Text style={[styles.timelineTitle, { color: tokens.status.err }]}>
                      {status === 'rejected' ? 'Declined by Store' : 'Order Cancelled'}
                    </Text>
                    <Text style={styles.timelineSub}>{cancellationReason}</Text>
                    <Text style={styles.timelineTime}>
                      {formatOrderDateTime(order?.updatedAt || order?.cancelledAt) || 'Processed'}
                    </Text>
                  </View>
                </View>

                {/* Settlement */}
                <View style={styles.timelineRow}>
                  <View style={styles.timelineColLeft}>
                    <View style={[styles.timelineNode, { backgroundColor: isRefunded ? tokens.status.ok : isUpfrontPaid ? tokens.status.warn : tokens.brand.dark }]}>
                      <Icon
                        name={isRefunded ? 'checkmark-done' : isUpfrontPaid ? 'time-outline' : 'shield-checkmark-outline'}
                        size={12}
                        color={tokens.cta.onPrimary}
                      />
                    </View>
                  </View>
                  <View style={styles.timelineColRight}>
                    <Text style={styles.timelineTitle}>
                      {isRefunded ? 'Refund Settled' : isUpfrontPaid ? 'Refund In Progress' : 'No Charge Applied'}
                    </Text>
                    <Text style={styles.timelineSub}>
                      {isRefunded
                        ? `₹${refundAmount} credited to wallet`
                        : isUpfrontPaid
                          ? 'Refund processing to original method'
                          : 'Zero balance due on account'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* 4. Items Breakdown */}
            {items.length > 0 && (
              <View style={styles.cancelledSectionCard}>
                <View style={styles.cardHeaderWithCount}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon name="bag-handle-outline" size={18} color={tokens.text.primary} />
                    <Text style={styles.premiumCardTitle}>Items in this Order</Text>
                  </View>
                  <View style={styles.countBadge}>
                    <Text style={styles.countBadgeText}>
                      {items.length} {items.length === 1 ? 'item' : 'items'}
                    </Text>
                  </View>
                </View>

                <View style={{ gap: 10 }}>
                  {items.map((item, idx) => {
                    const targetProductId = (item as any).productId || (typeof (item as any).product === 'string' ? (item as any).product : (item as any).product?._id) || item._id;
                    return (
                      <TouchableOpacity
                        key={item._id || idx}
                        style={styles.cancelledItemRow}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel={`View ${item.name}, cancelled`}
                        onPress={() => {
                          if (targetProductId) {
                            router.push({
                              pathname: '/(app)/product/[id]' as any,
                              params: {
                                id: targetProductId,
                                variantId: (item as any).variantId || undefined,
                              },
                            });
                          }
                        }}
                      >
                        {item.image ? (
                          <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.itemLuxuryImage} contentFit="cover" accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
                        ) : (
                          <View style={[styles.itemLuxuryImage, styles.placeholderImage]}>
                            <Icon name="shirt-outline" size={20} color={tokens.text.muted} />
                          </View>
                        )}
                        <View style={{ flex: 1, marginHorizontal: 12 }}>
                          <Text style={styles.itemLuxuryName} numberOfLines={1}>{item.name}</Text>
                          <Text style={styles.itemLuxuryMeta}>
                            Size: {item.size || 'Free Size'} • Qty: {item.quantity || 1}
                          </Text>
                          <Text style={[styles.itemLuxuryPrice, { marginTop: 2 }]}>
                            ₹{item.price * (item.quantity || 1)}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', justifyContent: 'center', gap: 6 }}>
                          <View style={styles.cancelledTag}>
                            <Text style={styles.cancelledTagText}>Cancelled</Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                            <Text style={{ fontSize: 11, color: tokens.brand.dark, fontWeight: '700' }}>View</Text>
                            <Icon name="chevron-forward" size={12} color={tokens.brand.dark} />
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 5. Store & Delivery Location */}
            <View style={styles.cancelledSectionCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <Icon name="location-outline" size={18} color={tokens.text.primary} />
                <Text style={styles.premiumCardTitle}>Delivery & Store Info</Text>
              </View>

              {order?.merchantDetails?.name && (
                <View style={styles.cancelledStoreRow}>
                  <View style={styles.cancelledStoreIcon}>
                    <Icon name="storefront-outline" size={16} color={tokens.brand.dark} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cancelledStoreName}>{order.merchantDetails.name}</Text>
                    <Text style={styles.cancelledStoreSub}>FlashFits Partner Retailer</Text>
                  </View>
                  {order?.merchantId && (
                    <TouchableOpacity
                      onPress={() => {
                        const mid = typeof order.merchantId === 'string' ? order.merchantId : order.merchantId?._id;
                        if (mid) router.push(`/(app)/merchant/${mid}` as any);
                      }}
                      style={styles.visitStoreBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Visit ${order.merchantDetails.name}`}
                    >
                      <Text style={[styles.visitStoreText, { color: tokens.brand.dark }]}>Visit Store</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {order?.deliveryLocation && (
                <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: tokens.border }}>
                  <Text style={{ fontSize: 11, color: tokens.text.muted, fontWeight: '700', letterSpacing: 0.5, marginBottom: 4 }}>
                    DESTINATION ADDRESS
                  </Text>
                  {order?.deliveryLocation?.contactName ? (
                    <Text style={{ fontSize: 13, fontWeight: '700', color: tokens.text.primary, marginBottom: 2 }}>
                      {order.deliveryLocation.contactName} • {order.deliveryLocation.contactNumber || ''}
                    </Text>
                  ) : null}
                  <Text style={{ fontSize: 13, color: tokens.text.secondary, lineHeight: 18 }}>
                    {[
                      order.deliveryLocation.addressLine1,
                      order.deliveryLocation.addressLine2,
                      order.deliveryLocation.city,
                      order.deliveryLocation.postalCode,
                    ].filter(Boolean).join(', ')}
                  </Text>
                </View>
              )}
            </View>

            {/* 6. Live Actions */}
            <View style={styles.cancelledActions}>
              <TouchableOpacity
                style={[styles.primaryActionBtn, { backgroundColor: tokens.cta.primary }]}
                onPress={() => router.replace('/(app)/(tabs)' as any)}
                activeOpacity={0.88}
                accessibilityRole="button"
                accessibilityLabel="Explore Other Fits"
              >
                <Icon name="bag-handle" size={18} color={tokens.cta.onPrimary} />
                <Text style={styles.primaryActionText}>Explore Other Fits</Text>
              </TouchableOpacity>

              {order?.merchantId && (
                <TouchableOpacity
                  style={[styles.secondaryActionBtn, { borderColor: tokens.brand.dark }]}
                  onPress={() => {
                    const mid = typeof order.merchantId === 'string' ? order.merchantId : order.merchantId?._id;
                    if (mid) router.push(`/(app)/merchant/${mid}` as any);
                  }}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Browse More from ${order?.merchantDetails?.name || 'Store'}`}
                >
                  <Icon name="storefront-outline" size={18} color={tokens.brand.dark} />
                  <Text style={[styles.secondaryActionText, { color: tokens.brand.dark }]}>
                    Browse More from {order?.merchantDetails?.name || 'Store'}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.secondaryActionBtn}
                onPress={() => router.replace('/orders' as any)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="View All Orders"
              >
                <Icon name="list" size={18} color={tokens.text.primary} />
                <Text style={styles.secondaryActionText}>View All Orders</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.helpLinkBtn}
                onPress={handleHelp}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Need help with this cancellation? Contact Support"
              >
                <Icon name="help-circle-outline" size={16} color={tokens.text.secondary} />
                <Text style={styles.helpLinkText}>Need help with this cancellation? Contact Support</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}


        {/* ─── Package Info (collapsible) ─── */}
        {(isTracking || isTryPhase) && items.length > 0 && (
          <>
            <TouchableOpacity
              style={styles.packageToggle}
              onPress={() => setPackageOpen(!packageOpen)}
              accessibilityRole="button"
              accessibilityLabel={`View Package, ${items.length} items`}
              accessibilityState={{ expanded: packageOpen }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Icon name="cube-outline" size={20} color={tokens.text.secondary} />
                <Text style={styles.packageToggleText}>View Package ({items.length} items)</Text>
              </View>
              <Icon name={packageOpen ? 'chevron-up' : 'chevron-down'} size={18} color={tokens.text.muted} />
            </TouchableOpacity>
            {packageOpen && (
              <View style={styles.packageList}>
                {items.map(item => {
                  const isOos = item.status === 'out_of_stock';
                  return (
                    <View key={item._id} style={[styles.packageItem, isOos && { opacity: 0.65 }]}>
                      {item.image ? (
                        <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.packageImage} contentFit="cover" accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
                      ) : (
                        <View style={[styles.packageImage, { backgroundColor: tokens.surfaceAlt, justifyContent: 'center', alignItems: 'center' }]}>
                          <Icon name="shirt-outline" size={16} color={tokens.text.muted} />
                        </View>
                      )}
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={[styles.packageName, isOos && { textDecorationLine: 'line-through', color: tokens.text.muted }]} numberOfLines={1}>{item.name}</Text>
                        <Text style={styles.packageMeta}>₹{item.price} • Size: {item.size} • Qty: {item.quantity}</Text>
                        {isOos && (
                          <View style={styles.packageOosBadge}>
                            <Text style={styles.packageOosBadgeText}>
                              OUT OF STOCK ({item.outOfStockReason || 'Excluded'})
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}

        {/* ─── Order Info ─── */}
        {!isCancelled && (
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
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Try & Buy Info Banner */}
        {isTracking && (
          <View style={styles.tryBuyBanner}>
            <View style={[styles.tryBuyIcon, { backgroundColor: tokens.surface }]}>
              <Icon name="checkmark-circle" size={20} color={tokens.status.ok} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tryBuyTitle}>Try & Buy Available</Text>
              <Text style={styles.tryBuyDesc}>
                Try your items at home before making the final decision. Return unwanted items with the delivery partner.
              </Text>
            </View>
          </View>
        )}

        <View style={{ height: (showStickyPayBar || showStickyConfirmBar) ? 120 : 40 }} />
      </ScrollView>

      {/* ── Sticky Bottom Confirm Selection Bar (Stage 1: Trial Selection) ── */}
      {showStickyConfirmBar && (
        <View style={[styles.stickyPayBar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
          <TouchableOpacity
            style={[
              styles.stickyPayBtnTouchable,
              (confirmingSelection || !allSelected) && { opacity: 0.7 },
            ]}
            onPress={() => {
              if (!allSelected) {
                showToast({ message: 'Please mark each item as Keep or Return.', type: 'warning' });
                return;
              }
              setShowConfirmModal(true);
            }}
            disabled={!allSelected || confirmingSelection}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={allSelected ? 'Confirm Selection and Share OTP' : 'Select Keep or Return for all items'}
            accessibilityState={{ disabled: !allSelected || confirmingSelection, busy: confirmingSelection }}
          >
            <LinearGradient
              colors={!allSelected ? [tokens.borderStrong, tokens.text.muted] : [tokens.cta.primary, tokens.brand.deep]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.stickyPayBtn}
            >
              {confirmingSelection ? (
                <ActivityIndicator color={tokens.cta.onPrimary} size="small" />
              ) : (
                <View style={styles.stickyPayBtnContent}>
                  <Icon
                    name={allSelected ? 'checkmark-done-circle' : 'alert-circle'}
                    size={20}
                    color={tokens.cta.onPrimary}
                  />
                  <Text style={styles.stickyPayBtnText}>
                    {allSelected ? 'Confirm Selection & Share OTP' : 'Select Keep or Return for all items'}
                  </Text>
                </View>
              )}
            </LinearGradient>
          </TouchableOpacity>

          <View style={styles.stickyPayTrustRow}>
            <Icon
              name={allSelected ? 'key-outline' : 'information-circle-outline'}
              size={13}
              color={allSelected ? tokens.brand.dark : tokens.text.secondary}
            />
            <Text style={styles.stickyPayTrustText}>
              {allSelected
                ? `${keptItems.length} kept • ${returnedItems.length} returned — generates Trial Completion OTP`
                : 'Mark every item as Keep or Return to continue'}
            </Text>
          </View>
        </View>
      )}

      {/* ── Sticky Bottom Final Payment Bar ── */}
      {showStickyPayBar && (
        <View style={[styles.stickyPayBar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
          <TouchableOpacity
            style={[
              styles.stickyPayBtnTouchable,
              (submitting || !allSelected) && { opacity: 0.7 },
            ]}
            onPress={handleSubmitSelection}
            disabled={submitting || !allSelected}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={
              !allSelected
                ? 'Select Keep or Return for all items'
                : billingSummary.totalPayable === 0
                  ? 'Complete Return, 0 rupees due'
                  : isAllReturned
                    ? `Pay ${billingSummary.totalPayable} rupees to Rider`
                    : `Pay ${billingSummary.totalPayable} rupees`
            }
            accessibilityState={{ disabled: submitting || !allSelected, busy: submitting }}
          >
            <LinearGradient
              colors={!allSelected ? [tokens.borderStrong, tokens.text.muted] : [tokens.cta.primary, tokens.brand.deep]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.stickyPayBtn}
            >
              {submitting ? (
                <ActivityIndicator color={tokens.cta.onPrimary} size="small" />
              ) : (
                <View style={styles.stickyPayBtnContent}>
                  <Icon
                    name={
                      !allSelected
                        ? 'alert-circle'
                        : billingSummary.totalPayable === 0
                        ? 'checkmark-circle'
                        : isAllReturned
                          ? 'cash'
                          : 'card'
                    }
                    size={20}
                    color={tokens.cta.onPrimary}
                  />
                  <Text style={styles.stickyPayBtnText}>
                    {!allSelected
                      ? 'Select Keep or Return for all items'
                      : billingSummary.totalPayable === 0
                      ? 'Complete Return (₹0 Due)'
                      : isAllReturned
                        ? `Pay ₹${billingSummary.totalPayable} to Rider`
                        : `Pay ₹${billingSummary.totalPayable}`}
                  </Text>
                </View>
              )}
            </LinearGradient>
          </TouchableOpacity>

          <View style={styles.stickyPayTrustRow}>
            <Icon
              name={isAllReturned ? 'cash-outline' : 'shield-checkmark'}
              size={13}
              color={isAllReturned ? tokens.text.secondary : tokens.status.ok}
            />
            <Text style={styles.stickyPayTrustText}>
              {isAllReturned
                ? `Hand over ₹${billingSummary.totalPayable} cash or UPI to delivery partner`
                : 'Secured by Razorpay • UPI, Cards, NetBanking'}
            </Text>
          </View>
        </View>
      )}

      <CouponOffersModal
        visible={offersModalVisible}
        onClose={() => setOffersModalVisible(false)}
        offers={combinedOffersForModal}
        appliedOffers={effectiveAppliedOffersForModal}
        appliedCouponCode={appliedCoupon?.code || null}
        onApplyCoupon={handleApplyCouponCode}
        onApplyOffer={handleApplyOffer}
        onRemoveCoupon={handleRemoveCoupon}
        themeColor={tokens.cta.primary}
        orderType="try_and_buy"
        cartTotal={keptSubtotal}
      />

      <CouponDetailModal
        visible={detailModalVisible}
        offer={selectedOfferForDetails}
        onClose={() => {
          setDetailModalVisible(false);
          setSelectedOfferForDetails(null);
        }}
        isApplied={true}
      />

      {/* ─── Themed Help & Issue Support Modal ─── */}
      <BottomSheetModal
        visible={helpModalVisible}
        onClose={() => setHelpModalVisible(false)}
        backdropColor="rgba(0, 0, 0, 0.55)"
      >
        <View style={styles.confirmSheetContainer}>
            <View style={styles.confirmDragHandle} />
            <View style={styles.confirmModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.confirmModalTitle}>
                  {isCancelled ? 'Cancellation Support' : 'Help & Issue Support'}
                </Text>
                <Text style={styles.confirmModalSubtitle}>
                  {isCancelled
                    ? 'How can we assist you with this cancelled order?'
                    : 'How can we assist you with this order?'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setHelpModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={styles.confirmCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close help dialog"
              >
                <Icon name="close" size={20} color={tokens.text.secondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.helpOptionsList}>
              {isCancelled ? (
                <>
                  <TouchableOpacity
                    style={styles.helpOptionCard}
                    activeOpacity={0.75}
                    onPress={() => navigateHelpCategory('refund_issue')}
                    accessibilityRole="button"
                    accessibilityLabel="Refund Status Inquiry"
                  >
                    <View style={[styles.helpOptionIcon, { backgroundColor: tokens.brand.soft }]}>
                      <Icon name="wallet-outline" size={18} color={tokens.cta.primary} />
                    </View>
                    <View style={styles.helpOptionBody}>
                      <Text style={styles.helpOptionTitle}>Refund Status Inquiry</Text>
                      <Text style={styles.helpOptionSub}>Check refund timeline or payment reversal</Text>
                    </View>
                    <Icon name="chevron-forward" size={18} color={tokens.text.faint} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.helpOptionCard}
                    activeOpacity={0.75}
                    onPress={() => navigateHelpCategory('other')}
                    accessibilityRole="button"
                    accessibilityLabel="Report Unexpected Cancellation"
                  >
                    <View style={[styles.helpOptionIcon, { backgroundColor: tokens.brand.soft }]}>
                      <Icon name="alert-circle-outline" size={18} color={tokens.cta.primary} />
                    </View>
                    <View style={styles.helpOptionBody}>
                      <Text style={styles.helpOptionTitle}>Report Unexpected Cancellation</Text>
                      <Text style={styles.helpOptionSub}>Tell us if this order was cancelled unexpectedly</Text>
                    </View>
                    <Icon name="chevron-forward" size={18} color={tokens.text.faint} />
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.helpOptionCard}
                    activeOpacity={0.75}
                    onPress={() => navigateHelpCategory('damaged_product', true)}
                    accessibilityRole="button"
                    accessibilityLabel="Report Damaged or Wrong Item"
                  >
                    <View style={[styles.helpOptionIcon, { backgroundColor: tokens.brand.soft }]}>
                      <Icon name="shirt-outline" size={18} color={tokens.cta.primary} />
                    </View>
                    <View style={styles.helpOptionBody}>
                      <Text style={styles.helpOptionTitle}>Report Damaged / Wrong Item</Text>
                      <Text style={styles.helpOptionSub}>Flag quality, sizing, or missing item issues</Text>
                    </View>
                    <Icon name="chevron-forward" size={18} color={tokens.text.faint} />
                  </TouchableOpacity>

                  {!isCompleted && (
                    <TouchableOpacity
                      style={[
                        styles.helpOptionCard,
                        order?.riderUnresponsiveReport?.status === 'pending' && { opacity: 0.65 },
                      ]}
                      activeOpacity={0.75}
                      disabled={order?.riderUnresponsiveReport?.status === 'pending'}
                      accessibilityRole="button"
                      accessibilityLabel={
                        order?.riderUnresponsiveReport?.status === 'pending'
                          ? 'Rider Reported, Under Review'
                          : 'Rider is unresponsive'
                      }
                      accessibilityState={{ disabled: order?.riderUnresponsiveReport?.status === 'pending' }}
                      onPress={() => {
                        setHelpModalVisible(false);
                        handleReportRider();
                      }}
                    >
                      <View style={[styles.helpOptionIcon, { backgroundColor: '#FEF3C7' }]}>
                        <Icon name="bicycle-outline" size={18} color="#D97706" />
                      </View>
                      <View style={styles.helpOptionBody}>
                        <Text style={styles.helpOptionTitle}>
                          {order?.riderUnresponsiveReport?.status === 'pending'
                            ? 'Rider Reported (Under Review)'
                            : 'Rider is unresponsive'}
                        </Text>
                        <Text style={styles.helpOptionSub}>
                          {order?.riderUnresponsiveReport?.status === 'pending'
                            ? 'An admin is already reviewing your report'
                            : 'Notify our support team to check with your rider'}
                        </Text>
                      </View>
                      <Icon name="chevron-forward" size={18} color={tokens.text.faint} />
                    </TouchableOpacity>
                  )}
                </>
              )}

              <TouchableOpacity
                style={styles.helpOptionCard}
                activeOpacity={0.75}
                onPress={() => navigateHelpCategory()}
                accessibilityRole="button"
                accessibilityLabel="Other Support and FAQs"
              >
                <View style={[styles.helpOptionIcon, { backgroundColor: tokens.surfaceAlt }]}>
                  <Icon name="help-buoy-outline" size={18} color={tokens.text.secondary} />
                </View>
                <View style={styles.helpOptionBody}>
                  <Text style={styles.helpOptionTitle}>Other Support / FAQs</Text>
                  <Text style={styles.helpOptionSub}>Browse help topics or open a support ticket</Text>
                </View>
                <Icon name="chevron-forward" size={18} color={tokens.text.faint} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.helpCancelBtn}
              activeOpacity={0.8}
              onPress={() => setHelpModalVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Close help dialog"
            >
              <Text style={styles.helpCancelText}>Close</Text>
            </TouchableOpacity>
          </View>
      </BottomSheetModal>

      {/* ─── Final Selection Confirmation Modal ─── */}
      <BottomSheetModal
        visible={showConfirmModal}
        onClose={() => {
          if (!confirmingSelection) setShowConfirmModal(false);
        }}
        disableDismiss={confirmingSelection}
        backdropColor="rgba(0, 0, 0, 0.55)"
      >
        <View style={styles.confirmSheetContainer}>
            <View style={styles.confirmDragHandle} />

            {/* Modal Header */}
            <View style={styles.confirmModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.confirmModalTitle}>Confirm Your Selection</Text>
                <Text style={styles.confirmModalSubtitle}>
                  {outOfStockItems.length > 0
                    ? `Review items to keep, return, or excluded (${outOfStockItems.length} unavailable)`
                    : 'Review the dresses you want to keep and return'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  if (!confirmingSelection) setShowConfirmModal(false);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={styles.confirmCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close confirmation dialog"
              >
                <Icon name="close" size={20} color={tokens.text.secondary} />
              </TouchableOpacity>
            </View>

            {/* Scrollable list of items */}
            <ScrollView
              style={{ maxHeight: SCREEN_HEIGHT * 0.45 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 10 }}
            >
              {/* Out of Stock Alert Banner */}
              {outOfStockItems.length > 0 && (
                <View style={styles.confirmOosBanner}>
                  <Icon name="alert-circle" size={18} color={tokens.status.err} />
                  <Text style={styles.confirmOosBannerText}>
                    {outOfStockItems.length} {outOfStockItems.length === 1 ? 'item was' : 'items were'} out of stock at the store and excluded from delivery & bill.
                  </Text>
                </View>
              )}

              {/* Keeping Section */}
              <View style={styles.confirmSection}>
                <View style={styles.confirmSectionHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name="checkmark-circle" size={18} color={tokens.status.ok} />
                    <Text style={[styles.confirmSectionTitle, { color: tokens.status.ok }]}>
                      Keeping ({keptItems.length})
                    </Text>
                  </View>
                  {keptItems.length > 0 && (
                    <Text style={{ fontSize: 13, fontWeight: '800', color: tokens.status.ok }}>
                      ₹{keptSubtotal}
                    </Text>
                  )}
                </View>

                {keptItems.length === 0 ? (
                  <Text style={styles.confirmEmptyText}>No dresses being kept</Text>
                ) : (
                  keptItems.map(item => (
                    <View key={item._id} style={styles.confirmItemRow}>
                      {item.image ? (
                        <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.confirmItemImage} contentFit="cover" accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
                      ) : (
                        <View style={[styles.confirmItemImage, { backgroundColor: tokens.surfaceAlt, justifyContent: 'center', alignItems: 'center' }]}>
                          <Icon name="shirt-outline" size={18} color={tokens.text.muted} />
                        </View>
                      )}
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.confirmItemName} numberOfLines={1}>{item.name}</Text>
                        <Text style={styles.confirmItemMeta}>
                          Size: {item.size} • Qty: {item.quantity || 1}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Text style={styles.confirmItemPrice}>₹{item.price * (item.quantity || 1)}</Text>
                        <View style={[styles.confirmBadge, { backgroundColor: tokens.status.okSoft }]}>
                          <Text style={[styles.confirmBadgeText, { color: tokens.status.ok }]}>KEEP</Text>
                        </View>
                      </View>
                    </View>
                  ))
                )}
              </View>

              {/* Returning Section */}
              <View style={[styles.confirmSection, { marginTop: 12 }]}>
                <View style={styles.confirmSectionHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name="arrow-undo-circle" size={18} color={tokens.status.err} />
                    <Text style={[styles.confirmSectionTitle, { color: tokens.status.err }]}>
                      Returning ({returnedItems.length})
                    </Text>
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: tokens.text.secondary }}>
                    Handover to partner
                  </Text>
                </View>

                {returnedItems.length === 0 ? (
                  <Text style={styles.confirmEmptyText}>No dresses being returned</Text>
                ) : (
                  returnedItems.map(item => (
                    <View key={item._id} style={styles.confirmItemRow}>
                      {item.image ? (
                        <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.confirmItemImage} contentFit="cover" accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
                      ) : (
                        <View style={[styles.confirmItemImage, { backgroundColor: tokens.surfaceAlt, justifyContent: 'center', alignItems: 'center' }]}>
                          <Icon name="shirt-outline" size={18} color={tokens.text.muted} />
                        </View>
                      )}
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.confirmItemName} numberOfLines={1}>{item.name}</Text>
                        <Text style={styles.confirmItemMeta}>
                          Size: {item.size} • Qty: {item.quantity || 1}
                        </Text>
                        {item.returnReason ? (
                          <Text style={styles.confirmItemReason} numberOfLines={1}>
                            Feedback: {item.returnReason}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Text style={[styles.confirmItemPrice, { color: tokens.text.muted, textDecorationLine: 'line-through' }]}>
                          ₹{item.price * (item.quantity || 1)}
                        </Text>
                        <View style={[styles.confirmBadge, { backgroundColor: tokens.status.errSoft }]}>
                          <Text style={[styles.confirmBadgeText, { color: tokens.status.err }]}>RETURN</Text>
                        </View>
                      </View>
                    </View>
                  ))
                )}
              </View>

              {/* Out of Stock Section */}
              {outOfStockItems.length > 0 && (
                <View style={[styles.confirmSection, { marginTop: 12, borderColor: tokens.status.err, backgroundColor: tokens.status.errSoft }]}>
                  <View style={[styles.confirmSectionHeader, { borderBottomColor: tokens.border }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Icon name="close-circle" size={18} color={tokens.status.err} />
                      <Text style={[styles.confirmSectionTitle, { color: tokens.status.err }]}>
                        Out of Stock ({outOfStockItems.length})
                      </Text>
                    </View>
                    <View style={styles.confirmOosTag}>
                      <Text style={styles.confirmOosTagText}>NOT CHARGED</Text>
                    </View>
                  </View>

                  <Text style={{ fontSize: 11, color: tokens.text.secondary, marginBottom: 8, marginTop: -2 }}>
                    Excluded by store • Not delivered in package
                  </Text>

                  {outOfStockItems.map(item => (
                    <View key={item._id} style={[styles.confirmItemRow, { borderBottomWidth: 1, borderBottomColor: tokens.border, paddingBottom: 8 }]}>
                      {item.image ? (
                        <Image source={{ uri: optimizeCloudinaryUrl(item.image, 'THUMB') }} style={styles.confirmItemImage} contentFit="cover" accessible={false} accessibilityElementsHidden importantForAccessibility="no" />
                      ) : (
                        <View style={[styles.confirmItemImage, { backgroundColor: tokens.surfaceAlt, justifyContent: 'center', alignItems: 'center' }]}>
                          <Icon name="shirt-outline" size={18} color={tokens.text.muted} />
                        </View>
                      )}
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={[styles.confirmItemName, { textDecorationLine: 'line-through', color: tokens.text.secondary }]} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.confirmItemMeta}>
                          Size: {item.size} • Qty: {item.quantity || 1}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                          <Icon name="information-circle-outline" size={12} color={tokens.status.err} />
                          <Text style={{ fontSize: 10.5, color: tokens.status.err, fontWeight: '600' }} numberOfLines={1}>
                            {item.outOfStockReason ? `Reason: ${item.outOfStockReason}` : 'Unavailable at merchant store'}
                          </Text>
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Text style={[styles.confirmItemPrice, { color: tokens.text.muted, textDecorationLine: 'line-through' }]}>
                          ₹{item.price * (item.quantity || 1)}
                        </Text>
                        <View style={[styles.confirmBadge, { backgroundColor: tokens.status.errSoft }]}>
                          <Text style={[styles.confirmBadgeText, { color: tokens.status.err }]}>OUT OF STOCK</Text>
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* Estimated Bill inside Confirmation Modal */}
              <EstimatedBillSection
                summary={billingSummary}
                isFreeDelivery={isFreeDelivery}
                isFreeReturn={isFreeReturn}
                originalDeliveryCharge={originalDeliveryCharge}
                effectiveDeliveryCharge={effectiveDeliveryCharge}
                overtimeFee={estimatedOvertimePenalty}
                discountAmount={discountToApply}
                themeColor={tokens.brand.dark}
                title="Estimated Bill"
                showNotice={false}
                appliedCouponCode={appliedCoupon?.code || null}
              />

              {/* Warning Notice Banner */}
              <View style={styles.confirmWarningBox}>
                <Icon name="alert-circle" size={22} color={tokens.status.warn} style={{ marginTop: 1 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.confirmWarningTitle}>Selection cannot be changed</Text>
                  <Text style={styles.confirmWarningDesc}>
                    Once confirmed, you cannot change this selection. Your delivery partner will collect any returned items, and you will proceed to payment.
                  </Text>
                </View>
              </View>
            </ScrollView>

            {/* Footer Buttons */}
            <View style={styles.confirmFooter}>
              <TouchableOpacity
                style={styles.confirmBackBtn}
                onPress={() => setShowConfirmModal(false)}
                disabled={confirmingSelection}
                accessibilityRole="button"
                accessibilityLabel="Review Again"
                accessibilityState={{ disabled: confirmingSelection }}
              >
                <Text style={styles.confirmBackText}>Review Again</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.confirmProceedBtn, { backgroundColor: tokens.cta.primary }]}
                onPress={handleConfirmSelectionOnly}
                disabled={confirmingSelection}
                accessibilityRole="button"
                accessibilityLabel="Confirm and Proceed"
                accessibilityState={{ disabled: confirmingSelection, busy: confirmingSelection }}
              >
                {confirmingSelection ? (
                  <ActivityIndicator color={tokens.cta.onPrimary} size="small" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name="checkmark-done" size={18} color={tokens.cta.onPrimary} />
                    <Text style={styles.confirmProceedText}>Confirm & Proceed</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>
      </BottomSheetModal>
    </View>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: t.bg },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: t.surface },
  loadingText: { marginTop: 12, fontSize: 14, color: t.text.secondary },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 12, backgroundColor: t.surface,
    borderBottomWidth: 1, borderBottomColor: t.border,
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceAlt },
  helpBtn: { paddingHorizontal: 14, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceAlt },
  headerTitle: { fontSize: 16, fontWeight: '800', color: t.text.primary },
  scrollContent: { padding: 16 },

  // Out of stock alert banner
  oosBannerContainer: {
    backgroundColor: t.status.errSoft,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: t.status.err,
  },
  oosBannerHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  oosIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: t.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  oosTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: t.status.err,
  },
  oosSubtitle: {
    fontSize: 12,
    color: t.text.matte,
    marginTop: 2,
    lineHeight: 17,
  },
  oosSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  oosSummaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: t.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: t.border,
  },
  oosSummaryChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: t.status.err,
  },
  oosActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  oosDismissBtn: {
    flex: 1,
    backgroundColor: t.cta.primary,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  oosDismissBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: t.cta.onPrimary,
  },
  oosCancelBtn: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: t.status.err,
    backgroundColor: t.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  oosCancelBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: t.status.err,
  },
  packageOosBadge: {
    backgroundColor: t.status.errSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
    marginTop: 3,
  },
  packageOosBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: t.status.err,
  },

  // Status
  statusBanner: {
    flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, marginBottom: 16, gap: 12,
  },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  statusLabel: { fontSize: 14, fontWeight: '800' },
  eta: { fontSize: 12, color: t.text.secondary, marginTop: 2 },
  tbBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },

  // Steps
  stepsCard: {
    backgroundColor: t.surface, borderRadius: 20, padding: 20, marginBottom: 16,
    borderWidth: 1, borderColor: t.border,
  },
  stepsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  stepContainer: { alignItems: 'center', gap: 6 },
  stepCircle: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
  },
  stepDone: { backgroundColor: t.status.okBright },
  stepPending: { backgroundColor: t.surfaceAlt },
  stepLabel: { fontSize: 11, color: t.text.muted, fontWeight: '600' },
  stepLine: { width: 40, height: 3, backgroundColor: t.surfaceAlt, marginHorizontal: 4, borderRadius: 2 },
  lineActive: { backgroundColor: t.status.okBright },

  // Rider
  riderCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: t.surface, borderRadius: 16,
    padding: 16, marginBottom: 16, gap: 12, borderWidth: 1, borderColor: t.border,
  },
  riderAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '800' },
  riderName: { fontSize: 15, fontWeight: '700', color: t.text.primary },
  riderRole: { fontSize: 12, color: t.text.secondary },
  callBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },

  // OTP
  fixedOtpBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: t.brand.soft,
    borderBottomWidth: 1,
    borderBottomColor: t.brand.softLine,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  fixedOtpLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fixedOtpLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: t.brand.deep,
  },
  fixedOtpPill: {
    backgroundColor: t.cta.primary,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 10,
  },
  fixedOtpValue: {
    fontSize: 19,
    fontWeight: '900',
    color: t.cta.onPrimary,
    letterSpacing: 4,
  },
  otpCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: t.brand.soft, borderRadius: 12,
    padding: 14, marginBottom: 16, gap: 10,
  },
  otpText: { fontSize: 15, color: t.brand.deep, fontWeight: '600' },

  // Timer
  timerCard: {
    backgroundColor: t.surface, borderRadius: 16, padding: 20, marginBottom: 16,
    borderWidth: 1.5, borderColor: t.status.warnSoft,
  },
  timerHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  timerLabel: { fontSize: 14, fontWeight: '700', color: t.status.warn },
  timerValue: { fontSize: 36, fontWeight: '900', color: t.status.warn, textAlign: 'center', letterSpacing: 4, marginBottom: 12 },
  timerBar: { height: 6, backgroundColor: t.surfaceAlt, borderRadius: 3, overflow: 'hidden', marginBottom: 8 },
  timerBarFill: { height: '100%', borderRadius: 3 },
  timerHint: { fontSize: 12, color: t.text.secondary, textAlign: 'center' },

  // Cards
  card: {
    backgroundColor: t.surface, borderRadius: 20, padding: 20, marginBottom: 16,
    borderWidth: 1, borderColor: t.border,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: t.text.primary, marginBottom: 4 },
  cardSubtitle: { fontSize: 12, color: t.text.secondary, marginBottom: 16 },

  // Items
  itemCard: { marginBottom: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: t.surfaceAlt },
  itemRow: { flexDirection: 'row', alignItems: 'center' },
  itemImage: { width: 56, height: 70, borderRadius: 12 },
  itemName: { fontSize: 14, fontWeight: '600', color: t.text.primary },
  itemMeta: { fontSize: 12, color: t.text.secondary, marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  actionBtn: {
    flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center',
    borderWidth: 1.5, borderColor: t.border, flexDirection: 'row', justifyContent: 'center', gap: 6,
  },
  actionText: { fontSize: 13, fontWeight: '600', color: t.text.secondary },
  reasonInput: {
    marginTop: 8, borderWidth: 1, borderColor: t.border, borderRadius: 10,
    padding: 10, fontSize: 13, color: t.text.primary, minHeight: 40, backgroundColor: t.surfaceAlt,
  },

  // Billing
  billingCard: { backgroundColor: t.surfaceAlt, borderRadius: 16, padding: 16, marginTop: 8 },
  billingTitle: { fontSize: 14, fontWeight: '800', color: t.text.primary, marginBottom: 12 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  billLabel: { fontSize: 13, color: t.text.secondary },
  billValue: { fontSize: 13, fontWeight: '600', color: t.text.primary },
  billLabelSmall: { fontSize: 11, color: t.text.muted },
  billValueSmall: { fontSize: 11, fontWeight: '600', color: t.text.secondary },
  billDivider: { height: 1, backgroundColor: t.border, marginVertical: 8 },
  billTotal: { fontSize: 15, fontWeight: '800', color: t.text.primary },

  // Submit
  submitBtn: {
    paddingVertical: 16, borderRadius: 16, alignItems: 'center', marginTop: 12,
  },
  submitText: { color: t.cta.onPrimary, fontSize: 15, fontWeight: '800' },
  stickyPayBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: t.surface,
    borderTopWidth: 1,
    borderTopColor: t.border,
    paddingTop: 12,
    paddingHorizontal: 16,
    shadowColor: t.shadow,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 10,
    zIndex: 90,
  },
  stickyPayBtnTouchable: {
    borderRadius: 16,
    shadowColor: t.cta.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  stickyPayBtn: {
    paddingVertical: 15,
    paddingHorizontal: 18,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stickyPayBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  stickyPayBtnText: {
    color: t.cta.onPrimary,
    fontSize: 15,
    fontWeight: '800',
    fontFamily: Typography.fontFamily.bold,
    textAlign: 'center',
  },
  stickyPayTrustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
  },
  stickyPayTrustText: {
    fontSize: 11.5,
    color: t.text.secondary,
    fontFamily: Typography.fontFamily.medium,
  },
  outlineBtn: {
    paddingVertical: 14, borderRadius: 16, alignItems: 'center', marginTop: 8,
    borderWidth: 1.5,
  },
  outlineText: { fontSize: 15, fontWeight: '700' },

  // ─── Revamped Luxury Completed Screen Styles ───
  completedContainer: {
    width: '100%',
    marginBottom: 24,
  },
  premiumHeroCard: {
    backgroundColor: t.surface,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: t.border,
    shadowColor: t.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  heroHaloOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: t.status.okSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  heroHaloInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 12,
  },
  heroPillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: t.text.primary,
    textAlign: 'center',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    fontSize: 13,
    color: t.text.secondary,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
    paddingHorizontal: 10,
  },
  heroOrderMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.surfaceAlt,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: t.border,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaChipText: {
    fontSize: 12,
    color: t.text.secondary,
    fontWeight: '600',
  },
  metaDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: t.borderStrong,
    marginHorizontal: 10,
  },
  statsStripRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  statBox: {
    flex: 1,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
  },
  statBoxLabel: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statBoxValue: {
    fontSize: 26,
    fontWeight: '900',
    marginBottom: 2,
  },
  statBoxSub: {
    fontSize: 11,
    color: t.text.secondary,
    fontWeight: '500',
  },

  // Showstopper Rate Experience Card
  rateExperienceCard: {
    backgroundColor: t.surface,
    borderRadius: 24,
    padding: 22,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: t.border,
    shadowColor: t.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 3,
  },
  rateBadgeRow: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  rateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: t.brand.soft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: t.brand.softLine,
  },
  rateBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: t.brand.deep,
    letterSpacing: 0.8,
  },
  rateCardTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: t.text.primary,
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  rateCardSubtitle: {
    fontSize: 13,
    color: t.text.secondary,
    lineHeight: 18,
    marginBottom: 16,
  },
  rateStarsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    backgroundColor: t.surfaceAlt,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: t.border,
    marginBottom: 8,
  },
  starTouchable: {
    padding: 4,
  },
  rateTapHint: {
    fontSize: 11,
    color: t.brand.deep,
    textAlign: 'center',
    fontWeight: '700',
    marginBottom: 14,
  },
  ratePillsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 16,
  },
  rateQuickChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: t.surface,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.border,
    shadowColor: t.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  rateQuickChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: t.text.matte,
  },
  rateCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.cta.primary,
    paddingVertical: 15,
    borderRadius: 16,
    gap: 8,
    shadowColor: t.cta.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
  },
  rateCtaIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: t.brand.electric + '25',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateCtaBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: t.cta.onPrimary,
    letterSpacing: 0.3,
  },

  // Reviewed Showcase Card
  reviewedCard: {
    backgroundColor: t.surface,
    borderRadius: 22,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: t.status.ok,
    shadowColor: t.shadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  verifiedCheckBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: t.status.okSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewedTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: t.text.primary,
  },
  reviewedSub: {
    fontSize: 11,
    color: t.text.secondary,
    marginTop: 1,
  },
  updateRatingBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: t.surfaceAlt,
  },
  updateRatingText: {
    fontSize: 12,
    fontWeight: '700',
    color: t.text.secondary,
  },
  reviewItemCard: {
    backgroundColor: t.surfaceAlt,
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: t.border,
  },
  reviewTargetType: {
    fontSize: 12,
    fontWeight: '800',
    color: t.text.primary,
    textTransform: 'capitalize',
  },
  reviewItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: t.text.matte,
    marginTop: 4,
  },
  reviewItemComment: {
    fontSize: 12,
    color: t.text.secondary,
    marginTop: 2,
    lineHeight: 16,
  },

  // Luxury Items Showcase
  premiumSectionCard: {
    backgroundColor: t.surface,
    borderRadius: 22,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: t.border,
  },
  cardHeaderWithCount: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: t.border,
  },
  premiumCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: t.text.primary,
  },
  countBadge: {
    backgroundColor: t.surfaceAlt,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: t.text.secondary,
  },
  itemLuxuryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: t.surfaceAlt,
  },
  itemLuxuryImage: {
    width: 52,
    height: 64,
    borderRadius: 10,
  },
  placeholderImage: {
    backgroundColor: t.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLuxuryName: {
    fontSize: 13,
    fontWeight: '700',
    color: t.text.primary,
  },
  itemLuxuryMeta: {
    fontSize: 11,
    color: t.text.secondary,
    marginTop: 2,
  },
  itemLuxuryReason: {
    fontSize: 10,
    color: t.text.secondary,
    fontStyle: 'italic',
    marginTop: 2,
  },
  itemLuxuryPrice: {
    fontSize: 13,
    fontWeight: '800',
    color: t.text.primary,
  },
  itemPriceStrike: {
    color: t.text.muted,
    textDecorationLine: 'line-through',
  },
  luxuryStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  keptPill: {
    backgroundColor: t.status.okSoft,
  },
  returnedPill: {
    backgroundColor: t.surfaceAlt,
  },
  luxuryStatusText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  keptText: {
    color: t.status.ok,
  },
  returnedText: {
    color: t.text.secondary,
  },

  // Receipt Card
  receiptCard: {
    backgroundColor: t.surface,
    borderRadius: 22,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: t.border,
  },
  receiptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  receiptTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: t.text.primary,
  },
  paymentMethodPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  paymentMethodPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  codPill: {
    backgroundColor: t.status.okSoft,
    borderWidth: 1,
    borderColor: t.status.ok,
  },
  onlinePill: {
    backgroundColor: t.brand.soft,
    borderWidth: 1,
    borderColor: t.brand.softLine,
  },
  receiptDividerSolid: {
    height: 1,
    backgroundColor: t.border,
    marginVertical: 10,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  receiptLabel: {
    fontSize: 13,
    color: t.text.secondary,
  },
  receiptValue: {
    fontSize: 13,
    fontWeight: '600',
    color: t.text.primary,
  },
  receiptTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  receiptTotalLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: t.text.primary,
  },
  receiptTotalHint: {
    fontSize: 10,
    color: t.text.secondary,
    marginTop: 1,
  },
  receiptTotalValue: {
    fontSize: 22,
    fontWeight: '900',
  },

  // Rider Card
  riderThankCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.surface,
    borderRadius: 18,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: t.border,
    gap: 12,
  },
  riderThankAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderThankName: {
    fontSize: 14,
    fontWeight: '800',
    color: t.text.primary,
  },
  riderThankSub: {
    fontSize: 11,
    color: t.text.secondary,
    marginTop: 1,
  },
  riderRateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: t.status.warnSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: t.status.warn,
  },
  riderRateChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: t.status.warn,
  },

  // Post-Purchase Actions
  completedActions: {
    gap: 10,
    marginTop: 4,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 16,
    gap: 8,
    shadowColor: t.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryActionText: {
    fontSize: 15,
    fontWeight: '800',
    color: t.cta.onPrimary,
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 16,
    backgroundColor: t.surface,
    borderWidth: 1.5,
    borderColor: t.border,
    gap: 8,
  },
  secondaryActionText: {
    fontSize: 15,
    fontWeight: '700',
    color: t.text.primary,
  },
  helpLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  helpLinkText: {
    fontSize: 12,
    color: t.text.secondary,
    fontWeight: '600',
  },

  // Waiting
  waitingCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: t.status.warnSoft, borderRadius: 12,
    padding: 14, marginBottom: 16, gap: 10,
  },
  waitingText: { fontSize: 13, color: t.status.warn, fontWeight: '600' },

  // Package
  packageToggle: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: t.surface, borderRadius: 16, padding: 16, marginBottom: 4,
    borderWidth: 1, borderColor: t.border,
  },
  packageToggleText: { fontSize: 14, fontWeight: '600', color: t.text.secondary },
  packageList: {
    backgroundColor: t.surface, borderRadius: 16, padding: 12, marginBottom: 16,
    borderWidth: 1, borderColor: t.border,
  },
  packageItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  packageImage: { width: 40, height: 50, borderRadius: 8 },
  packageName: { fontSize: 13, fontWeight: '600', color: t.text.primary },
  packageMeta: { fontSize: 11, color: t.text.secondary, marginTop: 2 },

  // Detail
  detailRow: {
    flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: t.surfaceAlt,
  },
  detailLabel: { fontSize: 13, color: t.text.secondary },
  detailValue: { fontSize: 13, fontWeight: '600', color: t.text.primary, maxWidth: '60%', textAlign: 'right' },

  // Try & Buy Banner
  tryBuyBanner: {
    flexDirection: 'row', alignItems: 'flex-start', backgroundColor: t.status.okSoft, borderRadius: 16,
    padding: 16, marginBottom: 16, gap: 12, borderWidth: 1, borderColor: t.status.ok,
  },
  tryBuyIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tryBuyTitle: { fontSize: 14, fontWeight: '800', color: t.status.ok, marginBottom: 4 },
  tryBuyDesc: { fontSize: 12, color: t.status.ok, lineHeight: 18 },

  // Confirmation Modal
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: t.overlay,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  confirmSheetContainer: {
    backgroundColor: t.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    maxHeight: SCREEN_HEIGHT * 0.85,
  },
  confirmDragHandle: {
    width: 40,
    height: 4,
    backgroundColor: t.borderStrong,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  confirmModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  confirmModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: t.text.primary,
  },
  confirmModalSubtitle: {
    fontSize: 12,
    color: t.text.secondary,
    marginTop: 2,
  },
  confirmCloseBtn: {
    padding: 6,
    borderRadius: 16,
    backgroundColor: t.surfaceAlt,
  },
  confirmSection: {
    backgroundColor: t.surfaceAlt,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: t.border,
  },
  confirmSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: t.border,
  },
  confirmSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  confirmEmptyText: {
    fontSize: 12,
    color: t.text.muted,
    fontStyle: 'italic',
    paddingVertical: 6,
    textAlign: 'center',
  },
  confirmItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  confirmItemImage: {
    width: 40,
    height: 40,
    borderRadius: 8,
  },
  confirmItemName: {
    fontSize: 13,
    fontWeight: '700',
    color: t.text.matte,
  },
  confirmItemMeta: {
    fontSize: 11,
    color: t.text.secondary,
    marginTop: 1,
  },
  confirmItemReason: {
    fontSize: 10,
    color: t.status.err,
    fontStyle: 'italic',
    marginTop: 1,
  },
  confirmItemPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: t.text.primary,
  },
  confirmBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  confirmBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  confirmOosTag: {
    backgroundColor: t.status.errSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  confirmOosTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: t.status.err,
    letterSpacing: 0.5,
  },
  confirmOosBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: t.status.errSoft,
    borderWidth: 1,
    borderColor: t.status.err,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  confirmOosBannerText: {
    fontSize: 11.5,
    color: t.status.err,
    fontWeight: '600',
    flex: 1,
    lineHeight: 16,
  },
  confirmWarningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: t.status.warnSoft,
    borderWidth: 1,
    borderColor: t.status.warn,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  confirmWarningTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: t.status.warn,
  },
  confirmWarningDesc: {
    fontSize: 11,
    color: t.status.warn,
    marginTop: 2,
    lineHeight: 16,
  },
  confirmFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    paddingTop: 8,
  },
  confirmBackBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: t.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: t.border,
  },
  confirmBackText: {
    fontSize: 14,
    fontWeight: '700',
    color: t.text.secondary,
  },
  confirmProceedBtn: {
    flex: 1.5,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: t.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  confirmProceedText: {
    fontSize: 14,
    fontWeight: '800',
    color: t.cta.onPrimary,
  },

  // Estimated Bill Section Styles
  estimateCard: {
    backgroundColor: t.surfaceAlt,
    borderRadius: 14,
    padding: 14,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: t.border,
    width: '100%',
    overflow: 'hidden',
  },
  estimateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: t.border,
    width: '100%',
  },
  estimateTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 8,
  },
  estimateTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: t.text.primary,
    flexShrink: 1,
  },
  estimateBadge: {
    backgroundColor: t.border,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    flexShrink: 0,
    alignSelf: 'center',
  },
  estimateBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: t.text.secondary,
    letterSpacing: 0.5,
  },
  estimateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  estimateLabel: {
    fontSize: 13,
    color: t.text.secondary,
    fontWeight: '500',
  },
  estimateSubLabel: {
    fontSize: 10,
    color: t.text.muted,
    marginTop: 1,
  },
  estimateValue: {
    fontSize: 13,
    fontWeight: '700',
    color: t.text.primary,
  },
  estimateStrikethrough: {
    fontSize: 12,
    color: t.text.muted,
    textDecorationLine: 'line-through',
  },
  estimateDivider: {
    height: 1,
    backgroundColor: t.border,
    marginVertical: 8,
  },
  estimateTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    marginBottom: 4,
  },
  estimateTotalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: t.text.primary,
  },
  estimateTotalHint: {
    fontSize: 10,
    color: t.text.secondary,
    marginTop: 1,
  },
  estimateTotalValue: {
    fontSize: 18,
    fontWeight: '900',
  },
  estimateNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: t.brand.soft,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: t.brand.softLine,
  },
  estimateNoticeText: {
    flex: 1,
    fontSize: 11,
    color: t.brand.deep,
    lineHeight: 16,
    fontWeight: '600',
  },

  // Payment Option Selector (When no items are kept)
  paymentOptionContainer: {
    marginTop: 16,
    marginBottom: 6,
  },
  paymentOptionHeader: {
    fontSize: 14,
    fontWeight: '800',
    color: t.text.primary,
    marginBottom: 4,
  },
  paymentOptionSubtext: {
    fontSize: 12,
    color: t.text.secondary,
    marginBottom: 12,
    lineHeight: 16,
  },
  paymentOptionCardsWrap: {
    gap: 8,
  },
  paymentOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: t.border,
    backgroundColor: t.surface,
  },
  paymentOptionRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: t.text.muted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  paymentOptionRadioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  paymentOptionIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  paymentOptionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: t.text.primary,
  },
  paymentOptionDesc: {
    fontSize: 11,
    color: t.text.secondary,
    marginTop: 2,
  },

  // Cancelled State Luxury Styles
  cancelledContainer: {
    gap: 14,
    marginBottom: 20,
  },
  cancelledHeroCard: {
    backgroundColor: t.surface,
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: t.status.errSoft,
    shadowColor: t.status.err,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 2,
  },
  cancelledHeroHaloOuter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: t.status.errSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  cancelledHeroHaloInner: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: t.status.errSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelledHeroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: t.status.errSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: t.status.err,
    marginBottom: 10,
  },
  cancelledHeroPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: t.status.err,
    letterSpacing: 0.5,
  },
  cancelledHeroTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: t.text.primary,
    textAlign: 'center',
    marginBottom: 6,
  },
  cancelledHeroSubtitle: {
    fontSize: 13,
    color: t.text.secondary,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  cancelledReasonBox: {
    width: '100%',
    backgroundColor: t.status.errSoft,
    borderWidth: 1,
    borderColor: t.status.err,
    borderRadius: 14,
    padding: 12,
    marginTop: 2,
  },
  cancelledReasonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  cancelledReasonLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: t.status.err,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cancelledReasonText: {
    fontSize: 13,
    fontWeight: '600',
    color: t.status.err,
    lineHeight: 18,
  },
  cancelledReasonMeta: {
    fontSize: 11,
    color: t.text.secondary,
    marginTop: 5,
    fontWeight: '500',
  },
  cancelledSectionCard: {
    backgroundColor: t.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: t.border,
  },
  cancelledItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.surface,
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: t.border,
  },
  cancelledTag: {
    backgroundColor: t.status.errSoft,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: t.status.err,
  },
  cancelledTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: t.status.err,
  },
  timelineContainer: {
    marginTop: 4,
  },
  timelineRow: {
    flexDirection: 'row',
    gap: 12,
  },
  timelineColLeft: {
    alignItems: 'center',
    width: 22,
  },
  timelineNode: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: t.border,
    marginVertical: 3,
    minHeight: 28,
  },
  timelineColRight: {
    flex: 1,
    paddingBottom: 16,
  },
  timelineTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: t.text.primary,
  },
  timelineSub: {
    fontSize: 12,
    color: t.text.secondary,
    marginTop: 2,
    lineHeight: 16,
  },
  timelineTime: {
    fontSize: 11,
    color: t.text.muted,
    marginTop: 3,
    fontWeight: '500',
  },
  cancelledStoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cancelledStoreIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: t.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelledStoreName: {
    fontSize: 14,
    fontWeight: '700',
    color: t.text.primary,
  },
  cancelledStoreSub: {
    fontSize: 11,
    color: t.text.secondary,
    marginTop: 1,
  },
  visitStoreBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: t.surfaceAlt,
    borderWidth: 1,
    borderColor: t.border,
  },
  visitStoreText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cancelledActions: {
    gap: 10,
    marginTop: 4,
    marginBottom: 8,
  },
  helpOptionsList: {
    gap: 10,
    marginBottom: 14,
  },
  helpOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    gap: 12,
  },
  helpOptionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpOptionBody: {
    flex: 1,
    minWidth: 0,
  },
  helpOptionTitle: {
    fontSize: 14,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
  },
  helpOptionSub: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.medium,
    color: '#64748B',
    marginTop: 2,
  },
  helpCancelBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  helpCancelText: {
    fontSize: 14,
    fontFamily: Typography.fontFamily.bold,
    color: '#475569',
  },
});
