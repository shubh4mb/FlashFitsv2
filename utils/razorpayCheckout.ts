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

function parseRazorpayPayload(e: any) {
  const rawDesc = typeof e?.description === 'string' ? e.description.trim() : '';
  let parsed: any = null;
  if (rawDesc.startsWith('{')) {
    try {
      parsed = JSON.parse(rawDesc);
    } catch { /* ignore malformed JSON */ }
  }
  const errObj = parsed?.error || e?.error || {};
  const code = errObj.code ?? e?.code;
  const reason: string = errObj.reason || '';
  const desc: string = errObj.description || (!rawDesc.startsWith('{') ? rawDesc : '') || e?.message || '';
  return { code, reason, desc };
}

function toFriendlyPaymentMessage(code: any, desc: string): string {
  const trimmed = desc.trim();
  if (!trimmed || /^[A-Z0-9_]+$/.test(trimmed)) {
    if (code === 'NETWORK_ERROR' || trimmed === 'NETWORK_ERROR') {
      return 'Network issue while processing payment. Please check your connection and try again.';
    }
    return 'Payment could not be completed. Please try another payment method or try again.';
  }
  return trimmed;
}

/** The SDK rejects with { code, description, ... }; screens already test for { code: 'PAYMENT_CANCELLED' }. */
export function normalizePaymentError(e: any) {
  const { code, reason, desc } = parseRazorpayPayload(e);
  // Android PAYMENT_CANCELED = 2; iOS and some UPI apps only say so in the text.
  if (e?.code === 2 || code === 2 || reason === 'payment_cancelled' || /cancel/i.test(desc)) {
    return { code: 'PAYMENT_CANCELLED', message: 'Payment cancelled.' };
  }
  const friendly = toFriendlyPaymentMessage(code, desc);
  const err: any = new Error(friendly);
  err.code = code;
  err.description = friendly;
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
