/**
 * Purpose:
 *   Central role constants and role helpers.
 *
 * Architecture:
 *   Core permissions layer, imported by policy and permission checks.
 *
 * Notes:
 *   UI labels and policy role names are aligned to avoid drift.
 */

import type { AppRole } from "@/src/core/permissions/permission.types";

export const ROLE_ADMIN: AppRole = "Admin";
export const ROLE_EMPLOYEE: AppRole = "Mitarbeiter";
export const ROLE_DEMO: AppRole = "Demo";

export function normalizeRole(value: unknown): AppRole {
  const x = String(value ?? "").toLowerCase().trim();
  if (x === "admin" || x === "leitung") return ROLE_ADMIN;
  if (x === "demo") return ROLE_DEMO;
  return ROLE_EMPLOYEE;
}
