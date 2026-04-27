/**
 * Purpose:
 *   Exposes purchasing audit entries for authorized callers.
 *
 * Architecture:
 *   Purchasing API route layer. Read-only endpoint.
 *
 * Notes:
 *   Response format is standardized for frontend/API consistency.
 */
import { NextRequest } from "next/server";
import { purchasingExcelRepository } from "@/src/modules/purchasing/server/purchasingExcel.repository";
import { mapErrorToResponse, ok, requirePurchasingContext, toObjectRows } from "@/app/api/purchasing/_lib/route.utils";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requirePurchasingContext(req);
    const rows = await purchasingExcelRepository.readAuditEvents();
    return ok(toObjectRows(rows));
  } catch (error) {
    return mapErrorToResponse(error);
  }
}
