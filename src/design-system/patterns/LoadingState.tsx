/**
 * Purpose:
 *   Provides a reusable loading placeholder state.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Keep this simple; skeleton variants can be introduced later.
 */
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type LoadingStateProps = {
  label?: string;
};

export function LoadingState({ label = "Lade Daten..." }: LoadingStateProps) {
  const t = celliosTheme;
  return (
    <Card>
      <div style={{ color: t.colors.textMuted, fontSize: t.typography.size.sm }}>{label}</div>
    </Card>
  );
}

