/**
 * Purpose:
 *   Provides purchasing request read/create endpoints.
 *
 * Architecture:
 *   Purchasing API route layer. Delegates mutations to service layer.
 *
 * Notes:
 *   Route responses follow standardized `{ ok, data|error }` format.
 */
import { NextRequest } from "next/server";
import { purchasingExcelRepository } from "@/src/modules/purchasing/server/purchasingExcel.repository";
import { purchasingService } from "@/src/modules/purchasing/server/purchasing.service";
import { mapErrorToResponse, ok, requirePurchasingContext, toObjectRows } from "@/app/api/purchasing/_lib/route.utils";

export const runtime = "nodejs";

const REQ_HEADERS = [
  "req_no",
  "project_id",
  "project_name",
  "title",
  "description",
  "estimated_amount",
  "currency",
  "needed_by",
  "requester",
  "status",
  "reviewer",
  "review_comment",
  "approved_at",
  "created_at",
];

export async function GET(req: NextRequest) {
  try {
    await requirePurchasingContext(req);
    const rows = await purchasingExcelRepository.readPurchaseRequests();
    return ok(toObjectRows(rows));
  } catch (error) {
    return mapErrorToResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePurchasingContext(req);
    const body = await req.json();
    const allRows = await purchasingExcelRepository.readPurchaseRequests();
    const existing = toObjectRows(allRows) as Array<{ req_no?: string }>;
    const status = String(body?.status || "eingereicht");
    const result = await purchasingService.createPurchaseRequest(body, ctx, {
      existingRequests: existing,
      headers: REQ_HEADERS,
      status,
    });
    return ok(result, 201);
  } catch (error) {
    return mapErrorToResponse(error);
  }
}
