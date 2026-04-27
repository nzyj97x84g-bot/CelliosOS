/**
 * Purpose:
 *   Provides invoice read/create endpoints.
 *
 * Architecture:
 *   Purchasing API route layer. Delegates mutations to purchasing service.
 *
 * Notes:
 *   Invoice matching is evaluated in service layer, not in this route.
 */
import { NextRequest } from "next/server";
import { purchasingExcelRepository } from "@/src/modules/purchasing/server/purchasingExcel.repository";
import { purchasingService } from "@/src/modules/purchasing/server/purchasing.service";
import { mapErrorToResponse, ok, requirePurchasingContext, toObjectRows } from "@/app/api/purchasing/_lib/route.utils";

export const runtime = "nodejs";

const INVOICE_HEADERS = [
  "invoice_no",
  "purchase_no",
  "project_id",
  "supplier",
  "invoice_amount",
  "currency",
  "invoice_date",
  "due_date",
  "payment_status",
  "deviation_amount",
  "match_status",
  "notes",
  "created_at",
];

export async function GET(req: NextRequest) {
  try {
    await requirePurchasingContext(req);
    const rows = await purchasingExcelRepository.readInvoices();
    return ok(toObjectRows(rows));
  } catch (error) {
    return mapErrorToResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePurchasingContext(req);
    const body = await req.json();
    const existingInvoices = toObjectRows(await purchasingExcelRepository.readInvoices()) as Array<{ invoice_no?: string }>;
    const existingOrders = toObjectRows(await purchasingExcelRepository.readPurchaseOrders()) as Array<{
      purchase_no?: string;
      project_id?: string;
      supplier?: string;
      amount?: number;
    }>;
    const result = await purchasingService.createInvoice(body, ctx, { existingInvoices, existingOrders, headers: INVOICE_HEADERS });
    return ok(result, 201);
  } catch (error) {
    return mapErrorToResponse(error);
  }
}
