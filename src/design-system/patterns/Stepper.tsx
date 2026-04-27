/**
 * Purpose:
 *   Renders multi-step process progress.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Step logic remains outside this component.
 */
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type StepperProps = {
  steps: string[];
  current: number;
};

export function Stepper({ steps, current }: StepperProps) {
  const t = celliosTheme;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, steps.length)}, minmax(0,1fr))`, gap: t.spacing.sm }}>
      {steps.map((step, idx) => {
        const done = idx < current;
        const active = idx === current;
        return (
          <div key={step} style={{ display: "grid", gap: t.spacing.xs }}>
            <div style={{ height: 6, borderRadius: t.radius.pill, background: done || active ? t.colors.accent : t.colors.border }} />
            <div style={{ fontSize: t.typography.size.sm, color: active ? t.colors.text : t.colors.textMuted }}>{step}</div>
          </div>
        );
      })}
    </div>
  );
}

