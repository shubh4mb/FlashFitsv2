import {
  verifyPayment,
  verifyCourierOrderPayment,
  finalPaymentVerify,
  getPaymentStatus,
  waitForPayment,
  type PaymentKind,
} from '@/api/orders';
import { openRazorpayCheckout, type RazorpayOptions, type RazorpaySuccess } from '@/utils/razorpayCheckout';

/**
 * Run native Razorpay Checkout and confirm against the server as source of truth.
 * On SDK cancel/close, checks the server once in case a UPI app charged before dismissing.
 * On a lost verify call (network blip / app killed), polls payment-status until confirmed.
 * Throws { code: 'PAYMENT_CANCELLED' } when the customer backed out and nothing was charged.
 */
async function runNativePayment<T extends { success?: boolean }>(
  options: RazorpayOptions,
  orderId: string | undefined,
  kind: PaymentKind,
  verifyFn: (paid: RazorpaySuccess) => Promise<T>
): Promise<T & { success: true }> {
  let paid: RazorpaySuccess;
  try {
    paid = await openRazorpayCheckout(options);
  } catch (e) {
    // Some UPI apps report "cancelled" even though the money moved. One server check settles it.
    if (orderId) {
      try {
        if ((await getPaymentStatus(orderId, kind)).paid) {
          return { success: true } as T & { success: true };
        }
      } catch { /* offline: fall through to the original error */ }
    }
    throw e;
  }

  try {
    const res = await verifyFn(paid);
    if (res?.success) return res as T & { success: true };
  } catch (e: any) {
    // No response = the call itself was lost (bad network, app killed and resumed). The webhook will still land.
    if (!e?.response && orderId && (await waitForPayment(orderId, 20000, kind))) {
      return { success: true } as T & { success: true };
    }
    throw e;
  }
  throw new Error('Payment could not be verified. If money was debited it will be refunded automatically.');
}

/** Pay the upfront (delivery-fee) amount of a Try & Buy order and return once the server confirms it. */
export async function payUpfront(options: RazorpayOptions, orderId: string): Promise<{ success: true }> {
  return runNativePayment(options, orderId, 'upfront', (paid) =>
    verifyPayment({
      razorpay_order_id: paid.razorpay_order_id,
      razorpay_payment_id: paid.razorpay_payment_id,
      razorpay_signature: paid.razorpay_signature,
      orderId,
    })
  );
}

/** Pay a courier checkout order (single or multi-merchant) and return once the server confirms it. */
export async function payCourier(
  options: RazorpayOptions,
  orderId?: string
): Promise<{ success: true; orderId?: string }> {
  return runNativePayment(options, orderId, 'courier', (paid) =>
    verifyCourierOrderPayment({
      razorpay_order_id: paid.razorpay_order_id,
      razorpay_payment_id: paid.razorpay_payment_id,
      razorpay_signature: paid.razorpay_signature,
      orderId,
    })
  );
}

/** Pay the post-trial final amount of a Try & Buy order and return once the server confirms it. */
export async function payFinal(
  options: RazorpayOptions,
  orderId: string
): Promise<{ success: true; orderId?: string; hasReturnItems?: boolean }> {
  return runNativePayment(options, orderId, 'final', (paid) => finalPaymentVerify(paid, orderId));
}
