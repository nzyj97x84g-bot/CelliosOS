/**
 * Purpose:
 *   Confirms receipt by updating purchase order status.
 *
 * Architecture:
 *   Purchasing API route layer calling purchasing service.
 *
 * Notes:
 *   Service performs permission checks and writes audit event.
 */
import { NextRequest } from "next/server";
import { purchasingService } from "@/src/modules/purchasing/server/purchasing.service";
import { mapErrorToResponse, ok, requirePurchasingContext } from "@/app/api/purchasing/_lib/route.utils";

export const runtime = "nodejs";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePurchasingContext(req);
    const { id } = await context.params;
    const body = await req.json();

    await purchasingService.updatePurchaseStatus(
      {
        purchase_no: id,
        project_id: body?.project_id || "",
        excel_row: body?.excel_row,
        fromStatus: body?.fromStatus || "",
        toStatus: body?.toStatus || "erhalten",
      },
      ctx
    );

    return ok({ purchase_no: id, status: body?.toStatus || "erhalten" });
  } catch (error) {
    return mapErrorToResponse(error);
  }
}
