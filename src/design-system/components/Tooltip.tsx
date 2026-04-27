/**
 * Purpose:
 *   Provides a simple hover/focus tooltip for compact contextual hints.
 *
 * Architecture:
 *   Design-system component layer. Global reusable primitive.
 *
 * Notes:
 *   This is intentionally lightweight and non-portal for predictable embedding.
 */
"use client";

import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type TooltipProps = {
  label: string;
  children: ReactNode;
};

export function Tooltip({ label, children }: TooltipProps) {
  const t = celliosTheme;
  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <span className="ds-tooltip-trigger" tabIndex={0} style={{ display: "inline-flex" }}>
        {children}
      </span>
      <span
        role="tooltip"
        className="ds-tooltip-content"
        style={{
          position: "absolute",
          bottom: "calc(100% + 6px)",
          left: "50%",
          transform: "translateX(-50%)",
          minWidth: 120,
          maxWidth: 280,
          padding: `${t.spacing.xs}px ${t.spacing.sm}px`,
          borderRadius: t.radius.md,
          border: `1px solid ${t.colors.border}`,
          background: t.colors.surface,
          color: t.colors.text,
          fontSize: t.typography.size.xs,
          lineHeight: 1.35,
          opacity: 0,
          pointerEvents: "none",
          transition: "opacity 120ms ease",
          zIndex: t.zIndex.tooltip,
          boxShadow: t.shadows.sm,
          whiteSpace: "normal",
        }}
      >
        {label}
      </span>
      <style>{`
        .ds-tooltip-trigger:hover + .ds-tooltip-content,
        .ds-tooltip-trigger:focus + .ds-tooltip-content {
          opacity: 1;
        }
      `}</style>
    </span>
  );
}
