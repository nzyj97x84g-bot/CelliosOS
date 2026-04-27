/**
 * Purpose:
 *   Provides reusable anonymization helpers for personal and sensitive datasets.
 *
 * Architecture:
 *   Core privacy layer. Pure helper functions, independent from storage adapters.
 *
 * Notes:
 *   Anonymization strategy must preserve analytical utility while removing identity.
 */
import type { DataClass } from "@/src/core/privacy/privacy.types";

function maskEmail(value: string): string {
  const [local, domain] = String(value || "").split("@");
  if (!local || !domain) return "";
  return `${local.slice(0, 1)}***@${domain}`;
}

function maskName(value: string): string {
  const x = String(value || "").trim();
  if (!x) return "";
  return `${x.slice(0, 1)}***`;
}

export function anonymizeValue(value: unknown, dataClass: DataClass): unknown {
  if (value == null) return value;
  if (dataClass === "public" || dataClass === "internal") return value;
  if (dataClass === "financial") return "[financial-redacted]";
  if (dataClass === "strategic") return "[strategic-redacted]";
  return "[redacted]";
}

export function anonymizeRecord(
  record: Record<string, unknown>,
  classification: Record<string, DataClass>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.keys(record).forEach((key) => {
    const value = record[key];
    const dataClass = classification[key] || "internal";
    if (key.toLowerCase().includes("email")) {
      out[key] = maskEmail(String(value || ""));
      return;
    }
    if (key.toLowerCase().includes("name")) {
      out[key] = maskName(String(value || ""));
      return;
    }
    out[key] = anonymizeValue(value, dataClass);
  });
  return out;
}

