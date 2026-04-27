/**
 * Purpose:
 *   Maps raw Supabase errors to safe, normalized application errors.
 *
 * Architecture:
 *   Core persistence error-mapping helper for repository layer.
 *
 * Notes:
 *   Never forward raw provider error payloads directly to end users.
 */

export type MappedSupabaseError = {
  code: string;
  message: string;
  status?: number;
};

export function mapSupabaseError(error: unknown): MappedSupabaseError {
  if (!error || typeof error !== "object") {
    return { code: "PERSISTENCE_UNKNOWN", message: "Unbekannter Persistenzfehler." };
  }

  const maybe = error as { code?: string; message?: string; status?: number };
  const code = maybe.code || "PERSISTENCE_ERROR";
  const status = maybe.status;

  if (code === "23505") {
    return { code: "PERSISTENCE_CONFLICT", message: "Datensatz existiert bereits.", status };
  }

  if (code === "42501") {
    return { code: "PERSISTENCE_FORBIDDEN", message: "Keine Berechtigung für diese Operation.", status };
  }

  if (code === "22P02") {
    return { code: "PERSISTENCE_VALIDATION", message: "Ungültige Eingabedaten.", status };
  }

  return {
    code,
    message: "Persistenzoperation fehlgeschlagen.",
    status,
  };
}
