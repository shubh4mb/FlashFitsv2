import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveProductDeliveryBadge } from './productDeliveryBadge.ts';

describe('resolveProductDeliveryBadge', () => {
  it('shows 20-40 MINS when merchant is in range and offline outside store page', () => {
    const res = resolveProductDeliveryBadge({
      product: {
        isNearby: true,
        isInstantBuyable: false,
        isOnline: false,
        stock: 5,
      },
      fromStore: false,
      isNearby: true,
      isOnline: false,
    });

    assert.equal(res.isFast, true);
    assert.equal(res.label, '20-40 MINS');
    assert.equal(res.tone, 'ok');
  });

  it('shows 20-40 MINS when product.isOnline is false or merchantId.isOnline is false while in range', () => {
    const byProductFlag = resolveProductDeliveryBadge({
      product: {
        isNearby: true,
        isOnline: false,
      },
    });
    assert.equal(byProductFlag.label, '20-40 MINS');
    assert.equal(byProductFlag.tone, 'ok');

    const byNestedMerchantFlag = resolveProductDeliveryBadge({
      product: {
        isNearby: true,
        merchantId: { isOnline: false, isActive: true },
      },
    });
    assert.equal(byNestedMerchantFlag.label, '20-40 MINS');
    assert.equal(byNestedMerchantFlag.tone, 'ok');
  });

  it('shows 1-7 DAYS when merchant is out of range regardless of online status', () => {
    const offlineFar = resolveProductDeliveryBadge({
      product: { isNearby: false, isOnline: false },
      isNearby: false,
      isOnline: false,
    });
    assert.equal(offlineFar.isFast, false);
    assert.equal(offlineFar.label, '1-7 DAYS');
    assert.equal(offlineFar.tone, 'gold');

    const onlineFar = resolveProductDeliveryBadge({
      product: { isNearby: false, isOnline: true },
      isNearby: false,
      isOnline: true,
    });
    assert.equal(onlineFar.isFast, false);
    assert.equal(onlineFar.label, '1-7 DAYS');
  });

  it('keeps STORE CLOSED inside store detail view when store is offline', () => {
    const res = resolveProductDeliveryBadge({
      product: { isNearby: true, isOnline: false },
      fromStore: true,
      isNearby: true,
      isOnline: false,
    });

    assert.equal(res.label, 'STORE CLOSED');
    assert.equal(res.tone, 'faint');
  });

  it('prioritizes STORE INACTIVE and OUT OF STOCK over delivery ETAs', () => {
    const inactive = resolveProductDeliveryBadge({
      product: { isNearby: true, isOnline: false, isStoreInactive: true },
      isNearby: true,
    });
    assert.equal(inactive.label, 'STORE INACTIVE');
    assert.equal(inactive.tone, 'error');

    const outOfStock = resolveProductDeliveryBadge({
      product: { isNearby: true, isOnline: false, stock: 0 },
      isNearby: true,
    });
    assert.equal(outOfStock.label, 'OUT OF STOCK');
    assert.equal(outOfStock.tone, 'faint');
  });

  it('treats warehouse listings as fast and online unless explicitly out of range', () => {
    const wh = resolveProductDeliveryBadge({
      product: { isWarehouseListing: true, isOnline: false },
    });
    assert.equal(wh.isWarehouse, true);
    assert.equal(wh.isStoreOnline, true);
    assert.equal(wh.label, '20-40 MINS');
  });
});
