/**
 * Purpose:
 *   Defines shared persistence contracts used across repositories and services.
 *
 * Architecture:
 *   Core cross-cutting layer for database persistence concerns.
 *
 * Notes:
 *   Keep these types domain-agnostic; module specifics belong in modules.
 */

export type RequestContext = {
  userId?: string;
  organizationId?: string;
  requestId?: string;
  userRole?: string;
};

export type PersistenceEntity = {
  id: string;
  created_at: string;
  updated_at: string;
  created_by?: string | null;
  updated_by?: string | null;
};

export type AuditMetadata = {
  actorId?: string;
  action: string;
  resource: string;
  resourceId?: string;
  reason?: string;
};

export type AutosaveDraft = PersistenceEntity & {
  user_id: string;
  module: string;
  entity_type: string;
  entity_id?: string | null;
  draft_key: string;
  payload: Record<string, unknown>;
  status: "active" | "discarded";
  last_saved_at: string;
};
