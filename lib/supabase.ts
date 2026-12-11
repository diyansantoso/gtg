import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

/** true bila kredensial Supabase valid; bila false aplikasi MODE DEMO. */
export const isSupabaseConfigured: boolean = Boolean(
  SUPABASE_URL && SUPABASE_URL.startsWith("http") && !SUPABASE_URL.includes("your-project-ref") &&
  SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.includes("your-anon")
);

let client: SupabaseClient | null = null;
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}
