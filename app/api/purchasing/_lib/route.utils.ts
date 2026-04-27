/**
 * Purpose:
 *   Shared helpers for purchasing API route authentication, response formatting and mapping.
 *
 * Architecture:
 *   API helper layer for route handlers only.
 *
 * Notes:
 *   All routes should return the same `{ ok, data|error }` contract.
 */
import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { createSupabaseAdminClient } from "@/src/integrations/supabase/supabase.admin";
import { normalizeRole } from "@/src/core/permissions/roles";

type ApiErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INTEGRATION_ERROR"
  | "INTERNAL_ERROR";

export type PurchasingRequestContext = {
  user: { role: string; userPerms?: Record<string, boolean>; demoPerms?: Record<string, boolean> };
  actorId: string;
  projects: Array<{ id: string; name?: string }>;
};

const USER_PROFILE_TABLE = "user_profiles";

function getBearerToken(req: NextRequest): string | null {
  const header = req.headers.get("authorization") || "";
  if (!header.toLowerCase().startsWith("bearer ")) return null;
  return header.slice(7).trim() || null;
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(code: ApiErrorCode, message: string, status: number) {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export function toObjectRows(rows: unknown[][]) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const header = (rows[0] || []).map((h) => String(h || "").trim());
  return rows
    .slice(1)
    .filter((row) => Array.isArray(row) && row.some((v) => String(v || "").trim() !== ""))
    .map((row, i) => {
      const rec: Record<string, unknown> = { excel_row: i + 2 };
      header.forEach((key, idx) => {
        rec[key] = row[idx] ?? "";
      });
      return rec;
    });
}

export async function requirePurchasingContext(req: NextRequest): Promise<PurchasingRequestContext> {
  const accessToken = getBearerToken(req);
  if (!accessToken) {
    throw Object.assign(new Error("Missing bearer token."), { code: "UNAUTHORIZED" });
  }

  const admin = createSupabaseAdminClient();
  const userRes = await admin.auth.getUser(accessToken);
  if (userRes.error || !userRes.data.user) {
    throw Object.assign(new Error("Invalid user session."), { code: "UNAUTHORIZED" });
  }

  const userId = userRes.data.user.id;
  const profileRes = await admin
    .from(USER_PROFILE_TABLE)
    .select("role,permissions")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileRes.error) {
    throw Object.assign(new Error("Failed to load user role profile."), { code: "INTEGRATION_ERROR" });
  }

  const projectsRes = await admin.from("projects").select("id,name");
  const projects = Array.isArray(projectsRes.data) ? projectsRes.data : [];

  return {
    actorId: userId,
    user: {
      role: normalizeRole(profileRes.data?.role),
      userPerms: typeof profileRes.data?.permissions === "object" ? (profileRes.data.permissions as Record<string, boolean>) : {},
      demoPerms: {},
    },
    projects,
  };
}

export function mapErrorToResponse(error: unknown) {
  if (error instanceof ZodError) {
    return fail("VALIDATION_ERROR", error.issues.map((x) => x.message).join("; "), 400);
  }

  const message = error instanceof Error ? error.message : "Unexpected error";
  const code = (error as { code?: string })?.code;
  if (code === "UNAUTHORIZED") return fail("UNAUTHORIZED", message, 401);
  if (message.startsWith("FORBIDDEN")) return fail("FORBIDDEN", "You are not allowed to perform this action.", 403);
  if (code === "INTEGRATION_ERROR") return fail("INTEGRATION_ERROR", message, 502);
  if (message.includes("not found")) return fail("NOT_FOUND", message, 404);
  return fail("INTERNAL_ERROR", message, 500);
}
