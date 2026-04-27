/**
 * Purpose:
 *   Provides a reusable enterprise table pattern with optional toolbar/actions slot.
 *
 * Architecture:
 *   Design-system pattern layer composed from base components.
 *
 * Notes:
 *   Sorting/filtering state is intentionally controlled by caller.
 */
import type { ReactNode } from "react";
import { Card } from "@/src/design-system/components/Card";
import { Table } from "@/src/design-system/components/Table";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type DataTableProps = {
  title?: string;
  toolbar?: ReactNode;
  headers: string[];
  rows: ReactNode[][];
  emptyState?: ReactNode;
};

export function DataTable({ title, toolbar, headers, rows, emptyState }: DataTableProps) {
  const t = celliosTheme;
  return (
    <Card>
      {(title || toolbar) ? (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: t.spacing.sm, marginBottom: t.spacing.sm }}>
          <div style={{ fontSize: t.typography.size.lg, fontWeight: t.typography.weight.semibold }}>{title}</div>
          {toolbar}
        </div>
      ) : null}
      {rows.length > 0 ? <Table headers={headers} rows={rows} /> : (emptyState || <div style={{ color: t.colors.textMuted }}>No data.</div>)}
    </Card>
  );
}

