import { verifyPayment, getPaymentStatus, waitForPayment } from '@/api/orders';
import { openRazorpayCheckout, type RazorpayOptions } from '@/utils/razorpayCheckout';

/**
 * Pay the upfront (delivery-fee) amount of a Try & Buy order and return once the server confirms it.
 * The server is the source of truth (webhook + Razorpay reconcile), so a cancelled/closed payment screen or a
 * dropped verify call is checked against it before we tell the customer anything failed.
 * Throws { code: 'PAYMENT_CANCELLED' } when the customer backed out and nothing was charged.
 */
export async function payUpfront(options: RazorpayOptions, orderId: string): Promise<{ success: true }> {
  let paid;
  try {
    paid = await openRazorpayCheckout(options);
  } catch (e) {
    // Some UPI apps report "cancelled" even though the money moved. One server check settles it.
    try {
      if ((await getPaymentStatus(orderId)).paid) return { success: true };
    } catch { /* offline: fall through to the original error */ }
    throw e;
  }

  try {
    const res = await verifyPayment({
      razorpay_order_id: paid.razorpay_order_id,
      razorpay_payment_id: paid.razorpay_payment_id,
      razorpay_signature: paid.razorpay_signature,
      orderId,
    });
    if (res?.success) return { success: true };
  } catch (e: any) {
    // No response = the call itself was lost (bad network, app killed and resumed). The webhook will still land.
    if (!e?.response && (await waitForPayment(orderId))) return { success: true };
    throw e;
  }
  throw new Error('Payment could not be verified. If money was debited it will be refunded automatically.');
}
