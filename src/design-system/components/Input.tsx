/**
 * Purpose:
 *   Standard text input primitive for forms.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Validation logic belongs to form/module layers, not this primitive.
 */
import type { InputHTMLAttributes } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ style, ...props }: InputProps) {
  const t = celliosTheme;
  return (
    <input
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
    />
  );
}

