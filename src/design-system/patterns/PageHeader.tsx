/**
 * Purpose:
 *   Renders a consistent page-level header with title, subtitle and actions.
 *
 * Architecture:
 *   Design-system pattern layer. Global reusable page pattern.
 *
 * Notes:
 *   Use for module start sections to improve structure and orientation.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  meta?: ReactNode;
  actions?: ReactNode;
};

export function PageHeader({ title, subtitle, meta, actions }: PageHeaderProps) {
  const t = celliosTheme;
  return (
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: t.spacing.md, flexWrap: "wrap" }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={{ margin: 0, fontSize: t.typography.size.xxl, fontWeight: t.typography.weight.semibold }}>{title}</h1>
        {subtitle ? <p style={{ margin: `${t.spacing.xs}px 0 0`, color: t.colors.textMuted }}>{subtitle}</p> : null}
        {meta ? <div style={{ marginTop: t.spacing.xs }}>{meta}</div> : null}
      </div>
      {actions ? <div style={{ display: "flex", gap: t.spacing.sm, flexWrap: "wrap" }}>{actions}</div> : null}
    </header>
  );
}
