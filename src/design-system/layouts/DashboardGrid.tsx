/**
 * Purpose:
 *   Provides a responsive dashboard grid for cards/widgets.
 *
 * Architecture:
 *   Design-system layout layer.
 *
 * Notes:
 *   Uses auto-fit behavior to scale across desktop/tablet widths.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type DashboardGridProps = {
  minColumnWidth?: number;
  children: ReactNode;
};

export function DashboardGrid({ minColumnWidth = 260, children }: DashboardGridProps) {
  const t = celliosTheme;
  return (
    <div
      style={{
        display: "grid",
        gap: t.spacing.md,
        gridTemplateColumns: `repeat(auto-fit, minmax(${minColumnWidth}px, 1fr))`,
      }}
    >
      {children}
    </div>
  );
}

