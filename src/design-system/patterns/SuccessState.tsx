/**
 * Purpose:
 *   Provides a reusable success-state pattern.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Use for completion confirmations or successful setup flows.
 */
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type SuccessStateProps = {
  title?: string;
  message: string;
};

export function SuccessState({ title = "Erfolgreich", message }: SuccessStateProps) {
  const t = celliosTheme;
  return (
    <Card style={{ borderColor: t.colors.success }}>
      <div style={{ display: "grid", gap: t.spacing.xs }}>
        <div style={{ color: t.colors.success, fontWeight: t.typography.weight.semibold }}>{title}</div>
        <div style={{ color: t.colors.textMuted }}>{message}</div>
      </div>
    </Card>
  );
}

