/**
 * Purpose:
 *   Shared purchasing domain types used by services, repositories and UI.
 *
 * Architecture:
 *   Purchasing domain layer. No React, Next.js, Supabase or Graph imports allowed.
 *
 * Notes:
 *   This is the first modular reference domain and starts as a skeleton.
 */

export type PurchaseRequestStatus =
  | "draft"
  | "submitted"
  | "in_review"
  | "approved"
  | "rejected"
  | "converted";

export type PurchaseOrderStatus =
  | "draft"
  | "ordered"
  | "partially_received"
  | "received"
  | "cancelled";

export type InvoiceMatchStatus = "ok" | "deviation" | "unchecked";

export type PaymentStatus = "offen" | "in Prüfung" | "zahlungsbereit" | "bezahlt" | "gesperrt";

export type PurchaseRequest = {
  req_no: string;
  project_id: string;
  project_name?: string;
  title: string;
  description?: string;
  estimated_amount: number;
  currency: string;
  needed_by?: string;
  requester?: string;
  status: string;
};

export type PurchaseOrder = {
  purchase_no: string;
  project_id: string;
  project_name?: string;
  supplier?: string;
  description?: string;
  amount: number;
  currency: string;
  purchased_at?: string;
  status: string;
  delivery_date?: string;
};

export type Supplier = {
  supplier_no: string;
  name: string;
  status: string;
  contact?: string;
  email?: string;
  phone?: string;
  payment_terms?: string;
};

export type Invoice = {
  invoice_no: string;
  purchase_no: string;
  project_id?: string;
  supplier?: string;
  invoice_amount: number;
  currency: string;
  invoice_date?: string;
  due_date?: string;
  payment_status: PaymentStatus;
  deviation_amount: number;
  match_status: InvoiceMatchStatus | string;
};
