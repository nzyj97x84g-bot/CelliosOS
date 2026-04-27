/**
 * Purpose:
 *   Server-only Supabase admin client using service role key.
 *
 * Architecture:
 *   Integration layer for privileged server operations.
 *
 * Notes:
 *   Never import this module in client code. Service role key must remain server-only.
 */

import { createClient } from "@supabase/supabase-js";

export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) throw new Error("Missing Supabase admin env (NEXT_PUBLIC_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY).");
  return createClient(url, serviceRoleKey);
}
