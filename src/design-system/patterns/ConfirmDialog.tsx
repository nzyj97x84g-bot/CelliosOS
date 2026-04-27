/**
 * Purpose:
 *   Provides a standardized confirmation dialog for critical actions.
 *
 * Architecture:
 *   Design-system pattern layer composed with modal/button primitives.
 *
 * Notes:
 *   Keep destructive action wording explicit in callers.
 */
import { Button } from "@/src/design-system/components/Button";
import { Modal } from "@/src/design-system/components/Modal";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Bestätigen",
  cancelLabel = "Abbrechen",
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const t = celliosTheme;
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <div style={{ display: "grid", gap: t.spacing.md }}>
        <div style={{ color: t.colors.textMuted }}>{message}</div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: t.spacing.sm }}>
          <Button onClick={onCancel}>{cancelLabel}</Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

