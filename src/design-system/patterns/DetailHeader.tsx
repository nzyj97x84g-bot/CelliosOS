/**
 * Purpose:
 *   Provides a consistent detail-page header with metadata and actions.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Keep entity-specific formatting in caller code.
 */
import type { ReactNode } from "react";
import { Badge } from "@/src/design-system/components/Badge";
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type DetailHeaderProps = {
  title: string;
  subtitle?: string;
  statusLabel?: string;
  actions?: ReactNode;
};

export function DetailHeader({ title, subtitle, statusLabel, actions }: DetailHeaderProps) {
  const t = celliosTheme;
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", gap: t.spacing.md, flexWrap: "wrap" }}>
        <div>
          <div style={{ display: "flex", gap: t.spacing.sm, alignItems: "center", flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: t.typography.size.xl }}>{title}</h2>
            {statusLabel ? <Badge tone="info">{statusLabel}</Badge> : null}
          </div>
          {subtitle ? <div style={{ color: t.colors.textMuted, marginTop: t.spacing.xs }}>{subtitle}</div> : null}
        </div>
        <div style={{ display: "flex", gap: t.spacing.sm, flexWrap: "wrap" }}>{actions}</div>
      </div>
    </Card>
  );
}

