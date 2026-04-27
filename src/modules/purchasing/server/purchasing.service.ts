/**
 * Purpose:
 *   Central purchasing use-case service for mutating purchasing data.
 *
 * Architecture:
 *   Purchasing server/service layer. Coordinates validation, permission checks,
 *   business rules, repository writes and audit events.
 *
 * Notes:
 *   This is a transition service used by the existing UI callbacks until
 *   dedicated server actions/routes are fully introduced.
 */

import { assertCan } from "@/src/core/permissions/can";
import { PERMISSIONS } from "@/src/core/permissions/permissions";
import { recordAudit } from "@/src/core/audit/audit.service";
import { AUDIT_ACTIONS, PURCHASING_AUDIT_HEADERS, PURCHASING_AUDIT_WORKSHEET } from "@/src/core/audit/audit.constants";
import { emitDomainEvent } from "@/src/core/events/domainEventBus";
import { createDomainEvent } from "@/src/core/events/domainEvents";
import { purchasingExcelRepository } from "@/src/modules/purchasing/server/purchasingExcel.repository";
import {
  createInvoiceSchema,
  createPurchaseRequestSchema,
  createPurchaseSchema,
  createSupplierSchema,
  updatePurchaseRequestStatusSchema,
  updatePurchaseStatusSchema,
} from "@/src/modules/purchasing/domain/purchasing.schemas";
import { assertValidPurchaseRequestTransition } from "@/src/modules/purchasing/domain/purchaseRequest.workflow";
import { calculateInvoiceDeviation, getInvoiceMatchStatus } from "@/src/modules/purchasing/domain/invoiceMatching";
import { nowIsoTimestamp, todayIsoDate } from "@/src/shared/utils/date";

type ServiceContext = {
  user: { role?: string; userPerms?: Record<string, boolean>; demoPerms?: Record<string, boolean> };
  actorId: string;
  projects?: Array<{ id: string; name?: string }>;
};

async function writeAudit(input: {
  actorId: string;
  action: string;
  entityId: string;
  projectId?: string;
  field?: string;
  before?: unknown;
  after?: unknown;
}) {
  await recordAudit(
    {
      action: input.action,
      actorId: input.actorId,
      entityId: input.entityId,
      before: input.before,
      after: input.after,
      metadata: { project_id: input.projectId || "", field: input.field || "*" },
    },
    { worksheet: PURCHASING_AUDIT_WORKSHEET, headers: PURCHASING_AUDIT_HEADERS }
  );
}

export const purchasingService = {
  async createPurchase(input: unknown, ctx: ServiceContext, req: { existingOrders: Array<{ purchase_no?: string }>; headers: string[] }) {
    assertCan(ctx.user, PERMISSIONS.DATA_EDIT);
    const parsed = createPurchaseSchema.parse(input);
    const nextNo =
      req.existingOrders.reduce((m, p) => Math.max(m, Number(String(p.purchase_no || "").replace(/[^\d]/g, "")) || 0), 0) + 1;
    const purchaseNo = `EK-${String(nextNo).padStart(5, "0")}`;
    if (req.existingOrders.length === 0) await purchasingExcelRepository.ensurePurchaseOrdersHeader([], req.headers);
    const rowNo = req.existingOrders.length + 2;
    const projectName = (ctx.projects || []).find((p) => p.id === parsed.project_id)?.name || "";
    const values = [
      [
        purchaseNo,
        parsed.project_id,
        projectName,
        parsed.supplier,
        parsed.description,
        parsed.amount,
        parsed.currency,
        parsed.purchased_at || todayIsoDate(),
        parsed.where_bought,
        parsed.status,
        parsed.delivery_date,
        parsed.confirmed_by,
        parsed.notes,
      ],
    ];
    await purchasingExcelRepository.appendPurchaseOrderAtRow(rowNo, values);
    await writeAudit({
      actorId: ctx.actorId,
      action: AUDIT_ACTIONS.CREATE,
      entityId: purchaseNo,
      projectId: parsed.project_id,
      after: values[0],
    });
    await emitDomainEvent(
      createDomainEvent("PurchaseOrderCreated", { purchaseNo, projectId: parsed.project_id, amount: parsed.amount }, ctx.actorId)
    );
    return { purchaseNo };
  },

  async createPurchaseRequest(input: unknown, ctx: ServiceContext, req: { existingRequests: Array<{ req_no?: string }>; headers: string[]; status: string }) {
    assertCan(ctx.user, PERMISSIONS.DATA_EDIT);
    const parsed = createPurchaseRequestSchema.parse(input);
    const nextNo =
      req.existingRequests.reduce((m, r) => Math.max(m, Number(String(r.req_no || "").replace(/[^\d]/g, "")) || 0), 0) + 1;
    const reqNo = `BANF-${String(nextNo).padStart(5, "0")}`;
    if (req.existingRequests.length === 0) await purchasingExcelRepository.ensurePurchaseRequestHeader([], req.headers);
    const rowNo = req.existingRequests.length + 2;
    const projectName = (ctx.projects || []).find((p) => p.id === parsed.project_id)?.name || "";
    const values = [
      [
        reqNo,
        parsed.project_id,
        projectName,
        parsed.title,
        parsed.description,
        parsed.estimated_amount,
        parsed.currency,
        parsed.needed_by,
        ctx.actorId,
        req.status,
        "",
        "",
        "",
        nowIsoTimestamp(),
      ],
    ];
    await purchasingExcelRepository.appendPurchaseRequestAtRow(rowNo, values);
    await writeAudit({
      actorId: ctx.actorId,
      action: AUDIT_ACTIONS.REQ_CREATE,
      entityId: reqNo,
      projectId: parsed.project_id,
      field: "status",
      before: "",
      after: req.status,
    });
    await emitDomainEvent(
      createDomainEvent(
        "PurchaseRequestCreated",
        { reqNo, projectId: parsed.project_id, status: req.status, estimatedAmount: parsed.estimated_amount },
        ctx.actorId
      )
    );
    return { reqNo };
  },

  async updatePurchaseRequestStatus(input: unknown, ctx: ServiceContext) {
    const parsed = updatePurchaseRequestStatusSchema.parse(input);
    if (parsed.toStatus === "freigegeben" || parsed.toStatus === "abgelehnt") {
      assertCan(ctx.user, PERMISSIONS.PURCHASING_REQUEST_APPROVE);
    } else {
      assertCan(ctx.user, PERMISSIONS.DATA_EDIT);
    }
    assertValidPurchaseRequestTransition(parsed.fromStatus, parsed.toStatus);
    const approvedAt = parsed.toStatus === "freigegeben" ? nowIsoTimestamp() : "";
    await purchasingExcelRepository.updatePurchaseRequestReviewCells(
      parsed.excel_row,
      parsed.toStatus,
      ctx.actorId,
      parsed.reviewComment,
      approvedAt
    );
    await writeAudit({
      actorId: ctx.actorId,
      action: AUDIT_ACTIONS.REQ_STATUS,
      entityId: parsed.req_no,
      projectId: parsed.project_id,
      field: "status",
      before: parsed.fromStatus,
      after: parsed.toStatus,
    });
    if (parsed.toStatus === "freigegeben") {
      await emitDomainEvent(
        createDomainEvent("PurchaseRequestApproved", { reqNo: parsed.req_no, projectId: parsed.project_id }, ctx.actorId)
      );
    } else if (parsed.toStatus === "abgelehnt") {
      await emitDomainEvent(
        createDomainEvent("PurchaseRequestRejected", { reqNo: parsed.req_no, projectId: parsed.project_id }, ctx.actorId)
      );
    } else if (parsed.toStatus === "umgewandelt in Bestellung") {
      await emitDomainEvent(
        createDomainEvent("PurchaseRequestConvertedToOrder", { reqNo: parsed.req_no, projectId: parsed.project_id }, ctx.actorId)
      );
    }
  },

  async createSupplier(input: unknown, ctx: ServiceContext, req: { existingSuppliers: Array<{ supplier_no?: string }>; headers: string[] }) {
    assertCan(ctx.user, PERMISSIONS.DATA_EDIT);
    const parsed = createSupplierSchema.parse(input);
    const nextNo =
      req.existingSuppliers.reduce((m, s) => Math.max(m, Number(String(s.supplier_no || "").replace(/[^\d]/g, "")) || 0), 0) + 1;
    const supplierNo = `L-${String(nextNo).padStart(4, "0")}`;
    if (req.existingSuppliers.length === 0) await purchasingExcelRepository.ensureSuppliersHeader([], req.headers);
    const rowNo = req.existingSuppliers.length + 2;
    const values = [[supplierNo, parsed.name, parsed.status, parsed.contact, parsed.email, parsed.phone, parsed.payment_terms, parsed.notes, nowIsoTimestamp()]];
    await purchasingExcelRepository.appendSupplierAtRow(rowNo, values);
    await emitDomainEvent(
      createDomainEvent("SupplierCreated", { supplierNo, name: parsed.name, status: parsed.status }, ctx.actorId)
    );
    return { supplierNo };
  },

  async createInvoice(
    input: unknown,
    ctx: ServiceContext,
    req: { existingInvoices: Array<{ invoice_no?: string }>; existingOrders: Array<{ purchase_no?: string; project_id?: string; supplier?: string; amount?: number }>; headers: string[] }
  ) {
    assertCan(ctx.user, PERMISSIONS.DATA_EDIT);
    const parsed = createInvoiceSchema.parse(input);
    const nextNo =
      req.existingInvoices.reduce((m, r) => Math.max(m, Number(String(r.invoice_no || "").replace(/[^\d]/g, "")) || 0), 0) + 1;
    const invNo = `RE-${String(nextNo).padStart(5, "0")}`;
    if (req.existingInvoices.length === 0) await purchasingExcelRepository.ensureInvoicesHeader([], req.headers);
    const rowNo = req.existingInvoices.length + 2;
    const order = req.existingOrders.find((o) => o.purchase_no === parsed.purchase_no);
    const orderAmount = Number(order?.amount || 0);
    const dev = calculateInvoiceDeviation(orderAmount, parsed.invoice_amount);
    const match = getInvoiceMatchStatus(orderAmount, parsed.invoice_amount, 0.01);
    const matchLabel = match === "deviation" ? "abweichung" : match;
    const values = [
      [
        invNo,
        parsed.purchase_no,
        order?.project_id || "",
        order?.supplier || "",
        parsed.invoice_amount,
        parsed.currency,
        parsed.invoice_date || todayIsoDate(),
        parsed.due_date,
        parsed.payment_status,
        dev,
        matchLabel,
        parsed.notes,
        nowIsoTimestamp(),
      ],
    ];
    await purchasingExcelRepository.appendInvoiceAtRow(rowNo, values);
    await emitDomainEvent(
      createDomainEvent("InvoiceCreated", { invoiceNo: invNo, purchaseNo: parsed.purchase_no, matchStatus: matchLabel }, ctx.actorId)
    );
    return { invNo, matchStatus: matchLabel };
  },

  async updatePurchaseStatus(input: unknown, ctx: ServiceContext) {
    assertCan(ctx.user, PERMISSIONS.DATA_EDIT);
    const parsed = updatePurchaseStatusSchema.parse(input);
    const confirmedBy =
      parsed.toStatus === "erhalten" || parsed.toStatus === "abgeholt" ? ctx.actorId : parsed.confirmed_by || "";
    await purchasingExcelRepository.updatePurchaseOrderStatusCells(parsed.excel_row, parsed.toStatus, confirmedBy);
    await writeAudit({
      actorId: ctx.actorId,
      action: AUDIT_ACTIONS.STATUS_UPDATE,
      entityId: parsed.purchase_no,
      projectId: parsed.project_id,
      field: "status",
      before: parsed.fromStatus || "",
      after: parsed.toStatus,
    });
    await emitDomainEvent(
      createDomainEvent(
        "PurchaseOrderStatusUpdated",
        { purchaseNo: parsed.purchase_no, fromStatus: parsed.fromStatus || "", toStatus: parsed.toStatus },
        ctx.actorId
      )
    );
  },
};
