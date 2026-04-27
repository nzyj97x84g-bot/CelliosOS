/**
 * Purpose:
 *   Provides a neutral surface container for grouped content.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Use module-specific wrappers for domain semantics.
 */
import type { CSSProperties, HTMLAttributes } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  elevated?: boolean;
};

export function Card({ elevated = false, style, ...props }: CardProps) {
  const t = celliosTheme;
  return (
    <div
      {...props}
      style={{
        background: t.colors.surface,
        color: t.colors.text,
        border: `1px solid ${t.colors.border}`,
        borderRadius: t.radius.lg,
        padding: t.spacing.lg,
        boxShadow: elevated ? t.shadows.md : t.shadows.none,
        ...((style || {}) as CSSProperties),
      }}
    />
  );
}

