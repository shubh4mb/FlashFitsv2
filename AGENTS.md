# FlashFitsv2 — agent instructions

The FlashFits **customer app**. Expo SDK 54, expo-router, NativeWind, TypeScript.

**Read before changing anything:**

| | |
|---|---|
| `PRODUCT.md` | what the app is for, the customer journeys |
| `DESIGN.md` | how it is built, state management, where logic lives |
| `../FF_api_web/docs/ecosystem/README.md` | cross-repo facts: IST, money, the order lifecycle, vocabulary |
| `../FF_api_web/docs/ecosystem/PRINCIPLES.md` | the ten non-negotiables |
| `../FF_api_web/docs/ecosystem/TESTING.md` | the test stack and what new work must ship with |
| `VERIFY.md` | what to do when you think you are finished |

## Expo has changed

**Read the versioned docs for the installed SDK before writing code:**
https://docs.expo.dev/versions/v54.0.0/

SDK 54 with `newArchEnabled: true`. The React Compiler is **off** (`app.json` `experiments.reactCompiler: false`). Patterns from older SDKs, from blog posts, or
from memory are frequently wrong — `expo-av` is deprecated in favour of `expo-audio`/`expo-video`,
`expo-file-system` has a legacy import path, and the notification APIs changed. Check the docs for the
specific version.

## Principles

Full statements in `../FF_api_web/docs/ecosystem/PRINCIPLES.md`. The ones that bite in this repo:

1. **The server owns every amount.** Display what the API returned. Never recompute a total, discount or
   delivery charge on the device — `calculateFinalBilling` on the backend is the only authority, and a
   client-side recomputation that disagrees is a support ticket.
2. **Try & Buy shows ₹0 upfront.** Never display an upfront item or delivery charge for a local order.
   If `paymentStatus` is not `paid` / `delivery_fee_paid` / `refunded`, show **₹0 charged** and no refund
   banner.
3. **A discount must name its source.** Show which offer or coupon produced it. A silent discount reads as
   a bug to the customer.
4. **Dates come from the server as ISO UTC instants or `YYYY-MM-DD` IST calendar dates.** Never send a
   device-local date string, and never compute "this week" on the device — ask the server for a preset.
5. **Typed routes.** `expo-router` with `experiments.typedRoutes`. Verify a route exists in `app/` before
   navigating to it.
6. **Tests ship with the feature**, and **`/verify` before done.**

## Commands

```bash
npm install
npx expo start                    # dev server
npx expo start --android|--ios
npm run lint

eas build --profile production    # channels: development | preview | production (eas.json)
npm run ota:publish -- --notes "…"  # OTA JS-only update, self-hosted (scripts/publish-ota.mjs)

git config core.hooksPath .githooks   # once per clone
```

**No test runner is configured yet.** The chosen stack is `jest-expo` +
`@testing-library/react-native`, with Maestro for E2E — see
`../FF_api_web/docs/ecosystem/TESTING.md`.

## Layout

```
app/                       expo-router routes = screens
  (auth)/                  onboarding, OTP
  (app)/(tabs)/            index (home), categories, explore, stores, flashmart, wishlist
  (app)/                   product/[id], merchant/[id], campaign/[slug], cart, checkout,
                           order-tracking, courier-tracking, return-items, orders, profile,
                           refer-earn, help-center, search, select-location, …
api/                       REST clients, one file per domain; axiosConfig holds the instance
context/                   Auth, Cart, CourierCart, Address, Wishlist, Gender, Offers, Campaign, Alert
components/                shared UI
sockets/                   socket.io client + listeners
hooks/ utils/ constants/   support code
```

**Where to put things:** a screen is a route file and should mostly compose components. Server calls go in
`api/<domain>.ts`, never inline in a screen. Cross-screen state goes in a context; screen-local state stays
local.

## Over-the-air updates

`expo-updates` is configured against **our own server** (`app.json` `updates.url` →
`api.theflashfits.com/api/ota/customer/manifest`, channel `production`, `runtimeVersion.policy: "appVersion"`).
Publish with `npm run ota:publish`, **not** `eas update`. Updates are **not code-signed** yet.

**`runtimeVersion` is tied to `version`.** Bumping `version` in `app.json` means an OTA update no longer
reaches existing installs until they update from the store. So:

- JS-only change, no version bump → ships OTA to everyone. Good.
- Native change or version bump → needs a store release.
- **Prefer server-driven data over OTA** for anything content-shaped. Data reaches every install instantly,
  including ones that never update. See
  `../FF_api_web/docs/reports/server-driven-campaigns.md`.

`appConfig.customerAppVersion` drives the in-app force-update gate; keep it consistent with what is actually
published.

## Planned work: read before touching payments, colours or icons

- **Payments:** checkout now uses the native Razorpay SDK (`utils/razorpayCheckout.ts`, `utils/upfrontPayment.ts`). It is **untested on a device**. Courier checkout and the final payment still need to move to the same pattern and a shared backend finalizer, and `components/common/RazorpayWebView.tsx` is to be deleted after device testing. Plan: `../FF_api_web/docs/plans/native-razorpay-courier-and-final-payment.md`. Background: `../FF_api_web/docs/reports/razorpay-upi-checkout.md`.
- **Seasonal theme (Spruce):** colours are ~3,200 hex literals in 81 files and icons are 541 direct `Ionicons` uses. The plan to introduce semantic colour and icon tokens first is in `../FF_api_web/docs/plans/spruce-theme-in-the-app.md`. Do not add new hex literals or new `GenderThemes` uses meanwhile.
- **Do not run `npm audit fix` here** (it injects a second `react-native`): `../FF_api_web/docs/reports/dependency-audit-2026-12-09.md`.

## Known debt

1. **Three overlapping campaign mechanisms** — `CampaignContext` (themes from Collections),
   `appConfig.promoAnnouncements` (marquee), and `Banner` slots. None owns the home screen's *layout*, which
   is hardcoded in `app/(app)/(tabs)/index.tsx`. See
   `../FF_api_web/docs/reports/server-driven-campaigns.md` before adding a fourth.
2. **Offer selection is not wired.** `api/offers.ts` cannot send a chosen offer and its `AppliedOffers` type
   drops the `availableOffers` list the backend already returns, so the customer cannot pick a different
   offer. `../FF_api_web/docs/reports/coupons-and-offers.md` §6.
3. **Root-level documents to relocate** — `FLASHFITS_SYSTEM_ARCHITECTURE.md` (a drifted duplicate of the one
   in `FF_api_web`), `flashfits_app_overview.md`, `APPLE_SUBMISSION_AND_FLOW_SPEC.md`, and two
   `*_TERMS_AND_POLICIES.md`. See `../FF_api_web/docs/ecosystem/DOCUMENTATION-STANDARD.md` §7.
4. **Socket connections pass identity in the handshake query.** When the backend adds socket auth
   (`../FF_api_web/docs/security-findings.md` S1) this client must pass the JWT in `auth` instead.

## Documentation

Docs mirror the code tree: `docs/app/README.md` documents `app/`, `docs/api/README.md` documents `api/`.
Update the doc in the same commit as the code.

## When you are finished

Run `VERIFY.md`. Walk the flows on a **real device at a small screen size** with a **fresh account** —
most of this app's defects are layout, empty-state and permission-prompt bugs that only appear there.

Three failed fix attempts on one problem → stop, revert, record it in `docs/KNOWN-ISSUES.md`, tell the human.

## Agent skills

Before starting a task below, open that skill’s `SKILL.md` in `.agents/skills/<name>/` (Claude Code also lists it
automatically). Repo rules win over a skill.

| When you are doing this | Read this skill first |
|---|---|
| Writing or reviewing React Native screens, lists, animation | `react-native-skills` |
| Slow screens, dropped frames, memory, bundle size | `react-native-best-practices` |

**Design work:** the screen canvas is `../FF_api_web/docs/design/` (read its `README.md`) — update the canvas first, then implement.

What is installed, what was rejected and why: `../FF_api_web/docs/ecosystem/AGENT-SKILLS.md`.

## Git

Commit explicit paths, never `git add -A`. `type(scope): description`. Current branch is `production`;
treat it as latest — releases are cut by another developer.
