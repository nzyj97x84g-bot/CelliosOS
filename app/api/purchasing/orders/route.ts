/**
 * Purpose:
 *   Provides purchase order read/create endpoints.
 *
 * Architecture:
 *   Purchasing API route layer. Delegates mutations to purchasing service.
 *
 * Notes:
 *   Uses standardized API response structure.
 */
import { NextRequest } from "next/server";
import { purchasingExcelRepository } from "@/src/modules/purchasing/server/purchasingExcel.repository";
import { purchasingService } from "@/src/modules/purchasing/server/purchasing.service";
import { mapErrorToResponse, ok, requirePurchasingContext, toObjectRows } from "@/app/api/purchasing/_lib/route.utils";

export const runtime = "nodejs";

const PROC_HEADERS = [
  "purchase_no",
  "project_id",
  "project_name",
  "supplier",
  "description",
  "amount",
  "currency",
  "purchased_at",
  "where_bought",
  "status",
  "delivery_date",
  "confirmed_by",
  "notes",
];

export async function GET(req: NextRequest) {
  try {
    await requirePurchasingContext(req);
    const rows = await purchasingExcelRepository.readPurchaseOrders();
    return ok(toObjectRows(rows));
  } catch (error) {
    return mapErrorToResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePurchasingContext(req);
    const body = await req.json();
    const existingOrders = toObjectRows(await purchasingExcelRepository.readPurchaseOrders()) as Array<{ purchase_no?: string }>;
    const result = await purchasingService.createPurchase(body, ctx, { existingOrders, headers: PROC_HEADERS });
    return ok(result, 201);
  } catch (error) {
    return mapErrorToResponse(error);
  }
}
