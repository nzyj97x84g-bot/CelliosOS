/**
 * Purpose:
 *   Defines the central audit recording interface for mutating and sensitive operations.
 *
 * Architecture:
 *   Core layer service. Module services call this abstraction instead of writing audit directly.
 *
 * Notes:
 *   Current persistence uses Excel-backed repository and can later be swapped out.
 */

import { appendAuditRow } from "@/src/core/audit/audit.repository";
import type { AuditPersistenceTarget, AuditRecordInput } from "@/src/core/audit/audit.types";
import { nowIsoTimestamp } from "@/src/shared/utils/date";

export async function recordAudit(input: AuditRecordInput, target: AuditPersistenceTarget): Promise<void> {
  const row = [
    input.at || nowIsoTimestamp(),
    input.action,
    input.entityId || "",
    String(input.metadata?.project_id || ""),
    String(input.metadata?.field || "*"),
    input.before == null ? "" : typeof input.before === "string" ? input.before : JSON.stringify(input.before),
    input.after == null ? "" : typeof input.after === "string" ? input.after : JSON.stringify(input.after),
    input.actorId || "",
  ];
  await appendAuditRow(target, row);
}
