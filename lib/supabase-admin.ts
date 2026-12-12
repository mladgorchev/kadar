import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Server-side Supabase client with the secret key (full access). Null when Supabase isn't configured. */
let admin: SupabaseClient | null | undefined;

export function getAdmin(): SupabaseClient | null {
  if (admin !== undefined) return admin;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  admin = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  return admin;
}
