/**
 * Purpose:
 *   Standard select/dropdown primitive for forms.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Option source and validation are handled by consuming layers.
 */
import type { SelectHTMLAttributes } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export function Select({ style, children, ...props }: SelectProps) {
  const t = celliosTheme;
  return (
    <select
      {...props}
      style={{
        width: "100%",
        height: 32,
        borderRadius: t.radius.md,
        border: `1px solid ${t.colors.border}`,
        background: t.colors.background,
        color: t.colors.text,
        padding: `0 ${t.spacing.sm}px`,
        fontSize: t.typography.size.sm,
        ...style,
      }}
    >
      {children}
    </select>
  );
}

