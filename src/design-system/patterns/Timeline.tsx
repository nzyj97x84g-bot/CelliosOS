/**
 * Purpose:
 *   Renders generic timeline steps with optional metadata.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Use for process/event visualization where strict audit semantics are not needed.
 */
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type TimelineItem = {
  id: string;
  label: string;
  meta?: string;
};

type TimelineProps = {
  items: TimelineItem[];
};

export function Timeline({ items }: TimelineProps) {
  const t = celliosTheme;
  return (
    <Card>
      <div style={{ display: "grid", gap: t.spacing.sm }}>
        {items.map((item, i) => (
          <div key={item.id} style={{ display: "grid", gridTemplateColumns: "18px 1fr", gap: t.spacing.sm }}>
            <div style={{ display: "grid", justifyItems: "center" }}>
              <span style={{ width: 10, height: 10, borderRadius: 999, background: t.colors.accent, marginTop: 4 }} />
              {i < items.length - 1 ? <span style={{ width: 1, background: t.colors.border, flex: 1 }} /> : null}
            </div>
            <div>
              <div style={{ fontWeight: t.typography.weight.semibold }}>{item.label}</div>
              {item.meta ? <div style={{ fontSize: t.typography.size.sm, color: t.colors.textMuted }}>{item.meta}</div> : null}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

