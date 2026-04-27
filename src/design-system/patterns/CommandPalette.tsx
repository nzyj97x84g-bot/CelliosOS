/**
 * Purpose:
 *   Provides a lightweight command palette shell.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Command execution is provided by callers.
 */
"use client";

import { useMemo, useState } from "react";
import { Input } from "@/src/design-system/components/Input";
import { Modal } from "@/src/design-system/components/Modal";
import { celliosTheme } from "@/src/design-system/theme/celliosTheme";

type CommandItem = {
  id: string;
  label: string;
  keywords?: string[];
  onSelect: () => void;
};

type CommandPaletteProps = {
  open: boolean;
  commands: CommandItem[];
  onClose: () => void;
};

export function CommandPalette({ open, commands, onClose }: CommandPaletteProps) {
  const [q, setQ] = useState("");
  const t = celliosTheme;
  const filtered = useMemo(() => {
    const x = q.trim().toLowerCase();
    if (!x) return commands;
    return commands.filter((c) => [c.label, ...(c.keywords || [])].join(" ").toLowerCase().includes(x));
  }, [commands, q]);

  return (
    <Modal open={open} title="Befehle" onClose={onClose}>
      <div style={{ display: "grid", gap: t.spacing.sm }}>
        <Input placeholder="Befehl suchen..." value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ maxHeight: 320, overflowY: "auto", border: `1px solid ${t.colors.border}`, borderRadius: t.radius.md }}>
          {filtered.map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              onClick={() => {
                cmd.onSelect();
                onClose();
              }}
              style={{
                width: "100%",
                height: 34,
                textAlign: "left",
                padding: `0 ${t.spacing.sm}px`,
                border: 0,
                borderBottom: `1px solid ${t.colors.border}`,
                background: "transparent",
                color: t.colors.text,
                cursor: "pointer",
              }}
            >
              {cmd.label}
            </button>
          ))}
          {filtered.length === 0 ? <div style={{ padding: t.spacing.sm, color: t.colors.textMuted }}>Keine Treffer.</div> : null}
        </div>
      </div>
    </Modal>
  );
}

