/**
 * Purpose:
 *   Provides a detail-page layout with main content and context sidebar.
 *
 * Architecture:
 *   Design-system layout layer.
 *
 * Notes:
 *   Helps keep detail pages structurally consistent across modules.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type DetailPageLayoutProps = {
  main: ReactNode;
  aside?: ReactNode;
  asideWidth?: number;
};

export function DetailPageLayout({ main, aside, asideWidth = 320 }: DetailPageLayoutProps) {
  const t = celliosTheme;
  return (
    <div style={{ display: "grid", gridTemplateColumns: aside ? `1fr ${asideWidth}px` : "1fr", gap: t.spacing.md, minWidth: 0 }}>
      <div style={{ minWidth: 0 }}>{main}</div>
      {aside ? <aside style={{ minWidth: 0 }}>{aside}</aside> : null}
    </div>
  );
}

