# context/

All shared state. Nine contexts, composed in `app/_layout.tsx`. No Redux, no Zustand, no react-query.

| Context | Holds | Notes |
|---|---|---|
| `AuthContext` | the customer, the JWT | token in `expo-secure-store` |
| `AddressContext` | addresses, the selected one, the delivery location | drives nearby-store results |
| `CartContext` | the Try & Buy cart | |
| `CourierCartContext` | the courier cart | **deliberately separate** — the two check out differently |
| `WishlistContext` | saved products | |
| `GenderContext` | men/women/kids toggle | filters most of the catalogue |
| `OffersContext` | applied offers for the current cart | holds only `appliedOffers` — not the available list |
| `CampaignContext` | the active campaign and its theme | derived from `Collection` documents |
| `AlertContext` | app-wide alerts and toasts | |

## Gotchas

- **There is no server-data cache.** Contexts hold session state, not fetched entities, so two screens
  showing the same product each fetch it. Acceptable today; the first thing to reach for if lists get slow.
- **`CampaignContext` derives campaigns from collections** via `setCampaignFromCollections`, filtering for a
  `campaignType`, a theme or a hero banner. It themes the **campaign screen only** — the header, tab bar and
  accents stay default. Extending it app-wide is the small half of the server-driven-campaigns work
  ([reports/server-driven-campaigns.md](../../../FF_api_web/docs/reports/server-driven-campaigns.md)).
- **`OffersContext` drops `availableOffers`**, so the UI cannot offer alternatives. See
  [api/README.md](../api/README.md).
- The provider order in `app/_layout.tsx` matters — `Cart` depends on `Auth`, `Campaign` on collections
  fetched after auth. Adding a provider means picking its position deliberately.
