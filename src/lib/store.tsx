"use client";
/**
 * Client-side store for the prototype. Everything lives in memory + localStorage.
 * MOCK: in production every action below becomes a server call (Supabase) that
 * checks ownership and visibility in the database.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { buildMockState, emptyNotebook, ME_ID } from "./mock-data";
import type { AppState, Folder, Note, Route, ThemePref, Visibility } from "./types";
import { MEANINGFUL_GAP, uid } from "./utils";

const KEY = "openly-prototype-v2";

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as AppState;
  } catch {}
  return buildMockState();
}

type Toast = { id: number; text: string; action?: { label: string; run: () => void } };

function useActions(set: React.Dispatch<React.SetStateAction<AppState>>, getMe: () => string | null) {
  return useMemo(() => {
    const owned = <T extends { ownerId: string }>(x: T | undefined) => !!x && x.ownerId === getMe();
    return {
      signIn(fresh: boolean) {
        set(() => (fresh ? { ...emptyNotebook(buildMockState()), meId: ME_ID } : { ...buildMockState(), meId: ME_ID }));
      },
      signOut() {
        set((s) => ({ ...s, meId: null }));
      },
      reset() {
        set(() => buildMockState());
      },
      importNotes(target: { folderId: string } | { newFolder: string }, htmls: string[]): { folderId: string; count: number } | null {
        const me = getMe();
        if (!me || !htmls.length) return null;
        const folderId = "folderId" in target ? target.folderId : uid("f_");
        const now = Date.now();
        set((s) => {
          let folders = s.folders;
          if ("newFolder" in target) {
            const order = Math.max(0, ...s.folders.filter((f) => f.ownerId === me).map((f) => f.order)) + 1;
            folders = [...folders, { id: folderId, ownerId: me, name: target.newFolder, visibility: "private", order, createdAt: now }];
          } else if (!s.folders.some((f) => f.id === folderId && f.ownerId === me)) return s;
          // Imported notes always start private, even in a public folder.
          const notes: Note[] = htmls.map((html, i) => ({
            id: uid("n_"), ownerId: me, folderId, html, visibility: "private", pinned: false,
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
        const id = uid("n_");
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
        const id = uid("f_");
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

type Ctx = {
  s: AppState;
  a: ReturnType<typeof useActions>;
  route: Route;
  go: (r: Route) => void;
  toast: (t: string, action?: Toast["action"]) => void;
  toasts: Toast[];
  dismiss: (id: number) => void;
  me: AppState["users"][number] | null;
};

const C = createContext<Ctx | null>(null);

export function StoreProvider({ children, initialRoute }: { children: ReactNode; initialRoute?: Route }) {
  const [s, set] = useState<AppState>(() => (typeof window === "undefined" ? buildMockState() : load()));
  const meRef = useRef(s.meId);
  meRef.current = s.meId;
  const getMe = useCallback(() => meRef.current, []);
  const a = useActions(set, getMe);
  const [route, setRoute] = useState<Route>(
    initialRoute ?? (s.meId ? { view: "notebook", handle: "milan", folderId: "all", noteId: null } : { view: "signin" })
  );
  const [toasts, setToasts] = useState<Toast[]>([]);
  const storageWarned = useRef(false);
  const toastRef = useRef<((t: string) => void) | null>(null);

  // Leaving an empty note removes it (checked after any pending save has landed).
  const prevNote = useRef<string | null>(null);
  useEffect(() => {
    const cur = route.view === "notebook" ? route.noteId : null;
    if (prevNote.current && prevNote.current !== cur) a.deleteIfEmpty(prevNote.current);
    prevNote.current = cur;
  }, [route, a]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(s));
        storageWarned.current = false;
      } catch {
        if (!storageWarned.current) toastRef.current?.("This browser's storage is full. Remove a large image to keep saving.");
        storageWarned.current = true;
      }
    }, 250);
    return () => clearTimeout(t);
  }, [s]);

  const toast = useCallback((text: string, action?: Toast["action"]) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6000 : 2800);
  }, []);

  toastRef.current = toast;
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const me = s.users.find((u) => u.id === s.meId) ?? null;
  const value = useMemo(() => ({ s, a, route, go: setRoute, toast, toasts, dismiss, me }), [s, a, route, toast, toasts, dismiss, me]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useStore() {
  const c = useContext(C);
  if (!c) throw new Error("StoreProvider missing");
  return c;
}
