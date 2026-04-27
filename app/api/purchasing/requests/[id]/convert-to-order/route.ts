/**
 * Purpose:
 *   Converts an approved purchase request into a purchase order.
 *
 * Architecture:
 *   Purchasing API route layer orchestrating service calls.
 *
 * Notes:
 *   Uses existing service methods for both order creation and request status update.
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

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePurchasingContext(req);
    const { id } = await context.params;
    const body = await req.json();

    const requestRows = toObjectRows(await purchasingExcelRepository.readPurchaseRequests());
    const reqRow = requestRows.find((row) => String(row.req_no || "") === id);
    if (!reqRow) {
      throw new Error(`purchase request not found: ${id}`);
    }

    const existingOrders = toObjectRows(await purchasingExcelRepository.readPurchaseOrders()) as Array<{ purchase_no?: string }>;
    const orderResult = await purchasingService.createPurchase(
      {
        project_id: String(reqRow.project_id || body?.project_id || ""),
        supplier: String(body?.supplier || ""),
        description: String(reqRow.title || reqRow.description || ""),
        amount: Number(reqRow.estimated_amount || 0),
        currency: String(reqRow.currency || "EUR"),
        purchased_at: String(body?.purchased_at || new Date().toISOString().slice(0, 10)),
        where_bought: String(body?.where_bought || ""),
        status: String(body?.status || "offen"),
        delivery_date: String(body?.delivery_date || ""),
        confirmed_by: "",
        notes: `BANF ${id}`,
      },
      ctx,
      { existingOrders, headers: PROC_HEADERS }
    );

    await purchasingService.updatePurchaseRequestStatus(
      {
        req_no: id,
        project_id: String(reqRow.project_id || body?.project_id || ""),
        excel_row: Number(reqRow.excel_row || body?.excel_row),
        fromStatus: String(reqRow.status || body?.fromStatus || "freigegeben"),
        toStatus: "umgewandelt in Bestellung",
        reviewComment: String(body?.reviewComment || ""),
      },
      ctx
    );

    return ok({ req_no: id, purchase_no: orderResult.purchaseNo, status: "umgewandelt in Bestellung" });
  } catch (error) {
    return mapErrorToResponse(error);
  }
}
