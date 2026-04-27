/**
 * Purpose:
 *   Canonical permission-related shared types.
 *
 * Architecture:
 *   Core permissions layer, consumed by policy engine and call sites.
 *
 * Notes:
 *   This is intentionally small and can be extended with resource-specific types.
 */

export type AppRole = "Admin" | "Mitarbeiter" | "Demo";

export type PermissionAction =
  | "tab.view"
  | "data.edit"
  | "wi.mode"
  | "purchasing.request.approve"
  | "purchasing.request.reject"
  | "admin.users.manage";

export type PermissionContext = {
  tabId?: string;
  [key: string]: unknown;
};

export type PermissionUser = {
  role?: AppRole | string;
  userPerms?: Record<string, boolean>;
  demoPerms?: Record<string, boolean>;
};
