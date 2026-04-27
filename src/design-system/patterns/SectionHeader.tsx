/**
 * Purpose:
 *   Standardizes section headers inside cards, tables and panel blocks.
 *
 * Architecture:
 *   Design-system pattern layer. Global reusable sub-header pattern.
 *
 * Notes:
 *   Keeps typography/actions alignment consistent across modules.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type SectionHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
};

export function SectionHeader({ title, description, actions }: SectionHeaderProps) {
  const t = celliosTheme;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: t.spacing.sm, flexWrap: "wrap", marginBottom: t.spacing.sm }}>
      <div>
        <div style={{ fontSize: t.typography.size.lg, fontWeight: t.typography.weight.semibold }}>{title}</div>
        {description ? <div style={{ fontSize: t.typography.size.sm, color: t.colors.textMuted }}>{description}</div> : null}
      </div>
      {actions ? <div style={{ display: "flex", gap: t.spacing.xs, flexWrap: "wrap" }}>{actions}</div> : null}
    </div>
  );
}
