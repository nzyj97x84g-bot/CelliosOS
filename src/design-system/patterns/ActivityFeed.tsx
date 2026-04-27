/**
 * Purpose:
 *   Displays chronological activity entries.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Input is preformatted by caller to remain domain-agnostic.
 */
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type ActivityItem = {
  id: string;
  title: string;
  detail?: string;
  at?: string;
};

type ActivityFeedProps = {
  items: ActivityItem[];
};

export function ActivityFeed({ items }: ActivityFeedProps) {
  const t = celliosTheme;
  return (
    <Card>
      {items.map((item) => (
        <div key={item.id} style={{ padding: `${t.spacing.sm}px 0`, borderBottom: `1px solid ${t.colors.border}` }}>
          <div style={{ fontWeight: t.typography.weight.semibold }}>{item.title}</div>
          {item.detail ? <div style={{ color: t.colors.textMuted, fontSize: t.typography.size.sm }}>{item.detail}</div> : null}
          {item.at ? <div style={{ color: t.colors.textSubtle, fontSize: t.typography.size.xs }}>{item.at}</div> : null}
        </div>
      ))}
      {items.length === 0 ? <div style={{ color: t.colors.textMuted }}>No activities yet.</div> : null}
    </Card>
  );
}

