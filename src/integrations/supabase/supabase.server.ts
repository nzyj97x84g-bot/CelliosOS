/**
 * Purpose:
 *   Server-side Supabase client factory using public anon credentials.
 *
 * Architecture:
 *   Integration layer for server runtime code without admin privileges.
 *
 * Notes:
 *   This client is safe for server tasks that should still honor RLS.
 */

import { createClient } from "@supabase/supabase-js";

export function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error("Missing Supabase server env (NEXT_PUBLIC_SUPABASE_URL/NEXT_PUBLIC_SUPABASE_ANON_KEY).");
  return createClient(url, anonKey);
}
