/**
 * Native Razorpay Checkout (react-native-razorpay) — replaces the old WebView checkout.
 * The native SDK lists the UPI apps installed on the device, hands over to the chosen app and returns here.
 */
import RazorpayCheckout from 'react-native-razorpay';

export interface RazorpayOptions {
  key: string;
  amount: number | string;
  currency?: string;
  name?: string;
  description?: string;
  order_id: string;
  prefill?: { email?: string; contact?: string; name?: string };
  theme?: { color?: string };
  [key: string]: any;
}

export interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

/** The SDK rejects with { code, description, ... }; screens already test for { code: 'PAYMENT_CANCELLED' }. */
export function normalizePaymentError(e: any) {
  const desc: string = e?.description || e?.error?.description || e?.message || '';
  const reason: string = e?.error?.reason || '';
  // Android PAYMENT_CANCELED = 2; iOS and some UPI apps only say so in the text.
  if (e?.code === 2 || reason === 'payment_cancelled' || /cancel/i.test(desc)) {
    return { code: 'PAYMENT_CANCELLED', message: 'Payment cancelled.' };
  }
  const err: any = new Error(desc || 'Payment failed. Please try again.');
  err.code = e?.code;
  err.razorpay = e;
  return err;
}

export async function openRazorpayCheckout(options: RazorpayOptions): Promise<RazorpaySuccess> {
  try {
    return (await RazorpayCheckout.open(options as any)) as RazorpaySuccess;
  } catch (e) {
    throw normalizePaymentError(e);
  }
}
