/**
 * Purpose:
 *   Provides shared data classification types for privacy and DSGVO-by-design controls.
 *
 * Architecture:
 *   Core privacy layer. Importable from modules and services.
 *
 * Notes:
 *   Phase-1 skeleton. Entity-level mappings are added incrementally in module migrations.
 */
import type { DataClass, DataFieldClassification } from "@/src/core/privacy/privacy.types";

export type EntityDataClassification = Record<string, DataClass>;

/**
 * Purchasing baseline classification used for current module hardening.
 * The mapping can be extended as fields evolve.
 */
export const purchasingDataClassification: EntityDataClassification = {
  purchase_no: "internal",
  project_id: "internal",
  supplier: "internal",
  description: "internal",
  amount: "financial",
  currency: "internal",
  purchased_at: "internal",
  confirmed_by: "personal",
  notes: "confidential",
};

/**
 * User profile baseline classification to support access decisions and exports.
 */
export const userProfileDataClassification: EntityDataClassification = {
  user_id: "personal",
  email: "personal",
  display_name: "personal",
  role: "internal",
  permissions: "confidential",
};

export function classifyField(
  entityClassification: EntityDataClassification,
  field: string
): DataClass {
  return entityClassification[field] || "internal";
}

export function classifyFields(
  entity: string,
  entityClassification: EntityDataClassification
): DataFieldClassification[] {
  return Object.keys(entityClassification).map((field) => {
    const dataClass = entityClassification[field];
    const containsPersonalData = dataClass === "personal" || dataClass === "sensitive_personal";
    return {
      field: `${entity}.${field}`,
      dataClass,
      purpose: entity === "purchasing" ? "operations" : "contract",
      containsPersonalData,
      aiAllowed: !["sensitive_personal", "financial", "strategic"].includes(dataClass),
    };
  });
}
