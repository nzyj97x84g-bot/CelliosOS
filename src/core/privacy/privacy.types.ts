/**
 * Purpose:
 *   Defines shared privacy and DSGVO domain types used across modules.
 *
 * Architecture:
 *   Core privacy layer. Pure types and contracts, no framework/runtime coupling.
 *
 * Notes:
 *   These types prepare retention, anonymization and data-subject request flows.
 */

export type DataClass =
  | "public"
  | "internal"
  | "confidential"
  | "personal"
  | "sensitive_personal"
  | "financial"
  | "strategic";

export type ProcessingPurpose =
  | "operations"
  | "legal_obligation"
  | "contract"
  | "security"
  | "finance"
  | "analytics"
  | "support";

export type DataFieldClassification = {
  field: string;
  dataClass: DataClass;
  purpose: ProcessingPurpose;
  containsPersonalData: boolean;
  aiAllowed: boolean;
};

export type RetentionRule = {
  entity: string;
  dataClass: DataClass;
  retentionDays: number;
  legalBasis: string;
  actionAfterRetention: "delete" | "anonymize" | "archive";
};

export type DataSubjectRequestType = "export" | "delete" | "anonymize";

export type DataSubjectRequest = {
  requestId: string;
  subjectId: string;
  type: DataSubjectRequestType;
  requestedAt: string;
  requestedBy: string;
};

export type GdprExportPayload = {
  subjectId: string;
  generatedAt: string;
  records: Record<string, unknown[]>;
};

