
import api from './axiosConfig';
import { notifyLocalOrderUpdate } from '@/sockets/order.socket';

// ── T&B Orders ──

export const getAllOrders = async () => {
    try {
        const res = await api.get("/user/order/getAllOrders");
        const list = res.data?.data?.orders || res.data?.orders || res.data?.data;
        return Array.isArray(list) ? list : [];
    } catch (error) {
        console.log(error, "error");
        throw error;
    }
};

export const getOrderById = async (orderId: string) => {
    const response = await api.get(`/user/order/${orderId}`);
    return response.data?.data || response.data?.order || response.data;
};

/**
 * Create Razorpay order for T&B checkout
 * Returns razorpayOrderId, key_id, amount, orderId etc.
 */
export const createRazorpayOrder = async (addressId: string, deliveryTip: number = 0, couponCode?: string, merchantId?: string, paymentMethod: string = 'online') => {
    try {
        const res = await api.post('/user/order/create', { addressId, deliveryTip, couponCode, merchantId, paymentMethod });
        return res.data;
    } catch (error: any) {
        console.error('Create Razorpay order error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Confirm cloth selection via COD (Cash to Rider)
 */
export const confirmCodSelection = async (payload: { orderId: string; items: any[]; finalPaymentMethod: string; couponCode?: string; removeCoupon?: boolean }) => {
    try {
        const res = await api.post(`/user/order/verifyFinalPaymentCod`, payload);
        return res.data;
    } catch (error: any) {
        console.error('Confirm COD selection error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Verify T&B payment after Razorpay checkout
 */
export const verifyPayment = async (params: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    orderId: string;
}) => {
    try {
        const res = await api.post('/user/order/verifyPayment', params);
        return res.data;
    } catch (error: any) {
        console.error('Verify payment error:', error.response?.data || error.message);
        throw error;
    }
};

export type PaymentState = 'paid' | 'pending' | 'failed' | 'cancelled';
export type PaymentKind = 'upfront' | 'final' | 'courier';

/** Server-side view of a payment: what the webhook/verify has recorded (the server reconciles with Razorpay if still unpaid). */
export const getPaymentStatus = async (
    orderId: string,
    kind: PaymentKind = 'upfront'
): Promise<{ paid: boolean; state: PaymentState; failure?: { description?: string } | null }> => {
    const url =
        kind === 'courier'
            ? `/courier/orders/${orderId}/payment-status`
            : `/user/order/${orderId}/payment-status`;
    const res = await api.get(url, kind === 'courier' ? undefined : { params: { kind } });
    return res.data;
};

/**
 * After the payment screen closes (success, cancel, or the app was backgrounded in a UPI app) the app may not
 * have a clean answer. Ask the server, with a short bounded retry, instead of assuming failure.
 * Returns true only if the server confirms the order is paid.
 */
export const waitForPayment = async (orderId: string, timeoutMs = 20000, kind: PaymentKind = 'upfront'): Promise<boolean> => {
    const deadline = Date.now() + timeoutMs;
    let delay = 1000;
    while (true) {
        try {
            const s = await getPaymentStatus(orderId, kind);
            if (s.paid) return true;
            if (s.state === 'cancelled') return false;
        } catch { /* network blip: keep trying until the deadline */ }
        if (Date.now() + delay > deadline) return false;
        await new Promise((r) => setTimeout(r, delay));
        delay = Math.min(delay * 1.5, 4000);
    }
};

/**
 * Cancel a T&B order
 */
export const cancelOrder = async (orderId: string, reason?: string) => {
    try {
        const res = await api.post(`/user/order/cancel/${orderId}`, { reason });
        notifyLocalOrderUpdate({
            _id: orderId,
            orderId,
            orderStatus: 'cancelled',
            customerDeliveryStatus: 'cancelled',
            deliveryRiderStatus: 'cancelled',
            isCancelled: true,
            cancelledBy: 'user',
            reason: reason || 'Cancelled by user',
        });
        return res.data;
    } catch (error: any) {
        console.error('Cancel order error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Report an unresponsive rider
 */
export const reportUnresponsiveRider = async (orderId: string) => {
    try {
        const res = await api.post(`/user/order/report-rider/${orderId}`);
        return res.data;
    } catch (error: any) {
        console.error('Report rider error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Confirm cloth selection (Keep/Return) — initiateReturn
 */
export const confirmClothSelection = async (payload: { orderId: string; items: any[]; couponCode?: string; removeCoupon?: boolean }) => {
    try {
        const res = await api.post(`/user/order/initiateReturn/${payload.orderId}`, payload);
        return res.data;
    } catch (error: any) {
        console.error('Confirm selection error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Apply or remove a coupon directly on an active Try & Buy order so finalBilling syncs for customer & rider
 */
export const updateOrderCoupon = async (payload: { orderId: string; couponCode?: string; removeCoupon?: boolean; items?: any[] }) => {
    try {
        const res = await api.post(`/user/order/${payload.orderId}/apply-coupon`, {
            couponCode: payload.couponCode,
            removeCoupon: payload.removeCoupon,
            items: payload.items,
        });
        return res.data;
    } catch (error: any) {
        console.error('Update order coupon error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Create a final Razorpay order for kept items (T&B flow)
 * Sends items with tryStatus to backend, gets Razorpay order details back
 */
export const finalpaymentInitiate = async (payload: { orderId: string; items: any[]; couponCode?: string; removeCoupon?: boolean }) => {
    try {
        const { orderId, items, couponCode, removeCoupon } = payload;
        const res = await api.post(
            `/user/order/createFinalPaymentOrder/${orderId}`,
            { items, couponCode, removeCoupon }
        );
        return res.data?.data || res.data;
    } catch (error: any) {
        console.error('Final payment initiate error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Verify Razorpay final payment for T&B order
 */
export const finalPaymentVerify = async (paymentData: any, internalOrderId: string) => {
    try {
        const response = await api.post('/user/order/verifyFinalPayment', {
            razorpay_order_id: paymentData.razorpay_order_id,
            razorpay_payment_id: paymentData.razorpay_payment_id,
            razorpay_signature: paymentData.razorpay_signature,
            orderId: internalOrderId,
        });
        return response.data?.data || response.data;
    } catch (error: any) {
        console.error('Final payment verify error:', error.response?.data || error.message);
        throw error;
    }
};

// ── Courier Orders ──

/**
 * Initiate a courier order (creates real Razorpay order)
 * Returns razorpayOrderId, key_id, amount, orderId, isFreeOrder etc.
 */
export const initiateCourierOrder = async (merchantId: string, addressId: string, deliveryTip: number = 0, couponCode?: string, deliveryCharge?: number) => {
    try {
        const res = await api.post('/courier/orders/initiate', { merchantId, addressId, deliveryTip, couponCode, deliveryCharge });
        return res.data;
    } catch (error: any) {
        console.error('Initiate courier order error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Initiate global courier checkout (single Razorpay order for the whole cart)
 */
export const initiateCourierCheckout = async (addressId: string, deliveryTip: number = 0) => {
    try {
        const res = await api.post('/courier/orders/checkout', { addressId, deliveryTip });
        return res.data;
    } catch (error: any) {
        console.error('Initiate courier checkout error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Verify courier order payment — requires Razorpay signature
 */
export const verifyCourierOrderPayment = async (params: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    orderId?: string;
}) => {
    try {
        const res = await api.post('/courier/orders/verify', params);
        return res.data;
    } catch (error: any) {
        console.error('Verify courier payment error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Get all courier orders for the user
 */
export const getCourierOrders = async () => {
    try {
        const res = await api.get('/courier/orders');
        const list = res.data?.orders || res.data?.data?.orders || res.data?.data;
        return Array.isArray(list) ? list : [];
    } catch (error) {
        console.error('Get courier orders error:', error);
        throw error;
    }
};

/**
 * Get single courier order by ID
 */
export const getCourierOrderById = async (orderId: string) => {
    try {
        const res = await api.get(`/courier/orders/${orderId}`);
        return res.data;
    } catch (error) {
        console.error('Get courier order error:', error);
        throw error;
    }
};

/**
 * Cancel a courier order
 */
export const cancelCourierOrder = async (orderId: string) => {
    try {
        const res = await api.post(`/courier/orders/cancel/${orderId}`);
        notifyLocalOrderUpdate({
            _id: orderId,
            orderId,
            orderStatus: 'cancelled',
            customerDeliveryStatus: 'cancelled',
            isCancelled: true,
            cancelledBy: 'user',
        });
        return res.data;
    } catch (error: any) {
        console.error('Cancel courier order error:', error.response?.data || error.message);
        throw error;
    }
};

export const requestCourierOrderReturn = async (
    orderId: string,
    items: any[],
    reason: string,
    faultType: string,
    imageUris?: string[]
) => {
    try {
        if (imageUris && imageUris.length > 0) {
            const formData = new FormData();
            formData.append('items', JSON.stringify(items));
            formData.append('reason', reason);
            formData.append('faultType', faultType);
            
            imageUris.forEach((uri, index) => {
                const filename = uri.split('/').pop() || `image_${index}.jpg`;
                const match = /\.(\w+)$/.exec(filename);
                const type = match ? `image/${match[1]}` : `image/jpeg`;
                formData.append('images', {
                    uri,
                    name: filename,
                    type,
                } as any);
            });

            const res = await api.post(`/courier/orders/${orderId}/return`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });
            return res.data;
        } else {
            const res = await api.post(`/courier/orders/${orderId}/return`, { items, reason, faultType });
            return res.data;
        }
    } catch (error: any) {
        console.error('Request courier order return error:', error.response?.data || error.message);
        throw error;
    }
};

/**
 * Get return charge preview for a courier order
 */
export const getCourierOrderReturnCharge = async (orderId: string) => {
    try {
        const res = await api.get(`/courier/orders/${orderId}/return-charge`);
        return res.data;
    } catch (error: any) {
        console.error('Get courier order return charge error:', error.response?.data || error.message);
        throw error;
    }
};

export const getOrderChat = async (orderId: string) => {
    const res = await api.get(`/user/orders/${encodeURIComponent(orderId)}/chat`);
    return res.data;
};

export const sendOrderChatMessage = async (orderId: string, text: string, isQuickReply = false) => {
    const res = await api.post(`/user/orders/${encodeURIComponent(orderId)}/chat`, { text, isQuickReply });
    return res.data;
};

export const updateOrderRiderInstructions = async (orderId: string, instructions: string) => {
    const res = await api.put(`/user/orders/${encodeURIComponent(orderId)}/rider-instructions`, { instructions });
    return res.data;
};
