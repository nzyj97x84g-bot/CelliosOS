/**
 * Purpose:
 *   Central audit constants and action labels.
 *
 * Architecture:
 *   Core audit constants for consistent action naming and headers.
 *
 * Notes:
 *   Purchasing currently persists to the `Einkauf_Audit` worksheet.
 */

export const AUDIT_ACTIONS = {
  CREATE: "CREATE",
  STATUS_UPDATE: "STATUS_UPDATE",
  REQ_CREATE: "REQ_CREATE",
  REQ_STATUS: "REQ_STATUS",
} as const;

export const PURCHASING_AUDIT_HEADERS = ["at", "action", "purchase_no", "project_id", "field", "old_value", "new_value", "by"];
export const PURCHASING_AUDIT_WORKSHEET = "Einkauf_Audit";
