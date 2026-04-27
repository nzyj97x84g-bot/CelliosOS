/**
 * Purpose:
 *   Conditionally renders content based on permission state with optional fallback.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   UI permission gates are UX helpers and do not replace server-side authorization.
 */
import type { ReactNode } from "react";

type PermissionGateProps = {
  allowed: boolean;
  children: ReactNode;
  fallback?: ReactNode;
};

export function PermissionGate({ allowed, children, fallback = null }: PermissionGateProps) {
  return <>{allowed ? children : fallback}</>;
}

