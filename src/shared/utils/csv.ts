/**
 * Purpose:
 *   Shared CSV construction and download helpers for client-side exports.
 *
 * Architecture:
 *   Shared utility layer. UI may call these helpers; no domain logic allowed here.
 *
 * Notes:
 *   CSV escaping is centralized to avoid subtle export inconsistencies.
 */

export function escapeCsvValue(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  return [headers.join(","), ...rows.map((row) => row.map(escapeCsvValue).join(","))].join("\n");
}

export function downloadCsv(content: string, filename: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
