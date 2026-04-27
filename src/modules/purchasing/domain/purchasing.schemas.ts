/**
 * Purpose:
 *   Zod schemas for purchasing write operations.
 *
 * Architecture:
 *   Purchasing domain validation layer, reusable by services and actions.
 *
 * Notes:
 *   Server-side validation is authoritative; client validation is UX-only.
 */

import { z } from "zod";

export const createPurchaseSchema = z.object({
  project_id: z.string().min(1),
  supplier: z.string().optional().default(""),
  description: z.string().optional().default(""),
  amount: z.coerce.number().positive(),
  currency: z.string().min(1).default("EUR"),
  purchased_at: z.string().min(1),
  where_bought: z.string().optional().default(""),
  status: z.string().min(1),
  delivery_date: z.string().optional().default(""),
  confirmed_by: z.string().optional().default(""),
  notes: z.string().optional().default(""),
});

export const createPurchaseRequestSchema = z.object({
  project_id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional().default(""),
  estimated_amount: z.coerce.number().positive(),
  currency: z.string().min(1).default("EUR"),
  needed_by: z.string().optional().default(""),
});

export const updatePurchaseRequestStatusSchema = z.object({
  req_no: z.string().min(1),
  project_id: z.string().optional().default(""),
  excel_row: z.coerce.number().int().positive(),
  fromStatus: z.string().min(1),
  toStatus: z.string().min(1),
  reviewComment: z.string().optional().default(""),
});

export const createSupplierSchema = z.object({
  name: z.string().min(1),
  status: z.string().min(1).default("aktiv"),
  contact: z.string().optional().default(""),
  email: z.string().optional().default(""),
  phone: z.string().optional().default(""),
  payment_terms: z.string().optional().default(""),
  notes: z.string().optional().default(""),
});

export const createInvoiceSchema = z.object({
  purchase_no: z.string().min(1),
  invoice_amount: z.coerce.number().positive(),
  currency: z.string().min(1).default("EUR"),
  invoice_date: z.string().min(1),
  due_date: z.string().optional().default(""),
  payment_status: z.string().min(1).default("offen"),
  notes: z.string().optional().default(""),
});

export const updatePurchaseStatusSchema = z.object({
  purchase_no: z.string().min(1),
  project_id: z.string().optional().default(""),
  excel_row: z.coerce.number().int().positive(),
  fromStatus: z.string().optional().default(""),
  toStatus: z.string().min(1),
  confirmed_by: z.string().optional().default(""),
});
