/**
 * Purpose:
 *   Provides a basic modal dialog shell.
 *
 * Architecture:
 *   Design-system component layer.
 *
 * Notes:
 *   Focus trapping can be added in a later hardening step.
 */
"use client";

import type { ReactNode } from "react";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";
import { Card } from "@/src/design-system/components/Card";

type ModalProps = {
  open: boolean;
  title?: string;
  children: ReactNode;
  onClose?: () => void;
};

export function Modal({ open, title, children, onClose }: ModalProps) {
  if (!open) return null;
  const t = celliosTheme;
  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: t.zIndex.modal,
        background: "rgba(0,0,0,0.45)",
        display: "grid",
        placeItems: "center",
        padding: t.spacing.lg,
      }}
      onClick={onClose}
    >
      <Card style={{ width: "min(720px, 100%)" }} onClick={(e) => e.stopPropagation()}>
        {title ? <div style={{ fontSize: t.typography.size.lg, fontWeight: t.typography.weight.semibold, marginBottom: t.spacing.md }}>{title}</div> : null}
        {children}
      </Card>
    </div>
  );
}

