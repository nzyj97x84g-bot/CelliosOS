/**
 * Purpose:
 *   Provides a lightweight styled table primitive.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Higher-level sorting/filtering/pagination should be implemented in pattern components.
 */
import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type TableProps = {
  headers: string[];
  rows: ReactNode[][];
};

export function Table({ headers, rows }: TableProps) {
  const t = celliosTheme;
  return (
    <div style={{ overflowX: "auto", border: `1px solid ${t.colors.border}`, borderRadius: t.radius.lg }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: t.typography.size.sm }}>
        <thead style={{ background: t.colors.surface }}>
          <tr>
            {headers.map((h) => (
              <th key={h} style={{ textAlign: "left", padding: t.spacing.sm, borderBottom: `1px solid ${t.colors.border}`, color: t.colors.textMuted }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} style={{ padding: t.spacing.sm, borderBottom: `1px solid ${t.colors.border}` }}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

