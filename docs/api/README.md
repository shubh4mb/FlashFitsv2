# api/

REST clients, one file per domain. **A screen calls these; it never calls axios directly.**

`axiosConfig.ts` holds the shared instance: base URL, JWT interceptor (token from `expo-secure-store`),
error normalisation.

| File | Covers |
|---|---|
| `auth.ts` | OTP, Google, Apple sign-in |
| `address.ts` | addresses, the selected delivery location |
| `products.ts`, `categories.ts`, `collections.ts` | catalogue |
| `merchants.ts` | store profiles, nearby discovery |
| `home.ts` | the home-screen payload |
| `cart.ts`, `courier.ts` | the two carts |
| `orders.ts` | placing, tracking, the trial, settlement |
| `offers.ts` | offers, coupons, flash sales, promotional banners |
| `promotions.ts` | `appConfig.promoAnnouncements` — the marquee |
| `reviews.ts`, `wishlist.ts`, `recentlyViewed.ts`, `support.ts` | engagement |

## Gotchas

- **`offers.ts` cannot send a chosen offer.** `getBestOffersForCart(cartContext, couponCode)` has no
  `selectedOffers` parameter, and the `AppliedOffers` interface omits `availableOffers` — which the backend
  **does** return. So the "choose a different offer" feature is built server-side and unreachable here.
  Adding it means a parameter plus a type field, but the server-side policy validation must land first
  ([reports/coupons-and-offers.md §6](../../../FF_api_web/docs/reports/coupons-and-offers.md) C1/C3).
- **`getMerchantOffers` silently returns `[]`** for ids that are not 24 characters or that contain
  `warehouse`/`flashmart`. That is a deliberate guard, not a bug — but it means a legitimate call with a bad
  id fails quietly.
- Several clients swallow errors and return `[]` or a default. Good for resilience, bad for diagnosis —
  do not add more of it without a log.
- **Send dates as ISO UTC instants, or bare `YYYY-MM-DD` IST calendar dates.** Never a device-local string,
  and never compute a period like "this week" here — ask the server for a preset.
