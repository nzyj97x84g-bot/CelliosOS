/**
 * Purpose:
 *   Provides a reusable topbar container for global actions and context.
 *
 * Architecture:
 *   Design-system layout layer.
 *
 * Notes:
 *   Keeps global controls visually consistent across modules.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type TopbarProps = {
  left?: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
};

export function Topbar({ left, center, right }: TopbarProps) {
  const t = celliosTheme;
  return (
    <div
      style={{
        height: "100%",
        display: "grid",
        gridTemplateColumns: "1fr auto 1fr",
        alignItems: "center",
        gap: t.spacing.md,
        padding: `0 ${t.spacing.lg}px`,
        background: t.colors.surface,
      }}
    >
      <div style={{ justifySelf: "start" }}>{left}</div>
      <div style={{ justifySelf: "center" }}>{center}</div>
      <div style={{ justifySelf: "end", display: "flex", alignItems: "center", gap: t.spacing.sm }}>{right}</div>
    </div>
  );
}

