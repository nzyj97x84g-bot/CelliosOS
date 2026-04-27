/**
 * Purpose:
 *   Provides a basic side drawer shell for contextual panels.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Intended for filters/details/actions that should not replace full-page context.
 */
"use client";

import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type DrawerProps = {
  open: boolean;
  title?: string;
  children: ReactNode;
  onClose?: () => void;
  side?: "left" | "right";
};

export function Drawer({ open, title, children, onClose, side = "right" }: DrawerProps) {
  if (!open) return null;
  const t = celliosTheme;
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: t.zIndex.overlay,
        background: "rgba(0,0,0,0.35)",
      }}
      onClick={onClose}
    >
      <aside
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          [side]: 0,
          width: "min(420px, 92vw)",
          background: t.colors.surface,
          borderLeft: side === "right" ? `1px solid ${t.colors.border}` : undefined,
          borderRight: side === "left" ? `1px solid ${t.colors.border}` : undefined,
          padding: t.spacing.lg,
          boxShadow: t.shadows.lg,
          overflowY: "auto",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {title ? <div style={{ fontSize: t.typography.size.lg, fontWeight: t.typography.weight.semibold, marginBottom: t.spacing.md }}>{title}</div> : null}
        {children}
      </aside>
    </div>
  );
}

