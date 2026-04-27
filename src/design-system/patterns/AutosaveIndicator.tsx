/**
 * Purpose:
 *   Displays autosave state and optional "last saved" timestamp for form drafts.
 *
 * Architecture:
 *   Design-system pattern layer. Reusable across modules with autosave behavior.
 *
 * Notes:
 *   State labels are explicit text, not color-only, for accessibility.
 */
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type AutosaveStatus = "idle" | "unsaved" | "saving" | "saved" | "error";

type AutosaveIndicatorProps = {
  status: AutosaveStatus;
  lastSavedAt?: string | null;
  compact?: boolean;
};

function labelForStatus(status: AutosaveStatus) {
  if (status === "unsaved") return "Nicht gespeichert";
  if (status === "saving") return "Speichert ...";
  if (status === "saved") return "Gespeichert";
  if (status === "error") return "Speichern fehlgeschlagen";
  return "Keine Änderungen";
}

function toneColor(status: AutosaveStatus) {
  const c = celliosTheme.colors;
  if (status === "error") return c.danger;
  if (status === "saving" || status === "unsaved") return c.warning;
  if (status === "saved") return c.success;
  return c.textMuted;
}

export function AutosaveIndicator({ status, lastSavedAt, compact = false }: AutosaveIndicatorProps) {
  const t = celliosTheme;
  const last = lastSavedAt ? new Date(lastSavedAt).toLocaleTimeString("de-DE") : null;
  return (
    <div
      aria-live="polite"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: t.spacing.xs,
        fontSize: compact ? t.typography.size.xs : t.typography.size.sm,
        color: toneColor(status),
      }}
    >
      <span>{labelForStatus(status)}</span>
      {last ? <span style={{ color: t.colors.textMuted }}>· zuletzt {last}</span> : null}
    </div>
  );
}
