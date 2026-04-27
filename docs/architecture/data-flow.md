# Data Flow and Domain Events (Phase 12)

## Purpose

This document describes the current event-driven data-flow baseline used to decouple module side effects in the modular monolith.

## Current Flow (Purchasing)

1. UI triggers a server mutation (service/API route).
2. Service validates input and permissions.
3. Repository writes the operational data.
4. Audit entry is written for traceability.
5. Service emits a domain event through the core event bus.

## Implemented Purchasing Events

- `PurchaseRequestCreated`
- `PurchaseRequestApproved`
- `PurchaseRequestRejected`
- `PurchaseRequestConvertedToOrder`
- `PurchaseOrderCreated`
- `PurchaseOrderStatusUpdated`
- `InvoiceCreated`
- `SupplierCreated`

## Event Infrastructure

- `src/core/events/event.types.ts`: canonical event contracts
- `src/core/events/domainEvents.ts`: helper for consistent event construction
- `src/core/events/domainEventBus.ts`: synchronous emit/subscribe bus
- `src/core/events/event.repository.ts`: transition persistence (in-memory)

## Future Module Reactions (planned)

- **Finance module**: react to order/invoice events to update forecasts and liabilities.
- **KPI module**: derive procurement throughput and deviation metrics from event stream.
- **Risk module**: flag repeated deviations and supplier quality risks.
- **Approvals module**: subscribe to request status transitions for process analytics.

## Migration Note

The current event repository is intentionally simple and synchronous.  
It can be replaced later by database-backed or queue-based infrastructure without changing service-level emit calls.

