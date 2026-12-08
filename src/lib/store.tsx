"use client";
/**
 * App state. The signed-in user's own folders, notes, follows and settings are
 * saved to Supabase by a background sync (see db.ts); everything else is a
 * read-only cache of what the database lets this viewer see.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AppState, Folder, Note, Route, ThemePref, Visibility } from "./types";
import { MEANINGFUL_GAP, uid } from "./utils";
import { consumeLinkTokens, supabase } from "./supabase";
import { hasChanges, loadMine, loadNotebook, loadNotes, loadPublic, pushChanges, snapshot, type Public, type Snapshot } from "./db";
import { pathFor, routeFromUrl } from "./routes";

const PREFS = "openly-prefs-v1";

function emptyState(): AppState {
  let prefs: Partial<AppState> = {};
  try {
    prefs = JSON.parse(localStorage.getItem(PREFS) || "{}");
  } catch {}
  return {
    meId: null, users: [], folders: [], notes: [], follows: { users: [], folders: [], notes: [] },
    bookmarks: [], blocked: [], reported: [], theme: prefs.theme ?? "system", sort: prefs.sort ?? "edited",
  };
}

/** Merge content fetched for viewing into state, never overwriting the user's own items. */
function merge(s: AppState, p: Public): AppState {
  const me = s.meId;
  const users = new Map(s.users.map((u) => [u.id, u]));
  for (const u of p.users) if (u.id !== me) users.set(u.id, u);
  const folders = new Map(s.folders.map((f) => [f.id, f]));
  for (const f of p.folders) if (f.ownerId !== me) folders.set(f.id, f);
  const notes = new Map(s.notes.map((n) => [n.id, n]));
  for (const n of p.notes) if (n.ownerId !== me) notes.set(n.id, n);
  return { ...s, users: [...users.values()], folders: [...folders.values()], notes: [...notes.values()] };
}

type Toast = { id: number; text: string; action?: { label: string; run: () => void } };

function useActions(set: React.Dispatch<React.SetStateAction<AppState>>, getMe: () => string | null) {
  return useMemo(() => {
    const owned = <T extends { ownerId: string }>(x: T | undefined) => !!x && x.ownerId === getMe();
    return {
      importNotes(target: { folderId: string } | { newFolder: string }, htmls: string[]): { folderId: string; count: number } | null {
        const me = getMe();
        if (!me || !htmls.length) return null;
        const folderId = "folderId" in target ? target.folderId : uid();
        const now = Date.now();
        set((s) => {
          let folders = s.folders;
          if ("newFolder" in target) {
            const order = Math.max(0, ...s.folders.filter((f) => f.ownerId === me).map((f) => f.order)) + 1;
            folders = [...folders, { id: folderId, ownerId: me, name: target.newFolder, visibility: "private", order, createdAt: now }];
          } else if (!s.folders.some((f) => f.id === folderId && f.ownerId === me)) return s;
          // Imported notes always start private, even in a public folder.
          const notes: Note[] = htmls.map((html, i) => ({
            id: uid(), ownerId: me, folderId, html, visibility: "private", pinned: false,
            createdAt: now - i * 1000, updatedAt: now - i * 1000, meaningfulAt: now - i * 1000,
          }));
          return { ...s, folders, notes: [...notes, ...s.notes] };
        });
        return { folderId, count: htmls.length };
      },
      confirmPublic() {
        set((s) => ({ ...s, confirmedPublic: true }));
      },
      setDigest(d: NonNullable<AppState["digest"]>) {
        set((s) => ({ ...s, digest: d }));
      },
      markFollowingSeen() {
        set((s) => ({ ...s, seenFollowingAt: Date.now() }));
      },
      dismissHint() {
        set((s) => ({ ...s, onboarding: false }));
      },
      setTheme(theme: ThemePref) {
        set((s) => ({ ...s, theme }));
      },
      setSort(sort: AppState["sort"]) {
        set((s) => ({ ...s, sort }));
      },
      createNote(folderId: string): string | null {
        const me = getMe();
        if (!me) return null;
        const id = uid();
        const now = Date.now();
        set((s) => {
          const f = s.folders.find((x) => x.id === folderId && x.ownerId === me) ?? s.folders.find((x) => x.ownerId === me)!;
          const note: Note = {
            id,
            ownerId: me,
            folderId: f.id,
            html: "",
            // New notes are private unless the folder was explicitly made public.
            visibility: f.visibility === "public" ? "public" : "private",
            pinned: false,
            createdAt: now,
            updatedAt: now,
            meaningfulAt: now,
          };
          return { ...s, notes: [note, ...s.notes] };
        });
        return id;
      },
      updateNote(id: string, html: string) {
        set((s) => ({
          ...s,
          notes: s.notes.map((n) => {
            if (n.id !== id || !owned(n) || n.html === html) return n;
            const now = Date.now();
            // Group bursts of edits into one follower update.
            const meaningfulAt = now - n.meaningfulAt > MEANINGFUL_GAP ? now : n.meaningfulAt;
            return { ...n, html, updatedAt: now, meaningfulAt };
          }),
        }));
      },
      /** Restore a deleted note (Undo). */
      restoreNote(note: Note) {
        set((s) => (s.notes.some((n) => n.id === note.id) || !owned(note) ? s : { ...s, notes: [note, ...s.notes] }));
      },
      /** Apple Notes behaviour: an untouched empty note disappears when you leave it. */
      deleteIfEmpty(id: string) {
        set((s) => {
          const n = s.notes.find((x) => x.id === id);
          return n && owned(n) && !n.html.replace(/<[^>]+>/g, "").trim() && !/<img/i.test(n.html)
            ? { ...s, notes: s.notes.filter((x) => x.id !== id) }
            : s;
        });
      },
      deleteNote(id: string) {
        set((s) => ({ ...s, notes: s.notes.filter((n) => !(n.id === id && owned(n))) }));
      },
      setNoteVisibility(id: string, visibility: Visibility) {
        set((s) => ({ ...s, notes: s.notes.map((n) => (n.id === id && owned(n) ? { ...n, visibility } : n)) }));
      },
      togglePin(id: string) {
        set((s) => ({ ...s, notes: s.notes.map((n) => (n.id === id && owned(n) ? { ...n, pinned: !n.pinned } : n)) }));
      },
      moveNote(id: string, folderId: string) {
        set((s) => {
          const f = s.folders.find((x) => x.id === folderId);
          if (!owned(f)) return s;
          return { ...s, notes: s.notes.map((n) => (n.id === id && owned(n) ? { ...n, folderId } : n)) };
        });
      },
      createFolder(name: string): string | null {
        const me = getMe();
        if (!me) return null;
        const id = uid();
        set((s) => {
          const order = Math.max(0, ...s.folders.filter((f) => f.ownerId === me).map((f) => f.order)) + 1;
          const folder: Folder = { id, ownerId: me, name: name.trim() || "New Folder", visibility: "private", order, createdAt: Date.now() };
          return { ...s, folders: [...s.folders, folder] };
        });
        return id;
      },
      renameFolder(id: string, name: string) {
        set((s) => ({ ...s, folders: s.folders.map((f) => (f.id === id && owned(f) ? { ...f, name: name.trim() || f.name } : f)) }));
      },
      setFolderVisibility(id: string, visibility: Visibility, applyToNotes: boolean) {
        set((s) => {
          const f = s.folders.find((x) => x.id === id);
          if (!owned(f)) return s;
          return {
            ...s,
            folders: s.folders.map((x) => (x.id === id ? { ...x, visibility } : x)),
            notes: applyToNotes ? s.notes.map((n) => (n.folderId === id ? { ...n, visibility } : n)) : s.notes,
          };
        });
      },
      deleteFolder(id: string) {
        set((s) => {
          const f = s.folders.find((x) => x.id === id);
          if (!owned(f)) return s;
          return { ...s, folders: s.folders.filter((x) => x.id !== id), notes: s.notes.filter((n) => n.folderId !== id) };
        });
      },
      reorderFolder(id: string, beforeId: string | null) {
        set((s) => {
          const me = getMe();
          const mine = s.folders.filter((f) => f.ownerId === me).sort((a, b) => a.order - b.order);
          const moving = mine.find((f) => f.id === id);
          if (!moving) return s;
          const rest = mine.filter((f) => f.id !== id);
          const idx = beforeId ? rest.findIndex((f) => f.id === beforeId) : rest.length;
          rest.splice(idx < 0 ? rest.length : idx, 0, moving);
          const order = new Map(rest.map((f, i) => [f.id, i]));
          return { ...s, folders: s.folders.map((f) => (order.has(f.id) ? { ...f, order: order.get(f.id)! } : f)) };
        });
      },
      toggleFollow(kind: keyof AppState["follows"], id: string) {
        set((s) => {
          const list = s.follows[kind];
          return { ...s, follows: { ...s.follows, [kind]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] } };
        });
      },
      toggleBookmark(id: string) {
        set((s) => ({ ...s, bookmarks: s.bookmarks.includes(id) ? s.bookmarks.filter((x) => x !== id) : [...s.bookmarks, id] }));
      },
      block(userId: string, on: boolean) {
        set((s) => ({
          ...s,
          blocked: on ? [...new Set([...s.blocked, userId])] : s.blocked.filter((x) => x !== userId),
          follows: on ? { ...s.follows, users: s.follows.users.filter((x) => x !== userId) } : s.follows,
        }));
      },
      report(userId: string) {
        set((s) => ({ ...s, reported: [...new Set([...s.reported, userId])] }));
      },
    };
  }, [set, getMe]);
}

export type SyncState = "saved" | "saving" | "error";

type Ctx = {
  s: AppState;
  a: ReturnType<typeof useActions>;
  route: Route;
  go: (r: Route, opts?: { replace?: boolean }) => void;
  toast: (t: string, action?: Toast["action"]) => void;
  toasts: Toast[];
  dismiss: (id: number) => void;
  me: AppState["users"][number] | null;
  /** false until the session and first data have loaded */
  ready: boolean;
  sync: SyncState;
  /** id of the empty first note created for a brand-new account */
  firstNoteId: string | null;
  signOut: () => Promise<void>;
  /** fetch a notebook that isn't in the cache yet (visiting a link) */
  ensureNotebook: (handle: string) => Promise<boolean>;
  replaceNote: (n: Note) => void;
};

const C = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState<AppState>(emptyState);
  const meRef = useRef(s.meId);
  meRef.current = s.meId;
  const getMe = useCallback(() => meRef.current, []);
  const a = useActions(set, getMe);
  const [route, setRoute] = useState<Route>(() => routeFromUrl(window.location));
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncState>("saved");
  const [firstNoteId, setFirstNoteId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastRef = useRef<(t: string) => void>(() => {});

  const toast = useCallback((text: string, action?: Toast["action"]) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6000 : 2800);
  }, []);
  toastRef.current = toast;
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  /* ---------- routing <-> URL ---------- */
  const go = useCallback((r: Route, opts?: { replace?: boolean }) => {
    setRoute(r);
    const path = pathFor(r);
    if (path !== window.location.pathname + window.location.search) {
      if (opts?.replace) window.history.replaceState(null, "", path);
      else window.history.pushState(null, "", path);
    }
  }, []);
  useEffect(() => {
    const pop = () => setRoute(routeFromUrl(window.location));
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);

  /* ---------- session + loading ---------- */
  const synced = useRef<Snapshot | null>(null);
  const loadedFor = useRef<string | null | undefined>(undefined);

  const boot = useCallback(
    async (userId: string | null) => {
      if (loadedFor.current === userId) return;
      loadedFor.current = userId;
      try {
        let base = emptyState();
        if (userId) {
          const mine = await loadMine(userId);
          if (!mine) throw new Error("Your profile could not be loaded.");
          base = {
            ...base, meId: userId, users: [mine.me], folders: mine.folders, notes: mine.notes, follows: mine.follows,
            bookmarks: mine.bookmarks, blocked: mine.blocked, reported: [], ...mine.settings,
          };
          try {
            base.seenFollowingAt = Number(localStorage.getItem(`openly-seen-${userId}`)) || Date.now();
          } catch {}
          synced.current = snapshot(base);
          // Brand-new account: open straight into an empty first note.
          if (mine.settings.onboarding && mine.notes.length === 0 && mine.folders[0]) {
            const now = Date.now();
            const id = uid();
            base.notes = [{ id, ownerId: userId, folderId: mine.folders[0].id, html: "", visibility: "private", pinned: false, createdAt: now, updatedAt: now, meaningfulAt: now }];
            setFirstNoteId(id);
            go({ view: "notebook", handle: mine.me.handle, folderId: "all", noteId: id }, { replace: true });
          }
        } else synced.current = null;
        set(base);
        // Signed in on the landing or sign-in page: go to my notebook.
        const r = routeFromUrl(window.location);
        if (userId && (r.view === "signin" || window.location.pathname === "/")) {
          const me = base.users.find((u) => u.id === userId)!;
          setRoute((cur) => (cur.view === "notebook" && cur.handle === me.handle ? cur : { view: "notebook", handle: me.handle, folderId: "all", noteId: null }));
          if (window.location.pathname === "/" || r.view === "signin") window.history.replaceState(null, "", "/" + me.handle);
        }
        if (!userId && window.location.pathname === "/") setRoute({ view: "signin" });
        setReady(true);
        // Public content (Explore, Following) loads in the background.
        try {
          const pub = await loadPublic(base.follows);
          const missing = base.bookmarks.filter((id) => !pub.notes.some((n) => n.id === id) && !base.notes.some((n) => n.id === id));
          if (missing.length) pub.notes.push(...(await loadNotes(missing)).notes);
          if (loadedFor.current === userId) set((cur) => merge(cur, pub));
        } catch {}
      } catch (e) {
        toastRef.current(e instanceof Error ? e.message : "Something went wrong loading Openly.");
      } finally {
        setReady(true);
      }
    },
    [go]
  );

  useEffect(() => {
    consumeLinkTokens()
      .catch(() => {})
      .then(() => supabase.auth.getSession())
      .then(({ data }) => boot(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      // Defer: supabase-js warns against awaiting other calls inside this callback.
      setTimeout(() => boot(session?.user.id ?? null), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [boot]);

  // Visiting someone's link: fetch their notebook if we don't have it.
  const fetching = useRef(new Set<string>());
  const ensureNotebook = useCallback(async (handle: string) => {
    const key = handle.toLowerCase();
    if (fetching.current.has(key)) return true;
    fetching.current.add(key);
    try {
      const nb = await loadNotebook(handle);
      if (!nb) return false;
      set((s) => merge(s, nb));
      return true;
    } catch {
      fetching.current.delete(key);
      return false;
    }
  }, []);

  // Refresh what others published when the tab regains focus (at most once a minute).
  const lastRefresh = useRef(Date.now());
  useEffect(() => {
    const f = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastRefresh.current < 60_000) return;
      lastRefresh.current = Date.now();
      loadPublic(s.follows).then((p) => set((cur) => merge(cur, p))).catch(() => {});
    };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [s.follows]);

  /* ---------- background save ---------- */
  const stateRef = useRef(s);
  stateRef.current = s;
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const failures = useRef(0);

  const flush = useCallback(async () => {
    const me = stateRef.current.meId;
    if (!me || !synced.current || busy.current) return;
    const next = snapshot(stateRef.current);
    if (!hasChanges(synced.current, next)) {
      setSync("saved");
      return;
    }
    busy.current = true;
    setSync("saving");
    try {
      const r = await pushChanges(me, synced.current, next);
      if (stateRef.current.meId !== me) return; // signed out meanwhile
      synced.current = r.synced;
      if (r.error) throw new Error(r.error);
      if (failures.current > 0) toastRef.current("Back online. Everything is saved.");
      failures.current = 0;
    } catch {
      failures.current++;
      if (failures.current === 1) toastRef.current("Couldn't save just now. Retrying…");
      setSync("error");
    } finally {
      busy.current = false;
    }
    const again = synced.current && stateRef.current.meId === me && hasChanges(synced.current, snapshot(stateRef.current));
    if (again) {
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, failures.current ? Math.min(30_000, 1500 * 2 ** failures.current) : 300);
    } else if (!failures.current) setSync("saved");
  }, []);

  useEffect(() => {
    if (!s.meId || !synced.current) return;
    if (!hasChanges(synced.current, snapshot(s))) return;
    setSync("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, failures.current ? 5000 : 700);
  }, [s, flush]);

  // Warn before closing the tab with unsaved changes; try to save when the tab is hidden.
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (synced.current && hasChanges(synced.current, snapshot(stateRef.current))) {
        flush();
        e.preventDefault();
      }
    };
    const hide = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("beforeunload", before);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("beforeunload", before);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [flush]);

  // "Seen Following at" is per user, per browser.
  useEffect(() => {
    if (!s.meId || !s.seenFollowingAt) return;
    try {
      localStorage.setItem(`openly-seen-${s.meId}`, String(s.seenFollowingAt));
    } catch {}
  }, [s.meId, s.seenFollowingAt]);

  // Local display preferences stay in this browser.
  useEffect(() => {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ theme: s.theme, sort: s.sort }));
    } catch {}
  }, [s.theme, s.sort]);

  // Leaving an empty note removes it (checked after any pending editor save has landed).
  const prevNote = useRef<string | null>(null);
  useEffect(() => {
    const cur = route.view === "notebook" ? route.noteId : null;
    if (prevNote.current && prevNote.current !== cur) a.deleteIfEmpty(prevNote.current);
    prevNote.current = cur;
  }, [route, a]);

  const signOut = useCallback(async () => {
    await flush();
    await supabase.auth.signOut();
    synced.current = null;
    loadedFor.current = undefined;
    setFirstNoteId(null);
    go({ view: "signin" });
    await boot(null);
  }, [flush, go, boot]);

  /** Replace a note with the server's copy (after restoring a version). */
  const replaceNote = useCallback((n: Note) => {
    if (synced.current) synced.current.notes.set(n.id, n);
    set((s) => ({ ...s, notes: s.notes.map((x) => (x.id === n.id ? n : x)) }));
  }, []);

  const me = s.users.find((u) => u.id === s.meId) ?? null;
  const value = useMemo(
    () => ({ s, a, route, go, toast, toasts, dismiss, me, ready, sync, firstNoteId, signOut, ensureNotebook, replaceNote }),
    [s, a, route, go, toast, toasts, dismiss, me, ready, sync, firstNoteId, signOut, ensureNotebook, replaceNote]
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useStore() {
  const c = useContext(C);
  if (!c) throw new Error("StoreProvider missing");
  return c;
}
