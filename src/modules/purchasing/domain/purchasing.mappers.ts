/**
 * Purpose:
 *   Maps raw Excel rows to purchasing domain-like objects.
 *
 * Architecture:
 *   Purchasing domain mapper layer (pure, framework-independent).
 *
 * Notes:
 *   This is a transition mapper utility to reduce duplicated inline mapping logic.
 */

export function mapRowsWithHeader<T extends Record<string, unknown>>(
  rows: unknown[][],
  mapFn: (row: unknown[], headerIndex: (key: string) => number, rowIndex: number) => T
): T[] {
  if (!Array.isArray(rows) || rows.length <= 1) return [];
  const header = (rows[0] || []).map((x) => String(x || "").trim().toLowerCase());
  const idx = (k: string) => header.indexOf(k);
  return rows
    .slice(1)
    .filter((r) => Array.isArray(r) && r.some((v) => String(v || "").trim() !== ""))
    .map((r, i) => mapFn(r, idx, i));
}
