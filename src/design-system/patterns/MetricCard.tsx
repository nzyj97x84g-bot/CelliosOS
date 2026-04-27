/**
 * Purpose:
 *   Displays headline business metrics with optional trend and status marker.
 *
 * Architecture:
 *   Design-system pattern layer. Global reusable executive metric card.
 *
 * Notes:
 *   Use for dashboard/KPI overviews where quick scanning is required.
 */
import type { ReactNode } from "react";
import { Card } from "@/src/design-system/components/Card";
import { StatusBadge } from "@/src/design-system/patterns/StatusBadge";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type MetricCardProps = {
  title: string;
  value: ReactNode;
  trend?: string;
  status?: string;
};

export function MetricCard({ title, value, trend, status }: MetricCardProps) {
  const t = celliosTheme;
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: t.spacing.sm }}>
        <div>
          <div style={{ fontSize: t.typography.size.sm, color: t.colors.textMuted }}>{title}</div>
          <div style={{ marginTop: 4, fontSize: t.typography.size.xxl, fontWeight: t.typography.weight.semibold }}>{value}</div>
          {trend ? <div style={{ marginTop: 2, fontSize: t.typography.size.xs, color: t.colors.textMuted }}>{trend}</div> : null}
        </div>
        {status ? <StatusBadge status={status} /> : null}
      </div>
    </Card>
  );
}
