/**
 * Purpose:
 *   Provides a two-pane layout for side-by-side content.
 *
 * Architecture:
 *   Design-system layout layer.
 *
 * Notes:
 *   Intended for master-detail or editor-preview screens.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type SplitPaneProps = {
  left: ReactNode;
  right: ReactNode;
  leftWidth?: string;
};

export function SplitPane({ left, right, leftWidth = "1fr" }: SplitPaneProps) {
  const t = celliosTheme;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `${leftWidth} 1fr`, gap: t.spacing.md, minWidth: 0 }}>
      <div style={{ minWidth: 0 }}>{left}</div>
      <div style={{ minWidth: 0 }}>{right}</div>
    </div>
  );
}

