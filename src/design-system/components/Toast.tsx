/**
 * Purpose:
 *   Provides a compact toast presentation primitive.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Queue/lifecycle management should be handled by higher-level state containers.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type ToastProps = {
  title?: string;
  children?: ReactNode;
};

export function Toast({ title, children }: ToastProps) {
  const t = celliosTheme;
  return (
    <div
      style={{
        minWidth: 240,
        maxWidth: 420,
        padding: t.spacing.md,
        borderRadius: t.radius.lg,
        border: `1px solid ${t.colors.border}`,
        background: t.colors.surface,
        boxShadow: t.shadows.md,
      }}
    >
      {title ? <div style={{ fontWeight: t.typography.weight.semibold, marginBottom: t.spacing.xs }}>{title}</div> : null}
      <div style={{ fontSize: t.typography.size.sm, color: t.colors.textMuted }}>{children}</div>
    </div>
  );
}

