/**
 * Purpose:
 *   Implements central permission-policy evaluation.
 *
 * Architecture:
 *   Core permissions policy layer used by can/assertCan.
 *
 * Notes:
 *   Server-side checks are mandatory for protected operations. UI checks are UX only.
 */

import { PERMISSIONS } from "@/src/core/permissions/permissions";
import { normalizeRole, ROLE_ADMIN, ROLE_DEMO, ROLE_EMPLOYEE } from "@/src/core/permissions/roles";
import type { PermissionAction, PermissionContext, PermissionUser } from "@/src/core/permissions/permission.types";

const DEFAULT_EMPLOYEE_PERMS: Record<string, boolean> = {
  dash: true, kpi: true, cash: true, sales: false, buy: true, cap: false, proj: true, fund: false, risk: true, ai: true, survey: false, onedrive: false, set: true, editData: false, wiMode: false,
};
const DEFAULT_ADMIN_PERMS: Record<string, boolean> = {
  dash: true, kpi: true, cash: true, sales: true, buy: true, cap: true, proj: true, fund: true, risk: true, ai: true, survey: true, onedrive: true, set: true, editData: true, wiMode: true,
};
const DEFAULT_DEMO_PERMS: Record<string, boolean> = {
  dash: true, kpi: true, cash: true, sales: true, buy: true, cap: true, proj: true, fund: true, risk: true, ai: true, survey: true, onedrive: true, set: true, editData: true, wiMode: true,
};

function effectivePerms(user: PermissionUser): Record<string, boolean> {
  const role = normalizeRole(user?.role);
  if (role === ROLE_ADMIN) return { ...DEFAULT_ADMIN_PERMS, ...(user?.userPerms || {}) };
  if (role === ROLE_DEMO) return { ...DEFAULT_DEMO_PERMS, ...(user?.demoPerms || {}) };
  return { ...DEFAULT_EMPLOYEE_PERMS, ...(user?.userPerms || {}) };
}

export function evaluatePermission(user: PermissionUser, action: PermissionAction, context: PermissionContext = {}): boolean {
  const role = normalizeRole(user?.role);
  if (role === ROLE_ADMIN) return true;
  const perms = effectivePerms(user || {});

  if (action === PERMISSIONS.TAB_VIEW) return !!perms[`${context.tabId || ""}`];
  if (action === PERMISSIONS.DATA_EDIT) return !!perms.editData;
  if (action === PERMISSIONS.WI_MODE) return !!perms.wiMode;
  if (action === PERMISSIONS.ADMIN_USERS_MANAGE) return false;
  if (action === PERMISSIONS.PURCHASING_REQUEST_APPROVE || action === PERMISSIONS.PURCHASING_REQUEST_REJECT) {
    return role === ROLE_EMPLOYEE ? false : !!perms.buy;
  }
  return false;
}
