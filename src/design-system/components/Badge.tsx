/**
 * Purpose:
 *   Displays compact status or metadata labels.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Keep color semantics generic and reusable.
 */
import type { HTMLAttributes } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
};

function toneStyle(tone: BadgeTone) {
  const c = celliosTheme.colors;
  if (tone === "info") return { bg: c.blueSoft, fg: c.blue };
  if (tone === "success") return { bg: c.successSoft, fg: c.success };
  if (tone === "warning") return { bg: c.warningSoft, fg: c.warning };
  if (tone === "danger") return { bg: c.dangerSoft, fg: c.danger };
  return { bg: c.surface, fg: c.text };
}

export function Badge({ tone = "neutral", style, ...props }: BadgeProps) {
  const t = celliosTheme;
  const s = toneStyle(tone);
  return (
    <span
      {...props}
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: 20,
        padding: `0 ${t.spacing.sm}px`,
        borderRadius: t.radius.pill,
        fontSize: t.typography.size.xs,
        fontWeight: t.typography.weight.semibold,
        background: s.bg,
        color: s.fg,
        border: `1px solid ${t.colors.border}`,
        ...style,
      }}
    />
  );
}

