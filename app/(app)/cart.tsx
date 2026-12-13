import { createRazorpayOrder, verifyPayment } from '@/api/orders';
import logo from '@/assets/images/logo/logo.png';
import BrandFooter from '@/components/common/BrandFooter';
import AddressSelectorModal from '@/components/common/AddressSelectorModal';
import CartItem from '@/components/common/CartItem';
import CouponInput from '@/components/common/CouponInput';
import Icon from '@/components/common/Icon';
import Loader from '@/components/common/Loader';
import MerchantMoreProducts from '@/components/common/MerchantMoreProducts';
import PremiumRefreshWrapper from '@/components/common/PremiumRefreshWrapper';
import { payUpfront } from '@/utils/upfrontPayment';
import SwipeToBuy from '@/components/common/SwipeToBuy';
import { ThemedText } from '@/components/common/themed-text';
import { ThemedView } from '@/components/common/themed-view';
import { ThemeTokens, Typography } from '@/constants/themes';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import { useAddress } from '@/context/AddressContext';
import { useAuth } from '@/context/AuthContext';
import { useAlert, useToast } from '@/context/AlertContext';
import { useCart } from '@/context/CartContext';
import { useCourierCart } from '@/context/CourierCartContext';
import { useOffers } from '@/context/OffersContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSystemStatus } from '@/hooks/useSystemStatus';
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type CartTab = 'instant' | 'standard';

export default function CartScreen() {
  const { isAuthenticated, setReturnUrl } = useAuth();
  const { cart, loading, clearCart, deliveryTip, setDeliveryTip, getMerchantTip, setMerchantTip, moveToCourier, refreshCart, applyOffer, removeOffer } = useCart();
  const showToast = useToast();
  const showAlert = useAlert();
  const { isOrderPlacementEnabled, maintenanceTitle, maintenanceMessage, refreshSystemStatus } = useSystemStatus();
  const { courierCart, loading: courierLoading, clearCart: clearCourierCart, refreshCart: refreshCourierCart, applyOfferCourier, removeOfferCourier } = useCourierCart();
  const { selectedAddress, tbAvailable, deliveryAvailable } = useAddress();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { tab, merchantId: targetMerchantId } = useLocalSearchParams();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<CartTab>((tab === 'courier' ? 'standard' : 'instant'));
  const [modalVisible, setModalVisible] = useState(false);
  const { computeBestOffers, couponCode, appliedOffers } = useOffers();

  // Razorpay & Swipe to Buy State
  const [placingOrder, setPlacingOrder] = useState(false);
  const [resetSwipeKey, setResetSwipeKey] = useState(0);
  const [showTryBuyAgreementModal, setShowTryBuyAgreementModal] = useState(false);
  const [pendingMerchantId, setPendingMerchantId] = useState<string | null>(null);




  const scrollX = useRef(new Animated.Value(0)).current;
  const horizontalScrollRef = useRef<ScrollView>(null);
  const merchantHubScrollRef = useRef<ScrollView>(null);
  const swipeAnim = useRef(new Animated.Value(0)).current;
  const [showSwipeCoachmark, setShowSwipeCoachmark] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotion(enabled);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduceMotion(enabled);
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  // Safe helper to extract actual merchant shop name without ever falling back to product title
  const getMerchantShopName = useCallback((mc: any) => {
    if (!mc) return 'Store';
    const mdName = mc.merchantDetails?.shopName;
    const firstItem = mc.items?.[0];
    const prodName = firstItem?.productId?.name;
    const validMdName = (mdName && mdName !== prodName && mdName.trim().toLowerCase() !== 'store') ? mdName : null;
    const isWh = mc.merchantId === 'flashmart' || mc.merchantId === 'warehouse' || mc.merchantId === 'ff-warehouse-hub';

    return (
      validMdName ||
      (firstItem as any)?.shopName ||
      firstItem?.productId?.shopMerchantName ||
      firstItem?.productId?.merchantId?.shopName ||
      firstItem?.productId?.shopName ||
      firstItem?.merchantId?.shopName ||
      (mdName && mdName !== prodName ? mdName : null) ||
      (isWh ? 'FlashFits Warehouse' : 'Store')
    );
  }, []);

  // Robust helper to extract estimated delivery time and distance based on selected address
  const getDeliveryEstimate = useCallback((mc: any) => {
    if (!selectedAddress) {
      return {
        hasAddress: false,
        estimatedTime: null,
        distanceKm: null,
        distanceText: null,
        displayText: 'Select address to get estimated delivery time',
      };
    }

    // 1. Check if backend deliveryDetails has estimatedTime
    const beEstimatedTime = mc?.deliveryDetails?.estimatedTime;
    const beDistanceKm = mc?.deliveryDetails?.distanceKm;

    if (typeof beEstimatedTime === 'number' && beEstimatedTime > 0) {
      const distText = (typeof beDistanceKm === 'number' && beDistanceKm > 0)
        ? `${Number(beDistanceKm).toFixed(1)} km`
        : null;
      return {
        hasAddress: true,
        estimatedTime: beEstimatedTime,
        distanceKm: beDistanceKm,
        distanceText: distText,
        displayText: distText ? `Delivery in ~${beEstimatedTime} mins (${distText})` : `Delivery in ~${beEstimatedTime} mins`,
      };
    }

    // 2. Client-side distance calculation fallback between selectedAddress and store coordinates
    const userLat = selectedAddress.location?.coordinates?.[1] ?? (selectedAddress as any)?.latitude;
    const userLng = selectedAddress.location?.coordinates?.[0] ?? (selectedAddress as any)?.longitude;

    const firstItem = mc?.items?.[0];
    const merchAddr =
      firstItem?.productId?.merchantId?.address ||
      (firstItem?.productId as any)?.address ||
      (mc?.merchantDetails as any)?.address;

    const shopLat = merchAddr?.location?.coordinates?.[1] ?? merchAddr?.latitude;
    const shopLng = merchAddr?.location?.coordinates?.[0] ?? merchAddr?.longitude;

    if (
      typeof userLat === 'number' &&
      typeof userLng === 'number' &&
      typeof shopLat === 'number' &&
      typeof shopLng === 'number'
    ) {
      const R = 6371;
      const dLat = (shopLat - userLat) * (Math.PI / 180);
      const dLon = (shopLng - userLng) * (Math.PI / 180);
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(userLat * (Math.PI / 180)) * Math.cos(shopLat * (Math.PI / 180)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const distKm = Number((R * c).toFixed(1));
      const calcMins = 13 + Math.ceil(5 + distKm * 2.5); // 3m merchant prep + 10m rider pickup
      return {
        hasAddress: true,
        estimatedTime: calcMins,
        distanceKm: distKm,
        distanceText: `${distKm} km`,
        displayText: `Delivery in ~${calcMins} mins (${distKm} km)`,
      };
    }

    const defaultMins = mc?.merchantId === 'flashmart' || mc?.merchantId === 'warehouse' ? 30 : 45;
    return {
      hasAddress: true,
      estimatedTime: defaultMins,
      distanceKm: null,
      distanceText: null,
      displayText: `Delivery in ~${defaultMins} mins`,
    };
  }, [selectedAddress]);

  // Optimized merchant carts memoization with O(N) precomputed timestamps
  const merchantCarts = useMemo(() => {
    if (!cart?.merchantCarts?.length) return [];
    const mapped = cart.merchantCarts.map((mc: any) => {
      let maxTime = 0;
      if (mc.items && mc.items.length > 0) {
        for (let i = 0; i < mc.items.length; i++) {
          const item = mc.items[i];
          let t = 0;
          if (item.updatedAt) {
            t = new Date(item.updatedAt).getTime();
          } else if (item.createdAt) {
            t = new Date(item.createdAt).getTime();
          } else if (item.addedAt) {
            t = new Date(item.addedAt).getTime();
          } else if (item._id && typeof item._id === 'string' && item._id.length === 24) {
            t = parseInt(item._id.substring(0, 8), 16) * 1000;
          }
          if (t > maxTime) maxTime = t;
        }
      }
      return { mc, maxTime };
    });
    mapped.sort((a, b) => b.maxTime - a.maxTime);
    return mapped.map(entry => entry.mc);
  }, [cart?.merchantCarts]);

  // Calculate initial index based on passed merchantId
  const initialIndex = useMemo(() => {
    if (targetMerchantId && merchantCarts.length > 0) {
      const idx = merchantCarts.findIndex((mc: any) => mc.merchantId === targetMerchantId);
      return idx !== -1 ? idx : 0;
    }
    return 0;
  }, [targetMerchantId, merchantCarts]);

  const [activeIndex, setActiveIndex] = useState(initialIndex);

  // Keep activeIndex synced if initialIndex changes upon loading
  useEffect(() => {
    if (initialIndex > 0) {
      setActiveIndex(initialIndex);
      setTimeout(() => {
        horizontalScrollRef.current?.scrollTo({ x: initialIndex * SCREEN_WIDTH, animated: false });
      }, 100);
    }
  }, [initialIndex]);

  // Clamp activeIndex if merchantCarts count changes (e.g. after clearing a store or placing an order)
  useEffect(() => {
    if (merchantCarts.length > 0 && activeIndex >= merchantCarts.length) {
      const newIdx = Math.max(0, merchantCarts.length - 1);
      setActiveIndex(newIdx);
      horizontalScrollRef.current?.scrollTo({ x: newIdx * SCREEN_WIDTH, animated: false });
    }
  }, [merchantCarts.length, activeIndex]);

  // Auto-center the active merchant tab in the merchant hub
  useEffect(() => {
    if (merchantCarts.length > 1 && merchantHubScrollRef.current) {
      merchantHubScrollRef.current.scrollTo({
        x: Math.max(0, activeIndex * 130 - (SCREEN_WIDTH / 2 - 65)),
        animated: true,
      });
    }
  }, [activeIndex, merchantCarts.length]);

  // Looping gentle horizontal animation for swipe cue (respects Reduce Motion)
  useEffect(() => {
    if (reduceMotion) {
      swipeAnim.setValue(0);
      return;
    }
    if (activeTab === 'instant' && merchantCarts.length > 1) {
      const anim = Animated.loop(
        Animated.sequence([
          Animated.timing(swipeAnim, {
            toValue: 6,
            duration: 650,
            useNativeDriver: true,
          }),
          Animated.timing(swipeAnim, {
            toValue: -6,
            duration: 650,
            useNativeDriver: true,
          }),
          Animated.timing(swipeAnim, {
            toValue: 0,
            duration: 400,
            useNativeDriver: true,
          }),
          Animated.delay(1200),
        ])
      );
      anim.start();
      return () => anim.stop();
    }
  }, [activeTab, merchantCarts.length, reduceMotion, swipeAnim]);

  // Check if user has dismissed the multi-cart swipe coachmark
  useEffect(() => {
    const checkCoachmark = async () => {
      try {
        const dismissed = await AsyncStorage.getItem('has_dismissed_cart_swipe_guide');
        if (!dismissed) {
          setShowSwipeCoachmark(true);
        }
      } catch {
        setShowSwipeCoachmark(true);
      }
    };
    if (activeTab === 'instant' && merchantCarts.length > 1) {
      checkCoachmark();
    } else {
      setShowSwipeCoachmark(false);
    }
  }, [activeTab, merchantCarts.length]);

  const dismissCoachmark = async () => {
    setShowSwipeCoachmark(false);
    try {
      await AsyncStorage.setItem('has_dismissed_cart_swipe_guide', 'true');
    } catch (e) {
      console.log('Error dismissing swipe guide', e);
    }
  };

  const tbItems = cart?.items || [];
  const [refreshing, setRefreshing] = useState(false);
  const scrollY = useRef(new Animated.Value(0)).current;

  const handleScrollEndDrag = (event: any) => {
    if (event.nativeEvent.contentOffset.y < -80 && !refreshing) {
      onRefresh();
    }
  };

  // Refresh cart on focus
  useFocusEffect(
    useCallback(() => {
      refreshCart();
      refreshCourierCart();
      refreshSystemStatus();
    }, [refreshCart, refreshCourierCart, refreshSystemStatus])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshCart(), refreshCourierCart(), refreshSystemStatus()]);
    setRefreshing(false);
  };

  const executeTryBuyPlacement = async (merchantId: string) => {
    const merchantCart = cart?.merchantCarts?.find(mc => mc.merchantId === merchantId);
    if (!merchantCart || !selectedAddress) return;

    setPlacingOrder(true);
    try {
      const addressId = selectedAddress._id || (selectedAddress as any)?.id;
      const merchantTip = getMerchantTip(merchantId);
      const tipToApply = merchantTip > 0 ? merchantTip : (Number(merchantCart?.totals?.deliveryTip) || 0);
      const result = await createRazorpayOrder(
        addressId,
        tipToApply,
        couponCode || undefined,
        merchantId,
        'online'
      );

      if (result.isFreeOrder) {
        await refreshCart();
        showToast({
          message: `Order #${result.orderId?.slice(-6).toUpperCase()} placed successfully! 🛍️`,
          type: 'success',
        });
        router.replace({
          pathname: '/order-tracking' as any,
          params: { orderId: result.orderId },
        });

        Notifications.scheduleNotificationAsync({
          content: {
            title: 'Order Placed Successfully! 🛍️',
            body: `Your order #${result.orderId?.slice(-6).toUpperCase()} has been confirmed.`,
            data: { orderId: result.orderId },
          },
          trigger: null,
        });
        return;
      }

      const options = {
        description: tipToApply > 0 ? `Try & Buy Delivery Fee + ₹${tipToApply} Tip` : 'Try & Buy Delivery Fee',
        currency: 'INR',
        key: result.key_id,
        amount: result.amount,
        name: 'FlashFits',
        order_id: result.razorpayOrderId,
        prefill: {
          contact: result.contact,
          name: result.name,
          email: result.email,
        },
        theme: { color: tokens.cta.primary },
      };

      const verifyResult = await payUpfront(options, result.orderId);

      if (verifyResult.success) {
        await refreshCart();
        showToast({
          message: `Order #${result.orderId?.slice(-6).toUpperCase()} placed successfully! 🛍️`,
          type: 'success',
        });
        router.replace({
          pathname: '/order-tracking' as any,
          params: { orderId: result.orderId },
        });

        Notifications.scheduleNotificationAsync({
          content: {
            title: 'Order Placed Successfully! 🛍️',
            body: `Your order #${result.orderId?.slice(-6).toUpperCase()} has been confirmed.`,
            data: { orderId: result.orderId },
          },
          trigger: null,
        });
      }
    } catch (error: any) {
      if (error?.code === 'PAYMENT_CANCELLED') {
        showToast({ message: 'Payment cancelled.', type: 'warning' });
      } else {
        const isMaint = error?.response?.data?.isMaintenance;
        const msg = error?.response?.data?.message || error?.message || 'Payment failed. Please try again.';
        const isStockError = 
          error?.response?.data?.code === 'OUT_OF_STOCK' || 
          /out of stock|insufficient stock|left in stock|available stock|no longer available/i.test(msg);

        if (isMaint) {
          showAlert({
            title: maintenanceTitle || 'Maintenance in Progress',
            message: msg,
            type: 'warning',
          });
        } else if (isStockError) {
          showAlert({
            title: 'Item Just Sold Out ⚡',
            message: msg,
            type: 'error',
          });
          refreshCart().catch(() => {});
        } else {
          showToast({ message: msg, type: 'error' });
        }
      }
      setResetSwipeKey(prev => prev + 1);
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleTryBuyPlaceOrder = async (merchantId: string) => {
    if (!isAuthenticated) {
      showAlert({
        title: 'Sign In to Place Order',
        message: 'Please sign in or register with your phone number to place your order.',
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Sign In',
            onPress: () => {
              setReturnUrl('/(app)/cart');
              router.push({
                pathname: '/(auth)',
                params: { returnUrl: '/(app)/cart' },
              });
            },
          },
        ],
      });
      setResetSwipeKey(prev => prev + 1);
      return;
    }

    const merchantCart = cart?.merchantCarts?.find(mc => mc.merchantId === merchantId);
    if (!merchantCart) return;

    if (!selectedAddress) {
      showToast({ message: 'Please select a delivery address.', type: 'warning' });
      setModalVisible(true);
      setResetSwipeKey(prev => prev + 1);
      return;
    }

    if (merchantCart.deliveryDetails?.isEligibleForTryBuy === false) {
      showToast({ message: 'This store is too far for Try & Buy. Please change address.', type: 'warning' });
      setModalVisible(true);
      setResetSwipeKey(prev => prev + 1);
      return;
    }

    if (merchantCart.merchantDetails?.isOnline === false) {
      showToast({ message: 'This store is currently offline.', type: 'error' });
      setResetSwipeKey(prev => prev + 1);
      return;
    }

    const hasOutOfStock = merchantCart.items?.some(
      (item: any) => item.isOutOfStock || (item.stockQuantity !== undefined && item.stockQuantity < item.quantity)
    );
    if (hasOutOfStock) {
      showToast({ message: 'Some items in this cart are out of stock. Please remove them to proceed.', type: 'error' });
      setResetSwipeKey(prev => prev + 1);
      return;
    }

    if (isOrderPlacementEnabled === false) {
      showAlert({
        title: maintenanceTitle || 'Maintenance in Progress',
        message: maintenanceMessage || 'Live ordering is temporarily paused while we prepare for launch. Please check back soon!',
        type: 'warning',
      });
      setResetSwipeKey(prev => prev + 1);
      return;
    }

    // First-time Try & Buy check: display doorstep fitting protocol & guidance modal
    try {
      const hasSeenGuidance = await AsyncStorage.getItem('has_seen_try_buy_guidance');
      if (!hasSeenGuidance) {
        setPendingMerchantId(merchantId);
        setShowTryBuyAgreementModal(true);
        return;
      }
    } catch (e) {
      console.log('Error reading try & buy guidance flag', e);
    }

    await executeTryBuyPlacement(merchantId);
  };

  const handleConfirmTryBuyAgreement = async () => {
    setShowTryBuyAgreementModal(false);
    try {
      await AsyncStorage.setItem('has_seen_try_buy_guidance', 'true');
    } catch (e) {
      console.log('Error storing try & buy guidance flag', e);
    }
    const targetId = pendingMerchantId || currentMerchantCart?.merchantId;
    setPendingMerchantId(null);
    if (targetId) {
      await executeTryBuyPlacement(targetId);
    }
  };

  const handleCancelTryBuyAgreement = () => {
    setShowTryBuyAgreementModal(false);
    setPendingMerchantId(null);
    setResetSwipeKey(prev => prev + 1);
  };

  const handleStandardCheckout = () => {
    if (!isAuthenticated) {
      showAlert({
        title: 'Sign In to Proceed',
        message: 'Please sign in or register with your phone number to proceed to checkout.',
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Sign In',
            onPress: () => {
              setReturnUrl('/(app)/cart');
              router.push({
                pathname: '/(auth)',
                params: { returnUrl: '/(app)/cart' },
              });
            },
          },
        ],
      });
      return;
    }

    if (isOrderPlacementEnabled === false) {
      showAlert({
        title: maintenanceTitle || 'Maintenance in Progress',
        message: maintenanceMessage || 'Live ordering is temporarily paused while we prepare for launch. Please check back soon!',
        type: 'warning',
      });
      return;
    }
    const hasOutOfStock = courierItems?.some(
      (item: any) => item.isOutOfStock || (item.stockQuantity !== undefined && item.stockQuantity < item.quantity)
    );
    if (hasOutOfStock) {
      showToast({ message: 'Some items in your cart are out of stock. Please remove them before checkout.', type: 'error' });
      return;
    }
    if (!selectedAddress) {
      setModalVisible(true);
      return;
    }
    router.push({ pathname: '/checkout', params: { type: 'courier' } } as any);
  };

  const handleMoveToCourier = async (merchantId: string) => {
    try {
      await moveToCourier({ merchantId });
      await refreshCourierCart();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({ message: 'Moved items to Standard Cart.', type: 'success' });
      setActiveTab('standard');
    } catch (error) {
      console.error("Move to courier failed:", error);
      showToast({ message: 'Could not move items to Standard Cart.', type: 'error' });
    }
  };

  const scrollToMerchant = (index: number) => {
    if (index < 0 || index >= merchantCarts.length) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveIndex(index);
    horizontalScrollRef.current?.scrollTo({ x: index * SCREEN_WIDTH, animated: true });
  };

  // Standard (Courier) Cart Data
  const courierItems = courierCart?.items || [];
  const courierTotals = courierCart?.totals;
  const courierAppliedOffers = courierCart?.appliedOffers;
  const couponDiscount = appliedOffers?.totalDiscount || 0;
  const courierTotal = courierTotals?.totalPayable !== undefined
    ? courierTotals.totalPayable
    : (
        courierItems.reduce((acc, item) => acc + (item.price * item.quantity), 0) -
        (courierAppliedOffers?.totalDiscount || 0) +
        (courierAppliedOffers?.freeDelivery ? 0 : (courierItems.length > 0 ? 40 : 0))
      );

  const currentMerchantCart = merchantCarts[activeIndex] || merchantCarts[0];

  const courierMerchant = useMemo(() => {
    if (!courierItems.length) return null;
    const item = courierItems[0];
    const mid = item.merchantId?._id || (typeof item.merchantId === 'string' ? item.merchantId : null);
    const prodName = item.productId?.name;
    const cand1 = item.merchantId?.shopName;
    const cand2 = (item as any).merchantDetails?.shopName;
    const cand3 = (item as any).shopName;
    const cand4 = item.productId?.shopMerchantName;
    const cand5 = item.productId?.merchantId?.shopName;
    const cand6 = item.productId?.shopName;

    const validCandidate = [cand1, cand2, cand3, cand4, cand5, cand6].find(
      (c) => typeof c === 'string' && c.trim() && c.trim() !== prodName && c.trim().toLowerCase() !== 'store'
    );

    const name = validCandidate || cand1 || cand2 || cand3 || 'Store';
    return mid ? { id: mid, shopName: name } : null;
  }, [courierItems]);

  const currentHasOutOfStock = currentMerchantCart?.items?.some(
    (i: any) => i.isOutOfStock || (i.stockQuantity !== undefined && i.stockQuantity < i.quantity)
  );
  const courierHasOutOfStock = courierItems?.some(
    (i: any) => i.isOutOfStock || (i.stockQuantity !== undefined && i.stockQuantity < i.quantity)
  );


  if ((loading || courierLoading) && merchantCarts.length === 0 && courierItems.length === 0) {
    return (
      <View style={styles.centered}>
        <Loader size={60} />
      </View>
    );
  }

  const isUpdating = loading || courierLoading;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={{ backgroundColor: tokens.surface, paddingTop: insets.top }}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Icon name="back" size={22} color={tokens.text.primary} />
          </TouchableOpacity>
          <ThemedText type="subtitle" style={styles.headerTitle} accessibilityRole="header">Shopping Cart</ThemedText>
          <TouchableOpacity
            onPress={() => {
              if (activeTab === 'instant') {
                if (currentMerchantCart) {
                  const storeName = getMerchantShopName(currentMerchantCart);
                  showAlert({
                    title: `Clear ${storeName} Cart?`,
                    message: `Remove all items from ${storeName} in your Try & Buy bag?`,
                    type: 'warning',
                    buttons: [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Clear',
                        style: 'destructive',
                        onPress: () => clearCart(currentMerchantCart.merchantId),
                      },
                    ],
                  });
                }
              } else {
                showAlert({
                  title: 'Clear Cart?',
                  message: 'Remove all items from your standard cart?',
                  type: 'warning',
                  buttons: [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Clear',
                      style: 'destructive',
                      onPress: () => clearCourierCart(),
                    },
                  ],
                });
              }
            }}
            disabled={(activeTab === 'instant' ? merchantCarts : courierItems).length === 0}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={
              activeTab === 'instant' && currentMerchantCart
                ? `Clear ${getMerchantShopName(currentMerchantCart)} cart`
                : 'Clear cart'
            }
            accessibilityState={{
              disabled: (activeTab === 'instant' ? merchantCarts : courierItems).length === 0,
            }}
          >
            <Text style={[styles.clearText, { color: (activeTab === 'instant' ? merchantCarts : courierItems).length > 0 ? tokens.status.err : tokens.text.faint }]}>Clear</Text>
          </TouchableOpacity>
        </View>

        {/* Tab Switcher */}
        <View style={styles.tabContainer} accessibilityRole="tablist">
          <TouchableOpacity
            style={[styles.tab, activeTab === 'instant' && { ...styles.activeTab, borderBottomColor: tokens.cta.primary }]}
            onPress={() => setActiveTab('instant')}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === 'instant' }}
            accessibilityLabel={`Try and Buy, ${merchantCarts.length} ${merchantCarts.length === 1 ? 'store' : 'stores'}`}
          >
            <Icon name="flash" size={16} color={activeTab === 'instant' ? tokens.text.primary : tokens.text.secondary} variant="filled" />
            <Text style={[styles.tabText, activeTab === 'instant' && { color: tokens.text.primary, fontWeight: '800' }]}>Try & Buy</Text>
            {merchantCarts.length > 0 && <View style={[styles.badge, { backgroundColor: activeTab === 'instant' ? tokens.cta.primary : tokens.text.secondary }]}><Text style={styles.badgeText}>{merchantCarts.length}</Text></View>}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === 'standard' && { ...styles.activeTab, borderBottomColor: tokens.cta.primary }]}
            onPress={() => setActiveTab('standard')}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === 'standard' }}
            accessibilityLabel={`Standard Cart, ${courierItems.length} ${courierItems.length === 1 ? 'item' : 'items'}`}
          >
            <Icon name="cart" size={18} color={activeTab === 'standard' ? tokens.text.primary : tokens.text.secondary} variant="filled" />
            <Text style={[styles.tabText, activeTab === 'standard' && { color: tokens.text.primary, fontWeight: '800' }]}>Standard</Text>
            {courierItems.length > 0 && <View style={[styles.badge, { backgroundColor: activeTab === 'standard' ? tokens.cta.primary : tokens.text.secondary }]}><Text style={styles.badgeText}>{courierItems.length}</Text></View>}
          </TouchableOpacity>
        </View>

        {/* Merchant Hub (Enhanced Store Switcher) - Only for Instant Cart */}
        {activeTab === 'instant' && merchantCarts.length > 1 && (
          <View style={styles.merchantHubContainer}>
            {/* Store Tabs Horizontal Scroll */}
            <ScrollView
              ref={merchantHubScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              accessibilityRole="tablist"
              contentContainerStyle={[
                styles.merchantTabsContent,
                merchantCarts.length <= 2 && { flex: 1, justifyContent: 'center' }
              ]}
            >
              {merchantCarts.map((mc, index) => {
                const isActive = activeIndex === index;
                const shopName = getMerchantShopName(mc);
                const itemCount = mc.items?.reduce((sum: number, i: any) => sum + (i.quantity || 1), 0) || 0;
                const logoUri = mc.merchantDetails?.logo?.url || mc.merchantDetails?.logo;

                return (
                  <TouchableOpacity
                    key={mc.merchantId}
                    onPress={() => scrollToMerchant(index)}
                    activeOpacity={0.8}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isActive }}
                    accessibilityLabel={`${shopName}, ${itemCount} ${itemCount === 1 ? 'item' : 'items'}, store ${index + 1} of ${merchantCarts.length}`}
                    style={[
                      styles.storeTabChip,
                      isActive ? styles.storeTabChipActive : styles.storeTabChipInactive,
                    ]}
                  >
                    <View style={[
                      styles.storeChipLogoContainer,
                      isActive ? styles.storeChipLogoContainerActive : styles.storeChipLogoContainerInactive
                    ]}>
                      {mc.merchantId === 'flashmart' ? (
                        <Image
                          source={logo}
                          style={styles.storeChipLogo}
                          contentFit="contain"
                          accessible={false}
                          accessibilityElementsHidden
                          importantForAccessibility="no"
                        />
                      ) : logoUri ? (
                        <Image
                          source={{ uri: optimizeCloudinaryUrl(logoUri, 'THUMB') }}
                          style={styles.storeChipLogo}
                          contentFit="contain"
                          accessible={false}
                          accessibilityElementsHidden
                          importantForAccessibility="no"
                        />
                      ) : (
                        <Icon name="store" size={12} color={isActive ? tokens.cta.onPrimary : tokens.text.secondary} variant="filled" />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.storeChipName,
                        isActive ? styles.storeChipNameActive : styles.storeChipNameInactive,
                      ]}
                      numberOfLines={1}
                    >
                      {shopName}
                    </Text>
                    <View style={[
                      styles.storeChipBadge,
                      isActive ? styles.storeChipBadgeActive : styles.storeChipBadgeInactive,
                    ]}>
                      <Text style={[
                        styles.storeChipBadgeText,
                        isActive ? styles.storeChipBadgeTextActive : styles.storeChipBadgeTextInactive,
                      ]}>
                        {itemCount}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Coachmark Banner */}
            {showSwipeCoachmark && (
              <View style={styles.coachmarkCard}>
                <View style={styles.coachmarkLeft}>
                  <View style={styles.coachmarkIconWrap}>
                    <Animated.View style={{ transform: [{ translateX: swipeAnim }] }}>
                      <MaterialCommunityIcons name="gesture-swipe-horizontal" size={18} color={tokens.brand.dark} />
                    </Animated.View>
                  </View>
                  <View style={styles.coachmarkTextContainer}>
                    <View style={styles.coachmarkTitleRow}>
                      <Text style={styles.coachmarkTitle}>
                        Separate Carts ({merchantCarts.length} Stores)
                      </Text>
                      <View style={styles.newBadge}>
                        <Text style={styles.newBadgeText}>GUIDE</Text>
                      </View>
                    </View>
                    <Text style={styles.coachmarkDesc}>
                      Swipe sideways or tap store tabs to switch between your store carts.
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.coachmarkCloseBtn}
                  onPress={dismissCoachmark}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss multi-store cart guide"
                >
                  <Icon name="close" size={16} color={tokens.text.secondary} />
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </View>


      {/* Main Content */}
      <View style={{ flex: 1 }}>
        {activeTab === 'instant' ? (
          merchantCarts.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={[styles.emptyIconContainer, { backgroundColor: tokens.brand.soft }]}>
                <Icon name="flash" size={60} color={tokens.brand.dark} />
              </View>
              <ThemedText style={styles.emptyTitle}>Your Try & Buy Cart is Empty!</ThemedText>
              <Text style={styles.emptyDesc}>Just minutes, just fashion! Add items from nearby stores to try them at home before you buy.</Text>
              <TouchableOpacity
                style={[styles.exploreButton, { backgroundColor: tokens.cta.primary }]}
                onPress={() => router.push('/(tabs)' as any)}
                accessibilityRole="button"
                accessibilityLabel="Explore Nearby Shops"
              >
                <Text style={styles.exploreText}>Explore Nearby Shops</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView
              ref={horizontalScrollRef}
              style={{ flex: 1 }}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              onMomentumScrollEnd={(e) => {
                const index = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
                if (index !== activeIndex && index >= 0 && index < merchantCarts.length) {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setActiveIndex(index);
                }
              }}
            >
              {merchantCarts.map((mc, index) => {
                const mTotals = mc.totals;
                const mOffers = mc.appliedOffers;
                const isOffline = mc.merchantDetails?.isOnline === false;
                const isEligible = !selectedAddress ? true : mc.deliveryDetails?.isEligibleForTryBuy !== false;
                const deliveryEstimate = getDeliveryEstimate(mc);

                const itemSubtotal = Math.round(Number(mTotals?.subtotal || 0));
                const itemMrpTotal = Math.round(Number(mTotals?.mrpTotal || 0));
                const productDiscount = Math.max(0, itemMrpTotal - itemSubtotal);
                const offerDiscount = Math.round(Number(mOffers?.totalDiscount || 0));
                const discountedItemsTotal = Math.max(0, itemSubtotal - offerDiscount);
                const rawDeliveryCharge = Math.round(Number(mTotals?.rawDeliveryCharge || mTotals?.totalDeliveryCharge || 0));
                const isFreeDelivery = Boolean(mOffers?.freeDelivery || mTotals?.freeDelivery);
                const isFreeReturn = Boolean(mOffers?.freeReturn || mOffers?.freeDelivery || mTotals?.freeReturn || mTotals?.freeDelivery);
                const isFreeWaiting = Boolean(mOffers?.freeWaiting || mOffers?.freeDelivery || mTotals?.freeWaiting || mTotals?.freeDelivery);
                const deliveryFee = isFreeDelivery ? 0 : rawDeliveryCharge;
                const rawReturnFee = Math.round(Number(mTotals?.rawReturnCharge || mTotals?.totalReturnCharge || 0));
                const returnFee = isFreeReturn ? 0 : rawReturnFee;
                const merchantTip = getMerchantTip(mc.merchantId);
                const tipAmount = Math.round(merchantTip > 0 ? merchantTip : Number(mTotals?.deliveryTip || 0));
                const estimatedMaxTotal = discountedItemsTotal + deliveryFee + returnFee + tipAmount;
                const totalSavings = (itemMrpTotal > itemSubtotal ? productDiscount : 0) + offerDiscount + (isFreeDelivery ? rawDeliveryCharge : 0) + (isFreeReturn ? rawReturnFee : 0);
                const usedTbSlots = (mc.items || []).reduce((sum: number, i: any) => {
                  const catName = (i.productId?.categoryId?.name || i.productId?.category?.name || '').toLowerCase();
                  return sum + (Number(i.quantity) || 1) * (catName === 'footwear' ? 2 : 1);
                }, 0);

                return (
                  <View key={mc.merchantId} style={{ width: SCREEN_WIDTH, flex: 1 }}>
                    <PremiumRefreshWrapper
                      scrollY={scrollY}
                      refreshing={refreshing}
                      onRefresh={onRefresh}
                    >
                      <Animated.ScrollView
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={styles.slideContent}
                        scrollEventThrottle={16}
                        keyboardShouldPersistTaps="handled"
                      >
                        {/* Maintenance Notice Banner */}
                        {isOrderPlacementEnabled === false && (
                          <View style={styles.maintenanceBanner}>
                            <View style={styles.maintenanceHeaderRow}>
                              <View style={styles.maintenanceIconCircle}>
                                <Icon name="construct-outline" size={18} color={tokens.status.warn} />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.maintenanceTitle}>{maintenanceTitle || 'Under Maintenance'}</Text>
                                <Text style={styles.maintenanceText}>
                                  {maintenanceMessage || 'We are currently gearing up for launch! Live ordering is temporarily paused. Please check back soon.'}
                                </Text>
                              </View>
                            </View>
                          </View>
                        )}

                        {/* Delivery Address & Live Delivery Estimate Header Card */}
                        <TouchableOpacity
                          style={[
                            styles.addressHeaderCard,
                            !selectedAddress && styles.addressHeaderCardUnselected,
                          ]}
                          activeOpacity={0.8}
                          onPress={() => setModalVisible(true)}
                          accessibilityRole="button"
                          accessibilityLabel={
                            selectedAddress
                              ? `Delivery in approximately ${deliveryEstimate.estimatedTime} minutes to ${selectedAddress.addressType || ''} ${selectedAddress.addressLine1 || (selectedAddress as any)?.street || selectedAddress.city || 'Saved Address'}`
                              : 'Select delivery address to get estimated delivery time'
                          }
                          accessibilityHint="Opens address selector"
                        >
                          <View style={styles.addressHeaderLeft}>
                            <View style={[
                              styles.addressIconCircle,
                              { backgroundColor: selectedAddress ? tokens.status.okSoft : tokens.status.warnSoft }
                            ]}>
                              <Icon
                                name={selectedAddress ? 'flash' : 'pin'}
                                size={18}
                                color={selectedAddress ? tokens.status.ok : tokens.status.warn}
                                variant="filled"
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <Text style={[
                                  styles.addressSubHeader,
                                  selectedAddress && { color: tokens.status.ok, fontWeight: '700' },
                                  !selectedAddress && { color: tokens.status.warn }
                                ]}>
                                  {selectedAddress
                                    ? `Delivery in ~${deliveryEstimate.estimatedTime} mins`
                                    : 'Delivery Address'}
                                </Text>
                                {selectedAddress && deliveryEstimate.distanceText && (
                                  <View style={styles.distanceBadge}>
                                    <Text style={styles.distanceBadgeText}>{deliveryEstimate.distanceText} away</Text>
                                  </View>
                                )}
                              </View>
                              <Text
                                style={[
                                  styles.addressMainText,
                                  !selectedAddress && { color: tokens.status.warn, fontWeight: '700' }
                                ]}
                                numberOfLines={1}
                              >
                                {selectedAddress
                                  ? `${selectedAddress.addressType ? selectedAddress.addressType.toUpperCase() + ': ' : ''}${selectedAddress.addressLine1 || (selectedAddress as any)?.street || selectedAddress.city || 'Saved Address'}`
                                  : 'Select address to get estimated delivery time'}
                              </Text>
                            </View>
                          </View>
                          <View style={[
                            styles.changePill,
                            !selectedAddress
                              ? { borderColor: tokens.status.warn, backgroundColor: tokens.status.warnSoft }
                              : { borderColor: tokens.border, backgroundColor: tokens.bg }
                          ]}>
                            <Text style={[
                              styles.changePillText,
                              { color: selectedAddress ? tokens.text.primary : tokens.status.warn, fontWeight: '700' }
                            ]}>
                              {selectedAddress ? 'Change' : 'Select'}
                            </Text>
                            <Icon
                              name="fwd"
                              size={14}
                              color={selectedAddress ? tokens.text.secondary : tokens.status.warn}
                            />
                          </View>
                        </TouchableOpacity>

                        {/* Merchant Header Branding */}
                        <TouchableOpacity
                          style={styles.brandingHeader}
                          activeOpacity={0.7}
                          onPress={() => router.push(`/merchant/${mc.merchantId}` as any)}
                          accessibilityRole="button"
                          accessibilityLabel={`${getMerchantShopName(mc)}, ${usedTbSlots} of 6 Try and Buy slots used`}
                          accessibilityHint="Opens store page"
                        >
                          <View style={styles.brandingInfo}>
                            <View style={styles.brandingTitleRow}>
                              <Text style={styles.brandingShopName} numberOfLines={1}>{getMerchantShopName(mc)}</Text>
                              <View style={styles.slotCountBadge}>
                                <Text style={styles.slotCountBadgeText}>{usedTbSlots}/6 slots</Text>
                              </View>
                            </View>
                            <View style={styles.brandingStatusRow}>
                              {!selectedAddress ? (
                                <TouchableOpacity
                                  style={styles.selectAddressEtaPill}
                                  onPress={() => setModalVisible(true)}
                                  activeOpacity={0.7}
                                  accessibilityRole="button"
                                  accessibilityLabel="Select address for delivery time"
                                >
                                  <Icon name="clock" size={11} color={tokens.status.warn} />
                                  <Text style={styles.selectAddressEtaText}>Select address for delivery time</Text>
                                </TouchableOpacity>
                              ) : !isEligible ? (
                                <Text style={[styles.statusTag, { color: tokens.status.warn, backgroundColor: tokens.status.warnSoft }]}>
                                  Too Far {deliveryEstimate.distanceText ? `(${deliveryEstimate.distanceText})` : ''}
                                </Text>
                              ) : isOffline ? (
                                <View style={{ gap: 4, alignItems: 'flex-start' }}>
                                  <Text style={[styles.statusTag, { color: tokens.status.err, backgroundColor: tokens.status.errSoft }]}>Shop Closed</Text>
                                  <Text style={[styles.statusTag, { color: tokens.status.err, backgroundColor: tokens.surface, fontSize: 10 }]}>Reopens tomorrow at 9 AM</Text>
                                </View>
                              ) : (
                                <>
                                  <Text style={[styles.statusTag, { color: tokens.status.ok, backgroundColor: tokens.status.okSoft }]}>Try & Buy</Text>
                                  <View style={styles.brandingEtaRow}>
                                    <Icon name="flash" size={11} color={tokens.status.ok} variant="filled" />
                                    <Text style={styles.brandingMins}>
                                      ~{deliveryEstimate.estimatedTime} mins {deliveryEstimate.distanceText ? `(${deliveryEstimate.distanceText})` : ''}
                                    </Text>
                                  </View>
                                </>
                              )}
                            </View>
                          </View>
                          <Image
                            source={mc.merchantId === 'flashmart' ? logo : { uri: optimizeCloudinaryUrl(mc.merchantDetails?.logo?.url || mc.merchantDetails?.logo, 'THUMB') }}
                            style={styles.brandingLogo}
                            contentFit="contain"
                            accessibilityIgnoresInvertColors
                            accessible={false}
                            accessibilityElementsHidden
                            importantForAccessibility="no"
                          />
                        </TouchableOpacity>

                        {!isEligible && (
                          <View style={styles.warningBanner}>
                            <View style={styles.warningHeaderRow}>
                              <Icon name="pin" size={24} color={tokens.status.warn} />
                              <View style={{ flex: 1 }}>
                                <Text style={[styles.warningTitle, { fontFamily: Typography.fontFamily.bold }]}>You&apos;re a bit far from this store</Text>
                                <Text style={[styles.warningText, { fontFamily: Typography.fontFamily.medium }]}>
                                  This store is too far for Try & Buy delivery at your current location. To proceed, please select a closer address or move these items to the standard cart.
                                </Text>
                              </View>
                            </View>
                            <View style={styles.warningActionsContainer}>
                              <TouchableOpacity
                                style={[styles.warningActionButton, styles.changeAddressButton]}
                                onPress={() => setModalVisible(true)}
                                accessibilityRole="button"
                                accessibilityLabel="Change Address"
                              >
                                <Icon name="map-outline" size={16} color={tokens.text.primary} />
                                <Text style={[styles.warningActionButtonText, { fontFamily: Typography.fontFamily.bold }]}>Change Address</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[styles.warningActionButton, styles.moveToCourierButton, { backgroundColor: tokens.cta.primary }]}
                                onPress={() => handleMoveToCourier(mc.merchantId)}
                                accessibilityRole="button"
                                accessibilityLabel={`Move ${mc.merchantDetails?.name || 'store'} items to Courier cart`}
                              >
                                <Icon name="swap-horizontal-outline" size={16} color={tokens.cta.onPrimary} />
                                <Text style={[styles.warningActionButtonText, { color: tokens.cta.onPrimary, fontFamily: Typography.fontFamily.bold }]}>Move to Courier</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        )}

                        {isEligible && isOffline && (
                          <View style={[styles.warningBanner, { backgroundColor: tokens.status.errSoft, borderColor: tokens.status.err }]}>
                            <View style={styles.warningHeaderRow}>
                              <Icon name="moon-outline" size={24} color={tokens.status.err} />
                              <View style={{ flex: 1 }}>
                                <Text style={[styles.warningTitle, { color: tokens.status.err, fontFamily: Typography.fontFamily.bold }]}>Merchant is Offline</Text>
                                <Text style={[styles.warningText, { color: tokens.status.err, fontFamily: Typography.fontFamily.medium }]}>
                                  This store is currently offline. You can keep these items in your Try & Buy cart, and checkout when the store is back online.
                                </Text>
                              </View>
                            </View>
                          </View>
                        )}

                        {/* Try & Buy Tip: Add multiple sizes */}
                        <View style={styles.tryMultipleSizesBanner}>
                          <Icon name="sparkle" size={13} color={tokens.brand.dark} variant="filled" />
                          <Text style={styles.tryMultipleSizesText}>
                            <Text style={styles.tryMultipleSizesBold}>Try & Buy Tip:</Text> Add multiple sizes to try at home and keep what fits best!
                          </Text>
                        </View>

                        {/* Items */}
                        <View style={styles.itemsContainer}>
                          {mc.items.map((item: any) => (
                            <CartItem key={item._id} item={item} />
                          ))}
                        </View>

                        {isEligible && mc.merchantId !== 'flashmart' && (
                          <TouchableOpacity
                            style={styles.switchToCourierRow}
                            onPress={() => handleMoveToCourier(mc.merchantId)}
                            activeOpacity={0.7}
                            accessibilityRole="button"
                            accessibilityLabel={`Move ${mc.merchantDetails?.name || 'store'} items to Standard Courier cart`}
                          >
                            <Icon name="swap-horizontal-outline" size={14} color={tokens.text.secondary} />
                            <Text style={styles.switchToCourierText}>
                              Prefer direct delivery? <Text style={styles.switchToCourierLink}>Move to Standard Cart</Text>
                            </Text>
                          </TouchableOpacity>
                        )}

                        {/* Coupon & Offers Section */}
                        <CouponInput
                          cartContext={{
                            items: mc.items,
                            subtotal: mTotals?.subtotal,
                            merchantTotals: (mc.items || []).reduce((acc: Record<string, number>, item: any) => {
                              const mid = item.merchantId?._id || item.merchantId || mc.merchantId;
                              if (mid) {
                                acc[String(mid)] = (acc[String(mid)] || 0) + ((item.price || 0) * (item.quantity || 1));
                              }
                              return acc;
                            }, mc.merchantId ? { [mc.merchantId]: mTotals?.subtotal || 0 } : {}),
                          }}
                          themeColor={tokens.cta.primary}
                          orderType="try_and_buy"
                          appliedOffersData={mc.appliedOffers}
                        />


                        {/* Tip Section */}
                        <View style={styles.slideTipSection}>
                          <Text style={styles.tipSectionTitle}>Tip your Delivery Partner</Text>
                          <Text style={styles.tipSectionSub}>100% goes to your rider after doorstep trial</Text>
                          <View style={styles.tipRow}>
                            {[10, 20, 50].map((amount) => {
                              const isSelected = merchantTip === amount;
                              return (
                                <TouchableOpacity
                                  key={amount}
                                  style={[
                                    styles.tipPill,
                                    isSelected && { borderColor: tokens.cta.primary, backgroundColor: tokens.cta.primary }
                                  ]}
                                  onPress={() => setMerchantTip(mc.merchantId, isSelected ? 0 : amount)}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: isSelected }}
                                  accessibilityLabel={`Tip ₹${amount} to delivery partner`}
                                >
                                  <Text style={[styles.tipPillText, isSelected && { color: tokens.cta.onPrimary, fontWeight: '800' }]}>₹{amount}</Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </View>


                        {/* Detailed Bill Summary */}
                        <View style={styles.premiumBill}>
                          <View style={styles.billHeaderRow}>
                            <Text style={styles.billTitle} accessibilityRole="header">Bill Summary</Text>
                            <View style={styles.tbTagBadge}>
                              <Icon name="flash" size={10} color={tokens.brand.dark} variant="filled" />
                              <Text style={styles.tbTagBadgeText}>TRY & BUY</Text>
                            </View>
                          </View>

                          {/* MRP & Product Discount (if available) */}
                          {itemMrpTotal > itemSubtotal && (
                            <>
                              <View style={styles.billRow}>
                                <Text style={styles.billLabel}>Total MRP</Text>
                                <Text style={styles.billMrpValue}>₹{itemMrpTotal}</Text>
                              </View>
                              <View style={styles.billRow}>
                                <Text style={[styles.billLabel, { color: tokens.status.ok, fontWeight: '600' }]}>Product Discount</Text>
                                <Text style={[styles.billValue, { color: tokens.status.ok, fontWeight: '700' }]}>- ₹{productDiscount}</Text>
                              </View>
                            </>
                          )}

                          {/* Item Subtotal */}
                          <View style={styles.billRow}>
                            <Text style={styles.billLabel}>Item Total</Text>
                            <Text style={styles.billValue}>₹{itemSubtotal}</Text>
                          </View>

                          {/* Coupon / Offer Discount */}
                          {offerDiscount > 0 && (
                            <View style={styles.billRow}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Icon name="tag" size={12} color={tokens.status.ok} variant="filled" />
                                <Text style={[styles.billLabel, { color: tokens.status.ok, fontWeight: '600' }]}>Offer Applied</Text>
                              </View>
                              <Text style={[styles.billValue, { color: tokens.status.ok, fontWeight: '700' }]}>- ₹{offerDiscount}</Text>
                            </View>
                          )}

                          {offerDiscount > 0 && (
                            <View style={[styles.billRow, styles.subtotalAfterOfferRow]}>
                              <Text style={[styles.billLabel, { fontWeight: '700', color: tokens.text.primary }]}>Items Subtotal</Text>
                              <Text style={[styles.billValue, { fontWeight: '800' }]}>₹{discountedItemsTotal}</Text>
                            </View>
                          )}

                          <View style={styles.billDivider} />

                          {/* Logistics / Delivery Breakdown */}
                          {isEligible && (
                            <>
                              {/* Delivery Partner Fee */}
                              <View style={styles.billRow}>
                                <View style={styles.billLabelGroup}>
                                  <Text style={styles.billLabel}>Delivery Partner Fee</Text>
                                  {isFreeDelivery && (
                                    <View style={styles.freeBadge}>
                                      <Text style={styles.freeBadgeText}>OFFER</Text>
                                    </View>
                                  )}
                                </View>
                                <View style={styles.billValueGroup}>
                                  {isFreeDelivery && rawDeliveryCharge > 0 && (
                                    <Text style={styles.strikethroughPrice}>₹{rawDeliveryCharge}</Text>
                                  )}
                                  <Text style={[styles.billValue, isFreeDelivery && { color: tokens.status.ok, fontWeight: '700' }]}>
                                    {isFreeDelivery ? 'FREE' : `₹${deliveryFee}`}
                                  </Text>
                                </View>
                              </View>

                              {/* Return Handling Fee */}
                              <View style={styles.billRow}>
                                <View style={styles.billLabelGroup}>
                                  <Text style={styles.billLabel}>Doorstep Return Handling</Text>
                                  {isFreeReturn && (
                                    <View style={styles.freeBadge}>
                                      <Text style={styles.freeBadgeText}>OFFER</Text>
                                    </View>
                                  )}
                                </View>
                                <View style={styles.billValueGroup}>
                                  {isFreeReturn && rawReturnFee > 0 && (
                                    <Text style={styles.strikethroughPrice}>₹{rawReturnFee}</Text>
                                  )}
                                  <Text style={[styles.billValue, isFreeReturn && { color: tokens.status.ok, fontWeight: '700' }]}>
                                    {isFreeReturn ? 'FREE' : `₹${returnFee}`}
                                  </Text>
                                </View>
                              </View>
                              {isFreeReturn ? (
                                <Text style={[styles.billSubText, { color: tokens.status.ok, fontWeight: '600' }]}>* 100% free returns with offer</Text>
                              ) : (
                                <Text style={styles.billSubText}>* 100% waived if all items are kept</Text>
                              )}

                              {/* Rider Waiting Time Fee */}
                              <View style={styles.billRow}>
                                <View style={styles.billLabelGroup}>
                                  <Text style={styles.billLabel}>Rider Trial Waiting Time</Text>
                                  {isFreeWaiting && (
                                    <View style={[styles.freeBadge, { backgroundColor: tokens.brand.soft }]}>
                                      <Text style={[styles.freeBadgeText, { color: tokens.brand.dark }]}>FREE</Text>
                                    </View>
                                  )}
                                </View>
                                <Text style={[styles.billValue, styles.billValueShrink, isFreeWaiting && { color: tokens.status.ok, fontWeight: '700' }]}>
                                  {isFreeWaiting ? 'FREE (Est. 20 mins)' : '10 mins free'}
                                </Text>
                              </View>

                              {/* Rider Tip */}
                              {tipAmount > 0 && (
                                <View style={styles.billRow}>
                                  <Text style={styles.billLabel}>Rider Tip</Text>
                                  <Text style={styles.billValue}>₹{tipAmount}</Text>
                                </View>
                              )}

                              <View style={styles.billDivider} />
                            </>
                          )}

                          {/* Total Payable Summary (Zero upfront confusion) */}
                          <View style={[styles.billRow, { alignItems: 'flex-start', marginTop: 4 }]}>
                            <View style={{ flex: 1, paddingRight: 8 }}>
                              <Text style={styles.grandTotalLabel}>Estimated Total</Text>
                              <Text style={styles.grandTotalSubtext}>
                                Pay after trial for items you decide to keep
                              </Text>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                              <Text style={[styles.grandTotalValue, { color: tokens.text.primary }]}>
                                ₹{estimatedMaxTotal}
                              </Text>
                              <Text style={styles.maxCapText}>Max order value</Text>
                            </View>
                          </View>

                          {/* Savings Banner */}
                          {totalSavings > 0 && (
                            <View style={styles.savingsBanner}>
                              <Icon name="sparkle" size={14} color={tokens.status.ok} variant="filled" />
                              <Text style={styles.savingsBannerText}>
                                You are saving ₹{totalSavings} on this order!
                              </Text>
                            </View>
                          )}

                          {/* Try & Buy Experience Cards */}
                          <View style={styles.tbExperienceCard}>
                            <View style={styles.tbStepItem}>
                              <View style={styles.tbStepIcon}>
                                <Icon name="shirt" size={13} color={tokens.brand.dark} />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.tbStepTitle}>Try at Home</Text>
                                <Text style={styles.tbStepDesc}>15-20 min doorstep trial before paying</Text>
                              </View>
                            </View>
                            <View style={styles.tbStepItem}>
                              <View style={styles.tbStepIcon}>
                                <Icon name="card" size={13} color={tokens.status.ok} />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.tbStepTitle}>Pay Post-Trial</Text>
                                <Text style={styles.tbStepDesc}>UPI, Card, or Cash only for what you keep</Text>
                              </View>
                            </View>
                            <View style={[styles.tbStepItem, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                              <View style={styles.tbStepIcon}>
                                <Icon name="repeat-outline" size={13} color={tokens.status.warn} />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.tbStepTitle}>Instant Return</Text>
                                <Text style={styles.tbStepDesc}>Hand unwanted items back to rider immediately</Text>
                              </View>
                            </View>

                            <TouchableOpacity
                              style={styles.tbRulesBtn}
                              onPress={() => {
                                setPendingMerchantId(null);
                                setShowTryBuyAgreementModal(true);
                              }}
                              activeOpacity={0.7}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              accessibilityRole="button"
                              accessibilityLabel="View Doorstep Trial Rules and Guidance"
                            >
                              <Icon name="info" size={15} color={tokens.brand.dark} />
                              <Text style={[styles.tbRulesBtnText, { color: tokens.brand.dark }]}>View Doorstep Trial Rules & Guidance</Text>
                              <Icon name="fwd" size={14} color={tokens.brand.dark} />
                            </TouchableOpacity>
                          </View>
                        </View>

                        {/* More Products from Merchant Section (placed after Bill Summary) */}
                        <View style={{ marginTop: 14 }}>
                          <MerchantMoreProducts
                            merchantId={mc.merchantId}
                            shopName={getMerchantShopName(mc)}
                            cartProductIds={mc.items.map((i: any) => i.productId?._id || i.productId || i._id)}
                            isOnline={mc.merchantDetails?.isOnline !== false}
                            isNearby={mc.deliveryDetails?.isEligibleForTryBuy !== false}
                            isWarehouse={
                              mc.merchantId === 'flashmart' ||
                              mc.merchantId === 'ff-warehouse-hub' ||
                              mc.merchantId === 'warehouse' ||
                              !!mc.merchantDetails?.isWarehouse
                            }
                          />
                        </View>

                        <BrandFooter />
                      </Animated.ScrollView>
                    </PremiumRefreshWrapper>
                  </View>
                );
              })}
            </ScrollView>
          )
        ) : (
          /* Standard Cart Section */
          courierItems.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={[styles.emptyIconContainer, { backgroundColor: tokens.brand.soft }]}>
                <Icon name="cart" size={60} color={tokens.brand.dark} />
              </View>
              <ThemedText style={styles.emptyTitle}>Your Shopping Cart{'\n'}is Empty</ThemedText>
              <Text style={styles.emptyDesc}>Find your next favorite outfit. Explore our latest arrivals and exclusive collections today.</Text>
              <TouchableOpacity
                style={[styles.exploreButton, { backgroundColor: tokens.cta.primary }]}
                onPress={() => router.push('/(tabs)/explore' as any)}
                accessibilityRole="button"
                accessibilityLabel="Explore Now"
              >
                <Text style={styles.exploreText}>Explore Now</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <PremiumRefreshWrapper
              scrollY={scrollY}
              refreshing={refreshing}
              onRefresh={onRefresh}
            >
              <Animated.ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.standardContent}
                scrollEventThrottle={16}
                keyboardShouldPersistTaps="handled"
              >
                {/* Maintenance Notice Banner */}
                {isOrderPlacementEnabled === false && (
                  <View style={styles.maintenanceBanner}>
                    <View style={styles.maintenanceHeaderRow}>
                      <View style={styles.maintenanceIconCircle}>
                        <Icon name="construct-outline" size={18} color={tokens.status.warn} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.maintenanceTitle}>{maintenanceTitle || 'Under Maintenance'}</Text>
                        <Text style={styles.maintenanceText}>
                          {maintenanceMessage || 'We are currently gearing up for launch! Live ordering is temporarily paused. Please check back soon.'}
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                <View style={styles.standardBanner}>
                  <MaterialCommunityIcons name="truck-delivery" size={20} color={tokens.brand.dark} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.standardBannerText}>Standard delivery across India • Flat ₹40</Text>
                    <Text style={styles.standardBannerSubText}>
                      {selectedAddress
                        ? `Estimated delivery to ${selectedAddress.city || (selectedAddress as any)?.street || 'Saved Address'} in 2-4 business days`
                        : 'Select address to get estimated delivery time'}
                    </Text>
                  </View>
                  {!selectedAddress && (
                    <TouchableOpacity
                      style={styles.standardSelectAddressBtn}
                      onPress={() => setModalVisible(true)}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel="Select delivery address"
                    >
                      <Text style={styles.standardSelectAddressBtnText}>Select</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Multiple Sizes Tip */}
                <View style={styles.tryMultipleSizesBanner}>
                  <Icon name="sparkle" size={13} color={tokens.brand.dark} variant="filled" />
                  <Text style={styles.tryMultipleSizesText}>
                    <Text style={styles.tryMultipleSizesBold}>Shopping Tip:</Text> You can add multiple sizes of an item to your bag!
                  </Text>
                </View>

                <View style={styles.itemsContainer}>
                  {courierItems.map((item) => (
                    <CartItem key={item._id} item={item} isCourier={true} />
                  ))}
                </View>

                {/* Coupon & Offers Section */}
                <CouponInput
                  cartContext={{
                    items: courierItems,
                    subtotal: courierTotals?.subtotal || 0,
                    merchantTotals: courierItems.reduce((acc: Record<string, number>, item: any) => {
                      const mid = item.merchantId?._id || item.merchantId || 'unknown';
                      acc[mid] = (acc[mid] || 0) + ((item.price || 0) * (item.quantity || 1));
                      return acc;
                    }, {}),
                  }}
                  themeColor={tokens.cta.primary}
                  orderType="courier"
                  appliedOffersData={courierAppliedOffers}
                />

                <View style={styles.logisticsNote}>
                  <Icon name="info" size={18} color={tokens.text.secondary} variant="filled" />
                  <Text style={styles.logisticsNoteText}>
                    Standard delivery does not include the &apos;Try &amp; Buy&apos; option. Logistics are managed by our retail partners directly. {'\n'}Note: Cash on Delivery (COD) is not available.
                  </Text>
                </View>

                <View style={styles.summaryCard}>
                  <Text style={styles.billTitle} accessibilityRole="header">Order Summary</Text>
                  <View style={styles.billRow}><Text style={styles.billLabel}>Item Total</Text><Text style={styles.billValue}>₹{courierTotals?.subtotal || 0}</Text></View>
                  {courierAppliedOffers?.totalDiscount > 0 && <View style={styles.billRow}><Text style={[styles.billLabel, { color: tokens.status.ok, fontWeight: '700' }]}>Offer Applied</Text><Text style={[styles.billValue, { color: tokens.status.ok, fontWeight: '700' }]}>- ₹{courierAppliedOffers.totalDiscount}</Text></View>}
                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>Delivery Fee</Text>
                    <Text style={[styles.billValue, courierAppliedOffers?.freeDelivery && { color: tokens.status.ok, fontWeight: '700' }]}>
                      {courierAppliedOffers?.freeDelivery ? 'FREE' : `₹${courierTotals?.courierDeliveryCharge || 40}`}
                    </Text>
                  </View>
                  {courierAppliedOffers?.freeDelivery && (
                    <Text style={[styles.billSubText, { color: tokens.status.ok, fontWeight: '700', marginTop: -6, marginBottom: 10 }]}>
                      Free Delivery applied via Offer!
                    </Text>
                  )}
                  <View style={styles.billDivider} />
                  <View style={styles.billRow}>
                    <Text style={styles.grandTotalLabel}>Total Amount</Text>
                    <Text style={[styles.grandTotalValue, { color: tokens.text.primary }]}>₹{Math.max(0, Number(courierTotal)).toFixed(0)}</Text>
                  </View>
                </View>

                {/* More Products from Merchant Section */}
                {courierMerchant && (
                  <View style={{ marginTop: 14 }}>
                    <MerchantMoreProducts
                      merchantId={courierMerchant.id}
                      shopName={courierMerchant.shopName}
                      cartProductIds={courierItems.map((i: any) => i.productId?._id || i.productId || i._id)}
                    />
                  </View>
                )}

                <BrandFooter />
              </Animated.ScrollView>
            </PremiumRefreshWrapper>
          )
        )}
      </View>

      {/* Pinned Bottom Area */}
      {(activeTab === 'instant' ? merchantCarts.length > 0 : courierItems.length > 0) && (
        <View style={[styles.pinnedContainer, { paddingBottom: insets.bottom + 12 }]}>
          <LinearGradient colors={[tokens.surface + '00', tokens.surface]} style={styles.pinnedGradient} />

          {activeTab === 'instant' ? (
            <View style={{ gap: 8 }}>
              {/* Multi-Store Active Store Notice & Quick Switch */}
              {merchantCarts.length > 1 && (
                <View style={styles.bottomMultiStoreBar}>
                  <View style={styles.bottomMultiStoreLeft}>
                    <View style={styles.bottomStorePulseDot} />
                    <Text style={styles.bottomMultiStoreText} numberOfLines={1}>
                      Ordering from <Text style={styles.bottomMultiStoreBold}>{getMerchantShopName(currentMerchantCart)}</Text> ({activeIndex + 1}/{merchantCarts.length})
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.bottomMultiStoreNextBtn}
                    onPress={() => scrollToMerchant((activeIndex + 1) % merchantCarts.length)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      activeIndex < merchantCarts.length - 1
                        ? `Switch to next store, ${getMerchantShopName(merchantCarts[activeIndex + 1])}`
                        : `Switch back to first store, ${getMerchantShopName(merchantCarts[0])}`
                    }
                  >
                    <Text style={styles.bottomMultiStoreNextText}>
                      {activeIndex < merchantCarts.length - 1 ? 'Next Store ➔' : '1st Store ↺'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Compact Estimated Total Strip */}
              {currentMerchantCart && (() => {
                const ct = currentMerchantCart.totals;
                const co = currentMerchantCart.appliedOffers;
                const sub = Math.round(Number(ct?.subtotal || 0));
                const off = Math.round(Number(co?.totalDiscount || 0));
                const del = (co?.freeDelivery || ct?.freeDelivery) ? 0 : Math.round(Number(ct?.rawDeliveryCharge || ct?.totalDeliveryCharge || 0));
                const ret = (co?.freeReturn || co?.freeDelivery || ct?.freeReturn || ct?.freeDelivery) ? 0 : Math.round(Number(ct?.rawReturnCharge || ct?.totalReturnCharge || 0));
                const tip = Math.round(getMerchantTip(currentMerchantCart.merchantId) || Number(ct?.deliveryTip || 0));
                const estTotal = Math.max(0, sub - off) + del + ret + tip;
                return (
                  <View style={styles.pinnedEstimateRow}>
                    <Text style={styles.pinnedEstimateLabel}>Est. Total (pay after trial)</Text>
                    <Text style={styles.pinnedEstimateValue}>₹{estTotal}</Text>
                  </View>
                );
              })()}

              {!isAuthenticated ? (
                <TouchableOpacity
                  style={[
                    styles.checkoutBtn,
                    { backgroundColor: tokens.cta.primary, flex: 1, justifyContent: 'center' }
                  ]}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Login to Place Order"
                  onPress={() => {
                    setReturnUrl('/(app)/cart');
                    router.push({
                      pathname: '/(auth)',
                      params: { returnUrl: '/(app)/cart' },
                    });
                  }}
                >
                  <Text style={[styles.checkoutBtnText, { textAlign: 'center', fontFamily: Typography.fontFamily.bold }]}>
                    Login to Place Order
                  </Text>
                  <Icon name="arrow" size={20} color={tokens.cta.onPrimary} style={{ marginLeft: 6 }} />
                </TouchableOpacity>
              ) : !selectedAddress ? (
                <TouchableOpacity
                  style={[
                    styles.checkoutBtn,
                    { backgroundColor: tokens.cta.primary, flex: 1, justifyContent: 'center' }
                  ]}
                  onPress={() => setModalVisible(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Select Address to Get Estimated Time"
                >
                  <Text style={[styles.checkoutBtnText, { textAlign: 'center', fontFamily: Typography.fontFamily.bold }]}>
                    Select Address to Get Estimated Time
                  </Text>
                </TouchableOpacity>
              ) : deliveryAvailable === false || currentMerchantCart?.deliveryDetails?.isEligibleForTryBuy === false ? (
                <TouchableOpacity
                  style={[
                    styles.checkoutBtn,
                    { backgroundColor: tokens.cta.primary, flex: 1, justifyContent: 'center' }
                  ]}
                  onPress={() => setModalVisible(true)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    currentMerchantCart?.deliveryDetails?.isEligibleForTryBuy === false
                      ? "Too Far From Store, Tap to Change Address"
                      : "Outside Service Area, Tap to Change Address"
                  }
                >
                  <Text style={[styles.checkoutBtnText, { textAlign: 'center', fontFamily: Typography.fontFamily.bold }]}>
                    {currentMerchantCart?.deliveryDetails?.isEligibleForTryBuy === false
                      ? "Too Far From Store • Tap to Change Address"
                      : "Outside Service Area • Tap to Change Address"}
                  </Text>
                </TouchableOpacity>
              ) : (
                <SwipeToBuy
                  onSwipeComplete={() => handleTryBuyPlaceOrder(currentMerchantCart.merchantId)}
                  disabled={isOrderPlacementEnabled === false || currentMerchantCart?.merchantDetails?.isOnline === false || placingOrder || currentHasOutOfStock}
                  loading={placingOrder}
                  resetKey={resetSwipeKey}
                  text={
                    isOrderPlacementEnabled === false
                      ? 'Ordering Paused (Maintenance)'
                      : currentMerchantCart?.merchantDetails?.isOnline === false
                        ? 'Shop Closed Now'
                        : currentHasOutOfStock
                          ? 'Item(s) Out of Stock • Remove to Proceed'
                          : merchantCarts.length > 1
                            ? `Swipe to Order • ${getMerchantShopName(currentMerchantCart)}`
                            : 'Swipe to Try & Buy • Pay After Trial'
                  }
                />
              )}
            </View>
          ) : (
            <View style={styles.pinnedInner}>
              <View>
                <Text style={styles.pinnedPrice}>₹{Math.round(courierTotal)}</Text>
                <Text style={styles.pinnedSub}>Total Payable</Text>
              </View>

              <TouchableOpacity
                style={[
                  styles.checkoutBtn,
                  { backgroundColor: tokens.cta.primary },
                  (isOrderPlacementEnabled === false || courierHasOutOfStock) && { opacity: 0.7, backgroundColor: tokens.borderStrong }
                ]}
                onPress={handleStandardCheckout}
                disabled={isOrderPlacementEnabled === false || courierHasOutOfStock}
                accessibilityRole="button"
                accessibilityLabel={
                  isOrderPlacementEnabled === false
                    ? 'Maintenance in Progress'
                    : courierHasOutOfStock
                      ? 'Items Out of Stock'
                      : 'Checkout Now'
                }
                accessibilityState={{ disabled: isOrderPlacementEnabled === false || courierHasOutOfStock }}
              >
                <Text style={styles.checkoutBtnText}>
                  {isOrderPlacementEnabled === false
                    ? 'Maintenance in Progress'
                    : courierHasOutOfStock
                      ? 'Items Out of Stock'
                      : 'Checkout Now'}
                </Text>
                {isOrderPlacementEnabled !== false && !courierHasOutOfStock && <Icon name="arrow" size={20} color={tokens.cta.onPrimary} />}
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      <AddressSelectorModal 
        visible={modalVisible} 
        onClose={() => setModalVisible(false)} 
        requireAddressOnly={true}
      />

      {/* ── Doorstep Try & Buy Protocol & Guidance Modal ── */}
      <Modal
        visible={showTryBuyAgreementModal}
        transparent
        animationType="slide"
        accessibilityViewIsModal={true}
        onRequestClose={handleCancelTryBuyAgreement}
      >
        <View style={styles.tbModalBackdrop}>
          <View style={styles.tbModalCard} accessibilityViewIsModal={true}>
            {/* Header */}
            <View style={styles.tbModalHeader}>
              <View style={{ flex: 1 }}>
                <View style={[styles.tbModalBadge, { backgroundColor: tokens.brand.soft, borderColor: tokens.brand.softLine }]}>
                  <View style={[styles.tbModalBadgeDot, { backgroundColor: tokens.brand.dark }]} />
                  <Text style={[styles.tbModalBadgeText, { color: tokens.brand.dark }]}>DOORSTEP TRIAL</Text>
                </View>
                <Text style={styles.tbModalTitle} accessibilityRole="header">Try & Buy Guidelines</Text>
              </View>
              <TouchableOpacity
                onPress={handleCancelTryBuyAgreement}
                style={styles.tbModalCloseBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close Try and Buy guidelines"
              >
                <Icon name="close" size={22} color={tokens.text.secondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.tbModalSubtitle}>
              Please review the trial conditions before dispatching your order:
            </Text>

            <ScrollView style={styles.tbModalScroll} showsVerticalScrollIndicator={false}>
              <View style={styles.tbRuleItem}>
                <View style={[styles.tbRuleIcon, { backgroundColor: tokens.brand.soft }]}>
                  <Icon name="clock" size={20} color={tokens.brand.dark} />
                </View>
                <View style={styles.tbRuleTextContainer}>
                  <Text style={styles.tbRuleHeading}>Doorstep Fitting Window</Text>
                  <Text style={styles.tbRuleBody}>
                    Our delivery rider arrives in ~30 mins and will wait outside your door while you try on your items in private comfort.
                  </Text>
                </View>
              </View>

              <View style={styles.tbRuleItem}>
                <View style={[styles.tbRuleIcon, { backgroundColor: tokens.brand.soft }]}>
                  <Icon name="tag" size={20} color={tokens.brand.dark} />
                </View>
                <View style={styles.tbRuleTextContainer}>
                  <Text style={styles.tbRuleHeading}>Keep Tags & Hygiene Seals</Text>
                  <Text style={styles.tbRuleBody}>
                    Original tags and barcodes must remain attached. Avoid deodorant, perfume, or makeup marks during trial.
                  </Text>
                </View>
              </View>

              <View style={styles.tbRuleItem}>
                <View style={[styles.tbRuleIcon, { backgroundColor: tokens.brand.soft }]}>
                  <Icon name="card" size={20} color={tokens.brand.dark} />
                </View>
                <View style={styles.tbRuleTextContainer}>
                  <Text style={styles.tbRuleHeading}>₹0 Upfront • Pay After Trial</Text>
                  <Text style={styles.tbRuleBody}>
                    Hand unwanted garments back to the rider. Settle payment immediately via UPI, card, or cash only for what you keep.
                  </Text>
                </View>
              </View>

              <View style={styles.tbRuleItem}>
                <View style={[styles.tbRuleIcon, { backgroundColor: tokens.brand.soft }]}>
                  <Icon name="shield" size={20} color={tokens.brand.dark} />
                </View>
                <View style={styles.tbRuleTextContainer}>
                  <Text style={styles.tbRuleHeading}>Safe Return of Items</Text>
                  <Text style={styles.tbRuleBody}>
                    Please handle garments with care and safely return any unwanted products inside the zip cover to your delivery partner in original condition  without damage or stains.
                  </Text>
                </View>
                
              </View>
            </ScrollView>

            <View style={styles.tbModalActions}>
              <TouchableOpacity
                style={[styles.tbConfirmBtn, { backgroundColor: tokens.cta.primary }]}
                onPress={pendingMerchantId ? handleConfirmTryBuyAgreement : () => setShowTryBuyAgreementModal(false)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={pendingMerchantId ? 'I Agree and Place Order' : 'Got It'}
              >
                <Text style={styles.tbConfirmBtnText}>
                  {pendingMerchantId ? 'I Agree & Place Order' : 'Got It'}
                </Text>
                <Icon name={pendingMerchantId ? 'arrow' : 'checkmark-circle-outline'} size={16} color={tokens.cta.onPrimary} style={{ marginLeft: 6 }} />
              </TouchableOpacity>

              {pendingMerchantId && (
                <TouchableOpacity
                  style={styles.tbCancelBtn}
                  onPress={handleCancelTryBuyAgreement}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Go Back"
                >
                  <Text style={styles.tbCancelBtnText}>Go Back</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Loading Overlay */}
      {isUpdating && (
        <View style={styles.loadingOverlay}>
          <Loader size={40} />
        </View>
      )}
    </ThemedView>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: t.bg },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    backButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 16, fontWeight: '800', color: t.text.primary },
    clearText: { fontSize: 13, fontWeight: '700' },

    tabContainer: { flexDirection: 'row', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: t.border },
    tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, gap: 6, borderBottomWidth: 3, borderBottomColor: 'transparent' },
    activeTab: { borderBottomWidth: 3 },
    tabText: { fontSize: 12, color: t.text.secondary, fontWeight: '600' },
    badge: { minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
    badgeText: { color: t.cta.onPrimary, fontSize: 9, fontWeight: '900' },

    // Merchant Hub & Store Switcher
    merchantHubContainer: { backgroundColor: t.surface, borderBottomWidth: 1, borderBottomColor: t.border, paddingBottom: 4 },
    merchantTabsContent: { paddingHorizontal: 14, paddingVertical: 6, gap: 8, alignItems: 'center' },
    storeTabChip: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 20,
      borderWidth: 1.5,
      gap: 6,
    },
    storeTabChipActive: {
      backgroundColor: t.cta.primary,
      borderColor: t.cta.primary,
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 3,
      elevation: 2,
    },
    storeTabChipInactive: {
      backgroundColor: t.bg,
      borderColor: t.border,
    },
    storeChipLogoContainer: {
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    storeChipLogoContainerActive: {
      backgroundColor: t.surface,
    },
    storeChipLogoContainerInactive: {
      backgroundColor: t.surface,
    },
    storeChipLogo: { width: 18, height: 18 },
    storeChipName: { fontSize: 12, fontFamily: Typography.fontFamily.bold, maxWidth: 110 },
    storeChipNameActive: { color: t.cta.onPrimary },
    storeChipNameInactive: { color: t.text.matte },
    storeChipBadge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
    storeChipBadgeActive: { backgroundColor: 'rgba(255, 255, 255, 0.22)' },
    storeChipBadgeInactive: { backgroundColor: t.surfaceAlt },
    storeChipBadgeText: { fontSize: 10, fontWeight: '800' },
    storeChipBadgeTextActive: { color: t.cta.onPrimary },
    storeChipBadgeTextInactive: { color: t.text.secondary },

    // Swipe Guidance Bar
    swipeGuideBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 4,
      backgroundColor: t.bg,
      borderRadius: 8,
      marginHorizontal: 12,
      marginBottom: 4,
      borderWidth: 1,
      borderColor: t.border,
    },
    swipeGuideLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    storeCounterBadge: { flexDirection: 'row', alignItems: 'center' },
    storeCounterText: { fontSize: 11, fontWeight: '700', color: t.text.primary },
    dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    dotItem: { height: 5, borderRadius: 2.5 },
    dotItemActive: { width: 14, backgroundColor: t.cta.primary },
    dotItemInactive: { width: 5, backgroundColor: t.borderStrong },

    swipeGuideRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    stepArrowBtn: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: t.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: t.border,
    },
    swipeHintBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: t.brand.soft,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    swipeHintText: { fontSize: 10, fontWeight: '700', color: t.brand.dark },

    // Coachmark Card
    coachmarkCard: {
      marginHorizontal: 12,
      marginTop: 2,
      marginBottom: 4,
      backgroundColor: t.bg,
      borderWidth: 1,
      borderColor: t.brand.softLine,
      borderRadius: 10,
      padding: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    coachmarkLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
    coachmarkIconWrap: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: t.brand.soft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    coachmarkTextContainer: { flex: 1 },
    coachmarkTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    coachmarkTitle: { fontSize: 11.5, fontWeight: '800', color: t.text.primary },
    newBadge: { backgroundColor: t.brand.dark, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3 },
    newBadgeText: { color: t.cta.onPrimary, fontSize: 7.5, fontWeight: '900' },
    coachmarkDesc: { fontSize: 10, color: t.text.secondary, lineHeight: 13, marginTop: 1 },
    coachmarkCloseBtn: { padding: 4, marginLeft: 4 },

    // In-Slide Store Navigation Row
    slideStoreNavRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: t.surface,
      borderRadius: 10,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderWidth: 1,
      borderColor: t.border,
      marginBottom: 10,
    },
    slideNavBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
    slideNavBtnRight: { justifyContent: 'flex-end' },
    slideNavBtnPlaceholder: { flex: 1 },
    slideNavBtnText: { fontSize: 11, fontWeight: '700', color: t.text.primary, maxWidth: 90 },
    slideNavCenterPill: { backgroundColor: t.surfaceAlt, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
    slideNavCenterText: { fontSize: 10, fontWeight: '700', color: t.text.secondary },

    // Bottom Multi-Store Bar
    bottomMultiStoreBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: t.bg,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: t.border,
      marginBottom: 4,
    },
    bottomMultiStoreLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
    bottomStorePulseDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.status.okBright },
    bottomMultiStoreText: { fontSize: 11, color: t.text.secondary, flex: 1 },
    bottomMultiStoreBold: { fontWeight: '800', color: t.text.primary },
    bottomMultiStoreNextBtn: { backgroundColor: t.cta.primary, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
    bottomMultiStoreNextText: { color: t.cta.onPrimary, fontSize: 10.5, fontWeight: '700' },

    slideContent: { padding: 12, paddingBottom: 110 },
    brandingHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    brandingInfo: { flex: 1, paddingRight: 8 },
    brandingTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    brandingShopName: { fontSize: 18, fontWeight: '800', color: t.text.primary, flexShrink: 1 },
    slotCountBadge: { backgroundColor: t.surfaceAlt, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, borderColor: t.border },
    slotCountBadgeText: { fontSize: 11, fontWeight: '700', color: t.text.matte },
    brandingStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    statusTag: { fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, textTransform: 'uppercase' },
    brandingMins: { fontSize: 11, color: t.text.secondary, fontWeight: '600' },
    brandingEtaRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    selectAddressEtaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.status.warnSoft,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
      gap: 3,
    },
    selectAddressEtaText: {
      fontSize: 9.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.warn,
    },
    brandingLogo: { width: 44, height: 44, borderRadius: 10 },

    warningBanner: {
      backgroundColor: t.status.warnSoft,
      padding: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: t.status.warn,
      marginBottom: 12,
    },
    warningHeaderRow: {
      flexDirection: 'row',
      gap: 10,
      alignItems: 'flex-start',
    },
    warningTitle: {
      fontSize: 13,
      color: t.status.warn,
      marginBottom: 2,
    },
    warningText: {
      fontSize: 11.5,
      color: t.text.matte,
      lineHeight: 16,
    },
    warningActionsContainer: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 10,
    },
    warningActionButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingVertical: 8,
      borderRadius: 10,
    },
    changeAddressButton: {
      backgroundColor: t.status.warnSoft,
      borderWidth: 1.5,
      borderColor: t.status.warn,
    },
    moveToCourierButton: {
      // background dynamically styled
    },
    warningActionButtonText: {
      fontSize: 12,
      color: t.text.primary,
    },

    itemsContainer: { gap: 8, marginBottom: 14 },

    premiumBill: { backgroundColor: t.surface, borderRadius: 16, padding: 16, shadowColor: t.shadow, shadowOpacity: 0.03, shadowRadius: 8, elevation: 2, borderWidth: 1, borderColor: t.border },
    billHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
    billTitle: { fontSize: 15, fontFamily: Typography.fontFamily.extraBold, color: t.text.primary },
    tbTagBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.brand.soft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, borderColor: t.brand.softLine },
    tbTagBadgeText: { fontSize: 9, fontFamily: Typography.fontFamily.extraBold, color: t.brand.dark, letterSpacing: 0.5 },
    billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 },
    billLabelGroup: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    billValueGroup: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
    billValueShrink: { flexShrink: 0 },
    billLabel: { fontSize: 13, fontFamily: Typography.fontFamily.medium, color: t.text.secondary },
    billValue: { fontSize: 13, fontFamily: Typography.fontFamily.bold, color: t.text.primary },
    billMrpValue: { fontSize: 13, fontFamily: Typography.fontFamily.medium, color: t.text.faint, textDecorationLine: 'line-through' },
    subtotalAfterOfferRow: { marginTop: 4, paddingTop: 6, borderTopWidth: 0.5, borderTopColor: t.border },
    freeBadge: { backgroundColor: t.status.okSoft, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
    freeBadgeText: { fontSize: 9, fontFamily: Typography.fontFamily.extraBold, color: t.status.ok },
    strikethroughPrice: { fontSize: 11, color: t.text.faint, textDecorationLine: 'line-through' },
    billSubText: { fontSize: 10.5, color: t.text.secondary, marginTop: -4, marginBottom: 8, fontFamily: Typography.fontFamily.medium },
    billDivider: { height: 1, backgroundColor: t.border, marginVertical: 10 },

    grandTotalLabel: { fontSize: 15, fontFamily: Typography.fontFamily.bold, color: t.text.primary },
    grandTotalSubtext: { fontSize: 11, fontFamily: Typography.fontFamily.medium, color: t.text.secondary, marginTop: 1 },
    grandTotalValue: { fontSize: 18, fontFamily: Typography.fontFamily.extraBold },
    maxCapText: { fontSize: 10, fontFamily: Typography.fontFamily.bold, color: t.text.faint, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.3 },

    savingsBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.status.okSoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, marginTop: 12, borderWidth: 1, borderColor: t.status.okSoft },
    savingsBannerText: { fontSize: 11.5, fontFamily: Typography.fontFamily.bold, color: t.status.ok },

    tbExperienceCard: { backgroundColor: t.bg, borderRadius: 12, padding: 12, marginTop: 14, borderWidth: 1, borderColor: t.border, gap: 10 },
    tbStepItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: t.border },
    tbStepIcon: { width: 26, height: 26, borderRadius: 13, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center', shadowColor: t.shadow, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
    tbStepTitle: { fontSize: 11, fontFamily: Typography.fontFamily.bold, color: t.text.primary },
    tbStepDesc: { fontSize: 9.5, fontFamily: Typography.fontFamily.medium, color: t.text.secondary, marginTop: 0.5 },

    slideTipSection: { marginTop: 12, padding: 12, backgroundColor: t.surface, borderRadius: 16 },
    tipSectionTitle: { fontSize: 13, fontWeight: '800', color: t.text.primary, marginBottom: 2 },
    tipSectionSub: { fontSize: 11, color: t.text.secondary, marginBottom: 10 },
    tipRow: { flexDirection: 'row', gap: 8 },
    tipPill: { flex: 1, minHeight: 44, borderRadius: 22, borderWidth: 1.5, borderColor: t.border, alignItems: 'center', justifyContent: 'center' },
    tipPillText: { fontSize: 13, fontWeight: '700', color: t.text.secondary },
    pinnedEstimateRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4 },
    pinnedEstimateLabel: { fontSize: 11.5, fontWeight: '600', color: t.text.secondary },
    pinnedEstimateValue: { fontSize: 14, fontWeight: '800', color: t.text.primary },

    // Standard Cart
    standardContent: { padding: 12, paddingBottom: 110 },
    standardBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.brand.soft, padding: 10, borderRadius: 12, marginBottom: 12 },
    standardBannerText: { fontSize: 12, fontWeight: '700', color: t.brand.dark },
    summaryCard: { backgroundColor: t.surface, borderRadius: 16, padding: 14 },
    logisticsNote: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: t.bg,
      padding: 10,
      borderRadius: 12,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: t.border,
    },
    logisticsNoteText: {
      flex: 1,
      fontSize: 11,
      color: t.text.secondary,
      lineHeight: 15,
      fontWeight: '500',
    },

    // Pinned Bottom
    pinnedContainer: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: t.surface, paddingHorizontal: 16, paddingTop: 6 },
    pinnedGradient: { position: 'absolute', top: -20, left: 0, right: 0, height: 20 },
    pinnedInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    pinnedPrice: { fontSize: 18, fontWeight: '900', color: t.text.primary },
    pinnedSub: { fontSize: 10, color: t.text.secondary, fontWeight: '700' },
    checkoutBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 16 },
    checkoutBtnText: { color: t.cta.onPrimary, fontSize: 13, fontWeight: '900' },

    emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30, paddingBottom: 80 },
    emptyIconContainer: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
    emptyTitle: { fontSize: 18, fontWeight: '900', color: t.text.primary, marginBottom: 6, textAlign: 'center' },
    emptyDesc: { fontSize: 13, color: t.text.secondary, textAlign: 'center', lineHeight: 18, marginBottom: 20 },
    exploreButton: { paddingHorizontal: 28, paddingVertical: 12, borderRadius: 14 },
    exploreText: { color: t.cta.onPrimary, fontSize: 14, fontWeight: '800' },
    loadingOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(255, 255, 255, 0.7)',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 999,
    },
    offersSection: {
      backgroundColor: t.surface,
      padding: 12,
      marginBottom: 12,
      borderRadius: 16,
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.02,
      shadowRadius: 6,
      elevation: 1,
    },
    offersHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    offersHeaderTitleContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    offersSectionTitle: {
      fontSize: 14,
      color: t.text.primary,
    },
    offersCountBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 10,
    },
    offersCountText: {
      fontSize: 10,
    },
    offerCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: t.bg,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: t.border,
      borderStyle: 'dashed',
      padding: 10,
      marginBottom: 8,
      position: 'relative',
      overflow: 'hidden',
    },
    appliedBadge: {
      position: 'absolute',
      top: 0,
      right: 0,
      borderBottomLeftRadius: 8,
      paddingHorizontal: 6,
      paddingVertical: 3,
      justifyContent: 'center',
      alignItems: 'center',
    },
    offerCardLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      paddingRight: 8,
    },
    iconContainer: {
      width: 36,
      height: 36,
      borderRadius: 10,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 10,
    },
    offerDetails: {
      flex: 1,
    },
    codeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 4,
    },
    codeBadge: {
      borderWidth: 1,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    codeText: {
      fontSize: 11,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
    },
    saveTag: {
      fontSize: 11,
    },
    offerDescription: {
      fontSize: 11,
      color: t.text.secondary,
      lineHeight: 14,
    },
    offerCardRight: {
      justifyContent: 'center',
      alignItems: 'flex-end',
    },
    actionBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      justifyContent: 'center',
      alignItems: 'center',
      minWidth: 60,
    },
    removeBtn: {
      backgroundColor: t.status.errSoft,
      borderWidth: 1,
      borderColor: t.status.err,
    },
    removeBtnText: {
      fontSize: 11,
      color: t.status.err,
    },
    applyBtnText: {
      fontSize: 11,
      color: t.cta.onPrimary,
    },
    warningContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.status.warnSoft,
      padding: 8,
      borderBottomLeftRadius: 12,
      borderBottomRightRadius: 12,
      borderWidth: 1.5,
      borderColor: t.status.warn,
      borderStyle: 'dashed',
      borderTopWidth: 0,
      gap: 6,
    },
    bottomWarningText: {
      fontSize: 11,
      color: t.status.warn,
      fontWeight: '700',
      flex: 1,
      lineHeight: 15,
    },
    addressHeaderCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: t.surface,
      borderRadius: 14,
      padding: 10,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: t.border,
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.02,
      shadowRadius: 4,
      elevation: 1,
    },
    addressHeaderCardUnselected: {
      borderColor: t.status.warn,
      backgroundColor: t.status.warnSoft,
    },
    deliveryEstimateBannerPrompt: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.status.warnSoft,
      borderWidth: 1,
      borderColor: t.status.warn,
      borderRadius: 12,
      padding: 10,
      marginBottom: 10,
      gap: 10,
    },
    deliveryEstimateIconWrapAmber: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: t.status.warnSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deliveryEstimateTitleAmber: {
      fontSize: 12.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.warn,
    },
    deliveryEstimateSubAmber: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.medium,
      color: t.status.warn,
      marginTop: 1,
    },
    deliveryEstimateSelectBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.status.warnSoft,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      gap: 2,
      borderWidth: 1,
      borderColor: t.status.warn,
    },
    deliveryEstimateSelectBtnText: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.warn,
    },

    deliveryEstimateBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.status.okSoft,
      borderWidth: 1,
      borderColor: t.status.okSoft,
      borderRadius: 12,
      padding: 10,
      marginBottom: 10,
      gap: 10,
    },
    deliveryEstimateIconWrapGreen: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: t.status.okSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deliveryEstimateTitle: {
      fontSize: 13,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.ok,
    },
    deliveryEstimateSub: {
      fontSize: 10.5,
      fontFamily: Typography.fontFamily.medium,
      color: t.status.ok,
      marginTop: 1,
    },
    distanceBadge: {
      backgroundColor: t.status.okSoft,
      paddingHorizontal: 6,
      paddingVertical: 1.5,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: t.status.okSoft,
    },
    distanceBadgeText: {
      fontSize: 10,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.ok,
    },

    standardBannerSubText: {
      fontSize: 11,
      color: t.text.secondary,
      marginTop: 2,
      fontFamily: Typography.fontFamily.medium,
    },
    standardSelectAddressBtn: {
      backgroundColor: t.cta.primary,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 6,
    },
    standardSelectAddressBtnText: {
      color: t.cta.onPrimary,
      fontSize: 11,
      fontFamily: Typography.fontFamily.bold,
    },
    addressHeaderLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginRight: 8,
    },
    addressIconCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addressSubHeader: {
      fontSize: 9,
      fontWeight: '700',
      color: t.text.faint,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    addressMainText: {
      fontSize: 12,
      fontWeight: '800',
      color: t.text.primary,
      marginTop: 1,
    },
    changePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 10,
      borderWidth: 1,
    },
    changePillText: {
      fontSize: 11,
      fontWeight: '800',
    },
    maintenanceBanner: {
      backgroundColor: t.status.warnSoft,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: t.status.warn,
      padding: 14,
      marginBottom: 14,
    },
    maintenanceHeaderRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    maintenanceIconCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: t.status.warnSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    maintenanceTitle: {
      fontSize: 13.5,
      fontFamily: Typography.fontFamily.bold,
      color: t.status.warn,
      marginBottom: 3,
    },
    maintenanceText: {
      fontSize: 11.5,
      fontFamily: Typography.fontFamily.medium,
      color: t.text.matte,
      lineHeight: 16,
    },
    tbRulesBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingTop: 8,
      marginTop: 4,
      borderTopWidth: 1,
      borderTopColor: t.border,
    },
    tbRulesBtnText: {
      fontSize: 11,
      fontWeight: '700',
    },
    tbModalBackdrop: {
      flex: 1,
      backgroundColor: t.overlay,
      justifyContent: 'flex-end',
    },
    tbModalCard: {
      backgroundColor: t.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 20,
      paddingBottom: Platform.OS === 'ios' ? 36 : 24,
      shadowColor: t.shadow,
      shadowOpacity: 0.25,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: -6 },
      elevation: 12,
    },
    tbModalHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    tbModalBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 999,
      borderWidth: 1,
      marginBottom: 6,
      gap: 5,
    },
    tbModalBadgeDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    tbModalBadgeText: {
      fontSize: 9,
      fontWeight: '800',
      letterSpacing: 1,
    },
    tbModalTitle: {
      fontSize: 19,
      fontWeight: '800',
      color: t.text.primary,
    },
    tbModalCloseBtn: {
      padding: 4,
    },
    tbModalSubtitle: {
      fontSize: 13,
      color: t.text.secondary,
      marginBottom: 16,
      lineHeight: 18,
    },
    tbModalScroll: {
      maxHeight: 280,
    },
    tbRuleItem: {
      flexDirection: 'row',
      backgroundColor: t.bg,
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 14,
      padding: 12,
      marginBottom: 10,
      gap: 12,
    },
    tbRuleIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tbRuleTextContainer: {
      flex: 1,
    },
    tbRuleHeading: {
      fontSize: 13,
      fontWeight: '700',
      color: t.text.primary,
      marginBottom: 3,
    },
    tbRuleBody: {
      fontSize: 12,
      color: t.text.matte,
      lineHeight: 17,
    },
    tbModalActions: {
      marginTop: 16,
      gap: 8,
    },
    tbConfirmBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      borderRadius: 16,
      shadowColor: t.shadow,
      shadowOpacity: 0.15,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 3,
    },
    tbConfirmBtnText: {
      color: t.cta.onPrimary,
      fontSize: 15,
      fontWeight: '700',
    },
    tbCancelBtn: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
    },
    tbCancelBtnText: {
      color: t.text.secondary,
      fontSize: 13,
      fontWeight: '600',
    },
    tryMultipleSizesBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.brand.soft,
      borderWidth: 1,
      borderColor: t.brand.softLine,
      borderRadius: 10,
      paddingVertical: 7,
      paddingHorizontal: 10,
      marginBottom: 8,
      gap: 6,
    },
    tryMultipleSizesText: {
      flex: 1,
      fontSize: 11,
      color: t.brand.dark,
      lineHeight: 15,
      fontFamily: Typography.fontFamily.medium,
    },
    tryMultipleSizesBold: {
      fontWeight: '700',
      color: t.text.primary,
      fontFamily: Typography.fontFamily.bold,
    },
    switchToCourierRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: 8,
      marginBottom: 4,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: t.surfaceAlt,
      borderWidth: 1,
      borderColor: t.border,
    },
    switchToCourierText: {
      fontSize: 12,
      color: t.text.secondary,
      fontFamily: Typography.fontFamily.medium,
    },
    switchToCourierLink: {
      color: t.text.primary,
      fontFamily: Typography.fontFamily.bold,
      textDecorationLine: 'underline',
    },
  });
