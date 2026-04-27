/**
 * Purpose:
 *   Provides a standardized audit timeline visualization.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Timeline entries should come from server-side audited records.
 */
import { Badge } from "@/src/design-system/components/Badge";
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type AuditItem = {
  id: string;
  action: string;
  actor?: string;
  at?: string;
  detail?: string;
};

type AuditTimelineProps = {
  items: AuditItem[];
};

export function AuditTimeline({ items }: AuditTimelineProps) {
  const t = celliosTheme;
  return (
    <Card>
      {items.map((item) => (
        <div key={item.id} style={{ padding: `${t.spacing.sm}px 0`, borderBottom: `1px solid ${t.colors.border}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: t.spacing.sm }}>
            <Badge tone="info">{item.action}</Badge>
            <span style={{ fontSize: t.typography.size.xs, color: t.colors.textSubtle }}>{item.at || ""}</span>
          </div>
          <div style={{ fontSize: t.typography.size.sm, marginTop: t.spacing.xs }}>
            {item.actor ? `${item.actor} · ` : ""}
            {item.detail || ""}
          </div>
        </div>
      ))}
      {items.length === 0 ? <div style={{ color: t.colors.textMuted }}>No audit entries.</div> : null}
    </Card>
  );
}

