/**
 * Purpose:
 *   Provides a generic debounced autosave hook for draft-like form persistence.
 *
 * Architecture:
 *   Shared UI hook layer; delegates persistence to server-side endpoints/actions.
 *
 * Notes:
 *   DSGVO/Security:
 *   - Do not pass secrets in payload.
 *   - Use only authenticated, authorized server paths for persistence.
 *   - Autosave is for drafts/field edits, not critical final actions.
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type AutosaveStatus = "idle" | "unsaved" | "saving" | "saved" | "error";

type AutosavePayload = Record<string, unknown>;

type UseAutosaveOptions = {
  module: string;
  entityType: string;
  entityId?: string | null;
  draftKey: string;
  payload: AutosavePayload;
  enabled?: boolean;
  debounceMs?: number;
  endpoint?: string;
  saveFn?: (input: {
    module: string;
    entityType: string;
    entityId?: string | null;
    draftKey: string;
    payload: AutosavePayload;
  }) => Promise<{ ok: boolean; lastSavedAt?: string }>;
};

export function useAutosave({
  module,
  entityType,
  entityId = null,
  draftKey,
  payload,
  enabled = true,
  debounceMs = 1000,
  endpoint = "/api/autosave/drafts",
  saveFn,
}: UseAutosaveOptions) {
  const [status, setStatus] = useState<AutosaveStatus>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastSerializedRef = useRef<string>("");
  const isMountedRef = useRef(true);

  const serializedPayload = useMemo(() => JSON.stringify(payload ?? {}), [payload]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      const idleTimer = window.setTimeout(() => {
        if (!isMountedRef.current) return;
        setStatus("idle");
        setError(null);
      }, 0);
      return () => {
        window.clearTimeout(idleTimer);
      };
    }

    if (serializedPayload === lastSerializedRef.current) {
      return;
    }

    const unsavedTimer = window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setStatus("unsaved");
      setError(null);
    }, 0);

    const timer = window.setTimeout(async () => {
      try {
        setStatus("saving");

        const input = { module, entityType, entityId, draftKey, payload };
        const result = saveFn
          ? await saveFn(input)
          : await fetch(endpoint, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(input),
            }).then(async (res) => {
              if (!res.ok) return { ok: false };
              const body = (await res.json().catch(() => ({}))) as { lastSavedAt?: string };
              return { ok: true, lastSavedAt: body.lastSavedAt };
            });

        if (!isMountedRef.current) return;

        if (!result.ok) {
          setStatus("error");
          setError("Speichern fehlgeschlagen");
          return;
        }

        lastSerializedRef.current = serializedPayload;
        setLastSavedAt(result.lastSavedAt || new Date().toISOString());
        setStatus("saved");
      } catch {
        if (!isMountedRef.current) return;
        setStatus("error");
        setError("Speichern fehlgeschlagen");
      }
    }, Math.max(800, Math.min(1500, debounceMs)));

    return () => {
      window.clearTimeout(unsavedTimer);
      window.clearTimeout(timer);
    };
  }, [debounceMs, draftKey, enabled, endpoint, entityId, entityType, module, payload, saveFn, serializedPayload]);

  return {
    status,
    lastSavedAt,
    error,
  };
}
