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

/**
 * Separate client for the temporary email-link sign-in. It uses the implicit flow so the
 * link works even when it's opened in a different browser than the one that asked for it.
 */
export const devAuth = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "openly-dev-link" },
});

/** Finish an email-link sign-in: the tokens arrive in the URL fragment. */
export async function consumeLinkTokens() {
  if (typeof window === "undefined" || !window.location.hash.includes("access_token=")) return;
  const q = new URLSearchParams(window.location.hash.slice(1));
  const access_token = q.get("access_token");
  const refresh_token = q.get("refresh_token");
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  if (access_token && refresh_token) await supabase.auth.setSession({ access_token, refresh_token });
}

/** Dev fallback sign-in is only offered when this flag is on (turn it off once X sign-in works). */
export const DEV_LOGIN = process.env.NEXT_PUBLIC_DEV_LOGIN === "1";
