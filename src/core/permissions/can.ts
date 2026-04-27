/**
 * Purpose:
 *   Central permission helper entrypoint for server and UI permission checks.
 *
 * Architecture:
 *   Core layer. May be imported by module services, route handlers and UI wrappers.
 *
 * Notes:
 *   This uses the shared policy engine and should be reused by services and routes.
 */

import { evaluatePermission } from "@/src/core/permissions/policyEngine";
import type { PermissionAction, PermissionContext, PermissionUser } from "@/src/core/permissions/permission.types";

export function can(user: PermissionUser | unknown, action: PermissionAction, resource?: PermissionContext): boolean {
  return evaluatePermission((user || {}) as PermissionUser, action, resource);
}

export function assertCan(user: PermissionUser | unknown, action: PermissionAction, resource?: PermissionContext): void {
  if (!can(user, action, resource)) {
    throw new Error(`FORBIDDEN: ${action}`);
  }
}
