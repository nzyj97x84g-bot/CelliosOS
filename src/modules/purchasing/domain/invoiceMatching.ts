/**
 * Purpose:
 *   Provides pure invoice-matching logic for deviation and match status evaluation.
 *
 * Architecture:
 *   Purchasing domain calculation helpers.
 *
 * Notes:
 *   Tolerance defaults to one cent to preserve existing behavior.
 */

import type { InvoiceMatchStatus } from "@/src/modules/purchasing/domain/purchasing.types";

export function calculateInvoiceDeviation(orderAmount: number, invoiceAmount: number): number {
  return (Number(invoiceAmount) || 0) - (Number(orderAmount) || 0);
}

export function getInvoiceMatchStatus(
  orderAmount: number | null | undefined,
  invoiceAmount: number | null | undefined,
  tolerance = 0.01
): InvoiceMatchStatus {
  if (orderAmount == null || invoiceAmount == null) return "unchecked";
  return Math.abs(calculateInvoiceDeviation(orderAmount, invoiceAmount)) <= tolerance ? "ok" : "deviation";
}
