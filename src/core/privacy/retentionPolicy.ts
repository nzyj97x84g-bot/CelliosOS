/**
 * Purpose:
 *   Defines retention policy contracts and baseline rules for privacy-critical entities.
 *
 * Architecture:
 *   Core privacy layer. Used by future jobs/services that enforce retention.
 *
 * Notes:
 *   Retention values are baseline defaults and must be aligned with legal review.
 */
import type { RetentionRule } from "@/src/core/privacy/privacy.types";

export const DEFAULT_RETENTION_RULES: RetentionRule[] = [
  {
    entity: "purchase_requests",
    dataClass: "financial",
    retentionDays: 3650,
    legalBasis: "Commercial and tax documentation obligations",
    actionAfterRetention: "archive",
  },
  {
    entity: "purchase_orders",
    dataClass: "financial",
    retentionDays: 3650,
    legalBasis: "Commercial and tax documentation obligations",
    actionAfterRetention: "archive",
  },
  {
    entity: "audit_events",
    dataClass: "confidential",
    retentionDays: 3650,
    legalBasis: "Security and compliance traceability",
    actionAfterRetention: "archive",
  },
  {
    entity: "user_profiles",
    dataClass: "personal",
    retentionDays: 1095,
    legalBasis: "Account lifecycle and access control",
    actionAfterRetention: "anonymize",
  },
];

export function getRetentionRule(entity: string): RetentionRule | undefined {
  return DEFAULT_RETENTION_RULES.find((rule) => rule.entity === entity);
}

export function isRetentionExpired(createdAtIso: string, retentionDays: number, now = new Date()): boolean {
  const createdAt = new Date(createdAtIso);
  if (Number.isNaN(createdAt.getTime())) return false;
  const cutoff = new Date(createdAt.getTime() + retentionDays * 24 * 60 * 60 * 1000);
  return cutoff <= now;
}

