/**
 * Purpose:
 *   Provides supplier read/create endpoints.
 *
 * Architecture:
 *   Purchasing API route layer. Uses purchasing service for writes.
 *
 * Notes:
 *   Read and write operations share standardized response format.
 */
import { NextRequest } from "next/server";
import { purchasingExcelRepository } from "@/src/modules/purchasing/server/purchasingExcel.repository";
import { purchasingService } from "@/src/modules/purchasing/server/purchasing.service";
import { mapErrorToResponse, ok, requirePurchasingContext, toObjectRows } from "@/app/api/purchasing/_lib/route.utils";

export const runtime = "nodejs";

const SUPPLIER_HEADERS = ["supplier_no", "name", "status", "contact", "email", "phone", "payment_terms", "notes", "created_at"];

export async function GET(req: NextRequest) {
  try {
    await requirePurchasingContext(req);
    const rows = await purchasingExcelRepository.readSuppliers();
    return ok(toObjectRows(rows));
  } catch (error) {
    return mapErrorToResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePurchasingContext(req);
    const body = await req.json();
    const existingSuppliers = toObjectRows(await purchasingExcelRepository.readSuppliers()) as Array<{ supplier_no?: string }>;
    const result = await purchasingService.createSupplier(body, ctx, { existingSuppliers, headers: SUPPLIER_HEADERS });
    return ok(result, 201);
  } catch (error) {
    return mapErrorToResponse(error);
  }
}
