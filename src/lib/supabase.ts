import { createClient } from "@supabase/supabase-js";

import { SUPABASE_KEY, SUPABASE_URL } from "./supabase-config";
export { SUPABASE_KEY, SUPABASE_URL };

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** Which sign-in providers are switched on in Supabase (public endpoint). */
export async function authProviders(): Promise<Record<string, boolean>> {
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    const j = await r.json();
    return j.external ?? {};
  } catch {
    return {};
  }
}

/** Dev fallback sign-in is only offered when this flag is on (turn it off once X sign-in works). */
export const DEV_LOGIN = process.env.NEXT_PUBLIC_DEV_LOGIN === "1";
