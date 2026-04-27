/**
 * Purpose:
 *   Provides a compact saved-views selector pattern for data-heavy screens.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Persistence of views is handled outside this component.
 */
import type { ReactNode } from "react";
import { Tabs, type TabItem } from "@/src/design-system/components/Tabs";

type SavedViewsProps = {
  views: TabItem[];
  value: string;
  onChange: (id: string) => void;
  rightActions?: ReactNode;
};

export function SavedViews({ views, value, onChange, rightActions }: SavedViewsProps) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <Tabs items={views} value={value} onChange={onChange} />
      {rightActions}
    </div>
  );
}

