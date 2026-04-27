/**
 * Purpose:
 *   Shared formatting helpers for monetary and compact number outputs.
 *
 * Architecture:
 *   Shared utility layer. Safe for import from UI and domain helpers.
 *
 * Notes:
 *   Existing in-page formatting is intentionally not replaced in phase 1.
 */

import { MONTH_LABELS_DE } from "@/src/shared/constants/app";

export function formatCurrencyEUR(value: number): string {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(value || 0);
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value == null) return "—";
  const a = Math.abs(value);
  if (a >= 1e6) return `${value < 0 ? "-" : ""}${(a / 1e6).toFixed(1).replace(".0", "")}M`;
  if (a >= 1e3) return `${value < 0 ? "-" : ""}${(a / 1e3).toFixed(1).replace(".0", "")}k`;
  return Math.round(value).toString();
}

export function formatCompactEuro(value: number | null | undefined): string {
  return `${formatCompactNumber(value)} €`;
}

export function monthLabel(index: number, startYear = 2026, startMonth = 0): string {
  return `${MONTH_LABELS_DE[(startMonth + index) % 12]} ${startYear + Math.floor((startMonth + index) / 12)}`;
}

export function monthShort(index: number, startMonth = 0): string {
  return MONTH_LABELS_DE[(startMonth + index) % 12];
}
