/**
 * Purpose:
 *   Provides a module-specific page wrapper with optional sub-navigation.
 *
 * Architecture:
 *   Design-system layout layer.
 *
 * Notes:
 *   Keeps module pages visually consistent while preserving module autonomy.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";
import { PageShell } from "@/src/design-system/layouts/PageShell";

type ModulePageProps = {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  subNavigation?: ReactNode;
  children: ReactNode;
};

export function ModulePage({ title, subtitle, actions, subNavigation, children }: ModulePageProps) {
  const t = celliosTheme;
  return (
    <PageShell title={title} subtitle={subtitle} actions={actions}>
      <div style={{ display: "grid", gap: t.spacing.md }}>
        {subNavigation ? <div>{subNavigation}</div> : null}
        <div>{children}</div>
      </div>
    </PageShell>
  );
}

