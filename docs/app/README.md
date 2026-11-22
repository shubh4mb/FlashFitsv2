# app/

`expo-router` file routes. **A route file is a screen.** Typed routes are on.

| Group | Screens |
|---|---|
| `(auth)/` | `index`, `onboarding`, `otpVerification` |
| `(app)/(tabs)/` | `index` (home), `categories`, `explore`, `stores`, `flashmart`, `wishlist` |
| `(app)/` | `product/[id]`, `merchant/[id]`, `merchant/reviews`, `campaign/[slug]`, `cart`, `checkout`, `order-tracking`, `courier-tracking`, `return-items`, `rate-order`, `orders`, `offers`, `profile`, `addresses`, `add-address`, `select-location`, `search`, `search-results`, `recently-viewed`, `refer-earn`, `help-center`, `about`, `partner-with-us`, `wishlist` |
| root | `index.tsx` (launch routing decision), `_layout.tsx` (the provider stack) |

## Conventions

- A screen **composes components and calls `api/`**. It does not call axios, and it does not hold business
  rules.
- Cross-screen state goes in a `context/`; screen-local state stays local.
- `_layout.tsx` files define the navigator and, at root, the provider stack.
- Verify a route exists before navigating to it — typed routes will catch it, so run `tsc --noEmit`.

## The screens that carry the most risk

| Screen | Why |
|---|---|
| `(app)/checkout.tsx` | must show **₹0 payable now** for Try & Buy, with the estimated post-trial bill separate. Breaking this breaks the product's central promise. |
| `(app)/order-tracking.tsx` | the trial: the timer, the keep/return selection, and payment for kept items. The least forgiving surface in the app — used outdoors, at a front door, under time pressure. |
| `(app)/cart.tsx` | holds two carts (Try & Buy and courier) which check out differently and must read as separate. |
| `(app)/(tabs)/index.tsx` | **the home screen's layout is hardcoded here.** Campaign sections cannot be reordered without a release — see [reports/server-driven-campaigns.md](../../../FF_api_web/docs/reports/server-driven-campaigns.md). |
| `(app)/offers.tsx` | the offers list. Cannot currently select an alternative offer — see [reports/coupons-and-offers.md §6](../../../FF_api_web/docs/reports/coupons-and-offers.md). |

## Gotchas

- **`wishlist` exists twice** — as a tab and as a stack screen. Check which one a link targets.
- **Never display an amount the app computed.** Totals come from the server's `calculateFinalBilling`.
- **If `paymentStatus` is not `paid` / `delivery_fee_paid` / `refunded`, show ₹0 charged** and no refund
  banner.
- Money is `en-IN` formatted with `₹`.
