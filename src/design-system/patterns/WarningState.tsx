/**
 * Purpose:
 *   Provides a reusable warning-state pattern.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Use for non-blocking risk/warning communication.
 */
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type WarningStateProps = {
  title?: string;
  message: string;
};

export function WarningState({ title = "Hinweis", message }: WarningStateProps) {
  const t = celliosTheme;
  return (
    <Card style={{ borderColor: t.colors.warning }}>
      <div style={{ display: "grid", gap: t.spacing.xs }}>
        <div style={{ color: t.colors.warning, fontWeight: t.typography.weight.semibold }}>{title}</div>
        <div style={{ color: t.colors.textMuted }}>{message}</div>
      </div>
    </Card>
  );
}

