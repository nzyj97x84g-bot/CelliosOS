/**
 * Purpose:
 *   Provides audit persistence helpers using existing Graph Excel API endpoints.
 *
 * Architecture:
 *   Core audit repository adapter. Uses integration routes and hides row/append details.
 *
 * Notes:
 *   This is a transitional repository for the current Excel-backed audit storage.
 */

import type { AuditPersistenceTarget } from "@/src/core/audit/audit.types";

type Json = Record<string, unknown>;

export async function appendAuditRow(target: AuditPersistenceTarget, rowValues: unknown[]): Promise<void> {
  const readAudit = await fetch("/api/graph/excel/read", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ worksheet: target.worksheet, range: "A1:H4000" }),
  });
  const auditJson = (await readAudit.json()) as Json;
  const auditRows = Array.isArray(auditJson?.values) ? (auditJson.values as unknown[][]) : [];
  const auditEmpty = auditRows.length === 0 || auditRows.every((r) => !Array.isArray(r) || r.every((v) => String(v || "").trim() === ""));

  if (auditEmpty) {
    await fetch("/api/graph/excel/write", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ worksheet: target.worksheet, range: "A1:H1", values: [target.headers] }),
    });
  }

  const auditRowNo = auditEmpty ? 2 : auditRows.length + 1;
  await fetch("/api/graph/excel/write", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ worksheet: target.worksheet, range: `A${auditRowNo}:H${auditRowNo}`, values: [rowValues] }),
  });
}
