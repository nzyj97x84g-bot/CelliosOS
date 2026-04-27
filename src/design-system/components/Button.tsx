/**
 * Purpose:
 *   Provides a reusable button component with semantic variants and loading state.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Keep this primitive generic; module-specific semantics belong in module components.
 */
"use client";

import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type ButtonVariant = "default" | "primary" | "danger" | "ghost";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
};

function variantStyle(variant: ButtonVariant): CSSProperties {
  const c = celliosTheme.colors;
  if (variant === "primary") return { background: c.accent, color: "#fff", borderColor: c.accent };
  if (variant === "danger") return { background: c.danger, color: "#fff", borderColor: c.danger };
  if (variant === "ghost") return { background: "transparent", color: c.text, borderColor: c.border };
  return { background: c.surface, color: c.text, borderColor: c.border };
}

export function Button({
  variant = "default",
  loading = false,
  disabled,
  leftIcon,
  rightIcon,
  children,
  style,
  ...props
}: ButtonProps) {
  const t = celliosTheme;
  return (
    <button
      {...props}
      disabled={disabled || loading}
      style={{
        height: 32,
        borderRadius: t.radius.md,
        borderWidth: 1,
        borderStyle: "solid",
        padding: `0 ${t.spacing.md}px`,
        fontSize: t.typography.size.sm,
        fontWeight: t.typography.weight.semibold,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: t.spacing.xs,
        cursor: disabled || loading ? "not-allowed" : "pointer",
        opacity: disabled || loading ? 0.7 : 1,
        ...variantStyle(variant),
        ...style,
      }}
    >
      {leftIcon}
      {loading ? "Lädt..." : children}
      {!loading && rightIcon}
    </button>
  );
}

