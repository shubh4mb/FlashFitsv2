import { fetchMerchantById } from '@/api/merchants';
import { fetchProductsByMerchant, fetchWarehouseProducts, fetchWarehouseMerchants } from '@/api/products';
import { getMerchantOffers } from '@/api/offers';
import { Image } from 'expo-image';
import Icon from '@/components/common/Icon';
import ProductCard from '@/components/common/ProductCard';
import ViewAllCard from '@/components/common/ViewAllCard';
import MerchantCollectionBanners from '@/components/sections/MerchantCollectionBanners';
import MerchantCouponCarousel from '@/components/common/MerchantCouponCarousel';
import { GarlandLights } from '@/components/seasonal/SeasonalArt';
import { ThemeTokens, Typography } from '@/constants/themes';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import { useCart } from '@/context/CartContext';
import { useCourierCart } from '@/context/CourierCartContext';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useGender } from '@/context/GenderContext';
import { useAddress, DEFAULT_FALLBACK_COORDS } from '@/context/AddressContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  FlatList,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Loader from '@/components/common/Loader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 44) / 2;
const PAGE_SIZE = 20;

const GENDER_ICON_MAP: Record<string, any> = {
  MEN: 'male',
  WOMEN: 'female',
  KIDS: 'happy-outline',
};

const PRICE_RANGES = [
  { label: 'All Prices', key: null },
  { label: 'Under ₹999', key: 'under_999' },
  { label: '₹1,000 - ₹1,999', key: '1000_1999' },
  { label: '₹2,000 - ₹2,999', key: '2000_2999' },
  { label: 'Above ₹3,000', key: 'above_3000' },
];

const SORT_OPTIONS = [
  { label: 'Recommended & Prioritized', key: 'relevance' },
  { label: 'Price: Low to High', key: 'price_low_high' },
  { label: 'Price: High to Low', key: 'price_high_low' },
  { label: 'Customer Rating', key: 'rating' },
];

export default function MerchantDetailScreen() {
  const insets = useSafeAreaInsets();
  const { id, fromExplore, isWarehouse, shopName, brandId, brandName } = useLocalSearchParams<{
    id: string; fromExplore?: string; isWarehouse?: string; shopName?: string; brandId?: string; brandName?: string;
  }>();
  const router = useRouter();

  const { selectedGender, setSelectedGender } = useGender();
  const { selectedAddress, userLocation, locationPermission } = useAddress();
  const hasLocation = Boolean(selectedAddress || userLocation);
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [loading, setLoading] = useState(true);
  const [merchant, setMerchant] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [serverFeaturedProducts, setServerFeaturedProducts] = useState<any[] | null>(null);
  const [serverShelves, setServerShelves] = useState<any[] | null>(null);
  const [facets, setFacets] = useState<{
    availableGenders: string[];
    activeGender: string | null;
    brands: Array<{ id: string; name: string; logo?: string }>;
    subCategories: Array<{ id: string; name: string; imageUrl?: string; count: number }>;
    categoryTags: string[];
  } | null>(null);
  const [isServerPaginated, setIsServerPaginated] = useState(false);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [whMerchants, setWhMerchants] = useState<any[]>([]);
  const [merchantOffers, setMerchantOffers] = useState<any[]>([]);
  const [localSelectedGender, setLocalSelectedGender] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const hasInitializedRef = useRef(false);
  const skipNextFilterFetchRef = useRef(false);
  const requestSeqRef = useRef(0);
  const { cart } = useCart();
  const { courierCart } = useCourierCart();

  // Multi-brand Filter & Sort State
  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(brandId || null);
  const [selectedBrandName, setSelectedBrandName] = useState<string | null>(brandName || null);

  useEffect(() => {
    setSelectedBrandId(brandId || null);
    setSelectedBrandName(brandName || null);
  }, [brandId, brandName]);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('All Items');
  const [selectedPriceRange, setSelectedPriceRange] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<string>('relevance');
  const [isSortModalVisible, setIsSortModalVisible] = useState(false);
  const [isFilterModalVisible, setIsFilterModalVisible] = useState(false);

  const instantCartCount = cart?.merchantCarts?.length || 0;
  const courierCartCount = courierCart?.items?.length || 0;
  const cartCount = instantCartCount + courierCartCount;

  const scrollY = React.useRef(new Animated.Value(0)).current;

  // Header fades in as hero scrolls away
  const headerOpacity = scrollY.interpolate({
    inputRange: [120, 200],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const heroScale = scrollY.interpolate({
    inputRange: [-200, 0],
    outputRange: [1.35, 1],
    extrapolate: 'clamp',
  });

  const isWarehouseParam = isWarehouse === 'true';
  const nameLower = (shopName || '').toLowerCase();
  const idLower = (id || '').toLowerCase();
  const isWarehouseCard =
    isWarehouseParam ||
    id === 'flashmart' ||
    id === 'ff-warehouse-hub' ||
    id === 'warehouse' ||
    idLower.includes('warehouse') ||
    nameLower.includes('warehouse') ||
    nameLower.includes('flashfit mart') ||
    nameLower.includes('flashfits mart') ||
    nameLower.includes('kaloor');

  const resolvedShopName = shopName || (isWarehouseCard ? 'FlashFits Warehouse Hub' : 'Store');

  const fetchData = async () => {
    const seq = ++requestSeqRef.current;
    try {
      setLoading(true);
      const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude ?? DEFAULT_FALLBACK_COORDS.latitude;
      const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude ?? DEFAULT_FALLBACK_COORDS.longitude;
      const requestedGender = (selectedGender as any) !== 'All' ? selectedGender.toUpperCase() : undefined;

      const defaultWarehouseMerchant = {
        _id: id || 'ff-warehouse-hub',
        shopName: resolvedShopName,
        isWarehouse: true,
        isMultiBrand: true,
        storeType: 'warehouse',
        isOnline: true,
        isNearby: true,
        isZoneLive: true,
        rating: 4.9,
        logo: { url: '' },
        backgroundImage: { url: '' },
        genderCategory: ['MEN', 'WOMEN', 'KIDS', 'BOYS', 'GIRLS'],
        address: { city: 'FlashFits Hub', area: resolvedShopName },
      };

      const [mRes, pRes, oRes, whMerchantsRes] = await Promise.all([
        fetchMerchantById(id as string, lat, lng).catch(() => null),
        fetchProductsByMerchant(id as string, lat, lng, requestedGender, {
          page: 1,
          limit: PAGE_SIZE,
          brandId: brandId || undefined,
          brandName: brandName || undefined,
          category: activeCategoryFilter !== 'All Items' ? activeCategoryFilter : undefined,
          priceRange: selectedPriceRange,
          sortBy,
        }).catch(() => null),
        getMerchantOffers(id as string).catch(() => []),
        isWarehouseCard ? fetchWarehouseMerchants(lat, lng).catch(() => null) : Promise.resolve(null),
      ]);

      if (seq !== requestSeqRef.current) return;

      let merchantData = mRes?.merchant || mRes?.data?.merchant;
      const isWhStore =
        isWarehouseCard ||
        !!merchantData?.isWarehouse ||
        merchantData?.fulfillmentType === 'warehouse' ||
        merchantData?.shopName?.toLowerCase().includes('warehouse');

      if (!merchantData) {
        if (isWhStore) {
          merchantData = {
            ...defaultWarehouseMerchant,
            shopName: resolvedShopName,
          };
        }
      } else {
        if (isWhStore) {
          merchantData.isWarehouse = true;
          merchantData.isMultiBrand = true;
          merchantData.storeType = 'warehouse';
          merchantData.fulfillmentType = 'warehouse';
          if (!merchantData.warehouseName) {
            merchantData.warehouseName = resolvedShopName;
          }
        } else if (isWarehouse === 'false') {
          merchantData.isWarehouse = false;
        }
      }

      setMerchant(merchantData);

      let rawProducts = pRes?.products || pRes?.data || [];
      if (pRes?.pagination) {
        setIsServerPaginated(true);
        setProducts(rawProducts);
        setServerFeaturedProducts(Array.isArray(pRes.featuredProducts) ? pRes.featuredProducts : []);
        setServerShelves(Array.isArray(pRes.shelves) ? pRes.shelves : []);
        setFacets(pRes.facets || null);
        setPage(pRes.pagination.page || 1);
        setTotalCount(pRes.pagination.totalCount ?? rawProducts.length);
        setHasMore(Boolean(pRes.pagination.hasMore));
        if (pRes.facets?.activeGender && pRes.facets.activeGender !== localSelectedGender) {
          skipNextFilterFetchRef.current = true;
          setLocalSelectedGender(pRes.facets.activeGender);
        }
      } else {
        setIsServerPaginated(false);
        setServerFeaturedProducts(null);
        setServerShelves(null);
        setFacets(null);
        if ((!rawProducts || rawProducts.length === 0) && isWhStore) {
          const whRes = await fetchWarehouseProducts('All', 1, lat, lng).catch(() => null);
          rawProducts = whRes?.cards || whRes?.data?.cards || whRes?.products || whRes?.data || [];
        }
        setProducts(rawProducts);
        setPage(1);
        setTotalCount(rawProducts.length);
        setHasMore(false);
      }

      hasInitializedRef.current = true;
      setMerchantOffers(oRes || []);

      const whList = whMerchantsRes?.merchants || whMerchantsRes?.data?.merchants || [];
      setWhMerchants(whList);
    } catch (error) {
      console.error('Error fetching merchant details or products:', error);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  const loadProductsPage = useCallback(async (pageNum: number, append: boolean) => {
    if (!id || !isServerPaginated) return;
    const seq = ++requestSeqRef.current;
    try {
      if (append) {
        setLoadingMore(true);
      } else {
        setFiltering(true);
      }

      const lat = selectedAddress?.location?.coordinates?.[1] ?? userLocation?.latitude ?? DEFAULT_FALLBACK_COORDS.latitude;
      const lng = selectedAddress?.location?.coordinates?.[0] ?? userLocation?.longitude ?? DEFAULT_FALLBACK_COORDS.longitude;

      const pRes = await fetchProductsByMerchant(
        id as string,
        lat,
        lng,
        localSelectedGender || undefined,
        {
          page: pageNum,
          limit: PAGE_SIZE,
          brandId: selectedBrandId,
          brandName: selectedBrandName,
          category: activeCategoryFilter !== 'All Items' ? activeCategoryFilter : undefined,
          priceRange: selectedPriceRange,
          sortBy,
        }
      );

      if (seq !== requestSeqRef.current || !pRes) return;

      const incoming = pRes.products || [];
      if (append) {
        setProducts((prev) => {
          const seen = new Set(prev.map((item) => String(item._id || item.id)));
          const merged = [...prev];
          for (const item of incoming) {
            const key = String(item._id || item.id);
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(item);
            }
          }
          return merged;
        });
      } else {
        setProducts(incoming);
        if (Array.isArray(pRes.featuredProducts)) {
          setServerFeaturedProducts(pRes.featuredProducts);
        }
        if (Array.isArray(pRes.shelves)) {
          setServerShelves(pRes.shelves);
        }
        if (pRes.facets) {
          setFacets(pRes.facets);
        }
      }

      if (pRes.pagination) {
        setPage(pRes.pagination.page || pageNum);
        setTotalCount(pRes.pagination.totalCount ?? incoming.length);
        setHasMore(Boolean(pRes.pagination.hasMore));
      } else {
        setHasMore(false);
      }
    } catch (error) {
      console.error('Error loading merchant products page:', error);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoadingMore(false);
        setFiltering(false);
      }
    }
  }, [
    id,
    isServerPaginated,
    selectedAddress,
    userLocation,
    localSelectedGender,
    selectedBrandId,
    selectedBrandName,
    activeCategoryFilter,
    selectedPriceRange,
    sortBy,
  ]);

  const loadMore = useCallback(() => {
    if (!isServerPaginated || loadingMore || filtering || !hasMore || loading) return;
    loadProductsPage(page + 1, true);
  }, [isServerPaginated, loadingMore, filtering, hasMore, loading, loadProductsPage, page]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
  };

  const isWhStore = useMemo(() => {
    return (
      isWarehouseCard ||
      !!merchant?.isWarehouse ||
      merchant?.fulfillmentType === 'warehouse' ||
      merchant?.storeType === 'warehouse' ||
      merchant?.shopName?.toLowerCase().includes('warehouse') ||
      merchant?.shopName?.toLowerCase().includes('kaloor')
    );
  }, [isWarehouseCard, merchant]);

  // Distance information
  const distanceInfo = useMemo(() => {
    if (!hasLocation || !merchant || merchant.distanceKm === undefined) {
      return { km: null, mins: null, isNearby: false };
    }
    return {
      km: merchant.distanceKm.toFixed(1),
      mins: merchant.durationMins ? String(merchant.durationMins) : '25-30',
      isNearby: !!merchant.isNearby,
    };
  }, [hasLocation, merchant]);

  useEffect(() => {
    if (!id) return;
    fetchData();
  }, [id, selectedAddress, userLocation, locationPermission]);

  // Determines if this merchant should use the rich Multi-Brand / FlashMart layout
  // Only Flashfits Kaloor / Warehouse or merchants explicitly flagged as multi-brand will use it.
  // All existing regular merchants remain strictly single-brand boutiques.
  const isMultiBrand = useMemo(() => {
    if (isWhStore) return true;
    if (merchant?.isMultiBrand === true || merchant?.storeType === 'multi_brand') return true;
    return false;
  }, [isWhStore, merchant]);

  const matchesGenderList = (rawList: any, targetGender: string) => {
    if (!targetGender) return true;
    const gList = Array.isArray(rawList)
      ? rawList.map((g: any) => String(g).toUpperCase())
      : [String(rawList || '').toUpperCase()];

    if (gList.includes('UNISEX') || gList.includes('ALL')) return true;

    const targetUpper = targetGender.toUpperCase();
    if (targetUpper === 'KIDS') {
      return gList.some((g: string) => ['KIDS', 'BOYS', 'GIRLS'].includes(g));
    }
    return gList.includes(targetUpper);
  };

  const isProductInGender = (p: any, targetGender: string) => {
    return matchesGenderList(p?.gender, targetGender);
  };

  const availableGenders = useMemo(() => {
    if (facets?.availableGenders && facets.availableGenders.length > 0) {
      return facets.availableGenders;
    }
    const rawGenders = (merchant?.genderCategory || [])
      .map((g: string) => g.toUpperCase())
      .filter((g: string) => ['MEN', 'WOMEN', 'KIDS'].includes(g));

    const productGenders = new Set<string>();
    (products || []).forEach((p: any) => {
      const pGenders = Array.isArray(p.gender)
        ? p.gender.map((g: any) => String(g).toUpperCase())
        : [String(p.gender || '').toUpperCase()];
      pGenders.forEach((g: string) => {
        if (g === 'MEN' || g === 'WOMEN') productGenders.add(g);
        if (['KIDS', 'BOYS', 'GIRLS'].includes(g)) productGenders.add('KIDS');
        if (g === 'UNISEX' || g === 'ALL') {
          productGenders.add('MEN');
          productGenders.add('WOMEN');
        }
      });
    });

    const candidates = Array.from(new Set([...rawGenders, ...productGenders])).filter((g) =>
      ['MEN', 'WOMEN', 'KIDS'].includes(g)
    );

    const order = ['MEN', 'WOMEN', 'KIDS'];
    const sorted = candidates.sort((a, b) => order.indexOf(a) - order.indexOf(b));

    if (products && products.length > 0) {
      return sorted.filter((gender: string) =>
        products.some((p: any) => isProductInGender(p, gender))
      );
    }

    return sorted;
  }, [facets?.availableGenders, merchant, products]);

  useEffect(() => {
    if (availableGenders.length === 0) {
      setLocalSelectedGender(null);
      return;
    }
    if (facets?.activeGender && availableGenders.includes(facets.activeGender) && !localSelectedGender) {
      skipNextFilterFetchRef.current = true;
      setLocalSelectedGender(facets.activeGender);
      return;
    }
    const globalUpper = (selectedGender as any) !== 'All' ? selectedGender.toUpperCase() : null;
    if (globalUpper && availableGenders.includes(globalUpper)) {
      if (localSelectedGender !== globalUpper) {
        setLocalSelectedGender(globalUpper);
      }
    } else if (!localSelectedGender || !availableGenders.includes(localSelectedGender)) {
      setLocalSelectedGender(availableGenders[0]);
    }
  }, [availableGenders, selectedGender, facets?.activeGender]);

  // Refetch page 1 from backend whenever filters/gender/sort change after initial mount
  useEffect(() => {
    if (!hasInitializedRef.current || !isServerPaginated) return;
    if (skipNextFilterFetchRef.current) {
      skipNextFilterFetchRef.current = false;
      return;
    }
    loadProductsPage(1, false);
  }, [localSelectedGender, selectedBrandId, activeCategoryFilter, selectedPriceRange, sortBy]);

  const filteredProducts = useMemo(() => {
    if (isServerPaginated) return products;
    if (!localSelectedGender) return products;
    return products.filter((p: any) => isProductInGender(p, localSelectedGender));
  }, [isServerPaginated, products, localSelectedGender]);

  // Extract available brands strictly for the active gender
  const availableBrands = useMemo(() => {
    if (facets?.brands) {
      const mergedMap = new Map<string, { id: string; name: string; logo?: string }>();
      facets.brands.forEach((b) => {
        if (b?.name) mergedMap.set(b.name.toLowerCase(), b);
      });
      // Enrich logos from whMerchants if backend brand facet lacked one
      if (whMerchants && whMerchants.length > 0) {
        whMerchants.forEach((m: any) => {
          const name = (m.shopName || m.name || '').trim().toLowerCase();
          const existing = mergedMap.get(name);
          if (existing && !existing.logo && m.logo?.url) {
            mergedMap.set(name, { ...existing, logo: m.logo.url });
          }
        });
      }
      return Array.from(mergedMap.values());
    }

    const brandsMap = new Map<string, { id: string; name: string; logo?: string }>();
    const activeBrandIdsInProducts = new Set<string>();
    const activeBrandNamesInProducts = new Set<string>();

    (filteredProducts || []).forEach((p: any) => {
      const bId = p.brandId?._id || p.brandId;
      const mId = p.sourceMerchantId?._id || p.sourceMerchantId || p.merchantId?._id || p.merchantId;
      const bName = (p.brandId?.name || p.brand || p.brandName || '').trim().toLowerCase();
      const sName = (p.sourceMerchantId?.shopName || p.merchantId?.shopName || '').trim().toLowerCase();
      if (bId) activeBrandIdsInProducts.add(String(bId));
      if (mId) activeBrandIdsInProducts.add(String(mId));
      if (bName) activeBrandNamesInProducts.add(bName);
      if (sName) activeBrandNamesInProducts.add(sName);
    });

    // 1. If warehouse merchants list is available, filter by active gender & matching products
    if (whMerchants && whMerchants.length > 0) {
      whMerchants.forEach((m: any) => {
        const name = (m.shopName || m.name || '').trim();
        const mId = String(m._id || m.id || name);
        if (
          !name ||
          name.toLowerCase().includes('warehouse') ||
          name.toLowerCase().includes('kaloor') ||
          name.toLowerCase().includes('hub')
        ) {
          return;
        }

        if (localSelectedGender) {
          const hasGenderCategory = Array.isArray(m.genderCategory) && m.genderCategory.length > 0;
          if (hasGenderCategory && !matchesGenderList(m.genderCategory, localSelectedGender)) {
            return;
          }
          if (products.length > 0) {
            const normName = name.toLowerCase();
            const hasMatchingProduct =
              activeBrandIdsInProducts.has(mId) || activeBrandNamesInProducts.has(normName);
            if (!hasMatchingProduct) {
              return;
            }
          }
        }

        const normKey = name.toLowerCase();
        if (!brandsMap.has(normKey)) {
          brandsMap.set(normKey, {
            id: mId,
            name: name,
            logo: m.logo?.url,
          });
        }
      });
    }

    // 2. Extract from gender-filtered products
    (filteredProducts || []).forEach((p: any) => {
      const bId = p.brandId?._id || p.brandId;
      const bName = (p.brandId?.name || p.brand || p.brandName || '').trim();
      if (bName && typeof bName === 'string') {
        const normKey = bName.toLowerCase();
        if (!brandsMap.has(normKey)) {
          brandsMap.set(normKey, { id: String(bId || normKey), name: bName, logo: p.brandId?.logo?.url });
        }
      } else if (p.sourceMerchantId?.shopName || p.merchantId?.shopName) {
        const sName = (p.sourceMerchantId?.shopName || p.merchantId?.shopName || '').trim();
        const sId = p.sourceMerchantId?._id || p.merchantId?._id || sName;
        if (
          sName &&
          !sName.toLowerCase().includes('warehouse') &&
          !sName.toLowerCase().includes('kaloor') &&
          !sName.toLowerCase().includes('flashfits hub')
        ) {
          const normKey = sName.toLowerCase();
          if (!brandsMap.has(normKey)) {
            brandsMap.set(normKey, { id: String(sId), name: sName });
          }
        }
      }
    });

    return Array.from(brandsMap.values());
  }, [facets?.brands, whMerchants, filteredProducts, localSelectedGender, products.length]);

  const matchesSelectedBrand = (p: any, brandIdFilter: string | null, brandNameFilter: string | null) => {
    if (!brandIdFilter) return true;
    const bId = String(p.brandId?._id || p.brandId || '');
    const mId = String(p.merchantId?._id || p.merchantId || '');
    const sId = String(p.sourceMerchantId?._id || p.sourceMerchantId || '');
    const bName = (p.brandId?.name || p.brand || p.brandName || '').trim().toLowerCase();
    const sName = (p.sourceMerchantId?.shopName || p.merchantId?.shopName || '').trim().toLowerCase();
    const targetName = (brandNameFilter || '').trim().toLowerCase();
    return (
      bId === String(brandIdFilter) ||
      mId === String(brandIdFilter) ||
      sId === String(brandIdFilter) ||
      (Boolean(targetName) && (bName === targetName || sName === targetName))
    );
  };

  // Reset selectedBrandId if it no longer exists after gender switch
  useEffect(() => {
    if (loading || !selectedBrandId) return;
    if (products.length === 0 && whMerchants.length === 0) return;
    const stillExists = availableBrands.some(
      (b) =>
        b.id === selectedBrandId ||
        (selectedBrandName && b.name.toLowerCase() === selectedBrandName.toLowerCase())
    );
    if (!stillExists) {
      setSelectedBrandId(null);
      setSelectedBrandName(null);
    }
  }, [loading, products.length, whMerchants.length, availableBrands, selectedBrandId, selectedBrandName]);

  // Extract Category Tags for Filter Modal & Bar
  const categoryTags = useMemo(() => {
    if (facets?.categoryTags && facets.categoryTags.length > 0) {
      return facets.categoryTags;
    }
    const cats = new Set<string>();
    let sourceList = filteredProducts || [];
    if (isMultiBrand && selectedBrandId) {
      sourceList = sourceList.filter((p: any) =>
        matchesSelectedBrand(p, selectedBrandId, selectedBrandName)
      );
    }
    sourceList.forEach((p: any) => {
      const cName = p.subCategoryId?.name || p.subCategory || p.category?.name || p.category;
      if (cName && typeof cName === 'string') {
        cats.add(cName.trim());
      }
    });
    return ['All Items', ...Array.from(cats).slice(0, 10)];
  }, [facets?.categoryTags, filteredProducts, isMultiBrand, selectedBrandId, selectedBrandName]);

  // Extract available subcategories with logo/image for horizontal scroll rail
  const availableSubCategories = useMemo(() => {
    if (facets?.subCategories) {
      return facets.subCategories;
    }
    const subCatMap = new Map<string, { id: string; name: string; imageUrl?: string; count: number }>();
    const genderKey = (localSelectedGender || selectedGender || '').toUpperCase();

    let sourceList = filteredProducts || [];
    if (isMultiBrand && selectedBrandId) {
      sourceList = sourceList.filter((p: any) =>
        matchesSelectedBrand(p, selectedBrandId, selectedBrandName)
      );
    }

    sourceList.forEach((p: any) => {
      const subName = (p.subCategoryId?.name || p.subCategory || '').trim();
      if (!subName) return;

      const normKey = subName.toLowerCase();
      const subId = String(p.subCategoryId?._id || (typeof p.subCategoryId === 'string' ? p.subCategoryId : normKey));
      const catLogo =
        (genderKey && p.subCategoryId?.logos?.[genderKey]?.url) ||
        p.subCategoryId?.logo?.url ||
        p.subCategoryId?.image?.url ||
        undefined;
      const firstProdImg =
        typeof p.images?.[0] === 'string' ? p.images[0] : p.images?.[0]?.url || undefined;

      const existing = subCatMap.get(normKey);
      if (existing) {
        existing.count += 1;
        if (!existing.imageUrl && (catLogo || firstProdImg)) {
          existing.imageUrl = catLogo || firstProdImg;
        }
      } else {
        subCatMap.set(normKey, {
          id: subId,
          name: subName,
          imageUrl: catLogo || firstProdImg,
          count: 1,
        });
      }
    });

    return Array.from(subCatMap.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name);
    });
  }, [facets?.subCategories, filteredProducts, localSelectedGender, selectedGender, isMultiBrand, selectedBrandId, selectedBrandName]);

  // Reset activeCategoryFilter if it no longer exists after gender/brand switch
  useEffect(() => {
    if (activeCategoryFilter === 'All Items') return;
    const stillExists = availableSubCategories.some(
      (sc) => sc.name.toLowerCase() === activeCategoryFilter.toLowerCase()
    );
    if (!stillExists) {
      setActiveCategoryFilter('All Items');
    }
  }, [availableSubCategories, activeCategoryFilter]);

  const singleBrandCategoryProducts = useMemo(() => {
    if (activeCategoryFilter === 'All Items') return [];
    const targetLower = activeCategoryFilter.toLowerCase();
    return (filteredProducts || []).filter((p: any) => {
      const subName = (p.subCategoryId?.name || p.subCategory || '').trim().toLowerCase();
      return subName === targetLower;
    });
  }, [filteredProducts, activeCategoryFilter]);

  const getProductPrice = (p: any) => {
    if (p.price !== undefined && p.price !== null) return Number(p.price);
    if (p.discountPrice !== undefined && p.discountPrice !== null) return Number(p.discountPrice);
    if (p.variants?.[0]?.price !== undefined) return Number(p.variants[0].price);
    if (p.minPrice !== undefined) return Number(p.minPrice);
    return 0;
  };

  // Active filter count
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedBrandId) count++;
    if (activeCategoryFilter !== 'All Items') count++;
    if (selectedPriceRange) count++;
    if (sortBy !== 'relevance') count++;
    return count;
  }, [selectedBrandId, activeCategoryFilter, selectedPriceRange, sortBy]);

  const handleClearAllFilters = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedBrandId(null);
    setSelectedBrandName(null);
    setActiveCategoryFilter('All Items');
    setSelectedPriceRange(null);
    setSortBy('relevance');
  };

  // Processed, Filtered & Sorted Products for Multi-Brand view
  const processedProducts = useMemo(() => {
    if (isServerPaginated) {
      return filteredProducts.map((item) => ({
        ...item,
        isWarehouseListing: isWhStore || item.isWarehouseListing || item.source === 'warehouse',
        source: isWhStore ? 'warehouse' : (item.source || 'shop'),
      }));
    }

    let list = [...filteredProducts];

    // 1. Filter by Brand
    if (selectedBrandId) {
      list = list.filter((p: any) =>
        matchesSelectedBrand(p, selectedBrandId, selectedBrandName)
      );
    }

    // 2. Filter by Category
    if (activeCategoryFilter !== 'All Items') {
      const searchLower = activeCategoryFilter.toLowerCase();
      list = list.filter((item) => {
        const title = String(item.title || item.name || '').toLowerCase();
        const catName = String(
          typeof item.category === 'string' ? item.category : item.category?.name || ''
        ).toLowerCase();
        const subCat = String(
          typeof item.subCategory === 'string' ? item.subCategory : item.subCategoryId?.name || ''
        ).toLowerCase();
        return title.includes(searchLower) || catName.includes(searchLower) || subCat.includes(searchLower);
      });
    }

    // 3. Filter by Price Range
    if (selectedPriceRange) {
      list = list.filter((item) => {
        const price = getProductPrice(item);
        if (selectedPriceRange === 'under_999') return price < 1000;
        if (selectedPriceRange === '1000_1999') return price >= 1000 && price <= 1999;
        if (selectedPriceRange === '2000_2999') return price >= 2000 && price <= 2999;
        if (selectedPriceRange === 'above_3000') return price >= 3000;
        return true;
      });
    }

    // 4. Sorting
    if (sortBy === 'price_low_high') {
      list.sort((a, b) => getProductPrice(a) - getProductPrice(b));
    } else if (sortBy === 'price_high_low') {
      list.sort((a, b) => getProductPrice(b) - getProductPrice(a));
    } else if (sortBy === 'rating') {
      list.sort((a, b) => (Number(b.ratings || b.rating) || 0) - (Number(a.ratings || a.rating) || 0));
    }

    return list.map((item) => ({
      ...item,
      isWarehouseListing: isWhStore || item.isWarehouseListing || item.source === 'warehouse',
      source: isWhStore ? 'warehouse' : (item.source || 'shop'),
    }));
  }, [isServerPaginated, filteredProducts, selectedBrandId, selectedBrandName, activeCategoryFilter, selectedPriceRange, sortBy, isWhStore]);

  const displayTotalCount = isServerPaginated ? totalCount : processedProducts.length;

  // Featured Bestsellers (top 6 items)
  const featuredProducts = useMemo(() => {
    const source = serverFeaturedProducts && serverFeaturedProducts.length > 0
      ? serverFeaturedProducts
      : filteredProducts.slice(0, 6);
    return source.map((item) => ({
      ...item,
      isWarehouseListing: isWhStore || item.isWarehouseListing,
      source: isWhStore ? 'warehouse' : (item.source || 'shop'),
    }));
  }, [serverFeaturedProducts, filteredProducts, isWhStore]);

  // Grouped products for Single-Brand Boutique view
  const groupedProducts = useMemo(() => {
    if (serverShelves && serverShelves.length > 0) {
      return serverShelves;
    }
    const rawGroups = filteredProducts.reduce((acc: any, p: any) => {
      const subCatId = (p.subCategoryId?._id || (typeof p.subCategoryId === 'string' ? p.subCategoryId : null)) || 'others';
      const subCatName = p.subCategoryId?.name || p.subCategory || 'Others';
      const catId = p.categoryId?._id || p.categoryId;
      if (!acc[subCatId]) {
        acc[subCatId] = { subCatId, name: subCatName, products: [], totalCount: 0, categoryId: catId };
      }
      acc[subCatId].totalCount += 1;
      acc[subCatId].products.push(p);
      return acc;
    }, {});

    return Object.values(rawGroups).sort((a: any, b: any) => {
      const countDiff = (b.products?.length || 0) - (a.products?.length || 0);
      if (countDiff !== 0) return countDiff;
      if (a.subCatId === 'others') return 1;
      if (b.subCatId === 'others') return -1;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [serverShelves, filteredProducts]);

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  };

  const handleOpenMaps = () => {
    const coords = merchant?.address?.location?.coordinates;
    if (!coords || coords.length < 2) return;
    const [lng, lat] = coords;
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`).catch(() => {});
  };

  const handleViewAll = (subCatId: string, subCatName: string, catId?: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: '/search-results',
      params: {
        categoryId: catId,
        subCategoryId: subCatId !== 'others' ? subCatId : undefined,
        merchantId: id,
        gender: localSelectedGender || undefined,
        title: `${subCatName} in ${merchant.shopName}`,
      },
    });
  };

  // ── Render Sort Modal ──
  const renderSortModal = () => (
    <Modal
      visible={isSortModalVisible}
      transparent
      animationType="slide"
      onRequestClose={() => setIsSortModalVisible(false)}
    >
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={() => setIsSortModalVisible(false)}
      >
        <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
          <View style={styles.modalHandle} />
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Sort By</Text>
            <TouchableOpacity onPress={() => setIsSortModalVisible(false)}>
              <Icon name="close" size={22} color={tokens.text.primary} />
            </TouchableOpacity>
          </View>

          <View style={{ paddingBottom: 24 }}>
            {SORT_OPTIONS.map((opt) => {
              const isSelected = sortBy === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={styles.sortOption}
                  activeOpacity={0.7}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSortBy(opt.key);
                    setIsSortModalVisible(false);
                  }}
                >
                  <Text
                    style={[
                      styles.sortOptionText,
                      isSelected && { color: tokens.brand.dark, fontFamily: Typography.fontFamily.bold },
                    ]}
                  >
                    {opt.label}
                  </Text>
                  {isSelected && <Icon name="checkmark-circle" size={20} color={tokens.brand.dark} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  // ── Render Filter & Sort Modal ──
  const renderFilterModal = () => (
    <Modal
      visible={isFilterModalVisible}
      transparent
      animationType="slide"
      onRequestClose={() => setIsFilterModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={() => setIsFilterModalVisible(false)}
        />
        <View style={[styles.modalContent, { maxHeight: '84%', paddingBottom: Math.max(24, insets.bottom + 12) }]}>
          <View style={styles.modalHandle} />
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>Filter & Sort</Text>
              <Text style={styles.modalSubtitle}>
                {displayTotalCount} {displayTotalCount === 1 ? 'product' : 'products'} matching
              </Text>
            </View>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setIsFilterModalVisible(false)}
              activeOpacity={0.7}
            >
              <Icon name="close" size={18} color={tokens.text.primary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalFilterScroll} showsVerticalScrollIndicator={false}>
            {/* 0. Gender */}
            {availableGenders.length > 1 && (
              <>
                <Text style={styles.filterSectionHeading}>GENDER</Text>
                <View style={[styles.filterTagsWrap, { marginBottom: 22 }]}>
                  {availableGenders.map((gender: string) => {
                    const isSelected = localSelectedGender === gender;
                    return (
                      <TouchableOpacity
                        key={gender}
                        style={[
                          styles.filterChip,
                          { flexDirection: 'row', alignItems: 'center', gap: 6 },
                          isSelected && styles.filterChipActive,
                        ]}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setLocalSelectedGender(gender);
                          const labelMap: Record<string, string> = { MEN: 'Men', WOMEN: 'Women', KIDS: 'Kids' };
                          setSelectedGender((labelMap[gender] || gender) as any);
                        }}
                        activeOpacity={0.75}
                      >
                        <Icon
                          name={GENDER_ICON_MAP[gender] || 'user'}
                          size={14}
                          color={isSelected ? tokens.cta.onPrimary : tokens.text.secondary}
                        />
                        <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                          {gender.charAt(0) + gender.slice(1).toLowerCase()}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            {/* 1. Sort By */}
            <Text style={styles.filterSectionHeading}>SORT BY</Text>
            <View style={styles.filterTagsWrap}>
              {SORT_OPTIONS.map((opt) => {
                const isSelected = sortBy === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.filterChip, isSelected && styles.filterChipActive]}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSortBy(opt.key);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* 2. Stores Filter (Warehouse / FlashMart only) */}
            {isWhStore && availableBrands.length > 0 && (
              <>
                <Text style={[styles.filterSectionHeading, { marginTop: 22 }]}>STORES</Text>
                <View style={styles.filterTagsWrap}>
                  <TouchableOpacity
                    style={[styles.filterChip, !selectedBrandId && styles.filterChipActive]}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedBrandId(null);
                      setSelectedBrandName(null);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.filterChipText, !selectedBrandId && styles.filterChipTextActive]}>
                      All Stores
                    </Text>
                  </TouchableOpacity>
                  {availableBrands.map((b) => {
                    const isSelected =
                      Boolean(selectedBrandId) &&
                      (selectedBrandId === b.id ||
                        (Boolean(selectedBrandName) &&
                          b.name.toLowerCase() === selectedBrandName!.toLowerCase()));
                    return (
                      <TouchableOpacity
                        key={b.id}
                        style={[styles.filterChip, isSelected && styles.filterChipActive]}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          setSelectedBrandId(isSelected ? null : b.id);
                          setSelectedBrandName(isSelected ? null : b.name);
                        }}
                        activeOpacity={0.75}
                      >
                        <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                          {b.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            {/* 3. Category Filter */}
            <Text style={[styles.filterSectionHeading, { marginTop: 22 }]}>CATEGORIES</Text>
            <View style={styles.filterTagsWrap}>
              {categoryTags.map((cat) => {
                const isSelected = activeCategoryFilter === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.filterChip, isSelected && styles.filterChipActive]}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setActiveCategoryFilter(cat);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* 4. Price Range Filter */}
            <Text style={[styles.filterSectionHeading, { marginTop: 22 }]}>PRICE RANGE</Text>
            <View style={styles.filterTagsWrap}>
              {PRICE_RANGES.map((pr) => {
                const isSelected = selectedPriceRange === pr.key;
                return (
                  <TouchableOpacity
                    key={pr.label}
                    style={[styles.filterChip, isSelected && styles.filterChipActive]}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedPriceRange(pr.key);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                      {pr.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={{ height: 16 }} />
          </ScrollView>

          {/* Modal Footer */}
          <View style={styles.modalFooter}>
            <TouchableOpacity
              style={[styles.modalResetBtn, activeFilterCount === 0 && { opacity: 0.5 }]}
              onPress={handleClearAllFilters}
              activeOpacity={0.7}
              disabled={activeFilterCount === 0}
            >
              <Text style={styles.modalResetBtnText}>Clear All</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalApplyBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setIsFilterModalVisible(false);
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.modalApplyBtnText}>
                Show {displayTotalCount} {displayTotalCount === 1 ? 'Item' : 'Items'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  // ── Render Multi-Brand Filter Bar ──
  const renderFilterBar = () => (
    <View style={styles.filterBar}>
      <TouchableOpacity
        style={styles.filterBarButton}
        onPress={() => setIsSortModalVisible(true)}
        activeOpacity={0.7}
      >
        <MaterialCommunityIcons name="sort-variant" size={17} color={tokens.text.primary} />
        <Text style={styles.filterBarButtonText} numberOfLines={1}>
          {sortBy === 'price_low_high'
            ? 'Price: Low-High'
            : sortBy === 'price_high_low'
            ? 'Price: High-Low'
            : sortBy === 'rating'
            ? 'Top Rated'
            : 'Sort'}
        </Text>
      </TouchableOpacity>

      <View style={styles.filterDivider} />

      <TouchableOpacity
        style={styles.filterBarButton}
        onPress={() => setIsFilterModalVisible(true)}
        activeOpacity={0.7}
      >
        <Icon name="options-outline" size={16} color={tokens.text.primary} />
        <Text style={styles.filterBarButtonText}>Filter</Text>
        {activeFilterCount > 0 && (
          <View style={styles.filterBadge}>
            <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
          </View>
        )}
      </TouchableOpacity>

      {activeFilterCount > 0 && (
        <>
          <View style={styles.filterDivider} />
          <TouchableOpacity
            style={styles.clearBarButton}
            onPress={handleClearAllFilters}
            activeOpacity={0.7}
          >
            <Icon name="close-circle" size={15} color={tokens.status.err} variant="filled" />
            <Text style={styles.clearBarButtonText}>Clear</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );

  const renderGridProduct = useCallback(
    ({ item }: { item: any }) => (
      <View style={{ width: CARD_WIDTH, marginBottom: 16 }}>
        <ProductCard
          product={item}
          width={CARD_WIDTH}
          fromExplore={fromExplore === 'true'}
          fromStore={true}
          isOnline={merchant?.isOnline}
          isNearby={isMultiBrand ? (item.isInstantBuyable || item.isNearby || isWhStore) : undefined}
        />
      </View>
    ),
    [fromExplore, merchant?.isOnline, isMultiBrand, isWhStore]
  );

  const renderShelfRow = useCallback(
    ({ item: data }: { item: any }) => (
      <View style={styles.categoryBlock}>
        <View style={styles.categoryHeader}>
          <View style={styles.categoryTitleWrap}>
            <Text style={styles.categoryName}>{data.name}</Text>
            <Text style={styles.categoryMeta}>{data.totalCount ?? data.products.length}</Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.6}
            onPress={() => handleViewAll(data.subCatId, data.name, data.categoryId)}
            style={styles.viewAllBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.viewAllText}>All</Text>
            <Icon name="fwd" size={12} color={tokens.text.faint} />
          </TouchableOpacity>
        </View>
        <FlatList
          horizontal
          data={data.products.slice(0, 10)}
          keyExtractor={(p: any, idx: number) => String(p._id || p.id || idx)}
          showsHorizontalScrollIndicator={false}
          decelerationRate="normal"
          contentContainerStyle={styles.productListContent}
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          windowSize={3}
          removeClippedSubviews={true}
          renderItem={({ item: p }) => (
            <ProductCard
              product={p}
              width={146}
              containerStyle={{ marginRight: 12 }}
              fromExplore={fromExplore === 'true'}
              fromStore={true}
              isOnline={merchant?.isOnline}
            />
          )}
          ListFooterComponent={
            <ViewAllCard
              width={136}
              onPress={() => handleViewAll(data.subCatId, data.name, data.categoryId)}
              subtitle={`All ${data.name}`}
              containerStyle={{ marginRight: 0 }}
            />
          }
        />
      </View>
    ),
    [fromExplore, merchant?.isOnline, handleViewAll, styles, tokens.text.faint]
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Loader size={52} />
      </View>
    );
  }

  if (!merchant) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Merchant not found</Text>
        <TouchableOpacity onPress={handleBack} style={styles.errorBtn}>
          <Text style={[styles.errorBtnText, { color: tokens.text.primary }]}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const ratingValue = merchant?.rating || '4.9';
  const reviewCount = merchant?.reviewCount ? `${merchant.reviewCount}+` : '3.8K+';
  const categoryCount = groupedProducts.length;

  const isGridMode = isMultiBrand || activeFilterCount > 0;

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Sticky condensed header */}
      <Animated.View
        pointerEvents="none"
        style={[styles.stickyHeader, { paddingTop: insets.top, opacity: headerOpacity }]}
      >
        <Text style={styles.stickyTitle} numberOfLines={1}>{merchant.shopName}</Text>
      </Animated.View>

      {/* Floating actions */}
      <View style={[styles.topActionBar, { paddingTop: insets.top + 6 }]}>
        <TouchableOpacity onPress={handleBack} style={styles.iconBtn} activeOpacity={0.75}>
          <Icon name="back" size={19} color={tokens.text.primary} />
        </TouchableOpacity>
        <View style={styles.topRightActions}>
          <TouchableOpacity
            style={styles.iconBtn}
            activeOpacity={0.75}
            onPress={() => router.push('/search' as any)}
          >
            <Icon name="search" size={17} color={tokens.text.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iconBtn}
            activeOpacity={0.75}
            onPress={() => router.push('/cart' as any)}
          >
            <Icon name="bag" size={17} color={tokens.text.primary} />
            {cartCount > 0 && (
              <View style={[styles.badge, { backgroundColor: tokens.cta.primary, flexDirection: 'row', alignItems: 'center', paddingLeft: 4 }]}>
                <Text style={styles.badgeText}>{cartCount > 9 ? '9+' : cartCount}</Text>
                {instantCartCount > 0 && (
                  <Icon name="flash" size={8} color={tokens.cta.onPrimary} variant="filled" style={{ marginLeft: 0.5 }} />
                )}
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <Animated.FlatList
        key={isGridMode ? 'merchant-grid-2' : 'merchant-shelves-1'}
        data={isGridMode ? (filtering ? [] : processedProducts) : groupedProducts}
        numColumns={isGridMode ? 2 : 1}
        columnWrapperStyle={isGridMode ? styles.gridColumnWrapper : undefined}
        keyExtractor={(item: any, index: number) =>
          isGridMode
            ? String(item._id || item.id || index)
            : String(item.subCatId || index)
        }
        renderItem={isGridMode ? renderGridProduct : renderShelfRow}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.text.faint} />
        }
        onEndReached={isGridMode ? loadMore : undefined}
        onEndReachedThreshold={0.4}
        initialNumToRender={isGridMode ? 6 : 3}
        maxToRenderPerBatch={isGridMode ? 6 : 3}
        windowSize={5}
        removeClippedSubviews={true}
        ListHeaderComponent={
          <View>
            {/* ══════════════════════════════════════════════════════════
                INDEX 0: TOP PRE-FILTER CONTENT (Hero, Identity, Offers, Brands)
               ══════════════════════════════════════════════════════════ */}
            <View>
              {/* Hero Banner — only render when a cover image exists */}
              {Boolean(merchant.backgroundImage?.url) && (
            <View style={styles.heroContainer}>
              <Animated.View style={[styles.heroFill, { transform: [{ scale: heroScale }] }]}>
                <Image
                  source={{ uri: optimizeCloudinaryUrl(merchant.backgroundImage.url, 'HERO') }}
                  style={styles.heroFill}
                  contentFit="cover"
                />
              </Animated.View>
              <LinearGradient
                colors={['rgba(0,0,0,0.35)', 'transparent']}
                style={styles.heroTopScrim}
              />
              {isSeasonal && (
                <GarlandLights
                  count={9}
                  height={26}
                  style={{ position: 'absolute', top: insets.top, left: 0, right: 0, zIndex: 2 }}
                />
              )}
              <LinearGradient
                colors={['transparent', tokens.surface + 'D9', tokens.surface]}
                locations={[0, 0.65, 1]}
                style={styles.heroBottomScrim}
              />
            </View>
          )}

        {/* Identity block */}
        <View style={[styles.identity, !merchant.backgroundImage?.url && { marginTop: insets.top + 54 }]}>
          <View style={styles.logoRow}>
            <View style={styles.logoWrapper}>
              {merchant.logo?.url ? (
                <Image source={{ uri: optimizeCloudinaryUrl(merchant.logo.url, 'THUMB') }} style={styles.storeLogo} contentFit="contain" />
              ) : (
                <View style={styles.logoFallback}>
                  <Icon
                    name={isWhStore ? 'flash' : isMultiBrand ? 'sparkle' : 'store'}
                    size={20}
                    color={tokens.text.primary}
                    variant={isWhStore || isMultiBrand ? 'filled' : 'outline'}
                  />
                </View>
              )}
            </View>

            {isWhStore ? (
              <View style={[styles.livePill, { backgroundColor: tokens.status.okSoft, borderColor: tokens.status.okSoft }]}>
                <Icon name="flash" size={10} color={tokens.status.ok} variant="filled" style={{ marginRight: 3 }} />
                <Text style={[styles.liveText, { color: tokens.status.ok, fontFamily: Typography.fontFamily.bold }]}>
                  FLASHFITS HUB
                </Text>
              </View>
            ) : isMultiBrand ? (
              <View style={[styles.livePill, { backgroundColor: tokens.brand.soft, borderColor: tokens.brand.softLine }]}>
                <Icon name="sparkle" size={10} color={tokens.brand.dark} variant="filled" style={{ marginRight: 3 }} />
                <Text style={[styles.liveText, { color: tokens.brand.dark, fontFamily: Typography.fontFamily.bold }]}>
                  MULTI-BRAND STORE
                </Text>
              </View>
            ) : merchant.isOnline ? (
              <View style={styles.livePill}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>OPEN NOW</Text>
              </View>
            ) : (
              <View style={[styles.livePill, { backgroundColor: tokens.status.errSoft, borderColor: tokens.status.err }]}>
                <View style={[styles.liveDot, { backgroundColor: tokens.status.err }]} />
                <Text style={[styles.liveText, { color: tokens.status.err }]}>CLOSED NOW</Text>
              </View>
            )}
          </View>

          <Text style={styles.storeName} numberOfLines={2}>{merchant.shopName}</Text>

          {isWhStore ? (
            <View style={styles.locationRow}>
              <Icon name="box" size={13} color={tokens.status.ok} style={{ marginRight: 4 }} />
              <Text style={[styles.locationText, { color: tokens.status.ok, fontFamily: Typography.fontFamily.medium }]}>
                Dispatched from {merchant.warehouseName || resolvedShopName}{hasLocation && distanceInfo.km ? ` · ${distanceInfo.km} km` : ''}
              </Text>
            </View>
          ) : (
            <TouchableOpacity style={styles.locationRow} onPress={handleOpenMaps} activeOpacity={0.6}>
              <Text style={styles.locationText}>
                {merchant.address?.area || merchant.address?.city || 'Location'}{hasLocation && distanceInfo.km ? ` · ${distanceInfo.km} km` : ''}
              </Text>
              <Icon name="arrow" size={11} color={tokens.text.faint} />
            </TouchableOpacity>
          )}

          {/* Stat strip */}
          <View style={styles.statStrip}>
            <View style={styles.stat}>
              <View style={styles.statValueRow}>
                <Icon name="star" size={10} color={tokens.text.primary} variant="filled" />
                <Text style={styles.statValue}>{ratingValue}</Text>
              </View>
              <Text style={styles.statLabel}>Rating</Text>
            </View>
            <View style={styles.statDivider} />
            <TouchableOpacity
              style={styles.stat}
              activeOpacity={0.6}
              onPress={() =>
                router.push({ pathname: '/merchant/reviews', params: { merchantId: id } } as any)
              }
            >
              <Text style={styles.statValue}>{reviewCount}</Text>
              <Text style={styles.statLabel}>Reviews</Text>
            </TouchableOpacity>
            {hasLocation && distanceInfo.mins ? (
              <>
                <View style={styles.statDivider} />
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{distanceInfo.mins}m</Text>
                  <Text style={styles.statLabel}>Delivery</Text>
                </View>
              </>
            ) : null}
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={styles.statValue}>
                {isWhStore ? '30-Min Try' : hasLocation ? (distanceInfo.isNearby ? 'Try & Buy' : 'Courier') : 'Fashion Store'}
              </Text>
              <Text style={styles.statLabel}>
                {hasLocation ? 'Mode' : 'Type'}
              </Text>
            </View>
          </View>
        </View>

        {merchantOffers.length > 0 && (
          <View style={styles.offersWrap}>
            <MerchantCouponCarousel offers={merchantOffers} />
          </View>
        )}

        <MerchantCollectionBanners merchantId={id as string} />

        {/* Gender switcher — segmented pill bar */}
        {availableGenders.length > 1 && (
          <View style={styles.tabRow}>
            {availableGenders.map((gender: string) => {
              const isActive = localSelectedGender === gender;
              return (
                <TouchableOpacity
                  key={gender}
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setLocalSelectedGender(gender);
                    const labelMap: Record<string, string> = { MEN: 'Men', WOMEN: 'Women', KIDS: 'Kids' };
                    setSelectedGender((labelMap[gender] || gender) as any);
                  }}
                  style={[
                    styles.tab,
                    isActive && [styles.tabActive, { backgroundColor: tokens.cta.primary }],
                  ]}
                >
                  <Icon
                    name={GENDER_ICON_MAP[gender] || 'user'}
                    size={13}
                    color={isActive ? tokens.cta.onPrimary : tokens.text.secondary}
                  />
                  <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                    {gender.charAt(0) + gender.slice(1).toLowerCase()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Brands / Stores in Hub Horizontal Rail (Multi-Brand Only) */}
        {isMultiBrand && availableBrands.length > 0 && (
          <View style={styles.brandsSection}>
            <View style={styles.brandsSectionHeader}>
              <Text style={styles.brandsSectionTitle}>
                {isWhStore ? 'STORES IN FLASHMART' : 'BRANDS IN STORE'}
              </Text>
              <Text style={styles.brandsSectionCount}>
                {availableBrands.length} {isWhStore ? 'Stores' : 'Brands'}
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hubLogoScroll}
            >
              <TouchableOpacity
                style={styles.hubLogoItem}
                activeOpacity={0.75}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedBrandId(null);
                  setSelectedBrandName(null);
                }}
              >
                <View style={[styles.hubLogoRing, !selectedBrandId && styles.hubLogoRingActive]}>
                  <View style={[styles.hubAllCircle, !selectedBrandId && styles.hubAllCircleActive]}>
                    <Icon name="apps" size={22} color={!selectedBrandId ? tokens.cta.onPrimary : tokens.text.secondary} />
                  </View>
                </View>
                <Text
                  style={[styles.hubLogoName, !selectedBrandId && styles.hubLogoNameActive]}
                  numberOfLines={1}
                >
                  {isWhStore ? 'All Stores' : 'All Brands'}
                </Text>
              </TouchableOpacity>

              {availableBrands.map((b) => {
                const isSelected =
                  Boolean(selectedBrandId) &&
                  (selectedBrandId === b.id ||
                    (Boolean(selectedBrandName) &&
                      b.name.toLowerCase() === selectedBrandName!.toLowerCase()));
                const initial = (b.name || 'S').charAt(0).toUpperCase();
                return (
                  <TouchableOpacity
                    key={b.id}
                    style={styles.hubLogoItem}
                    activeOpacity={0.75}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedBrandId(isSelected ? null : b.id);
                      setSelectedBrandName(isSelected ? null : b.name);
                    }}
                  >
                    <View style={[styles.hubLogoRing, isSelected && styles.hubLogoRingActive]}>
                      {b.logo ? (
                        <Image source={{ uri: optimizeCloudinaryUrl(b.logo, 'THUMB') }} style={styles.hubLogoImg} contentFit="cover" />
                      ) : (
                        <LinearGradient
                          colors={isSelected ? [tokens.hero.a, tokens.hero.b] : [tokens.text.matte, tokens.hero.b]}
                          style={styles.hubLogoFallback}
                        >
                          <Text style={styles.hubLogoInitial}>{initial}</Text>
                        </LinearGradient>
                      )}
                      {isSelected && (
                        <View style={styles.hubSelectedBadge}>
                          <Icon name="check" size={10} color={tokens.cta.onPrimary} />
                        </View>
                      )}
                    </View>
                    <Text
                      style={[styles.hubLogoName, isSelected && styles.hubLogoNameActive]}
                      numberOfLines={1}
                    >
                      {b.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Subcategories Horizontal Logo Rail (All Store Types) */}
        {availableSubCategories.length >= 2 && (
          <View style={styles.subCatSection}>
            <View style={styles.brandsSectionHeader}>
              <Text style={styles.brandsSectionTitle}>SHOP BY CATEGORY</Text>
              <Text style={styles.brandsSectionCount}>
                {availableSubCategories.length} Categories
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.subCatScroll}
            >
              <TouchableOpacity
                style={styles.subCatItem}
                activeOpacity={0.75}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setActiveCategoryFilter('All Items');
                }}
              >
                <View
                  style={[
                    styles.subCatLogoBox,
                    activeCategoryFilter === 'All Items' && {
                      borderColor: tokens.cta.primary,
                      borderWidth: 2,
                      backgroundColor: tokens.cta.primary,
                    },
                  ]}
                >
                  <Icon
                    name="grid"
                    size={22}
                    color={activeCategoryFilter === 'All Items' ? tokens.cta.onPrimary : tokens.text.secondary}
                  />
                </View>
                <Text
                  style={[
                    styles.subCatLabel,
                    activeCategoryFilter === 'All Items' && styles.subCatLabelActive,
                  ]}
                  numberOfLines={1}
                >
                  All
                </Text>
              </TouchableOpacity>

              {availableSubCategories.map((sc) => {
                const isSelected = activeCategoryFilter.toLowerCase() === sc.name.toLowerCase();
                return (
                  <TouchableOpacity
                    key={sc.id || sc.name}
                    style={styles.subCatItem}
                    activeOpacity={0.75}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setActiveCategoryFilter(isSelected ? 'All Items' : sc.name);
                    }}
                  >
                    <View
                      style={[
                        styles.subCatLogoBox,
                        isSelected && {
                          borderColor: tokens.cta.primary,
                          borderWidth: 2,
                        },
                      ]}
                    >
                      {sc.imageUrl ? (
                        <Image
                          source={{ uri: optimizeCloudinaryUrl(sc.imageUrl, 'THUMB') }}
                          style={styles.subCatLogoImg}
                          contentFit="cover"
                        />
                      ) : (
                        <Text style={styles.subCatLogoFallback}>
                          {sc.name.charAt(0).toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <Text
                      style={[styles.subCatLabel, isSelected && styles.subCatLabelActive]}
                      numberOfLines={1}
                    >
                      {sc.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              </ScrollView>
            </View>
          )}
            </View>

            {/* ══════════════════════════════════════════════════════════
                PRE-GRID HEADERS (Active Brand, Bestsellers, Section Title)
               ══════════════════════════════════════════════════════════ */}
            {isMultiBrand ? (
              <View style={{ marginTop: 8 }}>
                {/* 3. Active Brand Filter Banner */}
                {selectedBrandId && (
                  <View style={styles.activeBrandBanner}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Icon name="tag" size={14} color={tokens.text.primary} />
                      <Text style={styles.activeBrandBannerText} numberOfLines={1}>
                        Showing <Text style={{ fontWeight: '800', color: tokens.text.primary }}>{selectedBrandName}</Text>
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSelectedBrandId(null);
                        setSelectedBrandName(null);
                      }}
                      style={styles.clearBrandChip}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.clearBrandChipText}>Clear</Text>
                      <Icon name="close" size={13} color={tokens.text.secondary} />
                    </TouchableOpacity>
                  </View>
                )}

                {/* 4. Top Bestsellers Horizontal Carousel (when no brand filter is active) */}
                {!selectedBrandId && featuredProducts.length > 0 && (
                  <View style={styles.bestsellerSection}>
                    <View style={styles.bestsellerHeader}>
                      <View>
                        <Text style={styles.bestsellerTitle}>
                          {isWhStore ? '⚡ Hub Bestsellers' : '🔥 Top Picks in Store'}
                        </Text>
                        <Text style={styles.bestsellerSubtitle}>
                          {isWhStore ? 'Ready for instant 30-min doorstep trial' : 'Customer favorites available right now'}
                        </Text>
                      </View>
                    </View>
                    <FlatList
                      horizontal
                      data={featuredProducts}
                      keyExtractor={(p, idx) => `feat_${p._id || idx}`}
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.bestsellerScroll}
                      initialNumToRender={4}
                      maxToRenderPerBatch={4}
                      windowSize={3}
                      removeClippedSubviews={true}
                      renderItem={({ item: p }) => (
                        <View style={{ width: 154 }}>
                          <ProductCard
                            product={p}
                            width={154}
                            fromExplore={fromExplore === 'true'}
                            fromStore={true}
                            isOnline={merchant?.isOnline}
                            isNearby={p.isInstantBuyable || p.isNearby || isWhStore}
                          />
                        </View>
                      )}
                    />
                  </View>
                )}

                {/* 5. 2-Column Product Grid Header */}
                <View style={styles.gridSection}>
                  <View style={styles.gridHeaderRow}>
                    <View>
                      <Text style={styles.gridTitle}>
                        {selectedBrandId ? `${selectedBrandName} Products` : isWhStore ? 'All Hub Inventory' : 'All Products'}
                      </Text>
                      <Text style={styles.gridSubtitle}>
                        {displayTotalCount} {displayTotalCount === 1 ? 'item' : 'items'} available
                      </Text>
                    </View>
                    <View style={styles.liveStockBadge}>
                      <View style={styles.liveStockDot} />
                      <Text style={styles.liveStockText}>LIVE STOCK</Text>
                    </View>
                  </View>
                </View>
              </View>
            ) : activeFilterCount > 0 ? (
              <View style={{ marginTop: 16 }}>
                <View style={styles.gridSection}>
                  <View style={styles.gridHeaderRow}>
                    <View>
                      <Text style={styles.gridTitle}>
                        {activeCategoryFilter !== 'All Items' ? activeCategoryFilter : 'Filtered Products'}
                      </Text>
                      <Text style={styles.gridSubtitle}>
                        {displayTotalCount}{' '}
                        {displayTotalCount === 1 ? 'item' : 'items'} available
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={handleClearAllFilters}
                      style={styles.clearBrandChip}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.clearBrandChipText}>Clear</Text>
                      <Icon name="close" size={13} color={tokens.text.secondary} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ) : (
              <View style={{ marginTop: 24 }}>
                {categoryCount > 0 && (
                  <View style={styles.sectionHead}>
                    <Text style={styles.sectionEyebrow}>CATALOGUE</Text>
                    <Text style={styles.sectionCount}>
                      {categoryCount} {categoryCount === 1 ? 'category' : 'categories'}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          filtering ? (
            <View style={{ paddingVertical: 48, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="small" color={tokens.brand.dark} />
            </View>
          ) : isGridMode ? (
            <View style={{ paddingHorizontal: 20 }}>
              <View style={styles.emptyGrid}>
                <View style={styles.emptyIconCircle}>
                  <Icon name="box" size={32} color={tokens.text.faint} />
                </View>
                <Text style={styles.emptyGridTitle}>No Products Found</Text>
                <Text style={styles.emptyGridText}>
                  No items match the selected filters. Try clearing your filters!
                </Text>
                <TouchableOpacity
                  style={styles.emptyClearBtn}
                  onPress={handleClearAllFilters}
                  activeOpacity={0.8}
                >
                  <Text style={styles.emptyClearBtnText}>Clear All Filters</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <View style={styles.emptyIcon}>
                <Icon name="bag" size={20} color={tokens.text.faint} />
              </View>
              <Text style={styles.emptyTitle}>Nothing here yet</Text>
              <Text style={styles.emptyText}>
                {localSelectedGender
                  ? `No products for ${localSelectedGender.toLowerCase()} at this store.`
                  : 'No products currently available at this store.'}
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          isGridMode && loadingMore ? (
            <View style={{ paddingVertical: 18, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="small" color={tokens.brand.dark} />
            </View>
          ) : null
        }
      />

      {/* Floating Bottom-Right Filter Button */}
      <TouchableOpacity
        style={[
          styles.floatingFilterBtn,
          { bottom: Math.max(24, insets.bottom + 16) },
        ]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setIsFilterModalVisible(true);
        }}
        activeOpacity={0.85}
        accessibilityLabel="Filter products"
      >
        <Icon name="options-outline" size={22} color={tokens.cta.onPrimary} />
        {activeFilterCount > 0 && (
          <View style={[styles.floatingFilterBadge, { backgroundColor: tokens.accent.primary }]}>
            <Text style={styles.floatingFilterBadgeText}>{activeFilterCount}</Text>
          </View>
        )}
      </TouchableOpacity>

      {/* Filter and Sort Modals */}
      {renderSortModal()}
      {renderFilterModal()}
    </View>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: t.surface },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: t.surface },
    errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: t.surface, gap: 14 },
    errorText: { fontSize: 13, color: t.text.faint, fontFamily: Typography.fontFamily.medium },
    errorBtn: { borderWidth: 1, borderColor: t.border, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 100 },
    errorBtnText: { fontSize: 12, fontFamily: Typography.fontFamily.semiBold },

    stickyHeader: {
      position: 'absolute',
      top: 0, left: 0, right: 0,
      zIndex: 9,
      height: 96,
      backgroundColor: t.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.border,
      justifyContent: 'flex-end',
      paddingBottom: 12,
      paddingHorizontal: 68,
    },
    stickyTitle: {
      fontSize: 13,
      textAlign: 'center',
      color: t.text.primary,
      fontFamily: Typography.fontFamily.semiBold,
      letterSpacing: -0.1,
    },

    topActionBar: {
      position: 'absolute',
      top: 0, left: 0, right: 0,
      zIndex: 10,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
    },
    iconBtn: {
      width: 34, height: 34, borderRadius: 17,
      backgroundColor: t.surface,
      alignItems: 'center', justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth, borderColor: t.border,
    },
    topRightActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    badge: {
      position: 'absolute', top: -1, right: -1,
      minWidth: 15, height: 15, borderRadius: 8,
      alignItems: 'center', justifyContent: 'center',
      paddingHorizontal: 3,
      borderWidth: 1.5, borderColor: t.surface,
    },
    badgeText: { color: t.cta.onPrimary, fontSize: 8, fontFamily: Typography.fontFamily.bold },

    scrollContent: { paddingBottom: 104 },

    heroContainer: { height: 190, width: '100%', overflow: 'hidden', backgroundColor: t.hero.a },
    heroFill: { width: '100%', height: '100%' },
    heroTopScrim: { position: 'absolute', top: 0, left: 0, right: 0, height: 90 },
    heroBottomScrim: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 100 },

    identity: { paddingHorizontal: 22, marginTop: -34 },
    logoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    logoWrapper: {
      width: 56, height: 56, borderRadius: 18,
      backgroundColor: t.surface, padding: 4,
      borderWidth: StyleSheet.hairlineWidth, borderColor: t.border,
    },
    storeLogo: { width: '100%', height: '100%', borderRadius: 14 },
    logoFallback: {
      width: '100%', height: '100%', borderRadius: 14,
      backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center',
    },
    livePill: {
      flexDirection: 'row', alignItems: 'center', gap: 5,
      paddingHorizontal: 9, paddingVertical: 4,
      borderRadius: 100,
      backgroundColor: t.surface,
      borderWidth: StyleSheet.hairlineWidth, borderColor: t.border,
    },
    liveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: t.status.okBright },
    liveText: { fontSize: 8.5, letterSpacing: 0.8, color: t.text.primary, fontFamily: Typography.fontFamily.bold },

    storeName: {
      fontSize: 25,
      lineHeight: 30,
      marginTop: 16,
      color: t.text.primary,
      letterSpacing: -0.7,
      fontFamily: Typography.fontFamily.serifBold,
    },
    locationRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
    locationText: { fontSize: 11.5, color: t.text.faint, fontFamily: Typography.fontFamily.medium, letterSpacing: -0.1 },

    statStrip: {
      flexDirection: 'row', alignItems: 'center',
      marginTop: 22, paddingTop: 16,
      borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border,
    },
    stat: { flex: 1, alignItems: 'flex-start', gap: 3 },
    statValueRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    statValue: { fontSize: 12.5, color: t.text.primary, fontFamily: Typography.fontFamily.semiBold, letterSpacing: -0.2 },
    statLabel: { fontSize: 9, color: t.text.faint, letterSpacing: 0.5, fontFamily: Typography.fontFamily.medium },
    statDivider: { width: StyleSheet.hairlineWidth, height: 22, backgroundColor: t.border, marginRight: 12 },

    offersWrap: { marginTop: 22, paddingHorizontal: 22 },

    tabRow: {
      flexDirection: 'row',
      marginTop: 12,
      marginHorizontal: 20,
      padding: 3,
      gap: 4,
      backgroundColor: t.surfaceAlt,
      borderRadius: 11,
    },
    tab: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 7,
      borderRadius: 8,
    },
    tabActive: {
      backgroundColor: t.cta.primary,
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 3,
      elevation: 2,
    },
    tabText: { fontSize: 12.5, color: t.text.secondary, fontFamily: Typography.fontFamily.semiBold, letterSpacing: -0.1 },
    tabTextActive: { color: t.cta.onPrimary, fontFamily: Typography.fontFamily.bold },
    tabUnderline: {
      display: 'none',
    },

    /* ── Multi-Brand & Warehouse Styles ── */
    stickyFilterBarWrap: {
      backgroundColor: t.surface,
      paddingTop: 6,
      paddingBottom: 6,
      zIndex: 10,
    },
    brandsSection: { marginTop: 8 },
    brandsSectionHeader: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline',
      paddingHorizontal: 22, marginBottom: 12,
    },
    brandsSectionTitle: {
      fontSize: 10, letterSpacing: 1.4, color: t.text.faint, fontFamily: Typography.fontFamily.bold,
    },
    brandsSectionCount: {
      fontSize: 11, color: t.text.faint, fontFamily: Typography.fontFamily.medium,
    },
    brandsScroll: { paddingHorizontal: 20, gap: 8, paddingBottom: 4 },
    hubLogoScroll: { paddingHorizontal: 20, gap: 14, paddingBottom: 4 },
    hubLogoItem: { width: 70, alignItems: 'center' },
    hubLogoRing: {
      width: 62,
      height: 62,
      borderRadius: 31,
      backgroundColor: t.surface,
      borderWidth: 1.5,
      borderColor: t.border,
      padding: 3,
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
    },
    hubLogoRingActive: {
      borderColor: t.cta.primary,
      borderWidth: 2,
    },
    hubAllCircle: {
      width: '100%',
      height: '100%',
      borderRadius: 28,
      backgroundColor: t.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    hubAllCircleActive: {
      backgroundColor: t.cta.primary,
    },
    hubLogoImg: { width: '100%', height: '100%', borderRadius: 28 },
    hubLogoFallback: {
      width: '100%',
      height: '100%',
      borderRadius: 28,
      justifyContent: 'center',
      alignItems: 'center',
    },
    hubLogoInitial: { fontSize: 20, fontWeight: '800', color: t.hero.ink },
    hubSelectedBadge: {
      position: 'absolute',
      bottom: -1,
      right: -1,
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: t.cta.primary,
      borderWidth: 2,
      borderColor: t.surface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    hubLogoName: {
      marginTop: 6,
      fontSize: 11.5,
      fontWeight: '600',
      color: t.text.secondary,
      textAlign: 'center',
    },
    hubLogoNameActive: {
      fontWeight: '800',
      color: t.text.primary,
    },
    brandChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingLeft: 5,
      paddingRight: 14,
      paddingVertical: 5,
      borderRadius: 100,
      backgroundColor: t.bg,
      borderWidth: 1,
      borderColor: t.border,
    },
    brandChipActive: { backgroundColor: t.cta.primary, borderColor: t.cta.primary },
    brandLogoCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: t.border,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    brandLogoCircleActive: { backgroundColor: t.hero.b },
    brandLogoImg: { width: '100%', height: '100%' },
    brandLogoInitial: {
      fontSize: 11,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    brandLogoInitialActive: { color: t.hero.ink },
    brandChipText: { fontSize: 12, color: t.text.secondary, fontFamily: Typography.fontFamily.medium },
    brandChipTextActive: { color: t.cta.onPrimary, fontFamily: Typography.fontFamily.bold },

    subCatSection: { marginTop: 14 },
    subCatScroll: { paddingHorizontal: 20, gap: 14, paddingBottom: 4 },
    subCatItem: { alignItems: 'center', width: 64 },
    subCatLogoBox: {
      width: 56,
      height: 56,
      borderRadius: 18,
      backgroundColor: t.bg,
      borderWidth: 1,
      borderColor: t.border,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    subCatLogoImg: { width: '100%', height: '100%' },
    subCatLogoFallback: {
      fontSize: 18,
      fontFamily: Typography.fontFamily.bold,
      color: t.text.primary,
    },
    subCatLabel: {
      marginTop: 6,
      fontSize: 11,
      color: t.text.secondary,
      fontFamily: Typography.fontFamily.medium,
      textAlign: 'center',
    },
    subCatLabelActive: {
      color: t.text.primary,
      fontFamily: Typography.fontFamily.bold,
    },

    filterBar: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: t.surface, borderRadius: 12, borderWidth: 1, borderColor: t.border,
      paddingVertical: 8, paddingHorizontal: 12,
      marginHorizontal: 20,
      shadowColor: t.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
    },
    filterBarButton: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    },
    filterBarButtonText: {
      fontSize: 12, color: t.text.primary, fontFamily: Typography.fontFamily.medium,
    },
    filterDivider: { width: 1, height: 18, backgroundColor: t.border, marginHorizontal: 8 },
    filterBadge: {
      width: 17, height: 17, borderRadius: 9, backgroundColor: t.cta.primary,
      alignItems: 'center', justifyContent: 'center',
    },
    filterBadgeText: { color: t.cta.onPrimary, fontSize: 9.5, fontWeight: '700' },
    clearBarButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
    clearBarButtonText: { fontSize: 11.5, color: t.status.err, fontFamily: Typography.fontFamily.semiBold },

    activeBrandBanner: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      backgroundColor: t.surfaceAlt, marginHorizontal: 20, marginTop: 12, paddingHorizontal: 14, paddingVertical: 8,
      borderRadius: 10, borderWidth: 1, borderColor: t.border,
    },
    activeBrandBannerText: { fontSize: 12, color: t.text.secondary, fontFamily: Typography.fontFamily.medium },
    clearBrandChip: {
      flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: t.border,
      paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6,
    },
    clearBrandChipText: { fontSize: 11, color: t.text.matte, fontFamily: Typography.fontFamily.semiBold },

    bestsellerSection: { marginTop: 22 },
    bestsellerHeader: { paddingHorizontal: 22, marginBottom: 12 },
    bestsellerTitle: { fontSize: 15, color: t.text.primary, fontFamily: Typography.fontFamily.semiBold },
    bestsellerSubtitle: { fontSize: 11, color: t.text.faint, fontFamily: Typography.fontFamily.medium, marginTop: 2 },
    bestsellerScroll: { paddingHorizontal: 20, gap: 12, paddingBottom: 6 },

    gridSection: { marginTop: 22, paddingHorizontal: 20 },
    gridHeaderRow: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14,
    },
    gridTitle: { fontSize: 15, color: t.text.primary, fontFamily: Typography.fontFamily.semiBold },
    gridSubtitle: { fontSize: 11, color: t.text.faint, fontFamily: Typography.fontFamily.medium, marginTop: 2 },
    liveStockBadge: {
      flexDirection: 'row', alignItems: 'center', gap: 4,
      backgroundColor: t.status.okSoft, borderWidth: 1, borderColor: t.status.okSoft,
      paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100,
    },
    liveStockDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: t.status.ok },
    liveStockText: { fontSize: 8.5, color: t.status.ok, fontFamily: Typography.fontFamily.bold, letterSpacing: 0.5 },
    gridWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
    gridColumnWrapper: { paddingHorizontal: 20, justifyContent: 'space-between' },

    emptyGrid: {
      alignItems: 'center', justifyContent: 'center', paddingVertical: 48, paddingHorizontal: 24,
      backgroundColor: t.bg, borderRadius: 16, borderWidth: 1, borderColor: t.border, marginTop: 8,
    },
    emptyIconCircle: {
      width: 60, height: 60, borderRadius: 30, backgroundColor: t.border,
      alignItems: 'center', justifyContent: 'center', marginBottom: 12,
    },
    emptyGridTitle: { fontSize: 15, color: t.text.primary, fontFamily: Typography.fontFamily.semiBold, marginBottom: 4 },
    emptyGridText: { fontSize: 12, color: t.text.faint, textAlign: 'center', fontFamily: Typography.fontFamily.medium, maxWidth: 260 },
    emptyClearBtn: {
      marginTop: 14, backgroundColor: t.cta.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100,
    },
    emptyClearBtnText: { fontSize: 11.5, color: t.cta.onPrimary, fontFamily: Typography.fontFamily.semiBold },

    /* ── Single-Brand Boutique Styles ── */
    sectionHead: {
      flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between',
      paddingHorizontal: 22, marginTop: 12, marginBottom: 18,
    },
    sectionEyebrow: { fontSize: 9.5, letterSpacing: 1.4, color: t.text.faint, fontFamily: Typography.fontFamily.bold },
    sectionCount: { fontSize: 10.5, color: t.text.faint, fontFamily: Typography.fontFamily.medium },

    categoryBlock: { marginBottom: 28 },
    categoryHeader: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      paddingHorizontal: 22, marginBottom: 12,
    },
    categoryTitleWrap: { flexDirection: 'row', alignItems: 'baseline', gap: 7 },
    categoryName: { fontSize: 15, color: t.text.primary, letterSpacing: -0.3, fontFamily: Typography.fontFamily.semiBold },
    categoryMeta: { fontSize: 10.5, color: t.text.faint, fontFamily: Typography.fontFamily.medium },
    viewAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    viewAllText: { fontSize: 11, color: t.text.faint, fontFamily: Typography.fontFamily.semiBold },
    productListContent: { paddingLeft: 22, paddingRight: 10 },

    emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 72, gap: 8 },
    emptyIcon: {
      width: 44, height: 44, borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth, borderColor: t.border,
      alignItems: 'center', justifyContent: 'center', marginBottom: 4,
    },
    emptyTitle: { fontSize: 13, color: t.text.primary, fontFamily: Typography.fontFamily.semiBold },
    emptyText: { fontSize: 11.5, color: t.text.faint, fontFamily: Typography.fontFamily.medium, textAlign: 'center' },

    /* ── Floating Filter Button ── */
    floatingFilterBtn: {
      position: 'absolute',
      right: 20,
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: t.cta.primary,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 20,
      shadowColor: t.shadow,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.22,
      shadowRadius: 10,
      elevation: 8,
    },
    floatingFilterBadge: {
      position: 'absolute',
      top: -3,
      right: -3,
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 5,
      borderWidth: 2,
      borderColor: t.surface,
    },
    floatingFilterBadgeText: {
      color: t.cta.onPrimary,
      fontSize: 10,
      fontFamily: Typography.fontFamily.bold,
    },

    /* ── Modals Styles ── */
    modalOverlay: {
      flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end',
    },
    modalContent: {
      backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
      paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24,
    },
    modalHandle: {
      width: 40, height: 4, borderRadius: 2, backgroundColor: t.borderStrong, alignSelf: 'center', marginBottom: 16,
    },
    modalHeader: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18,
    },
    modalTitle: { fontSize: 17, color: t.text.primary, fontFamily: Typography.fontFamily.bold },
    modalSubtitle: { fontSize: 11.5, color: t.text.secondary, fontFamily: Typography.fontFamily.medium, marginTop: 2 },
    modalCloseBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: t.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalFilterScroll: { maxHeight: 420 },
    sortOption: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border,
    },
    sortOptionText: { fontSize: 13.5, color: t.text.secondary, fontFamily: Typography.fontFamily.medium },
    filterSectionHeading: {
      fontSize: 11.5, letterSpacing: 0.8, color: t.text.secondary, fontFamily: Typography.fontFamily.bold, marginBottom: 10,
    },
    filterTagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    filterChip: {
      paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100, backgroundColor: t.bg,
      borderWidth: 1, borderColor: t.border,
    },
    filterChipActive: { backgroundColor: t.cta.primary, borderColor: t.cta.primary },
    filterChipText: { fontSize: 11.5, color: t.text.secondary, fontFamily: Typography.fontFamily.medium },
    filterChipTextActive: { color: t.cta.onPrimary, fontFamily: Typography.fontFamily.bold },

    modalFooter: {
      flexDirection: 'row', gap: 12, paddingTop: 16, borderTopWidth: 1, borderTopColor: t.border, marginTop: 8,
    },
    modalResetBtn: {
      flex: 1, paddingVertical: 13, borderRadius: 12, backgroundColor: t.surfaceAlt, alignItems: 'center',
    },
    modalResetBtnText: { fontSize: 13, color: t.text.secondary, fontFamily: Typography.fontFamily.semiBold },
    modalApplyBtn: {
      flex: 2, paddingVertical: 13, borderRadius: 12, backgroundColor: t.cta.primary, alignItems: 'center',
    },
    modalApplyBtnText: { fontSize: 13, color: t.cta.onPrimary, fontFamily: Typography.fontFamily.bold },
  });
