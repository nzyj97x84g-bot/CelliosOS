/**
 * Purpose:
 *   Provides a reusable empty-state pattern with primary action.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Keep messages action-oriented and domain-specific via props.
 */
import type { ReactNode } from "react";
import { Button } from "@/src/design-system/components/Button";
import { Card } from "@/src/design-system/components/Card";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type EmptyStateProps = {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
};

export function EmptyState({ title, description, actionLabel, onAction, icon }: EmptyStateProps) {
  const t = celliosTheme;
  return (
    <Card style={{ textAlign: "center" }}>
      <div style={{ display: "grid", gap: t.spacing.sm, justifyItems: "center" }}>
        {icon}
        <div style={{ fontWeight: t.typography.weight.semibold }}>{title}</div>
        {description ? <div style={{ color: t.colors.textMuted, maxWidth: 520 }}>{description}</div> : null}
        {actionLabel ? <Button variant="primary" onClick={onAction}>{actionLabel}</Button> : null}
      </div>
    </Card>
  );
}

