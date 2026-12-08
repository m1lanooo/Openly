/** Server-side reads for link previews. Uses the public key, so it only ever sees public data. */
import { SUPABASE_KEY, SUPABASE_URL } from "./supabase-config";

async function get<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      next: { revalidate: 60 },
    });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

export type PublicProfile = { id: string; handle: string; name: string; bio: string; avatar_url: string | null };
export type PublicNote = { id: string; owner_id: string; folder_id: string; html: string; updated_at: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HANDLE = /^[A-Za-z0-9_]{1,30}$/;

export async function getProfile(handle: string) {
  if (!HANDLE.test(handle)) return null;
  const rows = await get<PublicProfile[]>(`profiles?select=id,handle,name,bio,avatar_url&handle=eq.${encodeURIComponent(handle)}&limit=1`);
  return rows?.[0] ?? null;
}

export async function getPublicNote(id: string) {
  if (!UUID.test(id)) return null;
  const rows = await get<PublicNote[]>(`notes?select=id,owner_id,folder_id,html,updated_at&id=eq.${id}&visibility=eq.public&limit=1`);
  return rows?.[0] ?? null;
}

export async function getPublicFolderName(id: string) {
  if (!UUID.test(id)) return null;
  const rows = await get<{ name: string }[]>(`folders?select=name&id=eq.${id}&visibility=eq.public&limit=1`);
  return rows?.[0]?.name ?? null;
}
