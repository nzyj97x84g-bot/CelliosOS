/**
 * Purpose:
 *   Provides a reusable sidebar navigation container.
 *
 * Architecture:
 *   Design-system layout layer.
 *
 * Notes:
 *   Navigation state and routing decisions are supplied by consuming modules/apps.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type SidebarItem = {
  id: string;
  label: string;
  active?: boolean;
  onClick?: () => void;
  icon?: ReactNode;
};

type SidebarProps = {
  title?: string;
  items: SidebarItem[];
  footer?: ReactNode;
};

export function Sidebar({ title, items, footer }: SidebarProps) {
  const t = celliosTheme;
  return (
    <nav style={{ height: "100%", display: "grid", gridTemplateRows: "auto 1fr auto", background: t.colors.surface }}>
      <div style={{ padding: t.spacing.lg, fontWeight: t.typography.weight.semibold }}>{title || "Navigation"}</div>
      <div style={{ padding: t.spacing.sm, display: "grid", gap: t.spacing.xs, alignContent: "start" }}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            style={{
              height: 34,
              borderRadius: t.radius.md,
              border: `1px solid ${item.active ? t.colors.accent : t.colors.border}`,
              background: item.active ? t.colors.blueSoft : "transparent",
              color: item.active ? t.colors.accent : t.colors.text,
              display: "flex",
              alignItems: "center",
              gap: t.spacing.sm,
              padding: `0 ${t.spacing.sm}px`,
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>
      {footer ? <div style={{ borderTop: `1px solid ${t.colors.border}`, padding: t.spacing.sm }}>{footer}</div> : null}
    </nav>
  );
}

