/**
 * Purpose:
 *   Central feature-flag accessor for controlled rollout of upcoming modules.
 *
 * Architecture:
 *   Core feature layer. Can be used by services and UI composition.
 *
 * Notes:
 *   Feature flags never replace permission checks.
 */
import { getFeatureFlag } from "@/src/core/feature-flags/featureFlag.repository";
import type { FeatureFlagKey, FeatureFlagUser } from "@/src/core/feature-flags/featureFlag.types";

function normalizeRole(value: unknown): string {
  return String(value || "").trim().toLowerCase();
}

/**
 * Role-level rollout policy for transition phase.
 * Explicit user overrides still take precedence.
 */
function isRoleAllowedForFlag(role: string, flag: FeatureFlagKey): boolean {
  if (flag === "admin.advancedPermissions") return role === "admin" || role === "leitung";
  if (flag === "ai.copilot") return role === "admin" || role === "leitung";
  return true;
}

export function isFeatureEnabled(user: FeatureFlagUser | unknown, flag: FeatureFlagKey): boolean {
  const f = getFeatureFlag(flag);
  if (!f || !f.enabled) return false;

  const u = (user || {}) as FeatureFlagUser;
  const override = u.featureFlags?.[flag];
  if (typeof override === "boolean") return override;

  return isRoleAllowedForFlag(normalizeRole(u.role), flag);
}

