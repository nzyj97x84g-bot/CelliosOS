/**
 * Purpose:
 *   Renders breadcrumb navigation for deep page hierarchy context.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Navigation handling is delegated to parent via optional callbacks.
 */
import { Fragment } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

export type BreadcrumbItem = {
  label: string;
  onClick?: () => void;
};

type BreadcrumbProps = {
  items: BreadcrumbItem[];
};

export function Breadcrumb({ items }: BreadcrumbProps) {
  const t = celliosTheme;
  return (
    <nav aria-label="Breadcrumb">
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", alignItems: "center", gap: t.spacing.xs, fontSize: t.typography.size.sm }}>
        {items.map((item, index) => (
          <Fragment key={`${item.label}-${index}`}>
            {index > 0 ? <li style={{ color: t.colors.textSubtle }}>/</li> : null}
            <li>
              {item.onClick ? (
                <button type="button" onClick={item.onClick} style={{ border: 0, background: "transparent", padding: 0, color: t.colors.accent, cursor: "pointer" }}>
                  {item.label}
                </button>
              ) : (
                <span style={{ color: t.colors.text }}>{item.label}</span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}

