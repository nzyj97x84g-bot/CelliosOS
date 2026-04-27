/**
 * Purpose:
 *   Provides a standard page layout frame with optional header/actions.
 *
 * Architecture:
 *   Design-system layout layer.
 *
 * Notes:
 *   Suitable for most list/detail pages in modules.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type PageShellProps = {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
};

export function PageShell({ title, subtitle, actions, children }: PageShellProps) {
  const t = celliosTheme;
  return (
    <section style={{ display: "grid", gap: t.spacing.lg }}>
      {(title || subtitle || actions) ? (
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: t.spacing.md, flexWrap: "wrap" }}>
          <div>
            {title ? <h1 style={{ margin: 0, fontSize: t.typography.size.xxl, fontWeight: t.typography.weight.semibold }}>{title}</h1> : null}
            {subtitle ? <p style={{ margin: `${t.spacing.xs}px 0 0`, color: t.colors.textMuted }}>{subtitle}</p> : null}
          </div>
          {actions ? <div style={{ display: "flex", gap: t.spacing.sm, flexWrap: "wrap" }}>{actions}</div> : null}
        </header>
      ) : null}
      <div>{children}</div>
    </section>
  );
}

