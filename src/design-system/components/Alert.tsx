/**
 * Purpose:
 *   Displays contextual alert messages with severity tones.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Intended for inline feedback in pages/forms.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type AlertTone = "info" | "success" | "warning" | "danger";

type AlertProps = {
  tone?: AlertTone;
  children: ReactNode;
};

export function Alert({ tone = "info", children }: AlertProps) {
  const c = celliosTheme.colors;
  const t =
    tone === "success"
      ? { bg: c.successSoft, fg: c.success, border: c.success }
      : tone === "warning"
        ? { bg: c.warningSoft, fg: c.warning, border: c.warning }
        : tone === "danger"
          ? { bg: c.dangerSoft, fg: c.danger, border: c.danger }
          : { bg: c.blueSoft, fg: c.blue, border: c.blue };
  return (
    <div style={{ padding: `${celliosTheme.spacing.sm}px ${celliosTheme.spacing.md}px`, borderRadius: celliosTheme.radius.md, border: `1px solid ${t.border}`, background: t.bg, color: t.fg, fontSize: celliosTheme.typography.size.sm }}>
      {children}
    </div>
  );
}

