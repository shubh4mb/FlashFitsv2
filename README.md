# FlashFitsv2

The FlashFits **customer app** — Try & Buy shopping with a 30-minute doorstep trial, plus standard courier
orders. Expo SDK 54, expo-router, NativeWind, TypeScript.

## Setup

```bash
git config core.hooksPath .githooks     # once per clone
npm install
npx expo start                          # then press a / i, or scan with a dev build
```

Needs a running backend. Point the app at it via `api/axiosConfig.ts`.

## Commands

| | |
|---|---|
| `npx expo start` | dev server |
| `npm run android` / `ios` / `web` | platform targets |
| `npm run lint` | eslint |
| `eas build --profile production` | store build (profiles in `eas.json`) |
| `eas update --branch production` | OTA JS-only update |
| `bash .githooks/test-hooks.sh` | self-check the git hooks |

**No test runner is configured yet** — the chosen stack is `jest-expo` + `@testing-library/react-native`
with Maestro for E2E. See
[../FF_api_web/docs/ecosystem/TESTING.md](../FF_api_web/docs/ecosystem/TESTING.md).

## Where things are

```
app/(auth)/            onboarding, OTP sign-in
app/(app)/(tabs)/      home, categories, explore, stores, flashmart, wishlist
app/(app)/             product/[id], merchant/[id], campaign/[slug], cart, checkout,
                       order-tracking, courier-tracking, return-items, orders, profile,
                       refer-earn, help-center, search, select-location, …
api/                   REST clients, one file per domain
context/               Auth, Cart, CourierCart, Address, Wishlist, Gender, Offers, Campaign, Alert
sockets/               socket.io client + listeners
components/ hooks/ utils/ constants/
```

## Over-the-air updates

`expo-updates` is configured. **`runtimeVersion.policy` is `appVersion`**, so bumping `version` in
`app.json` stops OTA updates reaching existing installs until they update from the store. JS-only changes
without a version bump ship to everyone.

Prefer server-driven data over OTA for anything content-shaped — it reaches every install instantly. See
[../FF_api_web/docs/reports/server-driven-campaigns.md](../FF_api_web/docs/reports/server-driven-campaigns.md).

## Documentation

| | |
|---|---|
| [PRODUCT.md](PRODUCT.md) | what the app is for, the customer journeys |
| [DESIGN.md](DESIGN.md) | architecture, state, navigation, known debt |
| [AGENTS.md](AGENTS.md) | rules for AI coding agents |
| [VERIFY.md](VERIFY.md) | post-build verification flows |
| [../FF_api_web/docs/ecosystem/README.md](../FF_api_web/docs/ecosystem/README.md) | cross-repo facts: IST, money, the order lifecycle |

Branch `production` is latest; releases are cut by another developer.
