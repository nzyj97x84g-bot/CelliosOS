/**
 * Purpose:
 *   Provides centralized access to default feature-flag definitions.
 *
 * Architecture:
 *   Core feature-flag repository abstraction (in-memory for transition phase).
 *
 * Notes:
 *   Can be replaced later by database-backed storage without API contract changes.
 */
import type { FeatureFlagKey, FeatureFlagState } from "@/src/core/feature-flags/featureFlag.types";

const DEFAULT_FLAGS: FeatureFlagState[] = [
  { key: "purchasing.v2", enabled: true, description: "Enables modular purchasing flow rollout." },
  { key: "purchasing.invoiceMatching", enabled: true, description: "Enables invoice matching UI and checks." },
  { key: "scenarioPlanning", enabled: false, description: "Controls scenario planning module rollout." },
  { key: "ai.copilot", enabled: false, description: "Controls AI copilot entry points." },
  { key: "documents.onedrive", enabled: false, description: "Controls OneDrive document integration." },
  { key: "admin.advancedPermissions", enabled: false, description: "Controls advanced admin permission tooling." },
];

export function listFeatureFlags(): FeatureFlagState[] {
  return [...DEFAULT_FLAGS];
}

export function getFeatureFlag(key: FeatureFlagKey): FeatureFlagState | undefined {
  return DEFAULT_FLAGS.find((flag) => flag.key === key);
}

