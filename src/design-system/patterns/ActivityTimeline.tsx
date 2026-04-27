/**
 * Purpose:
 *   Renders chronological activity entries with compact metadata and status.
 *
 * Architecture:
 *   Design-system pattern layer. Global reusable audit/activity view.
 *
 * Notes:
 *   Works for generic module activities and lightweight audit views.
 */
import type { ReactNode } from "react";
import { Card } from "@/src/design-system/components/Card";
import { StatusBadge } from "@/src/design-system/patterns/StatusBadge";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type ActivityItem = {
  id: string;
  title: string;
  detail?: string;
  timestamp?: string;
  status?: string;
  meta?: ReactNode;
};

type ActivityTimelineProps = {
  title?: string;
  items: ActivityItem[];
};

export function ActivityTimeline({ title = "Aktivitäten", items }: ActivityTimelineProps) {
  const t = celliosTheme;
  return (
    <Card>
      <div style={{ display: "grid", gap: t.spacing.sm }}>
        <div style={{ fontWeight: t.typography.weight.semibold }}>{title}</div>
        {items.map((item) => (
          <div key={item.id} style={{ display: "grid", gap: 4, paddingBottom: t.spacing.sm, borderBottom: `1px solid ${t.colors.border}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: t.spacing.sm }}>
              <div style={{ fontWeight: t.typography.weight.semibold }}>{item.title}</div>
              {item.status ? <StatusBadge status={item.status} /> : null}
            </div>
            {item.detail ? <div style={{ color: t.colors.textMuted, fontSize: t.typography.size.sm }}>{item.detail}</div> : null}
            <div style={{ display: "flex", justifyContent: "space-between", color: t.colors.textMuted, fontSize: t.typography.size.xs }}>
              <span>{item.timestamp || "—"}</span>
              <span>{item.meta || ""}</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
