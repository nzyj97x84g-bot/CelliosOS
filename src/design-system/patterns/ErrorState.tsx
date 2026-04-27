/**
 * Purpose:
 *   Provides a reusable error-state pattern with optional retry action.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Error details should remain user-safe and non-sensitive.
 */
import { Button } from "@/src/design-system/components/Button";
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type ErrorStateProps = {
  title?: string;
  message: string;
  onRetry?: () => void;
};

export function ErrorState({ title = "Ein Fehler ist aufgetreten", message, onRetry }: ErrorStateProps) {
  const t = celliosTheme;
  return (
    <Card style={{ borderColor: t.colors.danger }}>
      <div style={{ display: "grid", gap: t.spacing.sm }}>
        <div style={{ color: t.colors.danger, fontWeight: t.typography.weight.semibold }}>{title}</div>
        <div style={{ color: t.colors.textMuted }}>{message}</div>
        {onRetry ? <div><Button onClick={onRetry}>Erneut versuchen</Button></div> : null}
      </div>
    </Card>
  );
}

