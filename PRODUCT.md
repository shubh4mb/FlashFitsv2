# FlashFits customer app: what it is

_Last Updated: 2026-11-21_

The app customers shop in. Its whole reason for existing is **Try & Buy**: order several sizes and styles
with **nothing to pay**, a rider brings them within the hour and waits at the door while you try them on at
home, and you pay only for what you keep.

It also sells the ordinary way — prepaid, couriered — from stores too far to deliver from.

See [../FF_api_web/PRODUCT.md](../FF_api_web/PRODUCT.md) for the platform as a whole.

## Who uses it

Shoppers, on their own phone. One role, no permissions, no training — which sets the bar: anything confusing
is a bug, and anything that costs money must be unmistakable.

## The journeys

### Try & Buy — the one that matters

1. **Browse** nearby boutiques and FlashFits warehouse stock, by gender, category or collection.
2. **Add several options** to the bag — two sizes, three colours, whatever. That is the point.
3. **Checkout** showing **₹0 payable now**, with the estimated post-trial bill below it.
4. **Watch** the rider on a live map as the order moves through accepted → packed → picked up → arriving.
5. **Hand over the OTP** and the trial begins. Try things on while the rider waits.
6. **Mark each item Keep or Return.**
7. **Pay for what you kept**, plus the delivery fee, by UPI or cash.

Unkept items go straight back with the rider. Cancel before paying and **nothing is charged**.

### Courier — prepaid

Pay in full at checkout via Razorpay, wait for delivery, with a 3-day window to request a return.

## The main ideas

| Idea | In plain words |
|---|---|
| **₹0 upfront** | Nothing is charged at checkout for a Try & Buy order. The single most important promise in the app. |
| **Trial** | The window at your door when you try things on. There is a timer; overtime is charged. |
| **Keep / Return** | Your decision, per item. Only kept items are paid for. |
| **The split bag** | One cart can hold Try & Buy items and courier items. They check out differently, so the cart shows them apart. |
| **Offer** | A discount that applies by itself when your cart qualifies. |
| **Coupon** | A discount you apply with a code. |
| **Campaign** | A themed sale — a festival, a seasonal drop — with its own look. |
| **Wallet** | Where refunds and cashback land. Spendable on a later order. |

## What it does today

Onboarding with phone OTP plus Google and Apple sign-in; location and address management; a browsable
catalogue with variants, attributes, size guides and reviews; nearby-store discovery on a map; search;
collections, campaigns and flash sales; a split cart; checkout with tips, offers and coupons; Razorpay for
prepaid orders; live order tracking over sockets; the full trial and settlement flow; courier returns;
wallet; referrals; recently viewed; wishlist; a help centre with photo-based damage reports; and a
force-update gate driven from the admin panel.

## What makes it awkward to build

- **Every amount is provisional until the trial ends.** A coupon validated against the full bag has to be
  recomputed against what the customer keeps. The app must never show a number it computed itself.
- **The ₹0 promise is easy to break by accident.** Any screen that renders a total has to know whether
  payment is due yet.
- **Five parties watch one order.** The app must reflect merchant and rider actions in real time without a
  refresh.
- **A trial happens at someone's front door**, often outdoors, on a cheap phone, possibly on bad signal. The
  selection screen is the least forgiving surface in the product.

## Status

Live. Version 1.1.3, branch `production`, Expo SDK 54 with OTA updates configured.

No automated tests yet. Three partly-overlapping campaign mechanisms exist and none drives the home
screen's layout. The "choose a different offer" feature is built on the backend and not wired here. See
[DESIGN.md](DESIGN.md) §6.

## Later (named, not built)

A server-driven home layout so campaigns need no release; offer selection with a best-offer default; an
in-app notification inbox; app-initiated reminders (trial expiring, cart abandoned). Reports in
[../FF_api_web/docs/reports/](../FF_api_web/docs/reports/); none approved.
