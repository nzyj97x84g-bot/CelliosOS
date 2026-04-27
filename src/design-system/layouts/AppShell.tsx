/**
 * Purpose:
 *   Provides the top-level application shell layout with optional sidebar/topbar slots.
 *
 * Architecture:
 *   Design-system layout layer.
 *
 * Notes:
 *   This is a presentational shell only and contains no business logic.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type AppShellProps = {
  sidebar?: ReactNode;
  topbar?: ReactNode;
  children: ReactNode;
};

export function AppShell({ sidebar, topbar, children }: AppShellProps) {
  const t = celliosTheme;
  return (
    <div
      style={{
        minHeight: "100vh",
        background: t.colors.background,
        color: t.colors.text,
        display: "grid",
        gridTemplateColumns: sidebar ? "240px 1fr" : "1fr",
      }}
    >
      {sidebar ? <aside style={{ borderRight: `1px solid ${t.colors.border}` }}>{sidebar}</aside> : null}
      <div style={{ minWidth: 0, display: "grid", gridTemplateRows: topbar ? "56px 1fr" : "1fr" }}>
        {topbar ? <header style={{ borderBottom: `1px solid ${t.colors.border}` }}>{topbar}</header> : null}
        <main style={{ padding: t.spacing.lg }}>{children}</main>
      </div>
    </div>
  );
}

