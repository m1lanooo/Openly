/**
 * Data layer: loads what the viewer may see from Supabase and pushes the
 * signed-in user's own changes back. Access rules live in the database
 * (row-level security), so this code can only ever read what Postgres allows.
 */
import { supabase } from "./supabase";
import type { AppState, Folder, Follows, Note, User } from "./types";

/* ---------------- row <-> app mapping ---------------- */

type ProfileRow = { id: string; handle: string; name: string; bio: string; location: string | null; avatar_url: string | null; x_id: string | null; is_dev: boolean; created_at: string };
type FolderRow = { id: string; owner_id: string; name: string; visibility: "public" | "private"; sort_order: number; created_at: string };
type NoteRow = { id: string; owner_id: string; folder_id: string; html: string; visibility: "public" | "private"; pinned: boolean; created_at: string; updated_at: string; meaningful_at: string };

const t = (s: string) => new Date(s).getTime();
const iso = (n: number) => new Date(n).toISOString();

export const toUser = (r: ProfileRow): User => ({
  id: r.id, handle: r.handle, name: r.name || r.handle, bio: r.bio ?? "", location: r.location ?? undefined,
  avatarUrl: r.avatar_url, xId: r.x_id, isDev: r.is_dev, joinedAt: t(r.created_at),
});
export const toFolder = (r: FolderRow): Folder => ({
  id: r.id, ownerId: r.owner_id, name: r.name, visibility: r.visibility, order: r.sort_order, createdAt: t(r.created_at),
});
export const toNote = (r: NoteRow): Note => ({
  id: r.id, ownerId: r.owner_id, folderId: r.folder_id, html: r.html, visibility: r.visibility, pinned: r.pinned,
  createdAt: t(r.created_at), updatedAt: t(r.updated_at), meaningfulAt: t(r.meaningful_at),
});
const folderRow = (f: Folder) => ({ id: f.id, owner_id: f.ownerId, name: f.name, visibility: f.visibility, sort_order: f.order, created_at: iso(f.createdAt) });
const noteRow = (n: Note) => ({
  id: n.id, owner_id: n.ownerId, folder_id: n.folderId, html: n.html, visibility: n.visibility, pinned: n.pinned,
  created_at: iso(n.createdAt), updated_at: iso(n.updatedAt),
});

const PROFILE = "id,handle,name,bio,location,avatar_url,x_id,is_dev,created_at";
const NOTE = "id,owner_id,folder_id,html,visibility,pinned,created_at,updated_at,meaningful_at";
const FOLDER = "id,owner_id,name,visibility,sort_order,created_at";

function check<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/* ---------------- loading ---------------- */

export type Mine = {
  me: User;
  folders: Folder[];
  notes: Note[];
  follows: Follows;
  bookmarks: string[];
  blocked: string[];
  reported: string[];
  settings: Pick<AppState, "onboarding" | "confirmedPublic" | "digest">;
};

/** Everything that belongs to the signed-in user. */
export async function loadMine(userId: string): Promise<Mine | null> {
  // A brand-new account's profile is created by a database trigger; retry briefly if it isn't there yet.
  let prof: ProfileRow | null = null;
  for (let i = 0; i < 5 && !prof; i++) {
    prof = check(await supabase.from("profiles").select(PROFILE).eq("id", userId).maybeSingle()) as ProfileRow | null;
    if (!prof) await new Promise((r) => setTimeout(r, 400));
  }
  if (!prof) return null;
  const [folders, notes, follows, bookmarks, blocks, settings] = await Promise.all([
    supabase.from("folders").select(FOLDER).eq("owner_id", userId),
    supabase.from("notes").select(NOTE).eq("owner_id", userId).order("updated_at", { ascending: false }),
    supabase.from("follows").select("kind,target_id").eq("user_id", userId),
    supabase.from("bookmarks").select("note_id").eq("user_id", userId),
    supabase.from("blocks").select("blocked_id").eq("user_id", userId),
    supabase.from("user_settings").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  const f: Follows = { users: [], folders: [], notes: [] };
  for (const r of check(follows) as { kind: keyof Follows; target_id: string }[]) f[r.kind]?.push(r.target_id);
  const st = check(settings) as { onboarding: boolean; confirmed_public: boolean; digest_on: boolean; digest_day: string; digest_email: string } | null;
  return {
    me: toUser(prof),
    folders: (check(folders) as FolderRow[]).map(toFolder),
    notes: (check(notes) as NoteRow[]).map(toNote),
    follows: f,
    bookmarks: (check(bookmarks) as { note_id: string }[]).map((r) => r.note_id),
    blocked: (check(blocks) as { blocked_id: string }[]).map((r) => r.blocked_id),
    reported: [],
    settings: {
      onboarding: st?.onboarding ?? false,
      confirmedPublic: st?.confirmed_public ?? false,
      digest: { on: st?.digest_on ?? false, day: st?.digest_day ?? "Sunday", email: st?.digest_email ?? "" },
    },
  };
}

export type Public = { users: User[]; folders: Folder[]; notes: Note[] };

/** Public content for Explore and Following. RLS only returns notes whose note AND folder are public. */
export async function loadPublic(follows?: Follows): Promise<Public> {
  const [users, folders, notes] = await Promise.all([
    supabase.from("profiles").select(PROFILE).order("created_at", { ascending: false }).limit(500),
    supabase.from("folders").select(FOLDER).eq("visibility", "public").limit(3000),
    supabase.from("notes").select(NOTE).eq("visibility", "public").order("meaningful_at", { ascending: false }).limit(400),
  ]);
  const out: Public = {
    users: (check(users) as ProfileRow[]).map(toUser),
    folders: (check(folders) as FolderRow[]).map(toFolder),
    notes: (check(notes) as NoteRow[]).map(toNote),
  };
  // Make sure everything the user follows is present, even if it is older than the recent window.
  if (follows && (follows.users.length || follows.folders.length || follows.notes.length)) {
    const ors = [
      follows.users.length && `owner_id.in.(${follows.users.join(",")})`,
      follows.folders.length && `folder_id.in.(${follows.folders.join(",")})`,
      follows.notes.length && `id.in.(${follows.notes.join(",")})`,
    ].filter(Boolean).join(",");
    const extra = await supabase.from("notes").select(NOTE).eq("visibility", "public").or(ors).order("meaningful_at", { ascending: false }).limit(500);
    if (!extra.error) out.notes.push(...(extra.data as NoteRow[]).map(toNote));
  }
  return out;
}

/** One person's public notebook (by handle), for visiting /handle links. */
export async function loadNotebook(handle: string): Promise<Public | null> {
  const p = check(await supabase.from("profiles").select(PROFILE).ilike("handle", handle.replace(/[%_\\]/g, "\\$&")).maybeSingle()) as ProfileRow | null;
  if (!p) return null;
  const [folders, notes] = await Promise.all([
    supabase.from("folders").select(FOLDER).eq("owner_id", p.id),
    supabase.from("notes").select(NOTE).eq("owner_id", p.id).order("updated_at", { ascending: false }).limit(1000),
  ]);
  return { users: [toUser(p)], folders: (check(folders) as FolderRow[]).map(toFolder), notes: (check(notes) as NoteRow[]).map(toNote) };
}

/** Notes by id (e.g. bookmarks of notes outside the recent window). */
export async function loadNotes(ids: string[]): Promise<Public> {
  if (!ids.length) return { users: [], folders: [], notes: [] };
  const notes = (check(await supabase.from("notes").select(NOTE).in("id", ids)) as NoteRow[]).map(toNote);
  return { users: [], folders: [], notes };
}

/* ---------------- version history (author only) ---------------- */

export type Version = { id: number; html: string; createdAt: number };

export async function listVersions(noteId: string): Promise<Version[]> {
  const rows = check(await supabase.from("note_versions").select("id,html,created_at").eq("note_id", noteId).order("created_at", { ascending: false }).limit(100)) as { id: number; html: string; created_at: string }[];
  return rows.map((r) => ({ id: r.id, html: r.html, createdAt: t(r.created_at) }));
}

export async function restoreVersion(versionId: number): Promise<Note> {
  const r = check(await supabase.rpc("restore_note_version", { version_id: versionId })) as NoteRow;
  return toNote(r);
}

/* ---------------- images ---------------- */

export async function uploadImage(userId: string, file: File): Promise<string> {
  const ext = (file.type.split("/")[1] || "png").replace("jpeg", "jpg");
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const up = await supabase.storage.from("note-images").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (up.error) throw new Error(up.error.message);
  return supabase.storage.from("note-images").getPublicUrl(path).data.publicUrl;
}

/* ---------------- sync: push the user's own changes ---------------- */

/** The slice of state that belongs to the signed-in user and is saved to the server. */
export type Snapshot = {
  folders: Map<string, Folder>;
  notes: Map<string, Note>;
  follows: Set<string>; // "kind:id"
  bookmarks: Set<string>;
  blocked: Set<string>;
  reported: Set<string>;
  settings: string; // JSON of settings
};

export function snapshot(s: AppState): Snapshot {
  const me = s.meId;
  return {
    folders: new Map(s.folders.filter((f) => f.ownerId === me).map((f) => [f.id, f])),
    notes: new Map(s.notes.filter((n) => n.ownerId === me).map((n) => [n.id, n])),
    follows: new Set((["users", "folders", "notes"] as const).flatMap((k) => s.follows[k].map((id) => `${k}:${id}`))),
    bookmarks: new Set(s.bookmarks),
    blocked: new Set(s.blocked),
    reported: new Set(s.reported),
    settings: JSON.stringify({ o: !!s.onboarding, c: !!s.confirmedPublic, d: s.digest ?? null }),
  };
}

const sameFolder = (a: Folder, b: Folder) => a.name === b.name && a.visibility === b.visibility && a.order === b.order;
const sameNote = (a: Note, b: Note) => a.html === b.html && a.visibility === b.visibility && a.pinned === b.pinned && a.folderId === b.folderId;

/** True when an empty, never-typed-in note: not worth saving yet. */
const blank = (n: Note) => !n.html;

/**
 * Push the difference between what the server has (`prev`) and what the app has (`next`).
 * Returns the snapshot that is now on the server (partial on failure), and the first error.
 */
export async function pushChanges(userId: string, prev: Snapshot, next: Snapshot): Promise<{ synced: Snapshot; error: string | null }> {
  const synced: Snapshot = {
    folders: new Map(prev.folders), notes: new Map(prev.notes), follows: new Set(prev.follows),
    bookmarks: new Set(prev.bookmarks), blocked: new Set(prev.blocked), reported: new Set(prev.reported), settings: prev.settings,
  };
  let error: string | null = null;
  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>, ok: () => void) => {
    const r = await fn();
    if (r.error) error ??= r.error.message;
    else ok();
  };

  // 1. folders (before notes, which reference them)
  const folderUp = [...next.folders.values()].filter((f) => !prev.folders.has(f.id) || !sameFolder(prev.folders.get(f.id)!, f));
  if (folderUp.length)
    await run(() => supabase.from("folders").upsert(folderUp.map(folderRow)), () => folderUp.forEach((f) => synced.folders.set(f.id, f)));

  // 2. notes (skip brand-new blank notes: they are saved once something is typed)
  const noteUp = [...next.notes.values()].filter((n) => {
    const p = prev.notes.get(n.id);
    return p ? !sameNote(p, n) : !blank(n);
  });
  const okFolders = (n: Note) => synced.folders.has(n.folderId);
  const ready = noteUp.filter(okFolders);
  if (ready.length) await run(() => supabase.from("notes").upsert(ready.map(noteRow)), () => ready.forEach((n) => synced.notes.set(n.id, n)));
  const noteDel = [...prev.notes.keys()].filter((id) => !next.notes.has(id));
  if (noteDel.length) await run(() => supabase.from("notes").delete().in("id", noteDel), () => noteDel.forEach((id) => synced.notes.delete(id)));

  // 3. folder deletes (their notes go with them)
  const folderDel = [...prev.folders.keys()].filter((id) => !next.folders.has(id));
  if (folderDel.length)
    await run(() => supabase.from("folders").delete().in("id", folderDel), () => {
      folderDel.forEach((id) => synced.folders.delete(id));
      for (const [id, n] of synced.notes) if (folderDel.includes(n.folderId)) synced.notes.delete(id);
    });

  // 4. follows, bookmarks, blocks, reports
  const setDiff = (a: Set<string>, b: Set<string>) => [...a].filter((x) => !b.has(x));
  const fAdd = setDiff(next.follows, prev.follows), fDel = setDiff(prev.follows, next.follows);
  if (fAdd.length)
    await run(() => supabase.from("follows").upsert(fAdd.map((k) => ({ user_id: userId, kind: k.split(":")[0], target_id: k.split(":")[1] }))), () => fAdd.forEach((k) => synced.follows.add(k)));
  for (const k of fDel) {
    const [kind, id] = k.split(":");
    await run(() => supabase.from("follows").delete().match({ user_id: userId, kind, target_id: id }), () => synced.follows.delete(k));
  }
  const bAdd = setDiff(next.bookmarks, prev.bookmarks), bDel = setDiff(prev.bookmarks, next.bookmarks);
  if (bAdd.length) await run(() => supabase.from("bookmarks").upsert(bAdd.map((id) => ({ user_id: userId, note_id: id }))), () => bAdd.forEach((k) => synced.bookmarks.add(k)));
  if (bDel.length) await run(() => supabase.from("bookmarks").delete().eq("user_id", userId).in("note_id", bDel), () => bDel.forEach((k) => synced.bookmarks.delete(k)));
  const kAdd = setDiff(next.blocked, prev.blocked), kDel = setDiff(prev.blocked, next.blocked);
  if (kAdd.length) await run(() => supabase.from("blocks").upsert(kAdd.map((id) => ({ user_id: userId, blocked_id: id }))), () => kAdd.forEach((k) => synced.blocked.add(k)));
  if (kDel.length) await run(() => supabase.from("blocks").delete().eq("user_id", userId).in("blocked_id", kDel), () => kDel.forEach((k) => synced.blocked.delete(k)));
  const rAdd = setDiff(next.reported, prev.reported);
  if (rAdd.length) await run(() => supabase.from("reports").insert(rAdd.map((id) => ({ reporter_id: userId, reported_user_id: id }))), () => rAdd.forEach((k) => synced.reported.add(k)));

  // 5. settings
  if (next.settings !== prev.settings) {
    const s = JSON.parse(next.settings) as { o: boolean; c: boolean; d: AppState["digest"] | null };
    await run(
      () => supabase.from("user_settings").update({
        onboarding: s.o, confirmed_public: s.c,
        ...(s.d ? { digest_on: s.d.on, digest_day: s.d.day, digest_email: s.d.email.slice(0, 200) } : {}),
      }).eq("user_id", userId),
      () => (synced.settings = next.settings)
    );
  }
  return { synced, error };
}

export function hasChanges(prev: Snapshot, next: Snapshot) {
  if (prev.settings !== next.settings) return true;
  for (const k of ["follows", "bookmarks", "blocked", "reported"] as const) {
    if (prev[k].size !== next[k].size) return true;
    for (const x of next[k]) if (!prev[k].has(x)) return true;
  }
  if (prev.folders.size !== next.folders.size) return true;
  for (const [id, f] of next.folders) { const p = prev.folders.get(id); if (!p || !sameFolder(p, f)) return true; }
  for (const id of prev.notes.keys()) if (!next.notes.has(id)) return true;
  for (const [id, n] of next.notes) { const p = prev.notes.get(id); if (p ? !sameNote(p, n) : !blank(n)) return true; }
  return false;
}
