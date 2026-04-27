/**
 * Purpose:
 *   Shared date helpers for UI date formatting and local export utilities.
 *
 * Architecture:
 *   Shared utility layer. Reusable by components and module helpers.
 *
 * Notes:
 *   Keep deterministic conversion logic here to avoid duplicated inline date code.
 */

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function nowIsoTimestamp(): string {
  return new Date().toISOString();
}

export function formatIcsUtc(dateLike: unknown): string {
  const d = dateLike instanceof Date && !Number.isNaN(dateLike.getTime()) ? dateLike : new Date();
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function toDatetimeLocalValue(dateLike: unknown): string {
  const d = dateLike instanceof Date && !Number.isNaN(dateLike.getTime()) ? dateLike : new Date();
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${mo}-${da}T${h}:${mi}`;
}
