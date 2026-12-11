import { fetchRelatedProducts, productDetailPage } from '@/api/products';
import { getMerchantOffers, Offer } from '@/api/offers';
import flashfitsLogo from '@/assets/images/logo/logo.png';
import Loader from '@/components/common/Loader';
import MerchantCouponCarousel from '@/components/common/MerchantCouponCarousel';
import ProductCard from '@/components/common/ProductCard';
import { BrandColors, GenderThemes, Typography } from '@/constants/theme';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import { useAddress } from '@/context/AddressContext';
import { useCart } from '@/context/CartContext';
import { useGender } from '@/context/GenderContext';
import { useOffers } from '@/context/OffersContext';
import { useWishlist } from '@/context/WishlistContext';
import { addToRecentlyViewed } from '@/utils/recentlyViewed';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';

import { useAlert, useToast } from '@/context/AlertContext';
import { useAuth } from '@/context/AuthContext';
import { useCourierCart } from '@/context/CourierCartContext';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Dimensions,
  FlatList,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import ImageViewing from 'react-native-image-viewing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


const { width } = Dimensions.get('window');
const IMAGE_HEIGHT = 520;

const formatText = (text: string) => {
  if (!text) return '';
  return text
    .replace(/_/g, ' ')
    .replace(/-/g, ' ')
    .split(' ')
    .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
};



const ProductDetailPage = () => {
  const { id, fromExplore, fromStore, variantId, size } = useLocalSearchParams();
  const isExplore = fromExplore === 'true';
  const isFromStore = fromStore === 'true';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { selectedGender } = useGender();
  const [cartModalVisible, setCartModalVisible] = useState(false);
  const [limitErrorModalVisible, setLimitErrorModalVisible] = useState(false);
  const [limitErrorMessage, setLimitErrorMessage] = useState<string | null>(null);
  const [activeDetailTab, setActiveDetailTab] = useState<'details' | 'features' | 'specs'>('details');
  const theme = GenderThemes[selectedGender] || GenderThemes.Men;
  const { userLocation, selectedAddress } = useAddress();
  const showToast = useToast();
  const showAlert = useAlert();
  const { isAuthenticated } = useAuth();

  const { toggleWishlist, isInWishlist } = useWishlist();
  const { cart, addToCart: addItemToCart, updateQuantity: updateTBQuantity, removeItem: removeTBItem } = useCart();
  const { courierCart, addToCourierCart: addItemToCourierCart, updateQuantity: updateCourierQuantity, removeItem: removeCourierItem } = useCourierCart();
  const { offers: availableOffers, flashSales } = useOffers();
  const [merchantOffers, setMerchantOffers] = useState<Offer[]>([]);
  const instantCartCount = cart?.merchantCarts?.length || 0;
  const courierCartCount = courierCart?.items?.length || 0;

  const [product, setProduct] = useState<any>(null);

  const currentMerchantCount = useMemo(() => {
    if (!product || !cart?.merchantCarts) return 0;

    const targetMid = String(product?.merchantId?._id || product?.merchantId);

    const mCart = cart.merchantCarts.find((mc: any) => {
      const mcId = String(mc.merchantDetails?._id || mc.merchantId);
      return mcId === targetMid;
    });

    if (mCart && mCart.items) {
      return mCart.items.reduce((sum: number, item: any) => sum + (item.quantity || 1), 0);
    }
    return 0;
  }, [product, cart?.merchantCarts]);

  const otherMerchantCart = useMemo(() => {
    if (!product || !cart?.merchantCarts) return null;

    const targetMid = String(product?.merchantId?._id || product?.merchantId);

    return cart.merchantCarts.find((mc: any) => {
      const mcId = String(mc.merchantDetails?._id || mc.merchantId);
      return mcId !== targetMid;
    });
  }, [product, cart?.merchantCarts]);

  const [selectedFulfillmentMode, setSelectedFulfillmentMode] = useState<'flashmart' | 'directStore' | 'courier'>('courier');
  const [deliveryOptionsModalVisible, setDeliveryOptionsModalVisible] = useState(false);
  const [lastAddedCartType, setLastAddedCartType] = useState<'flashmart' | 'directStore' | 'courier'>('flashmart');
  const [wasAlreadyInCart, setWasAlreadyInCart] = useState(false);
  const [lastAddedItemQty, setLastAddedItemQty] = useState(1);

  const isShopProduct = !product?.isWarehouseListing && product?.source !== 'warehouse';

  const { flashmartAvailable, directStoreAvailable, hasAnyTryAndBuy } = useMemo(() => {
    const flashmartAvail = product?.fulfillmentOptions?.flashmart !== undefined
      ? !!product.fulfillmentOptions.flashmart?.available
      : !!(product?.isWarehouseListing && (product?.isNearby ?? true));

    const directStoreAvail = isShopProduct || (product?.fulfillmentOptions?.directStore !== undefined
      ? !!product.fulfillmentOptions.directStore?.available
      : !!(product?.availableInShop || (!product?.isWarehouseListing)));

    return {
      flashmartAvailable: flashmartAvail,
      directStoreAvailable: directStoreAvail,
      hasAnyTryAndBuy: flashmartAvail || directStoreAvail,
    };
  }, [product, isShopProduct]);

  const merchantShopName = useMemo(() => {
    return (
      product?.shopMerchantName ||
      product?.merchantId?.shopName ||
      product?.fulfillmentOptions?.directStore?.shopName ||
      product?.merchantName ||
      product?.shopName ||
      'Store'
    );
  }, [product]);

  const targetStoreInfo = useMemo(() => {
    if (lastAddedCartType === 'courier') {
      const totalCourierQty = courierCart?.items?.reduce((sum: number, item: any) => sum + (item.quantity || 1), 0) || courierCartCount || 0;
      const shopName = product?.merchantId?.shopName || product?.merchantName || 'Courier Store';
      return {
        shopName: `${shopName} (Courier)`,
        itemCount: totalCourierQty,
      };
    }

    if (lastAddedCartType === 'flashmart') {
      const flashmartCart = cart?.merchantCarts?.find((mc: any) => String(mc.merchantId) === 'flashmart');
      const totalFlashmartQty = flashmartCart?.items?.reduce((sum: number, item: any) => sum + (item.quantity || 1), 0) ||
        cart?.items?.filter((i: any) => i.source === 'warehouse')?.reduce((sum: number, item: any) => sum + (item.quantity || 1), 0) || 0;
      return {
        shopName: 'FlashFits Hub Warehouse',
        itemCount: totalFlashmartQty,
      };
    }

    // Direct Store
    const targetMid = String(product?.merchantId?._id || product?.merchantId);
    const mCart = cart?.merchantCarts?.find((mc: any) => {
      const mcId = String(mc.merchantDetails?._id || mc.merchantId);
      return mcId === targetMid;
    });

    const storeQty = mCart?.items?.reduce((sum: number, item: any) => sum + (item.quantity || 1), 0) || currentMerchantCount || 0;
    const storeName = mCart?.merchantDetails?.shopName || product?.merchantId?.shopName || product?.merchantName || product?.shopName || 'Store';

    return {
      shopName: storeName,
      itemCount: storeQty,
    };
  }, [lastAddedCartType, product, cart, courierCart, currentMerchantCount, courierCartCount]);

  const [loading, setLoading] = useState(true);
  const [relatedProducts, setRelatedProducts] = useState<any[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [showOnlyNearby, setShowOnlyNearby] = useState(!isExplore);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  const activeVariantForWishlist = product?.variants?.find((v: any) => v.color?.name === selectedColor) || product?.variants?.[0];
  const isWishlisted = product ? isInWishlist(product._id, activeVariantForWishlist?.colorVariantId || activeVariantForWishlist?._id) : false;

  const [isZoomVisible, setIsZoomVisible] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(0);

  const scrollY = useRef(new Animated.Value(0)).current;
  const wishlistScale = useRef(new Animated.Value(1)).current;
  const [showAddedFeedback, setShowAddedFeedback] = useState(false);
  const feedbackOpacity = useRef(new Animated.Value(0)).current;
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [showPromiseModal, setShowPromiseModal] = useState(false);

  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    try {
      setRefreshing(true);
      const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude;
      const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude;
      const data = await productDetailPage(id as string, lat, lng);
      setProduct(data);

      if (data?._id) {
        const relData = await fetchRelatedProducts(data._id, lat, lng);
        setRelatedProducts(relData || []);
      }
    } catch (error) {
      console.error('Refresh failed:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleScrollEndDrag = (event: any) => {
    if (event.nativeEvent.contentOffset.y < -80 && !refreshing) {
      onRefresh();
    }
  };

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);
        console.log("=== ProductDetailPage Mount ===", { id, fromExplore, variantId, size });
        const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude;
        const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude;
        const data = await productDetailPage(id as string, lat, lng);
        setProduct(data);

        // Smart location & fulfillment mode default
        const isShop = !data?.isWarehouseListing && data?.source !== 'warehouse';
        const flashmartAvail = !!(data?.fulfillmentOptions?.flashmart?.available || (data?.isWarehouseListing && data?.isNearby));
        const storeAvail = isShop || !!(data?.fulfillmentOptions?.directStore?.available || data?.availableInShop || (!data?.isWarehouseListing));
        if (isFromStore && storeAvail) {
          setSelectedFulfillmentMode('directStore');
        } else if (flashmartAvail) {
          setSelectedFulfillmentMode('flashmart');
        } else if (storeAvail) {
          setSelectedFulfillmentMode('directStore');
        } else {
          setSelectedFulfillmentMode('courier');
        }
        console.log("=== ProductDetailPage data.variants ===", data.variants?.map((v: any) => ({ _id: v._id, color: v.color?.name })));

        if (data.variants?.[0]) {
          const targetVariant = variantId
            ? data.variants.find((v: any) => v._id === variantId || v.colorVariantId === variantId)
            : data.variants[0];

          if (targetVariant) {
            setSelectedColor(targetVariant.color?.name || 'Default');

            if (size) {
              setSelectedSize(size as string);
            } else {
              const colorVariants = data.variants.filter((v: any) => (v.color?.name || 'Default') === (targetVariant.color?.name || 'Default'));
              const firstInStock = colorVariants.find((v: any) => v.stock > 0) || colorVariants[0];
              if (firstInStock) setSelectedSize(firstInStock.size);
            }
          }
        }

        const activeVariant = variantId
          ? data.variants.find((v: any) => v._id === variantId || v.colorVariantId === variantId) || data.variants[0]
          : data.variants[0];

        const targetVariantId = activeVariant?.colorVariantId || activeVariant?._id;

        addToRecentlyViewed({
          id: data._id,
          name: data.name,
          price: activeVariant?.price,
          mrp: activeVariant?.mrp,
          images: activeVariant?.images,
          ratings: data.ratings,
          variantId: targetVariantId,
        });
      } catch (error) {
        console.error('Error fetching product:', error);
      } finally {
        setLoading(false);
      }
    };

    if (id) fetchProduct();
  }, [id, variantId, size]);

  useEffect(() => {
    const loadRelated = async () => {
      if (!product?._id) return;
      try {
        setLoadingRelated(true);
        const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude;
        const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude;
        const prodGender = Array.isArray(product.gender) ? product.gender[0] : (product.gender || selectedGender);
        const data = await fetchRelatedProducts(product._id, lat, lng, prodGender ? String(prodGender).toUpperCase() : undefined);
        setRelatedProducts(data || []);
      } catch (error) {
        console.error('Error fetching related products:', error);
      } finally {
        setLoadingRelated(false);
      }
    };

    loadRelated();
  }, [product?._id, product?.gender, selectedGender, selectedAddress, userLocation]);

  const filteredRelated = useMemo(() => {
    let list = relatedProducts;
    if (showOnlyNearby) {
      list = list.filter(p => p.isInstantBuyable);
    }
    // Filter out inactive products / inactive store or warehouse brand products
    list = list.filter((p: any) => p.isStoreInactive !== true && p.isAvailable !== false);

    // Enforce same gender products for "You may also like"
    const targetGenders = Array.isArray(product?.gender)
      ? product.gender.map((g: string) => String(g).toUpperCase())
      : product?.gender
      ? [String(product.gender).toUpperCase()]
      : (selectedGender ? [String(selectedGender).toUpperCase()] : []);

    if (targetGenders.length > 0) {
      list = list.filter((p: any) => {
        if (!p.gender || (Array.isArray(p.gender) && p.gender.length === 0)) return true;
        const pGenders = (Array.isArray(p.gender) ? p.gender : [p.gender]).map((g: string) => String(g).toUpperCase());
        return pGenders.some((g: string) => targetGenders.includes(g) || g === 'UNISEX');
      });
    }
    return list;
  }, [relatedProducts, showOnlyNearby, product?.gender, selectedGender]);

  const headerOpacity = scrollY.interpolate({
    inputRange: [0, 120],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const imageScale = scrollY.interpolate({
    inputRange: [-150, 0],
    outputRange: [1.3, 1],
    extrapolate: 'clamp',
  });

  const handleShare = async () => {
    if (!product) return;
    try {
      const productUrl = `https://www.theflashfits.com/product/${id}`;
      const priceVal = product.discountPrice || product.price;
      const priceText = priceVal ? ` (₹${priceVal})` : '';

      const shareMessage = [
        `Check out ${product.name}${priceText} on FlashFits! ⚡`,
        `Try it on at home with 30-minute delivery:`,
        productUrl,
      ].join('\n\n');

      await Share.share({
        title: product.name,
        message: shareMessage,
        url: productUrl,
      });
    } catch (error) {
      console.error('Error sharing:', error);
    }
  };

  const handleBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(app)/(tabs)');
    }
  }, [router]);

  useEffect(() => {
    const onBackPress = () => {
      handleBack();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack]);

  const isNearby = product?.isNearby || false;
  const isMerchantOffline = product?.isOnline === false || product?.merchantId?.isOnline === false || product?.fulfillmentOptions?.directStore?.isOnline === false;
  const isOnline = !isMerchantOffline;
  const productIsNearby = isNearby;

  const isWarehouseDelivered = useMemo(() => {
    if (selectedFulfillmentMode === 'directStore') return false;
    if (isFromStore && !product?.isWarehouseListing && product?.source !== 'warehouse') return false;
    return !!(
      selectedFulfillmentMode === 'flashmart' ||
      product?.isWarehouseListing ||
      product?.source === 'warehouse' ||
      product?.merchantId?.fulfillmentType === 'warehouse' ||
      product?.merchantId?.isWarehouse
    );
  }, [selectedFulfillmentMode, product, isFromStore]);

  const handleNavigateMerchant = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isWarehouseDelivered) {
      const brandId = product?.merchantId?._id || product?.merchantId || product?.sourceMerchantId || product?.brandId?._id || product?.brandId;
      if (brandId) {
        const brandName = product?.brandId?.name || product?.merchantId?.shopName || product?.sourceMerchantName || '';
        router.push({
          pathname: '/(app)/(tabs)/flashmart',
          params: { brandId: String(brandId), brandName: String(brandName) },
        } as any);
      } else {
        router.push('/(app)/(tabs)/flashmart' as any);
      }
    } else {
      const storeId = product?.shopMerchantId || product?.merchantId?._id || product?.merchantId;
      if (storeId) {
        router.push({
          pathname: '/merchant/[id]',
          params: { id: String(storeId), isWarehouse: 'false' },
        } as any);
      }
    }
  };

  const showFeedback = () => {
    setShowAddedFeedback(true);
    Animated.sequence([
      Animated.timing(feedbackOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.delay(2000),
      Animated.timing(feedbackOpacity, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start(() => setShowAddedFeedback(false));
  };

  const handleWishlistToggle = () => {
    if (product) {
      const activeVariant = product.variants.find((v: any) => v.color?.name === selectedColor) || product.variants[0];
      const targetVariantId = activeVariant?.colorVariantId || activeVariant?._id;
      toggleWishlist(product._id, targetVariantId);

      Animated.sequence([
        Animated.spring(wishlistScale, { toValue: 1.3, useNativeDriver: true, friction: 3 }),
        Animated.spring(wishlistScale, { toValue: 1, useNativeDriver: true, friction: 5 }),
      ]).start();
    }
  };

  const isStoreInactive =
    product?.isStoreInactive === true ||
    product?.isAvailable === false ||
    product?.merchantId?.isActive === false;

  const totalAvailableStock = useMemo(() => {
    if (!product?.variants) return 0;
    return product.variants.reduce((total: number, v: any) => {
      const sizesStock = (v.sizes || []).reduce((sSum: number, s: any) => sSum + Math.max(0, s.stock || 0), 0);
      return total + (sizesStock || Math.max(0, v.stock || 0));
    }, 0);
  }, [product?.variants]);

  const isEntirelyOutOfStock = isStoreInactive || totalAvailableStock <= 0;

  const handleOpenDeliveryOptions = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (isStoreInactive) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      showToast({ message: 'This store is currently not taking orders.', type: 'warning' });
      return;
    }

    if (isEntirelyOutOfStock) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      showToast({ message: 'This item is currently out of stock.', type: 'warning' });
      return;
    }

    if (hasAnyTryAndBuy) {
      if (
        (selectedFulfillmentMode === 'courier' && !isMerchantOffline) ||
        (!flashmartAvailable && selectedFulfillmentMode === 'flashmart') ||
        (!directStoreAvailable && selectedFulfillmentMode === 'directStore')
      ) {
        if (isFromStore && directStoreAvailable) {
          setSelectedFulfillmentMode('directStore');
        } else {
          setSelectedFulfillmentMode(flashmartAvailable ? 'flashmart' : 'directStore');
        }
      }
    } else {
      setSelectedFulfillmentMode('courier');
    }

    setDeliveryOptionsModalVisible(true);
  };

  const handleAddToCartSelectedMode = async () => {
    if (!selectedSize) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showToast({ message: 'Please select a size', type: 'warning' });
      return;
    }

    try {
      setIsAdding(true);
      const activeVariant = product.variants.find((v: any) =>
        (v.color?.name || 'Default') === (selectedColor || 'Default') && v.size === selectedSize
      ) || product.variants.find((v: any) =>
        (v.color?.name || 'Default') === (selectedColor || 'Default')
      ) || product.variants[0];

      // Robust variant stock check
      const variantStock = (selectedSize && activeVariant.sizes?.length)
        ? (activeVariant.sizes.find((s: any) => s.size === selectedSize)?.stock ?? activeVariant?.stock ?? 0)
        : (activeVariant?.stock ?? 0);

      if (variantStock <= 0) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showToast({ message: `Size ${selectedSize} is currently out of stock`, type: 'error' });
        setIsAdding(false);
        return;
      }

      if (currentInCartQty >= variantStock) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        showToast({
          message: variantStock === 1
            ? `Size ${selectedSize} has only 1 in stock, and it's already in your bag!`
            : `Size ${selectedSize} has reached maximum available stock (${variantStock}) in your bag.`,
          type: 'warning'
        });
        setIsAdding(false);
        return;
      }

      const rawMerchantId = product.merchantId?._id || product.merchantId;
      const targetMerchantId = rawMerchantId ? String(rawMerchantId) : (product.source === 'warehouse' || selectedFulfillmentMode === 'flashmart' ? 'flashmart' : 'flashmart');

      // Check if item was already in cart before adding
      let existed = false;
      let prevQty = 0;
      if (selectedFulfillmentMode === 'courier') {
        const existing = courierCart?.items?.find((i: any) =>
          String(i.productId?._id || i.productId) === String(product._id) &&
          (String(i.variantId) === String(activeVariant._id) || i.size === selectedSize) &&
          i.size === selectedSize
        );
        if (existing) {
          existed = true;
          prevQty = existing.quantity || 1;
        }
      } else {
        const isWh = selectedFulfillmentMode === 'flashmart';
        const existing = cart?.items?.find((i: any) =>
          String(i.productId?._id || i.productId) === String(product._id) &&
          (String(i.variantId) === String(activeVariant._id) || i.size === selectedSize) &&
          i.size === selectedSize &&
          (isWh ? i.source === 'warehouse' : i.source !== 'warehouse')
        );
        if (existing) {
          existed = true;
          prevQty = existing.quantity || 1;
        }
      }

      setWasAlreadyInCart(existed);
      setLastAddedItemQty(existed ? prevQty + 1 : 1);

      const variantImage = activeVariant?.images?.[0]?.url || product.variants?.[0]?.images?.[0]?.url || '';

      if (selectedFulfillmentMode === 'courier') {
        await addItemToCourierCart({
          productId: product._id,
          variantId: activeVariant._id,
          size: selectedSize,
          quantity: 1,
          merchantId: targetMerchantId,
          image: { url: variantImage },
          product,
          productName: product.name,
          price: activeVariant.price || product.price,
          mrp: activeVariant.mrp || product.mrp,
          shopName: merchantShopName,
        });
        setLastAddedCartType('courier');
      } else if (selectedFulfillmentMode === 'flashmart') {
        await addItemToCart({
          productId: product._id,
          variantId: activeVariant._id,
          size: selectedSize,
          quantity: 1,
          merchantId: targetMerchantId,
          image: { url: variantImage },
          source: 'warehouse',
          product,
          productName: product.name,
          price: activeVariant.price || product.price,
          mrp: activeVariant.mrp || product.mrp,
          shopName: 'FlashFits Warehouse',
        });
        setLastAddedCartType('flashmart');
      } else {
        await addItemToCart({
          productId: product._id,
          variantId: activeVariant._id,
          size: selectedSize,
          quantity: 1,
          merchantId: targetMerchantId,
          image: { url: variantImage },
          source: 'shop',
          product,
          productName: product.name,
          price: activeVariant.price || product.price,
          mrp: activeVariant.mrp || product.mrp,
          shopName: merchantShopName,
        });
        setLastAddedCartType('directStore');
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDeliveryOptionsModalVisible(false);
      const targetStoreName = merchantShopName;
      showToast({
        message: (selectedFulfillmentMode === 'directStore' && isMerchantOffline)
          ? `Added to ${targetStoreName} cart (Store offline)`
          : selectedFulfillmentMode === 'directStore'
            ? `Added to ${targetStoreName} cart`
            : selectedFulfillmentMode === 'flashmart'
              ? 'Added to Warehouse cart'
              : 'Added to cart',
        type: 'success'
      });
    } catch (error: any) {
      const serverMessage = error?.response?.data?.message || '';
      const isLimitError = error?.response?.status === 400 && (
        /limit|6|try & buy|slot/i.test(serverMessage)
      );

      if (isLimitError) {
        setDeliveryOptionsModalVisible(false);
        setLimitErrorMessage(serverMessage || "You can only have up to 6 Try & Buy item slots per merchant.");
        setLimitErrorModalVisible(true);
      } else {
        if (error?.response?.status !== 400) {
          console.error('Failed to add to cart:', {
            status: error?.response?.status,
            url: `${error?.config?.baseURL || ''}${error?.config?.url || ''}`,
            data: error?.response?.data,
            message: error?.message,
          });
        }
        showToast({ message: serverMessage || 'Failed to add item to bag. Please try again.', type: 'error' });
      }
    } finally {
      setIsAdding(false);
    }
  };

  const colorOptions = useMemo(() => {
    if (!product?.variants) return [];
    const map = new Map();
    product.variants.forEach((v: any) => {
      const cName = v.color?.name || 'Default';
      if (!map.has(cName)) {
        map.set(cName, v.color || { name: 'Default', hex: '#ccc' });
      }
    });
    return Array.from(map.values());
  }, [product?.variants]);

  const availableSizes = useMemo(() => {
    if (!product?.variants) return [];
    return product.variants.filter((v: any) => (v.color?.name || 'Default') === (selectedColor || 'Default'));
  }, [product?.variants, selectedColor]);

  const activeVariant = useMemo(() => {
    if (!product?.variants) return null;
    const match = product.variants.find((v: any) =>
      (v.color?.name || 'Default') === (selectedColor || 'Default') && v.size === selectedSize
    );
    return match || availableSizes[0] || product.variants[0];
  }, [product?.variants, selectedColor, selectedSize, availableSizes]);

  // Check if the selected variant/size is currently in user's Try & Buy or Courier cart
  const currentInCartEntry = useMemo(() => {
    if (!product || !selectedSize || !activeVariant) return null;
    const matchesItem = (i: any) =>
      String(i.productId?._id || i.productId) === String(product._id) &&
      (String(i.variantId) === String(activeVariant._id) || i.size === selectedSize) &&
      i.size === selectedSize;

    const tbItems = cart?.items || [];
    const courierItems = courierCart?.items || [];

    if (selectedFulfillmentMode === 'courier') {
      const cItem = courierItems.find(matchesItem);
      if (cItem) return { item: cItem, isCourier: true };
      const tbItem = tbItems.find(matchesItem);
      if (tbItem) return { item: tbItem, isCourier: false };
      return null;
    }

    const isWh = selectedFulfillmentMode === 'flashmart';
    const preferredTb = tbItems.find((i: any) =>
      matchesItem(i) && (isWh ? i.source === 'warehouse' : i.source !== 'warehouse')
    ) || tbItems.find(matchesItem);
    if (preferredTb) return { item: preferredTb, isCourier: false };

    const fallbackCourier = courierItems.find(matchesItem);
    if (fallbackCourier) return { item: fallbackCourier, isCourier: true };
    return null;
  }, [product, selectedSize, activeVariant, selectedFulfillmentMode, courierCart?.items, cart?.items]);

  const currentInCartQty = currentInCartEntry?.item?.quantity || 0;

  const activeVariantStock = useMemo(() => {
    if (!activeVariant) return 0;
    if (selectedSize && activeVariant.sizes?.length) {
      const sizeObj = activeVariant.sizes.find((s: any) => s.size === selectedSize);
      if (sizeObj && typeof sizeObj.stock === 'number') return sizeObj.stock;
    }
    return activeVariant.stock ?? 0;
  }, [activeVariant, selectedSize]);

  const isMaxStockInCart = selectedSize ? (activeVariantStock > 0 && currentInCartQty >= activeVariantStock) : false;

  const [isUpdatingQty, setIsUpdatingQty] = useState(false);

  const handleInPageQtyChange = async (delta: -1 | 1) => {
    if (!currentInCartEntry || isUpdatingQty) return;
    const { item, isCourier } = currentInCartEntry;
    const nextQty = (item.quantity || 1) + delta;

    if (delta > 0 && activeVariantStock > 0 && nextQty > activeVariantStock) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      showToast({ message: `Only ${activeVariantStock} left in stock`, type: 'warning' });
      return;
    }

    setIsUpdatingQty(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (nextQty <= 0) {
        if (isCourier) await removeCourierItem(item._id);
        else await removeTBItem(item._id);
      } else {
        if (isCourier) await updateCourierQuantity(item._id, nextQty);
        else await updateTBQuantity(item._id, nextQty);
      }
    } catch (err: any) {
      showToast({
        message: err?.response?.data?.message || 'Could not update quantity.',
        type: 'error',
      });
    } finally {
      setIsUpdatingQty(false);
    }
  };

  // Fetch merchant-specific offers for this product's store
  const productMerchantId = useMemo(() => {
    const rawMid =
      product?.merchantId?._id ||
      product?.merchantId ||
      product?.shopMerchantId ||
      product?.sourceMerchantId;
    return rawMid ? String(rawMid) : null;
  }, [product]);

  useEffect(() => {
    if (!productMerchantId || productMerchantId.length !== 24) {
      setMerchantOffers([]);
      return;
    }
    let mounted = true;
    getMerchantOffers(productMerchantId)
      .then((res) => {
        if (mounted) setMerchantOffers(Array.isArray(res) ? res : []);
      })
      .catch(() => {
        if (mounted) setMerchantOffers([]);
      });
    return () => {
      mounted = false;
    };
  }, [productMerchantId]);

  // Filter offers & coupons applicable to this product
  const applicableOffers = useMemo(() => {
    if (!product) return [];

    const now = Date.now();
    const offerMap = new Map<string, any>();

    [...availableOffers, ...flashSales, ...merchantOffers].forEach((o: any) => {
      if (!o || !o._id) return;
      const key = String(o._id);
      if (!offerMap.has(key)) {
        offerMap.set(key, o);
      }
    });

    const prodIds = [
      product._id,
      product.styleGroupId,
      product.productCode,
      product.warehouseProductId,
      activeVariant?._id,
      ...(Array.isArray(product.variants) ? product.variants.map((v: any) => v._id) : []),
    ]
      .filter(Boolean)
      .map((x: any) => String(x));

    const prodCatId = product.categoryId?._id ? String(product.categoryId._id) : (product.categoryId ? String(product.categoryId) : null);
    const prodSubCatId = product.subCategoryId?._id ? String(product.subCategoryId._id) : (product.subCategoryId ? String(product.subCategoryId) : null);
    const prodCollectionIds = Array.isArray(product.collectionIds)
      ? product.collectionIds.map((c: any) => String(c?._id || c))
      : [];
    const prodGenders = (Array.isArray(product.gender) ? product.gender : (product.gender ? [product.gender] : []))
      .map((g: any) => String(g).toUpperCase());

    return Array.from(offerMap.values())
      .filter((offer: any) => {
        if (offer.isActive === false) return false;
        if (offer.startDate && new Date(offer.startDate).getTime() > now) return false;
        if (offer.endDate && new Date(offer.endDate).getTime() <= now) return false;

        // Exclude offers permanently unavailable to this user
        if (
          offer.reason === 'You have already used this offer' ||
          offer.reason === 'This offer is for first-time users only' ||
          offer.reason === 'Offer usage limit reached' ||
          offer.reason === 'This coupon is not valid for your account'
        ) {
          return false;
        }

        // Scope / merchant match
        if (offer.scope === 'merchant') {
          const offerMid = offer.merchantId?._id ? String(offer.merchantId._id) : (offer.merchantId ? String(offer.merchantId) : null);
          if (!offerMid || !productMerchantId || offerMid !== productMerchantId) {
            return false;
          }
        }

        // Fulfillment / order type match
        if (offer.applicableTo && offer.applicableTo !== 'both') {
          if (offer.applicableTo === 'try_and_buy' && !hasAnyTryAndBuy) {
            return false;
          }
        }

        // Item-level conditions (matches backend offerEngine.isItemApplicable)
        const cond = offer.conditions || {};
        const condProductIds = cond.productIds || [];
        const condCategoryIds = cond.categoryIds || [];
        const condSubCategoryIds = cond.subCategoryIds || [];
        const condCollectionId = cond.collectionId;
        const condGenders = cond.genders || [];

        const hasItemRestrictions =
          condProductIds.length > 0 ||
          condCategoryIds.length > 0 ||
          condSubCategoryIds.length > 0 ||
          Boolean(condCollectionId) ||
          condGenders.length > 0;

        if (!hasItemRestrictions) return true;

        if (condProductIds.length > 0) {
          const matchPid = condProductIds.some((pid: any) => prodIds.includes(String(pid?._id || pid)));
          if (matchPid) return true;
        }
        if (condCollectionId && prodCollectionIds.includes(String(condCollectionId?._id || condCollectionId))) {
          return true;
        }
        if (condCategoryIds.length > 0) {
          const catStrs = condCategoryIds.map((cid: any) => String(cid?._id || cid));
          if ((prodCatId && catStrs.includes(prodCatId)) || (prodSubCatId && catStrs.includes(prodSubCatId))) {
            return true;
          }
        }
        if (condSubCategoryIds.length > 0 && prodSubCatId) {
          const subCatStrs = condSubCategoryIds.map((sid: any) => String(sid?._id || sid));
          if (subCatStrs.includes(prodSubCatId)) return true;
        }
        if (condGenders.length > 0 && prodGenders.length > 0) {
          const condGendersUpper = condGenders.map((g: any) => String(g).toUpperCase());
          if (prodGenders.some((g: string) => condGendersUpper.includes(g))) return true;
        }

        return false;
      })
      .sort((a: any, b: any) => {
        const aIsCoupon = a.requiresCoupon || a.couponCode ? 1 : 0;
        const bIsCoupon = b.requiresCoupon || b.couponCode ? 1 : 0;
        if (bIsCoupon !== aIsCoupon) return bIsCoupon - aIsCoupon;
        return (b.priority || 0) - (a.priority || 0);
      });
  }, [product, activeVariant, availableOffers, flashSales, merchantOffers, productMerchantId, hasAnyTryAndBuy]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Loader size={60} />
        <Text style={styles.loadingText}>Loading product...</Text>
      </View>
    );
  }

  if (!product) {
    return (
      <View style={styles.errorContainer}>
        <Ionicons name="alert-circle-outline" size={44} color="#CBD5E1" />
        <Text style={styles.errorText}>Product not found</Text>
        <TouchableOpacity
          style={[styles.backButton, { backgroundColor: BrandColors.primaryDeep }]}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const images = activeVariant?.images || [];
  const discountPercent = (activeVariant?.mrp && activeVariant?.price && activeVariant.mrp > activeVariant.price)
    ? Math.round(((activeVariant.mrp - activeVariant.price) / activeVariant.mrp) * 100)
    : 0;

  return (
    <View style={styles.container}>

      {/* Animated Blur Header */}
      <Animated.View style={[styles.header, { opacity: headerOpacity, paddingTop: insets.top }]}>
        <View style={styles.headerContent}>
          <View style={{ flex: 1 }} />
        </View>
      </Animated.View>

      {/* Floating Static Header */}
      <View style={[styles.staticHeader, { paddingTop: insets.top + 6 }]}>
        <TouchableOpacity
          style={styles.staticIcon}
          onPress={handleBack}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1 }} />
        <View style={{ width: 36 }} />
      </View>

      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        bounces
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
          />
        }
      >
        {/* Image Gallery with Parallax */}
        <View style={styles.imageGallery}>
          <FlatList
            key={`gallery-${selectedColor || 'default'}`}
            data={images}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(img: any, index: number) => String(img?.public_id || img?.url || index)}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            windowSize={3}
            removeClippedSubviews={true}
            getItemLayout={(_data, index) => ({
              length: width,
              offset: width * index,
              index,
            })}
            onMomentumScrollEnd={(e) => setActiveIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item: img, index }) => (
              <Animated.View
                style={{
                  width,
                  height: IMAGE_HEIGHT,
                  transform: [{ scale: imageScale }],
                }}
              >
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => {
                    setZoomIndex(index);
                    setIsZoomVisible(true);
                  }}
                  style={{ width: '100%', height: '100%' }}
                  accessibilityRole="button"
                  accessibilityLabel={`View product image ${index + 1} of ${images.length} in full screen`}
                >
                  <Image source={{ uri: optimizeCloudinaryUrl(img.url, 'HERO') }} style={styles.mainImage} contentFit="cover" transition={300} />
                </TouchableOpacity>
              </Animated.View>
            )}
          />

          {/* Image Counter Pill */}
          <View style={styles.imageCounter}>
            <BlurView intensity={40} tint="dark" style={[StyleSheet.absoluteFill, { borderRadius: 10 }]} />
            <Text style={styles.imageCounterText}>{activeIndex + 1}/{images.length}</Text>
          </View>

          {/* Pagination Dots */}
          <View style={styles.pagination}>
            {images.map((_: any, i: number) => (
              <Animated.View
                key={i}
                style={[
                  styles.dot,
                  i === activeIndex && [styles.activeDot, { backgroundColor: '#FFFFFF' }],
                ]}
              />
            ))}
          </View>

          {/* Bottom Shade Gradient */}
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.12)', 'rgba(0,0,0,0.32)']}
            style={styles.imageBottomShade}
          />
        </View>

        {/* Content Card */}
        <View style={styles.content}>
          {/* Brand + Rating Row */}
          <View style={styles.topRow}>
            <View style={{ flex: 1, marginRight: 16 }}>
              <Text style={styles.name}>{product.name}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 }}>
                <View style={styles.ratingBadge}>
                  <Ionicons name="star" size={10} color="#B45309" />
                  <Text style={styles.ratingText}>{product.ratings || '4.5'}</Text>
                </View>
              </View>
            </View>
            <TouchableOpacity
              style={styles.inlineShareBtn}
              onPress={handleShare}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Share product"
            >
              <Ionicons name="share-social-outline" size={15} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Price & Status Badges */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}>
              <Text style={styles.price}>₹{activeVariant.price}</Text>
              {discountPercent > 0 && (
                <>
                  <Text style={styles.mrp}>₹{activeVariant.mrp}</Text>
                  <Text style={styles.discountText}>{discountPercent}% off</Text>
                </>
              )}
            </View>

            {productIsNearby && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {isMerchantOffline && (
                  <View style={styles.statusPillWarning}>
                    <Ionicons name="moon" size={10} color="#B45309" style={{ marginRight: 4 }} />
                    <Text style={styles.statusPillWarningText}>Store offline</Text>
                  </View>
                )}
                {product?.isTriable && (
                  <View style={styles.statusPillSuccess}>
                    <Ionicons name="flash" size={10} color="#059669" style={{ marginRight: 4 }} />
                    <Text style={styles.statusPillSuccessText}>Try & Buy</Text>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Applicable Offers & Coupons */}
          {applicableOffers.length > 0 && (
            <View style={styles.offersSection}>
              <View style={styles.offersSectionHeader}>
                <View style={styles.offersSectionTitleRow}>
                  <Ionicons name="pricetag" size={14} color={BrandColors.primaryDeep} />
                  <Text style={styles.offersSectionTitle}>Applicable Offers & Coupons</Text>
                </View>
                <View style={[styles.offersCountPill, { backgroundColor: BrandColors.softCyan }]}>
                  <Text style={[styles.offersCountText, { color: BrandColors.primaryDeep }]}>
                    {applicableOffers.length} available
                  </Text>
                </View>
              </View>
              <MerchantCouponCarousel offers={applicableOffers} theme={theme} />
            </View>
          )}

          {/* Store Inactive or Out of Stock Alert Banner */}
          {isStoreInactive && (
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: '#FEF2F2',
              borderWidth: 1,
              borderColor: '#FECACA',
              borderRadius: 12,
              padding: 12,
              marginBottom: 16,
              gap: 10,
            }}>
              <Ionicons name="alert-circle" size={20} color="#DC2626" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: '#991B1B' }}>
                  Store Currently Inactive
                </Text>
                <Text style={{ fontSize: 11.5, color: '#B91C1C', marginTop: 2, lineHeight: 16 }}>
                  This partner merchant is temporarily not accepting orders. Items cannot be added to your bag.
                </Text>
              </View>
            </View>
          )}

          {!isStoreInactive && isEntirelyOutOfStock && (
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: '#F8FAFC',
              borderWidth: 1,
              borderColor: '#E2E8F0',
              borderRadius: 12,
              padding: 12,
              marginBottom: 16,
              gap: 10,
            }}>
              <Ionicons name="information-circle" size={20} color="#64748B" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: '#1E293B' }}>
                  Currently Out of Stock
                </Text>
                <Text style={{ fontSize: 11.5, color: '#64748B', marginTop: 2, lineHeight: 16 }}>
                  All sizes for this product are currently sold out. Check back later or save to your wishlist.
                </Text>
              </View>
            </View>
          )}

          {/* Merchant / Brand Section */}
          <TouchableOpacity
            style={styles.merchantSection}
            onPress={handleNavigateMerchant}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`View ${product.merchantId?.shopName || product.shopMerchantName || product.sourceMerchantName || 'Partner Store'}`}
          >
            <View style={styles.merchantLogoContainer}>
              {product.merchantId?.logo?.url ? (
                <Image
                  source={{ uri: optimizeCloudinaryUrl(product.merchantId.logo.url, 'THUMB') }}
                  style={styles.merchantLogo}
                  contentFit="contain"
                />
              ) : (
                <Image
                  source={flashfitsLogo}
                  style={styles.merchantLogo}
                  contentFit="contain"
                />
              )}
            </View>
            <View style={styles.merchantInfo}>
              <Text style={styles.merchantName} numberOfLines={1}>
                {isWarehouseDelivered ? (
                  <>
                    <Text style={styles.merchantPrefix}>FF Warehouse • </Text>
                    <Text style={styles.merchantHighlight}>
                      {product.merchantId?.shopName || product.sourceMerchantName || product.brandId?.name || 'Partner Brand'}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.merchantPrefix}>Sold by </Text>
                    <Text style={styles.merchantHighlight}>
                      {product.merchantId?.shopName || product.shopMerchantName || 'Partner Store'}
                    </Text>
                  </>
                )}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#64748B" />
          </TouchableOpacity>

          {/* Dual Availability Banner - Store available when Warehouse is primary */}
          {isWarehouseDelivered && (product.availableInShop || directStoreAvailable) && (
            <TouchableOpacity
              style={styles.dualBanner}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                const storeId = product.shopMerchantId || product.merchantId?._id || product.merchantId;
                if (storeId) {
                  router.push({
                    pathname: '/merchant/[id]',
                    params: { id: String(storeId), isWarehouse: 'false' }
                  } as any);
                }
              }}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Also in store at ${product.shopMerchantName || product.merchantId?.shopName || 'Store'}`}
            >
              <View style={styles.dualBannerLeft}>
                <Ionicons name="storefront-outline" size={14} color="#64748B" />
                <Text style={styles.dualBannerText} numberOfLines={1}>
                  Also in store at <Text style={styles.dualBannerBold}>{product.shopMerchantName || product.merchantId?.shopName || 'Store'}</Text>
                </Text>
              </View>
              <View style={styles.dualBannerAction}>
                <Text style={styles.dualBannerActionText}>View</Text>
                <Ionicons name="chevron-forward" size={13} color="#64748B" />
              </View>
            </TouchableOpacity>
          )}

          {/* Dual Availability Banner - Warehouse available when Store is primary */}
          {!isWarehouseDelivered && flashmartAvailable && (
            <TouchableOpacity
              style={styles.dualBanner}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                const brandId = product?.merchantId?._id || product?.merchantId || product?.sourceMerchantId || product?.brandId?._id || product?.brandId;
                const brandName = product?.brandId?.name || product?.merchantId?.shopName || product?.sourceMerchantName || '';
                if (brandId) {
                  router.push({
                    pathname: '/(app)/(tabs)/flashmart',
                    params: { brandId: String(brandId), brandName: String(brandName) },
                  } as any);
                } else {
                  router.push('/(app)/(tabs)/flashmart' as any);
                }
              }}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Also available in FlashMart Warehouse"
            >
              <View style={styles.dualBannerLeft}>
                <Ionicons name="flash-outline" size={14} color="#64748B" />
                <Text style={styles.dualBannerText} numberOfLines={1}>
                  Also available in <Text style={styles.dualBannerBold}>FlashMart Warehouse</Text>
                </Text>
              </View>
              <View style={styles.dualBannerAction}>
                <Text style={styles.dualBannerActionText}>View</Text>
                <Ionicons name="chevron-forward" size={13} color="#64748B" />
              </View>
            </TouchableOpacity>
          )}

          {/* Divider */}
          <View style={styles.divider} />

          {/* Color Selection */}
          {colorOptions.length > 1 && colorOptions.some((c: any) => c && c.name && c.name.toLowerCase() !== 'none' && c.name.trim() !== '') && (
            <>
              <Text style={styles.sectionTitle}>
                Color <Text style={styles.sectionSubtitle}>{formatText(selectedColor || '')}</Text>
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectionRow}>
                {colorOptions.map((c: any, i: number) => {
                  if (!c || !c.name || c.name.toLowerCase() === 'none' || c.name.trim() === '') return null;
                  const isSelected = selectedColor === c.name;
                  return (
                    <TouchableOpacity
                      key={i}
                      onPress={() => {
                        setSelectedColor(c.name);
                        const sizesForColor = product.variants.filter((v: any) => (v.color?.name || 'Default') === c.name);
                        const firstInStock = sizesForColor.find((v: any) => v.stock > 0) || sizesForColor[0];
                        if (firstInStock) setSelectedSize(firstInStock.size);
                        setActiveIndex(0);
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={`Color ${formatText(c.name)}`}
                      accessibilityState={{ selected: isSelected }}
                      style={[
                        styles.colorChip,
                        isSelected && { borderColor: BrandColors.primaryDeep, borderWidth: 1.5, backgroundColor: '#FFFFFF' },
                      ]}
                    >
                      <View
                        style={[
                          styles.colorCircle,
                          { backgroundColor: c.hex || '#ccc' },
                          isSelected && {
                            ...Platform.select({
                              ios: { shadowColor: c.hex, shadowOpacity: 0.35, shadowRadius: 3, shadowOffset: { width: 0, height: 1.5 } },
                              android: { elevation: 2 },
                            }),
                          },
                        ]}
                      />
                      <Text style={[styles.chipText, isSelected && { color: BrandColors.primaryDeep, fontFamily: Typography.fontFamily.bold }]}>
                        {formatText(c.name)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </>
          )}

          {/* Size Selection */}
          <Text style={styles.sectionTitle}>
            Size <Text style={styles.sectionSubtitle}>{selectedSize || 'Select'}</Text>
          </Text>
          <View style={styles.sizeGrid}>
            {availableSizes.map((s: any, i: number) => {
              const isSelected = selectedSize === s.size;
              const outOfStock = (s.stock ?? 0) <= 0;
              return (
                <TouchableOpacity
                  key={i}
                  onPress={() => {
                    if (!outOfStock) {
                      setSelectedSize(s.size);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    }
                  }}
                  disabled={outOfStock}
                  activeOpacity={0.7}
                  hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Size ${s.size}${outOfStock ? ', out of stock' : ''}`}
                  accessibilityState={{ selected: isSelected, disabled: outOfStock }}
                  style={[
                    styles.sizeChip,
                    isSelected && { backgroundColor: '#EBFDFF', borderColor: '#0E7490', borderWidth: 1.5 },
                    outOfStock && styles.disabledSizeChip,
                  ]}
                >
                  <Text
                    style={[
                      styles.sizeText,
                      isSelected && [styles.selectedSizeText, { color: '#0E7490' }],
                      outOfStock && styles.disabledSizeText,
                    ]}
                  >
                    {s.size}
                  </Text>
                  {outOfStock && <View style={styles.strikethrough} />}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* FlashFits Perks & Guarantees */}
          <View style={styles.perksCard}>
            <View style={styles.perksHeader}>
              <View style={styles.perksHeaderLeft}>
                <Ionicons name="sparkles" size={12} color="#0F172A" />
                <Text style={styles.perksHeaderTitle}>FLASHFITS PROMISE</Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setShowPromiseModal(true);
                }}
                style={styles.perksHowItWorksBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="How FlashFits Promise works"
              >
                <Text style={styles.perksHowItWorksText}>How it works</Text>
                <Ionicons name="chevron-forward" size={11} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={styles.perksGrid}>
              {/* Row 1 */}
              <View style={styles.perksRow}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setShowPromiseModal(true);
                  }}
                  style={styles.perkItem}
                  accessibilityRole="button"
                  accessibilityLabel="Try and Buy, try before paying"
                >
                  <View style={[styles.perkIconWrap, { backgroundColor: '#F0FDF4' }]}>
                    <Ionicons name="shirt-outline" size={15} color="#16A34A" />
                  </View>
                  <View style={styles.perkContent}>
                    <Text style={styles.perkTitle}>Try & Buy</Text>
                    <Text style={styles.perkSub} numberOfLines={1}>Try before paying</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setShowPromiseModal(true);
                  }}
                  style={styles.perkItem}
                  accessibilityRole="button"
                  accessibilityLabel="30-Minute Delivery, quick to your door"
                >
                  <View style={[styles.perkIconWrap, { backgroundColor: '#FEF3C7' }]}>
                    <Ionicons name="flash-outline" size={15} color="#D97706" />
                  </View>
                  <View style={styles.perkContent}>
                    <Text style={styles.perkTitle}>30-Min Delivery</Text>
                    <Text style={styles.perkSub} numberOfLines={1}>Quick to your door</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {/* Row 2 */}
              <View style={styles.perksRow}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setShowPromiseModal(true);
                  }}
                  style={styles.perkItem}
                  accessibilityRole="button"
                  accessibilityLabel="Instant Return, hand back on spot"
                >
                  <View style={[styles.perkIconWrap, { backgroundColor: '#EFF6FF' }]}>
                    <Ionicons name="refresh-outline" size={15} color="#2563EB" />
                  </View>
                  <View style={styles.perkContent}>
                    <Text style={styles.perkTitle}>Instant Return</Text>
                    <Text style={styles.perkSub} numberOfLines={1}>Hand back on spot</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setShowPromiseModal(true);
                  }}
                  style={styles.perkItem}
                  accessibilityRole="button"
                  accessibilityLabel="Store Price, same price as store"
                >
                  <View style={[styles.perkIconWrap, { backgroundColor: '#FAF5FF' }]}>
                    <Ionicons name="pricetag-outline" size={15} color="#9333EA" />
                  </View>
                  <View style={styles.perkContent}>
                    <Text style={styles.perkTitle}>Store Price</Text>
                    <Text style={styles.perkSub} numberOfLines={1}>Same price as store</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowPromiseModal(true);
              }}
              style={styles.perksFooter}
              accessibilityRole="button"
              accessibilityLabel="Rider waits while you try, 100% original brand sourcing. View details"
            >
              <Ionicons name="shield-checkmark" size={12} color="#059669" />
              <Text style={styles.perksFooterText}>
                Rider waits while you try • 100% Original Brand Sourcing
              </Text>
            </TouchableOpacity>
          </View>

          <View style={{ marginBottom: 26 }}>
            <View style={{ flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E2E8F0', marginBottom: 16 }}>
              {[
                { id: 'details', label: 'Details' },
                ...(product.features?.length ? [{ id: 'features', label: 'Highlights' }] : []),
                ...(product.attributes?.length ? [{ id: 'specs', label: 'Specs' }] : [])
              ].map(tab => (
                <TouchableOpacity
                  key={tab.id}
                  onPress={() => setActiveDetailTab(tab.id as any)}
                  style={{ paddingVertical: 10, marginRight: 24, borderBottomWidth: 2, borderBottomColor: activeDetailTab === tab.id ? BrandColors.matteBlack : 'transparent', paddingHorizontal: 2 }}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.label}
                  accessibilityState={{ selected: activeDetailTab === tab.id }}
                >
                  <Text style={{ fontSize: 13, fontFamily: activeDetailTab === tab.id ? Typography.fontFamily.semiBold : Typography.fontFamily.medium, color: activeDetailTab === tab.id ? BrandColors.matteBlack : '#64748B' }}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ minHeight: 60 }}>
              {activeDetailTab === 'details' && (
                <View>
                  <Text
                    style={[styles.description, { lineHeight: 22 }]}
                    numberOfLines={isDescExpanded ? undefined : 3}
                  >
                    {product.description ||
                      'Elevate your wardrobe with this stylish and durable piece. Crafted with premium materials for ultimate comfort and a sleek modern look.'}
                  </Text>
                  {(product.description || 'Elevate your wardrobe with this stylish and durable piece. Crafted with premium materials for ultimate comfort and a sleek modern look.').length > 120 && (
                    <TouchableOpacity
                      onPress={() => setIsDescExpanded(!isDescExpanded)}
                      style={{ marginTop: 6, alignSelf: 'flex-start' }}
                      activeOpacity={0.7}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel={isDescExpanded ? 'Read less description' : 'Read more description'}
                    >
                      <Text style={{
                        fontSize: 12,
                        fontFamily: Typography.fontFamily.bold,
                        color: BrandColors.matteBlack,
                        textDecorationLine: 'underline',
                      }}>
                        {isDescExpanded ? 'Read Less' : '... Read More'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {activeDetailTab === 'features' && (
                <View>
                  {product.features?.map((feature: string, index: number) => (
                    <View key={index} style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8, paddingHorizontal: 4 }}>
                      <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#94A3B8', marginTop: 8, marginRight: 10 }} />
                      <Text style={[styles.description, { flex: 1, lineHeight: 20 }]}>{feature}</Text>
                    </View>
                  ))}
                </View>
              )}

              {activeDetailTab === 'specs' && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
                  {product.attributes?.map((attr: any, index: number) => (
                    <View key={index} style={{ width: '50%', marginBottom: 14, paddingRight: 8 }}>
                      <Text style={{ fontSize: 11, color: '#64748B', fontFamily: Typography.fontFamily.medium, textTransform: 'uppercase', marginBottom: 3, letterSpacing: 0.5 }}>{formatText(attr.attributeId?.name || attr.attribute?.name || attr.name || attr.key || 'Specification')}</Text>
                      <Text style={{ fontSize: 13, color: '#1E293B', fontFamily: Typography.fontFamily.semiBold }}>{formatText(attr.value)}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>

          {/* Complete the Look Section */}
          {product?.matchingProducts && product.matchingProducts.length > 0 && (
            <View style={styles.relatedSection}>
              <View style={[styles.relatedHeader, { marginBottom: 14 }]}>
                <Text style={[styles.sectionTitle, { marginBottom: 0, marginTop: 0 }]}>Complete the Look</Text>
              </View>
              <FlatList
                data={product.matchingProducts}
                horizontal
                nestedScrollEnabled={true}
                removeClippedSubviews={false}
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item: any) => item._id}
                contentContainerStyle={styles.relatedList}
                renderItem={({ item }: { item: any }) => (
                  <ProductCard
                    product={item}
                    width={160}
                    containerStyle={styles.relatedCard}
                    fromExplore={isExplore}
                    fromStore={isFromStore}
                    isNearby={item.isInstantBuyable || item.isNearby}
                    isOnline={item.isOnline !== false}
                  />
                )}
              />
            </View>
          )}

          {/* Related Products Section */}
          <View style={styles.relatedSection}>
            <View style={[styles.relatedHeader, { justifyContent: 'space-between', marginBottom: 14 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[styles.sectionTitle, { marginBottom: 0, marginTop: 0 }]}>You may also like</Text>
                {loadingRelated && <ActivityIndicator size="small" color={theme.primary} />}
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                  <Text style={styles.toggleLabel}>Instant Try & Buy</Text>
                  <Text style={styles.toggleSublabel}>Nearby stores only</Text>
                </View>
                <Switch
                  value={showOnlyNearby}
                  onValueChange={(val) => {
                    setShowOnlyNearby(val);
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  }}
                  trackColor={{ false: '#E2E8F0', true: BrandColors.primary }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor="#E2E8F0"
                  style={{ transform: [{ scale: 0.75 }] }}
                />
              </View>
            </View>

            {filteredRelated.length > 0 ? (
              <FlatList
                data={filteredRelated}
                horizontal
                nestedScrollEnabled={true}
                removeClippedSubviews={false}
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item: any) => item._id}
                contentContainerStyle={styles.relatedList}
                renderItem={({ item }: { item: any }) => (
                  <ProductCard
                    product={item}
                    width={160}
                    containerStyle={styles.relatedCard}
                    fromExplore={isExplore}
                    fromStore={isFromStore}
                    isNearby={showOnlyNearby || item.isInstantBuyable || item.isNearby}
                    isOnline={item.isOnline !== false}
                  />
                )}
              />
            ) : !loadingRelated && (
              <View style={styles.emptyRelated}>
                <Text style={styles.emptyRelatedText}>
                  {showOnlyNearby
                    ? "No instant try items nearby. Try turning off the filter!"
                    : "No related products found."}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.spacer} />
        </View>
      </Animated.ScrollView>

      {/* Bottom Bar */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 12 }]}>

        <Animated.View style={{ transform: [{ scale: wishlistScale }] }}>
          <TouchableOpacity
            style={[styles.wishlistBtn, isWishlisted && { borderColor: '#DC2626', backgroundColor: '#FEF2F2' }]}
            onPress={handleWishlistToggle}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            accessibilityState={{ selected: isWishlisted }}
          >
            <Ionicons
              name={isWishlisted ? 'heart' : 'heart-outline'}
              size={21}
              color={isWishlisted ? '#DC2626' : '#64748B'}
            />
          </TouchableOpacity>
        </Animated.View>

        <TouchableOpacity
          style={styles.cartIconBtn}
          onPress={() => router.push('/cart')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Open shopping bag${instantCartCount + courierCartCount > 0 ? `, ${instantCartCount + courierCartCount} items` : ''}`}
        >
          <Ionicons name="bag-handle-outline" size={21} color="#64748B" />

          {instantCartCount > 0 && (
            <View style={[styles.cartBadge, styles.cartInstantBadge, { backgroundColor: '#B45309' }]}>
              <View style={[styles.cartBadgeContent, { paddingLeft: 2 }]}>
                <Text style={styles.cartBadgeText}>{instantCartCount > 9 ? '9+' : instantCartCount}</Text>
                <Ionicons name="flash" size={6} color="#fff" style={{ marginLeft: 1 }} />
              </View>
            </View>
          )}

          {courierCartCount > 0 && (
            <View style={[styles.cartBadge, styles.cartCourierBadge, { backgroundColor: BrandColors.primaryDeep }]}>
              <Text style={styles.cartBadgeText}>{courierCartCount > 9 ? '9+' : courierCartCount}</Text>
            </View>
          )}
        </TouchableOpacity>

        {currentInCartEntry && !isStoreInactive && !isEntirelyOutOfStock ? (
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={styles.inPageStepper}>
              <TouchableOpacity
                style={styles.inPageStepBtn}
                onPress={() => handleInPageQtyChange(-1)}
                disabled={isUpdatingQty}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Decrease quantity in cart"
              >
                <Ionicons
                  name={currentInCartQty <= 1 ? 'trash-outline' : 'remove'}
                  size={17}
                  color={currentInCartQty <= 1 ? '#EF4444' : '#0F172A'}
                />
              </TouchableOpacity>
              <Text style={styles.inPageStepQty}>{currentInCartQty}</Text>
              <TouchableOpacity
                style={[styles.inPageStepBtn, isMaxStockInCart && { opacity: 0.4 }]}
                onPress={() => handleInPageQtyChange(1)}
                disabled={isUpdatingQty}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Increase quantity in cart"
              >
                <Ionicons name="add" size={18} color="#0F172A" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.cartBtn}
              onPress={() => router.push('/(app)/cart' as any)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Go to cart"
            >
              <LinearGradient
                colors={theme.buttonGradient || BrandColors.buttonGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[StyleSheet.absoluteFill, { borderRadius: 14 }]}
              />
              <Ionicons name="bag-check-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.cartBtnText}>GO TO CART</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.cartBtn, (isAdding || isEntirelyOutOfStock || isMaxStockInCart) && { opacity: 0.85 }]}
            onPress={handleOpenDeliveryOptions}
            activeOpacity={0.85}
            disabled={isAdding || isEntirelyOutOfStock}
            accessibilityRole="button"
            accessibilityLabel={
              isStoreInactive
                ? 'Store inactive'
                : isEntirelyOutOfStock
                  ? 'Out of stock'
                  : isMaxStockInCart
                    ? 'Maximum quantity in bag'
                    : 'Add to bag'
            }
            accessibilityState={{ disabled: isAdding || isEntirelyOutOfStock }}
          >
            <LinearGradient
              colors={
                isEntirelyOutOfStock 
                  ? ['#64748B', '#475569'] 
                  : isMaxStockInCart 
                    ? ['#475569', '#334155'] 
                    : (theme.buttonGradient || BrandColors.buttonGradient)
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[StyleSheet.absoluteFill, { borderRadius: 14 }]}
            />
            {isAdding ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons 
                  name={
                    isEntirelyOutOfStock 
                      ? "alert-circle-outline" 
                      : isMaxStockInCart 
                        ? "checkmark-circle-outline" 
                        : "bag-handle-outline"
                  } 
                  size={18} 
                  color="#FFFFFF" 
                  style={{ marginRight: 8 }} 
                />
                <Text style={styles.cartBtnText}>
                  {isStoreInactive 
                    ? 'STORE INACTIVE' 
                    : isEntirelyOutOfStock 
                      ? 'OUT OF STOCK' 
                      : isMaxStockInCart 
                        ? (activeVariantStock === 1 ? 'MAX IN BAG (1 LEFT)' : 'MAX QUANTITY IN BAG') 
                        : 'ADD TO BAG'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* Delivery Options Popup Modal (Sliding Bottom Sheet) */}
      <Modal
        visible={deliveryOptionsModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setDeliveryOptionsModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setDeliveryOptionsModalVisible(false)}
          accessibilityRole="button"
          accessibilityLabel="Close delivery options"
        >
          <View
            style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.modalHandle} />

            {/* Header Row */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <View>
                <Text style={{ fontSize: 16, fontFamily: Typography.fontFamily.bold, color: '#0F172A' }}>
                  {hasAnyTryAndBuy
                    ? (flashmartAvailable && directStoreAvailable ? 'Select Delivery Option' : 'Doorstep Try & Buy')
                    : 'Select Delivery Option'}
                </Text>
                <Text style={{ fontSize: 12, color: '#64748B', fontFamily: Typography.fontFamily.medium, marginTop: 2 }}>
                  {hasAnyTryAndBuy
                    ? (flashmartAvailable && directStoreAvailable
                        ? "Choose your preferred Try & Buy option"
                        : isMerchantOffline
                          ? "Store is currently closed. You can add to your Try & Buy bag now."
                          : "⚡ Instant Try & Buy available for your location")
                    : "Choose how you'd like your item fulfilled"}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setDeliveryOptionsModalVisible(false)}
                style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#F1F5F9', justifyContent: 'center', alignItems: 'center' }}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close delivery options modal"
              >
                <Ionicons name="close" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Item Summary Pill */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, backgroundColor: '#F8FAFC', borderRadius: 12, marginBottom: 12, borderWidth: 1, borderColor: '#F1F5F9' }}>
              <Image
                source={{ uri: optimizeCloudinaryUrl(activeVariant?.images?.[0]?.url, 'THUMB') }}
                style={{ width: 38, height: 46, borderRadius: 8, backgroundColor: '#E2E8F0' }}
                contentFit="cover"
              />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontFamily: Typography.fontFamily.bold, color: '#0F172A' }} numberOfLines={1}>
                  {product?.name}
                </Text>
                <Text style={{ fontSize: 11, color: selectedSize ? '#64748B' : '#DC2626', fontFamily: Typography.fontFamily.medium, marginTop: 2 }}>
                  Size: <Text style={{ color: selectedSize ? '#0F172A' : '#DC2626', fontFamily: Typography.fontFamily.bold }}>{selectedSize || 'Not Selected'}</Text>
                  {selectedColor ? ` • Color: ${formatText(selectedColor)}` : ''}
                </Text>
              </View>
              <Text style={{ fontSize: 14, fontFamily: Typography.fontFamily.bold, color: BrandColors.primaryDeep }}>
                ₹{activeVariant?.price}
              </Text>
            </View>

            {/* Size Selector inside Pop Up */}
            <View style={{ marginBottom: 14, backgroundColor: selectedSize ? '#F8FAFC' : '#FEF2F2', padding: 10, borderRadius: 12, borderWidth: 1, borderColor: selectedSize ? '#F1F5F9' : '#FCA5A5' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={{ fontSize: 12, fontFamily: Typography.fontFamily.bold, color: selectedSize ? '#0F172A' : '#DC2626' }}>
                  {selectedSize ? `Size: ${selectedSize}` : '⚠️ Select Size (Required)'}
                </Text>
                {!selectedSize && (
                  <Text style={{ fontSize: 11, fontFamily: Typography.fontFamily.bold, color: '#DC2626' }}>
                    Tap a size below
                  </Text>
                )}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {activeVariant?.sizes?.map((s: any, i: number) => {
                  const isSelected = selectedSize === s.size;
                  const outOfStock = (s.stock ?? 0) <= 0;
                  return (
                    <TouchableOpacity
                      key={i}
                      onPress={() => {
                        if (!outOfStock) {
                          setSelectedSize(s.size);
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        }
                      }}
                      disabled={outOfStock}
                      activeOpacity={0.7}
                      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Size ${s.size}${outOfStock ? ', out of stock' : ''}`}
                      accessibilityState={{ selected: isSelected, disabled: outOfStock }}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 9,
                        borderRadius: 8,
                        backgroundColor: isSelected ? '#EBFDFF' : outOfStock ? '#F1F5F9' : '#FFFFFF',
                        borderWidth: 1.5,
                        borderColor: isSelected ? '#0E7490' : outOfStock ? '#E2E8F0' : selectedSize ? '#CBD5E1' : '#DC2626',
                        minWidth: 44,
                        minHeight: 40,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontFamily: Typography.fontFamily.bold,
                          color: isSelected ? '#0E7490' : outOfStock ? '#64748B' : '#0F172A',
                          textDecorationLine: outOfStock ? 'line-through' : 'none',
                        }}
                      >
                        {s.size}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Options List */}
            <View style={{ gap: 10, marginBottom: 18 }}>
              {/* Option 1: Warehouse Try & Buy - Only show if available */}
              {flashmartAvailable && (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    setSelectedFulfillmentMode('flashmart');
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  }}
                  accessibilityRole="radio"
                  accessibilityLabel="FlashMart Hub, 30 minutes try at home"
                  accessibilityState={{ checked: selectedFulfillmentMode === 'flashmart' }}
                  style={[
                    styles.fulfillmentCard,
                    selectedFulfillmentMode === 'flashmart' && styles.fulfillmentCardActiveFlashmart,
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Ionicons
                        name={selectedFulfillmentMode === 'flashmart' ? "radio-button-on" : "radio-button-off"}
                        size={18}
                        color={selectedFulfillmentMode === 'flashmart' ? '#047857' : '#64748B'}
                      />
                      <Ionicons name="flash" size={16} color="#047857" />
                      <Text style={styles.fulfillmentTitle}>
                        FlashMart Hub
                      </Text>
                    </View>
                    <View style={[styles.fulfillmentBadge, { backgroundColor: '#ECFDF5' }]}>
                      <Text style={[styles.fulfillmentBadgeText, { color: '#047857' }]}>
                        30 MINS
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.fulfillmentSub, { marginLeft: 26 }]}>
                    ⚡ Try at home • Delivered to doorstep in 30 mins
                  </Text>
                </TouchableOpacity>
              )}

              {/* Option 2: Dynamic Merchant Store Try & Buy - Always show for shop products */}
              {(directStoreAvailable || isShopProduct) && (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    setSelectedFulfillmentMode('directStore');
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  }}
                  accessibilityRole="radio"
                  accessibilityLabel={`${merchantShopName}, ${isMerchantOffline ? 'store offline' : '30 minutes try at home'}`}
                  accessibilityState={{ checked: selectedFulfillmentMode === 'directStore' }}
                  style={[
                    styles.fulfillmentCard,
                    selectedFulfillmentMode === 'directStore' && styles.fulfillmentCardActiveStore,
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, marginRight: 8 }}>
                      <Ionicons
                        name={selectedFulfillmentMode === 'directStore' ? "radio-button-on" : "radio-button-off"}
                        size={18}
                        color={selectedFulfillmentMode === 'directStore' ? '#B45309' : '#64748B'}
                      />
                      <Ionicons name="storefront-outline" size={16} color="#B45309" />
                      <Text style={styles.fulfillmentTitle} numberOfLines={1}>
                        {merchantShopName}
                      </Text>
                    </View>
                    <View style={[styles.fulfillmentBadge, { backgroundColor: isMerchantOffline ? '#FEE2E2' : '#FEF3C7' }]}>
                      <Text style={[styles.fulfillmentBadgeText, { color: isMerchantOffline ? '#B91C1C' : '#92400E' }]}>
                        {isMerchantOffline ? 'STORE OFFLINE' : '30 MINS'}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.fulfillmentSub, { marginLeft: 26 }]}>
                    {isMerchantOffline
                      ? `🌙 Store closed · Delivered to doorstep when open`
                      : `⚡ Try at home • Delivered to doorstep in 30 mins`}
                  </Text>
                </TouchableOpacity>
              )}

              {/* If neither Try & Buy option is available */}
              {!hasAnyTryAndBuy && (
                <View style={{ padding: 12, backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0' }}>
                  <Text style={{ fontSize: 12, color: '#64748B', fontFamily: Typography.fontFamily.medium }}>
                    ⚡ Doorstep Try & Buy is currently unavailable for this item in your area. You can order with Pan-India Courier delivery below.
                  </Text>
                </View>
              )}

              {/* Option 3: Pan-India Courier - Always available as standard delivery option */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  setSelectedFulfillmentMode('courier');
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }}
                accessibilityRole="radio"
                accessibilityLabel="Pan-India Courier, 2 to 4 days delivery"
                accessibilityState={{ checked: selectedFulfillmentMode === 'courier' }}
                style={[
                  styles.fulfillmentCard,
                  selectedFulfillmentMode === 'courier' && styles.fulfillmentCardActiveCourier,
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons
                      name={selectedFulfillmentMode === 'courier' ? "radio-button-on" : "radio-button-off"}
                      size={18}
                      color={selectedFulfillmentMode === 'courier' ? BrandColors.primaryDeep : '#64748B'}
                    />
                    <Ionicons name="cube-outline" size={16} color="#64748B" />
                    <Text style={styles.fulfillmentTitle}>Pan-India Courier</Text>
                  </View>
                  <View style={[styles.fulfillmentBadge, { backgroundColor: '#F1F5F9' }]}>
                    <Text style={[styles.fulfillmentBadgeText, { color: '#475569' }]}>2–4 DAYS</Text>
                  </View>
                </View>
                <Text style={[styles.fulfillmentSub, { marginLeft: 26 }]}>
                  📦 Standard Doorstep Courier Delivery (2-4 Days)
                </Text>
              </TouchableOpacity>
            </View>

            {/* Confirm Add Button */}
            <TouchableOpacity
              style={{
                height: 48,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                gap: 8,
                overflow: 'hidden',
                position: 'relative',
                opacity: isMaxStockInCart ? 0.75 : 1,
              }}
              onPress={handleAddToCartSelectedMode}
              activeOpacity={0.85}
              disabled={isAdding || isMaxStockInCart}
              accessibilityRole="button"
              accessibilityLabel={
                isMaxStockInCart
                  ? 'Maximum quantity in bag'
                  : selectedFulfillmentMode === 'flashmart'
                    ? 'Add to Warehouse Cart'
                    : selectedFulfillmentMode === 'directStore'
                      ? `Add to ${merchantShopName} Cart`
                      : 'Confirm and add to bag'
              }
              accessibilityState={{ disabled: isAdding || isMaxStockInCart }}
            >
              <LinearGradient
                colors={
                  isMaxStockInCart 
                    ? ['#475569', '#334155'] 
                    : (theme.buttonGradient || BrandColors.buttonGradient)
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
              {isAdding ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Ionicons 
                    name={isMaxStockInCart ? "checkmark-circle-outline" : "bag-add-outline"} 
                    size={18} 
                    color="#FFFFFF" 
                  />
                  <Text
                    style={{ color: '#FFFFFF', fontSize: 14, fontFamily: Typography.fontFamily.bold, maxWidth: '85%' }}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {isMaxStockInCart
                      ? (activeVariantStock === 1 ? 'Max in Bag (Only 1 in stock)' : `Max in Bag (${activeVariantStock} items)`)
                      : selectedFulfillmentMode === 'flashmart'
                        ? 'Add to Warehouse Cart'
                        : selectedFulfillmentMode === 'directStore'
                          ? `Add to ${merchantShopName} Cart`
                          : 'Confirm & Add to Bag'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>


      {/* Limit Error Modal */}
      <Modal
        visible={limitErrorModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setLimitErrorModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: '#fff', padding: 24, borderRadius: 20, width: '100%', maxWidth: 340, alignItems: 'center' }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#FEF2F2', justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
              <Ionicons name="warning-outline" size={26} color="#EF4444" />
            </View>
            <Text style={{ fontSize: 16, fontFamily: Typography.fontFamily.bold, color: '#0F172A', marginBottom: 6, textAlign: 'center' }}>Cart limit reached</Text>
            <Text style={{ fontSize: 13, color: '#64748B', textAlign: 'center', marginBottom: 22, lineHeight: 18 }}>
              {limitErrorMessage || "You can only have a maximum of 6 Try & Buy items per merchant. Please checkout your existing cart first to add more."}
            </Text>
            <TouchableOpacity
              style={{ width: '100%', height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' }}
              onPress={() => {
                setLimitErrorModalVisible(false);
                router.push({ pathname: '/cart', params: { tab: 'instant' } } as any);
              }}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Go to cart"
            >
              <LinearGradient
                colors={theme.buttonGradient || BrandColors.buttonGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Text style={{ color: '#fff', fontSize: 13, fontFamily: Typography.fontFamily.bold }}>Go to cart</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── FlashFits Promise & Doorstep Protocol Modal ── */}
      <Modal
        visible={showPromiseModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPromiseModal(false)}
      >
        <View style={styles.promiseModalOverlay}>
          <TouchableOpacity
            style={styles.promiseModalBackdrop}
            activeOpacity={1}
            onPress={() => setShowPromiseModal(false)}
            accessibilityRole="button"
            accessibilityLabel="Close FlashFits Promise modal"
          />
          <View style={styles.promiseModalContent}>
            <View style={styles.modalHandle} />

            <View style={styles.promiseModalHeader}>
              <View style={styles.promiseModalHeaderLeft}>
                <View style={styles.promiseIconBadge}>
                  <Ionicons name="sparkles" size={16} color="#0F172A" />
                </View>
                <View>
                  <Text style={styles.promiseModalTitle}>The FlashFits Experience</Text>
                  <Text style={styles.promiseModalSub}>Doorstep fashion delivery & trial</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowPromiseModal(false)}
                style={styles.promiseCloseBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close FlashFits Promise modal"
              >
                <Ionicons name="close" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 400 }}>
              <View style={styles.promiseList}>
                {/* 1. Try & Buy */}
                <View style={styles.promiseRow}>
                  <View style={[styles.promiseRowIcon, { backgroundColor: '#F0FDF4' }]}>
                    <Ionicons name="shirt" size={18} color="#16A34A" />
                  </View>
                  <View style={styles.promiseRowText}>
                    <Text style={styles.promiseRowTitle}>Doorstep Try & Buy</Text>
                    <Text style={styles.promiseRowDesc}>
                      Try outfits and sizes at home in total comfort before paying. Only keep what fits you best.
                    </Text>
                  </View>
                </View>

                {/* 2. 30 Min Delivery */}
                <View style={styles.promiseRow}>
                  <View style={[styles.promiseRowIcon, { backgroundColor: '#FEF3C7' }]}>
                    <Ionicons name="flash" size={18} color="#D97706" />
                  </View>
                  <View style={styles.promiseRowText}>
                    <Text style={styles.promiseRowTitle}>30-Minute Quick Delivery</Text>
                    <Text style={styles.promiseRowDesc}>
                      Lightning fast dispatch from verified partner retail stores and local FlashMart warehouse hubs.
                    </Text>
                  </View>
                </View>

                {/* 3. Instant Return */}
                <View style={styles.promiseRow}>
                  <View style={[styles.promiseRowIcon, { backgroundColor: '#EFF6FF' }]}>
                    <Ionicons name="refresh" size={18} color="#2563EB" />
                  </View>
                  <View style={styles.promiseRowText}>
                    <Text style={styles.promiseRowTitle}>Instant Return on Spot</Text>
                    <Text style={styles.promiseRowDesc}>
                      Doesn't fit or meet expectations? Hand it directly back to the delivery partner with zero questions asked.
                    </Text>
                  </View>
                </View>

                {/* 4. Store Price Guarantee */}
                <View style={styles.promiseRow}>
                  <View style={[styles.promiseRowIcon, { backgroundColor: '#FAF5FF' }]}>
                    <Ionicons name="pricetag" size={18} color="#9333EA" />
                  </View>
                  <View style={styles.promiseRowText}>
                    <Text style={styles.promiseRowTitle}>Same Price as in Store</Text>
                    <Text style={styles.promiseRowDesc}>
                      Zero hidden markups. You pay the exact official price printed on the store's physical price tag.
                    </Text>
                  </View>
                </View>

                {/* 5. Rider Waits While You Try */}
                <View style={styles.promiseRow}>
                  <View style={[styles.promiseRowIcon, { backgroundColor: '#FFF7ED' }]}>
                    <Ionicons name="timer" size={18} color="#EA580C" />
                  </View>
                  <View style={styles.promiseRowText}>
                    <Text style={styles.promiseRowTitle}>Rider Waits While You Try</Text>
                    <Text style={styles.promiseRowDesc}>
                      Take your time trying the garments. Our delivery partner waits outside while you decide what to keep.
                    </Text>
                  </View>
                </View>

                {/* 6. 100% Genuine */}
                <View style={styles.promiseRow}>
                  <View style={[styles.promiseRowIcon, { backgroundColor: '#ECFDF5' }]}>
                    <Ionicons name="shield-checkmark" size={18} color="#059669" />
                  </View>
                  <View style={styles.promiseRowText}>
                    <Text style={styles.promiseRowTitle}>100% Authentic Products</Text>
                    <Text style={styles.promiseRowDesc}>
                      Every single piece is authentic and comes directly with original brand tags and verified store billing.
                    </Text>
                  </View>
                </View>
              </View>
            </ScrollView>

            <TouchableOpacity
              onPress={() => setShowPromiseModal(false)}
              style={[styles.promiseGotItBtn, { backgroundColor: BrandColors.primaryDeep }]}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Got it, looks great"
            >
              <Text style={styles.promiseGotItText}>Got it, looks great</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Zoom Modal */}
      <ImageViewing
        images={images.map((img: any) => ({ uri: optimizeCloudinaryUrl(img.url, 'ZOOM') }))}
        imageIndex={zoomIndex}
        visible={isZoomVisible}
        onRequestClose={() => setIsZoomVisible(false)}
        swipeToCloseEnabled={true}
        doubleTapToZoomEnabled={true}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    gap: 10,
  },
  loadingText: {
    fontSize: 12.5,
    color: '#64748B',
    fontFamily: Typography.fontFamily.medium,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    gap: 10,
  },
  errorText: {
    fontSize: 14,
    color: '#64748B',
    fontFamily: Typography.fontFamily.semiBold,
  },
  backButton: {
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 6,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontFamily: Typography.fontFamily.bold,
    fontSize: 13,
  },
  feedbackIndicator: {
    position: 'absolute',
    left: 20,
    right: 20,
    zIndex: 1000,
    alignItems: 'center',
  },
  feedbackBlur: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  feedbackText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: Typography.fontFamily.semiBold,
    flex: 1,
  },
  viewCartText: {
    fontSize: 10.5,
    fontFamily: Typography.fontFamily.bold,
    letterSpacing: 0.4,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerContent: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  headerIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  headerTitle: {
    flex: 1,
    fontSize: 14,
    fontFamily: Typography.fontFamily.semiBold,
    color: '#0F172A',
    textAlign: 'center',
    marginHorizontal: 8,
    letterSpacing: -0.1,
  },
  staticHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 110,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  staticIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    overflow: 'hidden',
  },
  imageGallery: {
    height: IMAGE_HEIGHT,
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
  },
  mainImage: {
    width: '100%',
    height: '100%',
  },
  imageCounter: {
    position: 'absolute',
    top: 58,
    right: 14,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    overflow: 'hidden',
  },
  imageCounterText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontFamily: Typography.fontFamily.medium,
    letterSpacing: 0.3,
  },
  imageBottomShade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 110,
  },
  pagination: {
    position: 'absolute',
    bottom: 32,
    flexDirection: 'row',
    alignSelf: 'center',
    gap: 5,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  activeDot: {
    width: 18,
    borderRadius: 2.5,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 22,
    backgroundColor: '#FFFFFF',
    marginTop: -28,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.03,
        shadowRadius: 8,
      },
    }),
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  brand: {
    fontSize: 10.5,
    fontFamily: Typography.fontFamily.semiBold,
    textTransform: 'uppercase',
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  name: {
    fontSize: 16.5,
    fontFamily: Typography.fontFamily.semiBold,
    color: '#0F172A',
    letterSpacing: -0.2,
    lineHeight: 21,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
    backgroundColor: '#F8FAFC',
    gap: 3,
    marginTop: 2,
  },
  ratingText: {
    color: '#475569',
    fontSize: 10.5,
    fontFamily: Typography.fontFamily.medium,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  price: {
    fontSize: 18,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  mrp: {
    fontSize: 12.5,
    color: '#64748B',
    textDecorationLine: 'line-through',
    fontFamily: Typography.fontFamily.regular,
  },
  discountBadge: {
    paddingHorizontal: 2,
    paddingVertical: 3,
  },
  discountText: {
    fontSize: 12,
    color: '#047857',
    fontFamily: Typography.fontFamily.semiBold,
    letterSpacing: 0.1,
  },
  statusPillWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 7,
  },
  statusPillWarningText: {
    color: '#B45309',
    fontSize: 10,
    fontFamily: Typography.fontFamily.semiBold,
  },
  statusPillSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF7',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 7,
  },
  statusPillSuccessText: {
    color: '#059669',
    fontSize: 10,
    fontFamily: Typography.fontFamily.semiBold,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.semiBold,
    color: '#0F172A',
    marginBottom: 9,
    marginTop: 2,
    letterSpacing: -0.1,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.regular,
    color: '#64748B',
  },
  selectionRow: {
    marginBottom: 18,
  },
  colorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#F8FAFC',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#EEF2F6',
  },
  colorCircle: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 6,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  chipText: {
    fontSize: 11.5,
    fontFamily: Typography.fontFamily.medium,
    color: '#475569',
  },
  sizeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 22,
  },
  sizeChip: {
    width: 42,
    height: 40,
    borderRadius: 9,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#EEF2F6',
    overflow: 'hidden',
  },
  disabledSizeChip: {
    opacity: 0.55,
    backgroundColor: '#F1F5F9',
  },
  sizeText: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.semiBold,
    color: '#334155',
  },
  selectedSizeText: {
    color: '#FFFFFF',
    fontFamily: Typography.fontFamily.bold,
  },
  disabledSizeText: {
    color: '#475569',
  },
  strikethrough: {
    position: 'absolute',
    width: '70%',
    height: 1,
    backgroundColor: '#64748B',
    transform: [{ rotate: '-20deg' }],
  },
  // FlashFits Perks / Service Highlights
  perksCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 12,
    marginBottom: 24,
    gap: 10,
  },
  perksHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  perksHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  perksHeaderTitle: {
    fontSize: 10.5,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
    letterSpacing: 0.6,
  },
  perksHowItWorksBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 2,
  },
  perksHowItWorksText: {
    fontSize: 11,
    fontFamily: Typography.fontFamily.medium,
    color: '#64748B',
  },
  perksGrid: {
    gap: 8,
  },
  perksRow: {
    flexDirection: 'row',
    gap: 8,
  },
  perkItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EDF2F7',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 9,
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.03,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  perkIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  perkContent: {
    flex: 1,
    justifyContent: 'center',
  },
  perkTitle: {
    fontSize: 11.5,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  perkSub: {
    fontSize: 9.5,
    fontFamily: Typography.fontFamily.regular,
    color: '#64748B',
    marginTop: 0.5,
  },
  perksFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  perksFooterText: {
    fontSize: 10,
    fontFamily: Typography.fontFamily.medium,
    color: '#475569',
    letterSpacing: -0.1,
  },

  // Promise Modal
  promiseModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  promiseModalBackdrop: {
    flex: 1,
  },
  promiseModalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  promiseModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
    marginBottom: 12,
  },
  promiseModalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  promiseIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promiseModalTitle: {
    fontSize: 15,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  promiseModalSub: {
    fontSize: 11,
    fontFamily: Typography.fontFamily.regular,
    color: '#64748B',
  },
  promiseCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promiseList: {
    gap: 14,
    paddingVertical: 6,
  },
  promiseRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  promiseRowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  promiseRowText: {
    flex: 1,
  },
  promiseRowTitle: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
    marginBottom: 2,
  },
  promiseRowDesc: {
    fontSize: 11.5,
    fontFamily: Typography.fontFamily.regular,
    color: '#64748B',
    lineHeight: 16,
  },
  promiseGotItBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  promiseGotItText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: Typography.fontFamily.bold,
    letterSpacing: 0.1,
  },
  description: {
    fontSize: 12.5,
    lineHeight: 19,
    color: '#64748B',
    fontFamily: Typography.fontFamily.regular,
    letterSpacing: 0.05,
  },
  spacer: {
    height: 110,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 12,
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F4F6F8',
  },
  wishlistBtn: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#EEF2F6',
  },
  cartBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    ...Platform.select({
      ios: {
        shadowColor: BrandColors.darkCyan,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.12,
        shadowRadius: 10,
      },
      android: {
        elevation: 5,
      },
    }),
  },
  cartBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: Typography.fontFamily.bold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  relatedSection: {
    marginTop: 30,
    marginBottom: 6,
  },
  relatedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  relatedList: {
    paddingRight: 20,
    paddingBottom: 10,
  },
  relatedCard: {
    marginRight: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  emptyRelated: {
    padding: 18,
    backgroundColor: '#FAFBFC',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyRelatedText: {
    fontSize: 12,
    color: '#64748B',
    fontFamily: Typography.fontFamily.medium,
    textAlign: 'center',
  },
  floatingToggleContainer: {
    position: 'absolute',
    right: 16,
    zIndex: 1000,
  },
  floatingToggleBlur: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.8)',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 10,
  },
  toggleTextCol: {
    justifyContent: 'center',
  },
  toggleLabel: {
    fontSize: 10.5,
    fontFamily: Typography.fontFamily.semiBold,
    color: '#0F172A',
  },
  toggleSublabel: {
    fontSize: 9,
    fontFamily: Typography.fontFamily.medium,
    color: '#64748B',
  },
  inlineShareBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 22,
    paddingBottom: Platform.OS === 'ios' ? 38 : 22,
  },
  modalHandle: {
    width: 36,
    height: 4,
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 18,
  },
  modalTitle: {
    fontSize: 15.5,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
    marginBottom: 18,
  },
  deliveryOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  deliveryOptionBtnDisabled: {
    backgroundColor: '#FAFBFC',
    borderColor: '#F1F5F9',
  },
  deliveryOptionIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  deliveryOptionTexts: {
    flex: 1,
  },
  deliveryOptionTitle: {
    fontSize: 14,
    fontFamily: Typography.fontFamily.semiBold,
    color: '#0F172A',
    marginBottom: 2,
  },
  deliveryOptionSub: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.medium,
    color: '#64748B',
  },
  deliveryOptionReason: {
    fontSize: 10.5,
    fontFamily: Typography.fontFamily.medium,
    color: '#DC2626',
    marginTop: 4,
  },
  merchantSection: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    backgroundColor: '#FAFBFC',
    borderRadius: 14,
    marginBottom: 18,
  },
  offersSection: {
    marginBottom: 16,
  },
  offersSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  offersSectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  offersSectionTitle: {
    fontSize: 13.5,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
  },
  offersCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 10,
  },
  offersCountText: {
    fontSize: 11,
    fontFamily: Typography.fontFamily.bold,
  },
  fulfillmentSection: {
    marginBottom: 16,
  },
  fulfillmentGrid: {
    gap: 10,
    marginTop: 8,
  },
  fulfillmentCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  fulfillmentCardActiveFlashmart: {
    borderColor: '#10B981',
    backgroundColor: '#ECFDF5',
  },
  fulfillmentCardActiveStore: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  fulfillmentCardActiveCourier: {
    borderColor: '#64748B',
    backgroundColor: '#F8FAFC',
  },
  fulfillmentCardDisabled: {
    opacity: 0.5,
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  fulfillmentTitle: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
  },
  disabledText: {
    color: '#94A3B8',
  },
  fulfillmentSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 4,
    fontFamily: Typography.fontFamily.medium,
  },
  fulfillmentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  fulfillmentBadgeText: {
    fontSize: 10,
    fontFamily: Typography.fontFamily.bold,
  },
  merchantLogoContainer: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEF2F6',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  merchantLogo: {
    width: '70%',
    height: '70%',
  },
  merchantInfo: {
    flex: 1,
    marginLeft: 11,
    justifyContent: 'center',
  },
  merchantLabel: {
    fontSize: 9,
    fontFamily: Typography.fontFamily.medium,
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  merchantName: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.semiBold,
    color: '#0F172A',
  },
  merchantPrefix: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.medium,
    color: '#64748B',
  },
  merchantHighlight: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.semiBold,
    color: '#0F172A',
  },
  dualBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: -8,
    marginBottom: 16,
  },
  dualBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    marginRight: 8,
  },
  dualBannerText: {
    fontSize: 11.5,
    color: '#64748B',
    fontFamily: Typography.fontFamily.medium,
  },
  dualBannerBold: {
    color: '#1E293B',
    fontFamily: Typography.fontFamily.semiBold,
  },
  dualBannerAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  dualBannerActionText: {
    fontSize: 11.5,
    fontFamily: Typography.fontFamily.semiBold,
    color: '#475569',
  },
  cartIconBtn: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#EEF2F6',
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    minWidth: 17,
    height: 17,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  cartInstantBadge: {
    top: -3,
    right: -3,
    zIndex: 2,
  },
  cartCourierBadge: {
    bottom: -2,
    right: -3,
    zIndex: 1,
  },
  cartBadgeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadgeText: {
    color: '#FFFFFF',
    fontSize: 7.5,
    fontFamily: Typography.fontFamily.bold,
    letterSpacing: -0.1,
  },
  inPageStepper: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 4,
  },
  inPageStepBtn: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inPageStepQty: {
    minWidth: 26,
    textAlign: 'center',
    fontSize: 15,
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
  },
});

export default ProductDetailPage;