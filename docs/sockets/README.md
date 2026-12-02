# sockets/

`socket.io-client` plus listeners. Used by `order-tracking.tsx` and `courier-tracking.tsx` to follow an
order live — status changes and rider position — without polling.

Rooms joined: `order:{orderId}` via `joinOrderRoom`.

## Gotchas

- **Identity currently travels in the handshake query** (`role`, ids). Server-side this is
  **unauthenticated** — see
  [security-findings.md](../../../FF_api_web/docs/security-findings.md) S1. When the backend adds handshake
  authentication, this client must pass the JWT in `auth` instead. That change lands in all five clients at
  once.
- **Leave the room on unmount.** A tracking screen that does not `leaveOrderRoom` leaks a subscription and
  keeps receiving updates for an order the user has navigated away from.
- **The backend runs on a single instance** and `@socket.io/redis-adapter` is not wired, so reconnection
  behaviour on a redeploy is "everyone reconnects at once". Do not assume delivery of an event sent during a
  deploy; the screen should reconcile from a fetch on reconnect.
- Socket updates and REST reads can disagree briefly. The REST response is authoritative for amounts.
