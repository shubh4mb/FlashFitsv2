# VERIFY — FlashFitsv2 (customer app)

**The protocol is defined once, for every repo and every agent, in
[../FF_api_web/docs/ecosystem/VERIFY.md](../FF_api_web/docs/ecosystem/VERIFY.md). Read it.**
This file lists the flows *this* repo participates in, and the checks specific to it.

> A green test suite proves the code does what the test says. It does not prove the feature works.
> Run this after a feature build, **even when all tests pass**.

## The short version

0. **Preconditions** — lint clean, typecheck clean, all tests green, the feature's own tests genuinely fail
   when the feature is reverted, docs updated in the same commit.
1. **Name the flows** the change touches — including the ones you did *not* change but which share code
   (`grep` the callers; that is where regressions live).
2. **Walk each one as the user** — fresh account, real UI, real device, small screen, whole journey.
3. **Run the standing checklist** from the hub file: empty states, first-time user, boundaries, offline,
   backgrounding, double-tap, back button, API 500, money formatting, IST dates, cross-role consistency,
   access control.
4. **Capture evidence** — a screenshot or a response body per flow. "It should work" is not evidence.
5. **Verdict** — PASS (record it in `verify/<date>-<feature>.md`), FAIL (fix, re-run from step 0), or
   BLOCKED (see below).

## Flows owned by this repo

| # | Flow |
|---|---|
| C1 | Onboard: install → OTP sign-in → location permission → set address |
| C2 | Browse: home → gender toggle → category → product → variant select |
| C3 | Search with a typo → result → open product |
| C4 | Add to bag (Try & Buy and courier in one cart) → cart shows the split |
| C5 | Checkout Try & Buy: address → tip → coupon → shows **₹0 upfront** |
| C6 | Checkout courier: prepaid via Razorpay → success **and** failure |
| C7 | Track: live rider map → status stepper → arrival |
| C8 | **Trial:** OTP handed over → timer → mark keep/return → pay kept items |
| C9 | Cancel before payment → **₹0 charged**, no refund banner |
| C10 | Courier return within 3 days → reason → refund status |
| C11 | Wallet: balance, refund credit, pay with wallet |
| C12 | Report a damaged item with a photo → refund |
| C13 | Refer & earn → share → the referred user's coupon applies |
| C14 | Open a campaign from the home hero → campaign screen → themed correctly |
| C15 | Force-update gate when below `minVersion` |

The full catalogue, including the cross-role flows, is in the hub file. **X1 — the whole Try & Buy journey
across all four roles — is run before any release.**

## Checks specific to this repo

- [ ] **Real device, 360×640, fresh account.** Most defects in this app are layout, empty-state and
      permission-prompt bugs that appear nowhere else.
- [ ] **₹0 upfront.** No Try & Buy screen shows an upfront item or delivery charge. Cancelled-before-payment
      shows **₹0 charged** and no refund banner.
- [ ] **Every amount matches the API.** Nothing recomputed on the device. Compare against the response body.
- [ ] **Discounts name their source.** The customer can see which offer or coupon produced the saving.
- [ ] **Partial keep.** After keeping some and returning some, the total equals the server recomputation —
      the single most Flash Fits-specific thing to check.
- [ ] **`en-IN` formatting** with `₹` and thousands separators.
- [ ] **Offline mid-trial** → recoverable, no lost selection.
- [ ] **Double-tap "Place order"** → one order.
- [ ] **Back/swipe-back from every new screen** → somewhere sensible.
- [ ] If the change touches campaigns: **block the layout endpoint** and confirm the app still renders and is
      usable. A campaign feature must never be able to cause an outage.

## When something will not fix

Three genuine fix attempts on one specific failure and no further. Then: **stop**, revert the attempts,
record it in `docs/KNOWN-ISSUES.md` in the documented format, and tell the human the one decision or
credential that would unblock it.

A fourth attempt built on a wrong model of the problem is the one that breaks something adjacent.

## For non-Claude agents

Nothing here is Claude-specific. Claude Code has `/verify`; every other agent reads this file and the hub
file and executes the steps. If you have no device or browser, run what you can and report
**PARTIAL — manual device verification outstanding**, naming the flows a human must walk. Never report PASS
for a flow you could not execute.
