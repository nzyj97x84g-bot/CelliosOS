/**
 * Purpose:
 *   Provides a standardized horizontal filter/action bar container.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Individual filters are supplied by the caller.
 */
import type { ReactNode } from "react";
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type FilterBarProps = {
  left?: ReactNode;
  right?: ReactNode;
};

export function FilterBar({ left, right }: FilterBarProps) {
  const t = celliosTheme;
  return (
    <Card style={{ padding: t.spacing.sm }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: t.spacing.sm, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", gap: t.spacing.sm, flexWrap: "wrap" }}>{left}</div>
        <div style={{ display: "flex", gap: t.spacing.sm, flexWrap: "wrap" }}>{right}</div>
      </div>
    </Card>
  );
}

