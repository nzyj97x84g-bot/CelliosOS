/**
 * Purpose:
 *   Defines canonical domain-event types and payload contracts.
 *
 * Architecture:
 *   Core events layer. Shared by services, event bus and subscribers.
 *
 * Notes:
 *   Event names should remain stable for future async/queue processing.
 */

export type DomainEventType =
  | "PurchaseRequestCreated"
  | "PurchaseRequestApproved"
  | "PurchaseRequestRejected"
  | "PurchaseRequestConvertedToOrder"
  | "PurchaseOrderCreated"
  | "PurchaseOrderStatusUpdated"
  | "InvoiceCreated"
  | "SupplierCreated";

export type DomainEvent<TPayload extends Record<string, unknown> = Record<string, unknown>> = {
  type: DomainEventType;
  payload: TPayload;
  at: string;
  actorId?: string;
};

export type DomainEventHandler<TPayload extends Record<string, unknown> = Record<string, unknown>> = (
  event: DomainEvent<TPayload>
) => void | Promise<void>;

