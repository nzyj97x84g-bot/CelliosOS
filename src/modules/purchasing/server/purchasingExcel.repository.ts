/**
 * Purpose:
 *   Excel-backed purchasing repository implementation for current transition phase.
 *
 * Architecture:
 *   Purchasing server repository adapter. Encapsulates worksheet names and Excel ranges.
 *
 * Notes:
 *   UI and services should call these methods instead of directly referencing worksheet names.
 */

import { PURCHASING_WORKSHEETS } from "@/src/modules/purchasing/domain/purchasing.constants";
import { readExcelRange, writeExcelRange } from "@/src/integrations/microsoft-graph/excel.client";

type Json = Record<string, unknown>;

async function readRange(worksheet: string, range: string): Promise<unknown[][]> {
  if (typeof window === "undefined") {
    const driveId = process.env.GRAPH_EXCEL_DRIVE_ID;
    const itemId = process.env.GRAPH_EXCEL_ITEM_ID;
    if (!driveId || !itemId) {
      throw new Error("Missing Graph Excel env (GRAPH_EXCEL_DRIVE_ID/GRAPH_EXCEL_ITEM_ID).");
    }
    const result = await readExcelRange({ driveId, itemId, worksheet }, range);
    return Array.isArray(result?.values) ? (result.values as unknown[][]) : [];
  }
  const res = await fetch("/api/graph/excel/read", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ worksheet, range }),
  });
  const data = (await res.json()) as Json;
  if (!res.ok) throw new Error(String(data?.error || `Excel read failed: ${worksheet} ${range}`));
  return Array.isArray(data?.values) ? (data.values as unknown[][]) : [];
}

async function writeRange(worksheet: string, range: string, values: unknown[][]): Promise<void> {
  if (typeof window === "undefined") {
    const driveId = process.env.GRAPH_EXCEL_DRIVE_ID;
    const itemId = process.env.GRAPH_EXCEL_ITEM_ID;
    if (!driveId || !itemId) {
      throw new Error("Missing Graph Excel env (GRAPH_EXCEL_DRIVE_ID/GRAPH_EXCEL_ITEM_ID).");
    }
    await writeExcelRange({ driveId, itemId, worksheet }, range, values);
    return;
  }
  const res = await fetch("/api/graph/excel/write", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ worksheet, range, values }),
  });
  const data = (await res.json()) as Json;
  if (!res.ok) throw new Error(String(data?.error || `Excel write failed: ${worksheet} ${range}`));
}

async function ensureHeader(worksheet: string, headerRange: string, headers: string[], existingRows: unknown[][]): Promise<boolean> {
  const empty =
    !Array.isArray(existingRows) ||
    existingRows.length === 0 ||
    existingRows.every((r) => !Array.isArray(r) || r.every((v) => String(v || "").trim() === ""));
  if (empty) {
    await writeRange(worksheet, headerRange, [headers]);
    return true;
  }
  return false;
}

export const purchasingExcelRepository = {
  // Orders
  readPurchaseOrders: () => readRange(PURCHASING_WORKSHEETS.ORDERS, "A1:M3000"),
  ensurePurchaseOrdersHeader: (rows: unknown[][], headers: string[]) =>
    ensureHeader(PURCHASING_WORKSHEETS.ORDERS, "A1:M1", headers, rows),
  appendPurchaseOrderAtRow: (rowNo: number, values: unknown[][]) =>
    writeRange(PURCHASING_WORKSHEETS.ORDERS, `A${rowNo}:M${rowNo}`, values),
  updatePurchaseOrderStatusCells: (excelRow: number, status: string, confirmedBy: string) =>
    Promise.all([
      writeRange(PURCHASING_WORKSHEETS.ORDERS, `J${excelRow}:J${excelRow}`, [[status]]),
      writeRange(PURCHASING_WORKSHEETS.ORDERS, `L${excelRow}:L${excelRow}`, [[confirmedBy]]),
    ]),

  // Requests
  readPurchaseRequests: () => readRange(PURCHASING_WORKSHEETS.REQUESTS, "A1:N3000"),
  ensurePurchaseRequestHeader: (rows: unknown[][], headers: string[]) =>
    ensureHeader(PURCHASING_WORKSHEETS.REQUESTS, "A1:N1", headers, rows),
  appendPurchaseRequestAtRow: (rowNo: number, values: unknown[][]) =>
    writeRange(PURCHASING_WORKSHEETS.REQUESTS, `A${rowNo}:N${rowNo}`, values),
  updatePurchaseRequestReviewCells: (excelRow: number, nextStatus: string, reviewer: string, reviewComment: string, approvedAt: string) =>
    Promise.all([
      writeRange(PURCHASING_WORKSHEETS.REQUESTS, `J${excelRow}:J${excelRow}`, [[nextStatus]]),
      writeRange(PURCHASING_WORKSHEETS.REQUESTS, `K${excelRow}:K${excelRow}`, [[reviewer]]),
      writeRange(PURCHASING_WORKSHEETS.REQUESTS, `L${excelRow}:L${excelRow}`, [[reviewComment]]),
      writeRange(PURCHASING_WORKSHEETS.REQUESTS, `M${excelRow}:M${excelRow}`, [[approvedAt]]),
    ]),

  // Suppliers
  readSuppliers: () => readRange(PURCHASING_WORKSHEETS.SUPPLIERS, "A1:I2000"),
  ensureSuppliersHeader: (rows: unknown[][], headers: string[]) =>
    ensureHeader(PURCHASING_WORKSHEETS.SUPPLIERS, "A1:I1", headers, rows),
  appendSupplierAtRow: (rowNo: number, values: unknown[][]) =>
    writeRange(PURCHASING_WORKSHEETS.SUPPLIERS, `A${rowNo}:I${rowNo}`, values),

  // Invoices
  readInvoices: () => readRange(PURCHASING_WORKSHEETS.INVOICES, "A1:M3000"),
  ensureInvoicesHeader: (rows: unknown[][], headers: string[]) =>
    ensureHeader(PURCHASING_WORKSHEETS.INVOICES, "A1:M1", headers, rows),
  appendInvoiceAtRow: (rowNo: number, values: unknown[][]) =>
    writeRange(PURCHASING_WORKSHEETS.INVOICES, `A${rowNo}:M${rowNo}`, values),

  // Audit
  readAuditEvents: () => readRange(PURCHASING_WORKSHEETS.AUDIT, "A1:J3000"),
};
