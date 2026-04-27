/**
 * Purpose:
 *   Defines canonical feature-flag contracts used by core and modules.
 *
 * Architecture:
 *   Core feature-flag layer with pure types only.
 *
 * Notes:
 *   Feature flags control rollout only and must not replace permissions.
 */

export type FeatureFlagKey =
  | "purchasing.v2"
  | "purchasing.invoiceMatching"
  | "scenarioPlanning"
  | "ai.copilot"
  | "documents.onedrive"
  | "admin.advancedPermissions";

export type FeatureFlagState = {
  key: FeatureFlagKey;
  enabled: boolean;
  description: string;
};

export type FeatureFlagUser = {
  id?: string;
  role?: string;
  featureFlags?: Partial<Record<FeatureFlagKey, boolean>>;
};

