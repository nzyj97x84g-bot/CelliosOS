/**
 * Purpose:
 *   Provides a structured settings layout with navigation and content pane.
 *
 * Architecture:
 *   Design-system layout layer.
 *
 * Notes:
 *   Designed for admin/settings pages where section switching is common.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type SettingsSection = {
  id: string;
  label: string;
  active?: boolean;
  onClick?: () => void;
};

type SettingsLayoutProps = {
  sections: SettingsSection[];
  content: ReactNode;
};

export function SettingsLayout({ sections, content }: SettingsLayoutProps) {
  const t = celliosTheme;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: t.spacing.md, minWidth: 0 }}>
      <nav style={{ border: `1px solid ${t.colors.border}`, borderRadius: t.radius.lg, padding: t.spacing.sm, background: t.colors.surface }}>
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            onClick={section.onClick}
            style={{
              width: "100%",
              height: 34,
              marginBottom: t.spacing.xs,
              border: `1px solid ${section.active ? t.colors.accent : t.colors.border}`,
              borderRadius: t.radius.md,
              background: section.active ? t.colors.blueSoft : "transparent",
              color: section.active ? t.colors.accent : t.colors.text,
              textAlign: "left",
              padding: `0 ${t.spacing.sm}px`,
              cursor: "pointer",
            }}
          >
            {section.label}
          </button>
        ))}
      </nav>
      <div style={{ minWidth: 0 }}>{content}</div>
    </div>
  );
}

