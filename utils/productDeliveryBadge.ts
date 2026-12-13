export interface ProductDeliveryBadgeInput {
  product: {
    isWarehouseListing?: boolean;
    source?: string;
    isOnline?: boolean;
    isStoreInactive?: boolean;
    isAvailable?: boolean;
    inStock?: boolean;
    stock?: number;
    totalStock?: number;
    isInstantBuyable?: boolean;
    isNearby?: boolean;
    merchantId?: {
      isOnline?: boolean;
      isActive?: boolean;
    } | unknown;
  };
  variant?: {
    stock?: number;
  } | null;
  fromStore?: boolean;
  isNearby?: boolean;
  isOnline?: boolean;
}

export interface ProductDeliveryBadgeState {
  isWarehouse: boolean;
  isStoreOnline: boolean;
  isStoreInactive: boolean;
  isOutOfStock: boolean;
  isFast: boolean;
  label: 'STORE INACTIVE' | 'OUT OF STOCK' | 'STORE CLOSED' | '20-40 MINS' | '1-7 DAYS';
  tone: 'error' | 'faint' | 'ok' | 'gold';
}

/**
 * Resolves the status and delivery ETA badge for a product card.
 * In-range Try & Buy merchants always show 20-40 MINS outside store pages,
 * even when the merchant is currently offline.
 */
export function resolveProductDeliveryBadge({
  product,
  variant,
  fromStore = false,
  isNearby = false,
  isOnline,
}: ProductDeliveryBadgeInput): ProductDeliveryBadgeState {
  const isWarehouse = Boolean(product?.isWarehouseListing || product?.source === 'warehouse');
  const merchantObj =
    product?.merchantId && typeof product.merchantId === 'object'
      ? (product.merchantId as { isOnline?: boolean; isActive?: boolean })
      : null;

  // A store is ONLY closed if explicitly marked offline (caller prop > product.isOnline > product.merchantId.isOnline > default open)
  const isStoreOnline =
    isWarehouse ||
    (isOnline !== undefined
      ? isOnline
      : product?.isOnline !== undefined
      ? product.isOnline
      : merchantObj?.isOnline !== undefined
      ? merchantObj.isOnline
      : true);

  const isStoreInactive =
    product?.isStoreInactive === true ||
    product?.isAvailable === false ||
    merchantObj?.isActive === false;

  const isOutOfStock =
    isStoreInactive ||
    product?.inStock === false ||
    product?.stock === 0 ||
    (product?.totalStock !== undefined && product.totalStock <= 0) ||
    (variant?.stock !== undefined && variant.stock <= 0 && product?.totalStock === undefined);

  const isFast =
    !isOutOfStock &&
    (Boolean(product?.isInstantBuyable) ||
      Boolean(isNearby) ||
      Boolean(product?.isNearby) ||
      (isWarehouse && product?.isNearby === undefined && product?.isInstantBuyable === undefined));

  if (isStoreInactive) {
    return {
      isWarehouse,
      isStoreOnline,
      isStoreInactive,
      isOutOfStock,
      isFast,
      label: 'STORE INACTIVE',
      tone: 'error',
    };
  }

  if (isOutOfStock) {
    return {
      isWarehouse,
      isStoreOnline,
      isStoreInactive,
      isOutOfStock,
      isFast,
      label: 'OUT OF STOCK',
      tone: 'faint',
    };
  }

  if (!isStoreOnline && fromStore) {
    return {
      isWarehouse,
      isStoreOnline,
      isStoreInactive,
      isOutOfStock,
      isFast,
      label: 'STORE CLOSED',
      tone: 'faint',
    };
  }

  if (isFast) {
    return {
      isWarehouse,
      isStoreOnline,
      isStoreInactive,
      isOutOfStock,
      isFast,
      label: '20-40 MINS',
      tone: 'ok',
    };
  }

  return {
    isWarehouse,
    isStoreOnline,
    isStoreInactive,
    isOutOfStock,
    isFast,
    label: '1-7 DAYS',
    tone: 'gold',
  };
}
