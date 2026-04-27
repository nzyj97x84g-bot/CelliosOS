/**
 * Purpose:
 *   Renders compact operational statistics in a consistent card style.
 *
 * Architecture:
 *   Design-system pattern layer. Global reusable metric surface.
 *
 * Notes:
 *   Prefer for small numeric highlights with optional context line.
 */
import type { ReactNode } from "react";
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type StatCardProps = {
  label: string;
  value: ReactNode;
  hint?: string;
};

export function StatCard({ label, value, hint }: StatCardProps) {
  const t = celliosTheme;
  return (
    <Card style={{ padding: t.spacing.md }}>
      <div style={{ fontSize: t.typography.size.xs, color: t.colors.textMuted }}>{label}</div>
      <div style={{ marginTop: 4, fontSize: t.typography.size.xl, fontWeight: t.typography.weight.semibold }}>{value}</div>
      {hint ? <div style={{ marginTop: 2, fontSize: t.typography.size.xs, color: t.colors.textMuted }}>{hint}</div> : null}
    </Card>
  );
}
