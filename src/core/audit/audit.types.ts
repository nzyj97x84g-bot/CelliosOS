/**
 * Purpose:
 *   Shared audit domain types for centralized audit operations.
 *
 * Architecture:
 *   Core audit layer types, used by service and repository adapters.
 *
 * Notes:
 *   This focuses on a generic audit payload and keeps persistence abstract.
 */

export type AuditRecordInput = {
  actorId?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
  at?: string;
};

export type AuditPersistenceTarget = {
  worksheet: string;
  headers: string[];
};
