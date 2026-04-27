/**
 * Purpose:
 *   Central action identifiers used by permission checks.
 *
 * Architecture:
 *   Core permissions constants layer.
 *
 * Notes:
 *   Keep action keys stable because they are referenced across services and UI.
 */

import type { PermissionAction } from "@/src/core/permissions/permission.types";

export const PERMISSIONS = {
  TAB_VIEW: "tab.view" as PermissionAction,
  DATA_EDIT: "data.edit" as PermissionAction,
  WI_MODE: "wi.mode" as PermissionAction,
  PURCHASING_REQUEST_APPROVE: "purchasing.request.approve" as PermissionAction,
  PURCHASING_REQUEST_REJECT: "purchasing.request.reject" as PermissionAction,
  ADMIN_USERS_MANAGE: "admin.users.manage" as PermissionAction,
};
