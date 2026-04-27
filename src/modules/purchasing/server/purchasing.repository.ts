/**
 * Purpose:
 *   Declares repository contracts for purchasing persistence and data retrieval.
 *
 * Architecture:
 *   Purchasing server layer. Service code depends on this interface, not on storage details.
 *
 * Notes:
 *   Excel and Postgres implementations will satisfy this contract in later phases.
 */

export interface PurchasingRepository {
  listPurchaseRequests(ctx: unknown): Promise<unknown[]>;
  createPurchaseRequest(input: unknown, ctx: unknown): Promise<unknown>;
  updatePurchaseRequestStatus(input: unknown, ctx: unknown): Promise<void>;

  listPurchaseOrders(ctx: unknown): Promise<unknown[]>;
  createPurchaseOrder(input: unknown, ctx: unknown): Promise<unknown>;
  updatePurchaseOrderStatus(input: unknown, ctx: unknown): Promise<void>;

  listSuppliers(ctx: unknown): Promise<unknown[]>;
  createSupplier(input: unknown, ctx: unknown): Promise<unknown>;

  listInvoices(ctx: unknown): Promise<unknown[]>;
  createInvoice(input: unknown, ctx: unknown): Promise<unknown>;
}
