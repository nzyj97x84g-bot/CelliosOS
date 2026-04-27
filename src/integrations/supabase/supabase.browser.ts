/**
 * Purpose:
 *   Browser-side Supabase client entrypoint.
 *
 * Architecture:
 *   Integration layer. Client-safe usage only.
 *
 * Notes:
 *   Do not import service-role credentials in this file.
 */

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error("Missing Supabase browser env (NEXT_PUBLIC_SUPABASE_URL/NEXT_PUBLIC_SUPABASE_ANON_KEY).");
}

export const supabaseBrowser = createClient(url, anonKey);
