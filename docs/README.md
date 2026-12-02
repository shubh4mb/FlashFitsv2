# FlashFitsv2 documentation index

Docs mirror the code tree: `docs/<path>/README.md` documents `<path>/`.
**Update the doc in the same commit as the code.**

## Start here

| | |
|---|---|
| [../PRODUCT.md](../PRODUCT.md) | what the app is for, the customer journeys |
| [../DESIGN.md](../DESIGN.md) | architecture, state, navigation, §6 known debt |
| [../AGENTS.md](../AGENTS.md) | rules for AI coding agents |
| [../VERIFY.md](../VERIFY.md) | post-build verification flows |

## Code map

| Path | What | Doc |
|---|---|---|
| `app/` | expo-router routes = screens | [app/README.md](app/README.md) |
| `api/` | REST clients, one per domain | [api/README.md](api/README.md) |
| `context/` | nine React contexts — all shared state | [context/README.md](context/README.md) |
| `sockets/` | socket.io client + listeners | [sockets/README.md](sockets/README.md) |
| `components/` | shared UI | [components/README.md](components/README.md) |
| `hooks/`, `utils/`, `constants/` | support code | — |

## Cross-repo

| | |
|---|---|
| [../../FF_api_web/docs/ecosystem/README.md](../../FF_api_web/docs/ecosystem/README.md) | IST, money, identity, the order lifecycle, vocabulary |
| [../../FF_api_web/docs/ecosystem/PRINCIPLES.md](../../FF_api_web/docs/ecosystem/PRINCIPLES.md) | the ten non-negotiables, git hooks, the 3-strike rule |
| [../../FF_api_web/docs/ecosystem/TESTING.md](../../FF_api_web/docs/ecosystem/TESTING.md) | test stack and expectations |
| [../../FF_api_web/docs/security-findings.md](../../FF_api_web/docs/security-findings.md) | **read first** |
| [KNOWN-ISSUES.md](KNOWN-ISSUES.md) | problems that resisted three fix attempts |
