/**
 * Purpose:
 *   Standard multiline text input primitive.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Keep behavior native; higher-level autosize or validation belongs elsewhere.
 */
import type { TextareaHTMLAttributes } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Textarea({ style, ...props }: TextareaProps) {
  const t = celliosTheme;
  return (
    <textarea
      {...props}
      style={{
        width: "100%",
        minHeight: 88,
        borderRadius: t.radius.md,
        border: `1px solid ${t.colors.border}`,
        background: t.colors.background,
        color: t.colors.text,
        padding: `${t.spacing.sm}px`,
        fontSize: t.typography.size.sm,
        resize: "vertical",
        ...style,
      }}
    />
  );
}

