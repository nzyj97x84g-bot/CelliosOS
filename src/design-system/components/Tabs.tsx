/**
 * Purpose:
 *   Provides a minimal tab navigation primitive.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   State is controlled by parent to keep this primitive composable.
 */
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

export type TabItem = { id: string; label: string };

type TabsProps = {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
};

export function Tabs({ items, value, onChange }: TabsProps) {
  const t = celliosTheme;
  return (
    <div style={{ display: "flex", gap: t.spacing.xs, flexWrap: "wrap" }}>
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            style={{
              height: 30,
              borderRadius: t.radius.md,
              border: `1px solid ${active ? t.colors.accent : t.colors.border}`,
              background: active ? t.colors.blueSoft : t.colors.surface,
              color: active ? t.colors.accent : t.colors.text,
              padding: `0 ${t.spacing.sm}px`,
              fontSize: t.typography.size.sm,
              cursor: "pointer",
            }}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

