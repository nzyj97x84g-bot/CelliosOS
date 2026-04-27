/**
 * Purpose:
 *   Provides a global search input pattern with result list rendering.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Search backend/data source is supplied by caller.
 */
"use client";

import type { ReactNode } from "react";
import { Input } from "@/src/design-system/components/Input";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type GlobalSearchProps = {
  value: string;
  onChange: (value: string) => void;
  results?: ReactNode;
  placeholder?: string;
};

export function GlobalSearch({ value, onChange, results, placeholder = "Suche..." }: GlobalSearchProps) {
  const t = celliosTheme;
  return (
    <div style={{ display: "grid", gap: t.spacing.xs }}>
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      {results ? <div style={{ border: `1px solid ${t.colors.border}`, borderRadius: t.radius.md, background: t.colors.surface }}>{results}</div> : null}
    </div>
  );
}

