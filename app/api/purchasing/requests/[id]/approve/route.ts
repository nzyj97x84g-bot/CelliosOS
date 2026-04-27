/**
 * Purpose:
 *   Approves a purchase request.
 *
 * Architecture:
 *   Purchasing API route layer that calls purchasing service.
 *
 * Notes:
 *   Requires server-side permission checks via service `assertCan`.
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

    await purchasingService.updatePurchaseRequestStatus(
      {
        req_no: id,
        project_id: body?.project_id || "",
        excel_row: body?.excel_row,
        fromStatus: body?.fromStatus,
        toStatus: "freigegeben",
        reviewComment: body?.reviewComment || "",
      },
      ctx
    );

    return ok({ req_no: id, status: "freigegeben" });
  } catch (error) {
    return mapErrorToResponse(error);
  }
}
