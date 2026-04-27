# Refactor Summary

## Scope and Goal

This summary documents the architecture-refactoring execution from the initial monolith state toward a modular domain-monolith skeleton for CelliosOS.

## What Was Changed

- Introduced modular target structure under `src/` with clear layers:
  - `src/core`
  - `src/modules`
  - `src/integrations`
  - `src/shared`
- Extracted shared utilities/constants from monolithic page.
- Introduced integration-layer wrappers/clients for Supabase and Microsoft Graph.
- Centralized permissions into core policy engine (`can` / `assertCan`).
- Centralized audit writing in core audit service/repository.
- Extracted purchasing domain logic and tests.
- Added purchasing repository + service layers.
- Extracted purchasing UI from `app/page.jsx` into module components.
- Added business-focused purchasing API routes under `app/api/purchasing/*`.
- Prepared privacy layer (classification, retention, anonymization, export contracts).
- Prepared domain-event layer and integrated purchasing event emission.
- Implemented feature-flag foundation and documentation.
- Completed handover-oriented documentation/runbooks/templates.

## Newly Created Files (High-Level)

- Core:
  - `src/core/permissions/*`
  - `src/core/audit/*`
  - `src/core/privacy/*`
  - `src/core/events/*`
  - `src/core/feature-flags/*`
- Purchasing module:
  - `src/modules/purchasing/domain/*`
  - `src/modules/purchasing/server/*`
  - `src/modules/purchasing/components/*`
  - `src/modules/purchasing/tests/*`
- Integrations:
  - `src/integrations/supabase/*`
  - `src/integrations/microsoft-graph/*`
- API:
  - `app/api/purchasing/*`
- Docs:
  - `docs/architecture/*`
  - `docs/security/*`
  - `docs/privacy/*`
  - `docs/runbook/*`
  - `docs/decisions/adr-template.md`

## What Was Extracted From `app/page.jsx`

- Shared utility usage (date/format/csv/id) moved to `src/shared`.
- Purchasing mutation logic moved to `purchasingService`.
- Purchasing UI moved into:
  - `PurchasingPage`
  - `PurchaseRequestTable`
  - `PurchaseOrderTable`
  - `SupplierTable`
  - `InvoiceTable`
  - `PurchasingAuditTimeline`
  - `PurchasingKpiCards`
- Permission checks now route through core permission API.

## Architecture Rules Going Forward

- New module behavior should not be added directly into `app/page.jsx`.
- Sensitive reads/writes require server-side auth + permission checks.
- Mutations must write audit events.
- Feature flags are rollout controls and never replace permissions.
- External systems must be accessed via integration/repository layers.
- Module cross-effects should be modeled via domain events.

## Remaining Transition Solutions

- `app/page.jsx` still contains large non-purchasing domains and should be split incrementally.
- Generic Graph Excel routes remain for compatibility and should become internal/deprecated.
- Event repository is currently in-memory and should move to persistent storage.
- Purchasing still operates on Excel as source of truth in transition phase.

## Remaining Risks

- Large legacy surface in `app/page.jsx` outside purchasing increases change risk.
- Excel-backed operational writes have concurrency/consistency limitations.
- Event persistence is not yet durable across process restarts.
- Feature flags are not yet backed by persistent admin-managed storage.

## Recommended Next Module Migrations

1. `projects`
2. `finance/cashflow`
3. `approvals`
4. `risk`
5. `ai` (with strict privacy/context policy enforcement)

## Existing Tests

- `src/modules/purchasing/tests/purchaseRequest.workflow.test.ts`
- `src/modules/purchasing/tests/invoiceMatching.test.ts`
- `src/modules/purchasing/tests/purchasing.mappers.test.ts`
- `src/modules/purchasing/tests/purchasing.permissions.test.ts`

## Local Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Build

```bash
npm run build
```

## Required Environment Variables

Client-visible:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Server-only:

- `SUPABASE_SERVICE_ROLE_KEY`
- `AZURE_TENANT_ID`
- `AZURE_CLIENT_ID`
- `AZURE_CLIENT_SECRET`
- `GRAPH_EXCEL_DRIVE_ID`
- `GRAPH_EXCEL_ITEM_ID`
- `GRAPH_EXCEL_WORKSHEET`

## Acceptance Criteria Status (Point 15)

1. `app/page.jsx` significantly reduced for purchasing: **done**
2. Purchasing as reference module under `src/modules/purchasing`: **done**
3. Shared utilities extracted: **done**
4. Graph/Supabase encapsulated in `src/integrations`: **done**
5. Central permission engine exists: **done**
6. Central audit interface exists: **done**
7. Privacy layer prepared: **done**
8. Domain events prepared: **done**
9. Feature flags prepared: **done**
10. Purchasing use-cases via service/repository: **done**
11. Purchasing UI no longer knows Excel ranges directly: **done**
12. Server-side permission checks on mutations: **done**
13. Mutations write audit events: **done**
14. Initial unit tests exist: **done**
15. README and architecture docs professionalized: **done**
16. Build green: **done**
17. Core existing functionality preserved during phased migration: **done (best effort validated via phased builds)**
18. No secrets in client code: **done (by architecture and env separation)**
19. Code comments/header guidance applied in new/refactored files: **done**
20. Skeleton supports future module onboarding: **done**

