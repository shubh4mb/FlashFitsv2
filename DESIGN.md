# FlashFitsv2: design

_Last Updated: 2026-11-21 (first design document; describes the `production` branch as it is)_

Read [PRODUCT.md](PRODUCT.md) first, and
[../FF_api_web/docs/ecosystem/README.md](../FF_api_web/docs/ecosystem/README.md) for cross-repo facts (IST,
money, the order lifecycle, vocabulary).

**This describes the code as it is, including where it departs from its intended shape.** §6 is the honest
list.

## 1. Architecture

```
 ┌───────────────── FlashFitsv2 (Expo SDK 54, New Architecture) ─────────────────┐
 │  app/_layout.tsx — provider stack, fonts, splash, push registration          │
 │    Auth → Address → Gender → Cart → CourierCart → Wishlist → Offers          │
 │           → Campaign → Alert                                                 │
 │                                                                              │
 │  app/**  expo-router file routes = screens                                   │
 │    │                                                                         │
 │    ├─ api/<domain>.ts  ──► axios (api/axiosConfig.ts) ──► REST /api/*        │
 │    └─ sockets/         ──► socket.io-client            ──► order:{id} room   │
 │                                                                              │
 │  expo-updates (OTA) · expo-notifications (push) · expo-secure-store (JWT)    │
 │  react-native-maps · expo-location · NativeWind (Tailwind)                   │
 └──────────────────────────────────────────────────────────────────────────────┘
```

**Stack:** Expo SDK 54, expo-router 6, React 19, React Native 0.81, TypeScript, NativeWind 4,
`@shopify/flash-list`, `react-native-maps`, `react-native-reanimated` 4, socket.io-client, axios.
Fonts: Manrope, Playfair Display, Work Sans. `newArchEnabled: true`.

**No Razorpay native SDK.** Prepaid payment goes through a web flow (`react-native-webview` /
`expo-web-browser`), not `react-native-razorpay`. Older architecture notes claiming otherwise are wrong.

## 2. Navigation

`expo-router`, typed routes on.

| Group | Screens |
|---|---|
| `app/(auth)/` | `onboarding`, `otpVerification`, `index` |
| `app/(app)/(tabs)/` | `index` (home), `categories`, `explore`, `stores`, `flashmart`, `wishlist` |
| `app/(app)/` | `product/[id]`, `merchant/[id]`, `merchant/reviews`, `campaign/[slug]`, `cart`, `checkout`, `order-tracking`, `courier-tracking`, `return-items`, `rate-order`, `orders`, `offers`, `profile`, `addresses`, `add-address`, `select-location`, `search`, `search-results`, `recently-viewed`, `refer-earn`, `help-center`, `about`, `partner-with-us`, `wishlist` |

`app/index.tsx` decides where to send a launch (auth vs app). Note `wishlist` exists both as a tab and a
stack screen.

## 3. State

Nine React contexts, composed in `app/_layout.tsx`:

| Context | Holds |
|---|---|
| `AuthContext` | the customer, JWT in `expo-secure-store` |
| `AddressContext` | addresses, the selected one, the delivery location |
| `CartContext` / `CourierCartContext` | **two separate carts** — Try & Buy and courier check out differently |
| `WishlistContext` | saved products |
| `GenderContext` | the men/women/kids browse toggle, which filters most of the catalogue |
| `OffersContext` | applied offers for the current cart |
| `CampaignContext` | the active campaign and its theme, derived from Collections |
| `AlertContext` | app-wide alerts/toasts |

No Redux, no Zustand, no react-query. Server data is fetched per screen with `useEffect` + the `api/`
clients, so there is **no shared cache** — two screens showing the same product each fetch it. Acceptable
today; the thing to reach for first if lists get slow.

## 4. Server access

`api/axiosConfig.ts` holds the axios instance (base URL, the JWT interceptor). One file per domain:
`address`, `auth`, `cart`, `categories`, `collections`, `courier`, `home`, `merchants`, `offers`, `orders`,
`products`, `promotions`, `recentlyViewed`, `reviews`, `support`, `wishlist`.

**Rule: a screen never calls axios directly.** It calls an `api/` function.

**The server owns every amount.** `calculateFinalBilling` on the backend is the only authority on a total.
The app displays what came back. A client-side recomputation that disagrees becomes a support ticket.

## 5. Real-time

`sockets/` holds the socket.io client and listeners; `order-tracking.tsx` and `courier-tracking.tsx` join
`order:{orderId}` for status changes and rider position.

**Identity currently travels in the handshake query.** When the backend adds socket authentication
([../FF_api_web/docs/security-findings.md](../FF_api_web/docs/security-findings.md) S1) this client must
pass the JWT in `auth` instead — a coordinated change across all five clients.

## 6. Known debt

1. **Three overlapping campaign mechanisms, none owning layout.** `CampaignContext` (themes from
   `Collection`), `appConfig.promoAnnouncements` (the marquee, via `api/promotions.ts`), and `Banner` slots.
   The home screen's **structure** is hardcoded in `app/(app)/(tabs)/index.tsx`, so reordering sections for
   a sale needs a release. Do not add a fourth mechanism —
   [reports/server-driven-campaigns.md](../FF_api_web/docs/reports/server-driven-campaigns.md).

2. **Offer selection is not wired.** `api/offers.ts`'s `getBestOffersForCart` has no `selectedOffers`
   parameter, and its `AppliedOffers` type omits the `availableOffers` list the backend already returns. So
   the customer cannot see alternatives or choose a different offer, although the engine supports it.
   [reports/coupons-and-offers.md §6](../FF_api_web/docs/reports/coupons-and-offers.md).

3. **No automated tests, no runner configured.**
   [ecosystem/TESTING.md](../FF_api_web/docs/ecosystem/TESTING.md).

4. **No shared server-data cache** (§3) — repeated fetches of the same entity across screens.

5. **Root-level documents to relocate**: `FLASHFITS_SYSTEM_ARCHITECTURE.md` (a drifted duplicate of the copy
   in `FF_api_web`, naming apps that no longer exist — `flashfits-refactor`, `flashfits-style-delivered`),
   `flashfits_app_overview.md`, `APPLE_SUBMISSION_AND_FLOW_SPEC.md`, and two `*_TERMS_AND_POLICIES.md`.
   Policies → `docs/legal/`, the Apple spec → `docs/releasing.md`, the rest folded into `PRODUCT.md` and
   deleted. [ecosystem/DOCUMENTATION-STANDARD.md §7](../FF_api_web/docs/ecosystem/DOCUMENTATION-STANDARD.md).

6. **`.idea/` is committed** — JetBrains project files.

## 7. OTA updates

`expo-updates` with `checkAutomatically: ON_LOAD`, `fallbackToCacheTimeout: 0`, and
`runtimeVersion.policy: "appVersion"`. Channels `development` / `preview` / `production` in `eas.json`.

**The `appVersion` policy is the thing to understand:** bumping `version` in `app.json` means OTA updates no
longer reach existing installs until they update from the store. So a JS-only change without a version bump
reaches everyone, and anything else does not.

**Prefer server-driven data over OTA** for content: data reaches every install instantly, including ones
that never update. `appConfig.customerAppVersion` drives the in-app force-update gate — keep it consistent
with what is actually published.

## 8. Open points

- Whether to adopt a server-data cache (react-query or similar), and when.
- Whether the home screen moves to a server-driven section registry (§6.1).
- Whether `wishlist` should be a tab or a stack screen, not both.
- Whether campaign theming should extend beyond the campaign screen to the header and tab bar.
