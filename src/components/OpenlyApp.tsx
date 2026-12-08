"use client";
import { useEffect, useMemo, useState } from "react";
import { StoreProvider, useStore } from "@/lib/store";
import type { Note, Route, ThemePref } from "@/lib/types";
import { canView, cx, isNotePublic } from "@/lib/utils";
import { FIRST_NOTE_ID } from "@/lib/mock-data";
import { NoteEditor } from "./Editor";
import { ICompass, ICompose, IGlobe, INotes, IPeople, ISidebar, IX } from "./Icons";
import { NoteList } from "./NoteList";
import { NewDot, Sidebar, Wordmark } from "./Sidebar";
import { ExploreView, FollowingView, ProfileHeader, SidebarActivity, useHasNewInFollowing } from "./Social";
import { Btn, Dialog, MockTag, Toasts } from "./ui";
import { DigestSettings } from "./Extras";

export default function OpenlyApp({ initialRoute }: { initialRoute?: Route }) {
  return (
    <StoreProvider initialRoute={initialRoute}>
      <Shell />
      <Toasts />
    </StoreProvider>
  );
}

type Pane = "side" | "list" | "note";

function useTheme(pref: ThemePref) {
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const host = document.documentElement.dataset.theme; // the artifact viewer may set this
      const dark = pref === "dark" || (pref === "system" && (host ? host === "dark" : mq.matches));
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    mq.addEventListener("change", apply);
    const mo = new MutationObserver(apply);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      mq.removeEventListener("change", apply);
      mo.disconnect();
    };
  }, [pref]);
}

function useIsDesktop() {
  const [d, setD] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const f = () => setD(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return d;
}

function Shell() {
  const { s, a, route, go, me } = useStore();
  useTheme(s.theme);
  const desktop = useIsDesktop();
  const [pane, setPane] = useState<Pane>("list");
  const [collapsed, setCollapsed] = useState(false);
  const [settings, setSettings] = useState(false);
  const firstNote = route.view === "notebook" && route.noteId === FIRST_NOTE_ID;
  useEffect(() => {
    if (firstNote) setPane("note"); // onboarding: open straight into the empty note on phones too
  }, [firstNote]);

  // ⌥N / ⌘⌥N: new note (⌘N is taken by the browser).
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.altKey && e.code === "KeyN" && me) {
        e.preventDefault();
        const folder = route.view === "notebook" && route.handle === me.handle && route.folderId !== "all" ? route.folderId : defaultFolder();
        const id = a.createNote(folder);
        if (id) go({ view: "notebook", handle: me.handle, folderId: route.view === "notebook" && route.handle === me.handle ? route.folderId : "all", noteId: id });
        setPane("note");
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const defaultFolder = () =>
    s.folders.filter((f) => f.ownerId === me?.id).sort((x, y) => x.order - y.order)[0]?.id ?? "";

  const openNoteInNotebook = (n: Note) => {
    const u = s.users.find((x) => x.id === n.ownerId)!;
    go({ view: "notebook", handle: u.handle, folderId: n.folderId, noteId: n.id });
    setPane("note");
  };

  if (route.view === "signin") return <SignIn />;

  const sidebar = (
    <Sidebar
      onNavigate={() => setPane("list")}
      onCollapse={() => setCollapsed(true)}
      onSettings={() => setSettings(true)}
    />
  );

  let main: React.ReactNode;
  if (route.view === "notebook") main = <NotebookView key={route.handle} desktop={desktop} pane={pane} setPane={setPane} />;
  else if (route.view === "following") main = <FollowingView onOpen={openNoteInNotebook} onBack={() => setPane("side")} />;
  else if (route.view === "explore") main = <ExploreView onBack={() => setPane("side")} />;
  else main = <BookmarksView desktop={desktop} pane={pane} setPane={setPane} />;

  const showSide = desktop ? !collapsed : pane === "side";
  return (
    <div className="flex h-dvh w-full overflow-hidden bg-white text-neutral-900 antialiased dark:bg-[#1e1e1e] dark:text-neutral-100">
      {showSide && sidebar}
      {collapsed && desktop && (
        <button title="Show sidebar" onClick={() => setCollapsed(false)} className="absolute left-2 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10">
          <ISidebar size={17} />
        </button>
      )}
      <div className={cx("flex min-w-0 flex-1", !desktop && pane === "side" && "hidden", collapsed && desktop && "pl-10")}>{main}</div>
      {!desktop && pane !== "note" && <MobileTabs pane={pane} setPane={setPane} />}
      {settings && <SettingsDialog onClose={() => setSettings(false)} />}
    </div>
  );
}

function NotebookView({ desktop, pane, setPane }: { desktop: boolean; pane: Pane; setPane: (p: Pane) => void }) {
  const { s, a, route, go, me } = useStore();
  // On phones, go back to the list when the open note is deleted.
  useEffect(() => {
    if (!desktop && pane === "note" && route.view === "notebook" && route.noteId && !s.notes.some((n) => n.id === route.noteId)) setPane("list");
  }, [desktop, pane, route, s.notes, setPane]);
  if (route.view !== "notebook") return null;
  const owner = s.users.find((u) => u.handle === route.handle);
  const viewer = me?.id ?? null;
  const routeFolder = route.folderId !== "all" ? s.folders.find((f) => f.id === route.folderId) : null;
  // Visitors never see a private folder; a public note inside one is listed under All Notes.
  const folderId: string = routeFolder && owner && routeFolder.ownerId !== viewer && routeFolder.visibility !== "public" ? "all" : route.folderId;
  const notes = useMemo(
    () =>
      owner
        ? s.notes.filter((n) => n.ownerId === owner.id && (folderId === "all" || n.folderId === folderId) && canView(s, n, viewer))
        : [],
    [s, owner, folderId, viewer]
  );
  if (!owner) return <Missing text="This notebook doesn't exist." />;
  const mine = owner.id === viewer;
  const folder = folderId !== "all" ? routeFolder : null;
  if (!mine && viewer && s.blocked.includes(owner.id)) {
    // still show the header so the block can be undone
  }

  const requested = route.noteId ? s.notes.find((n) => n.id === route.noteId) : null;
  const requestedVisible = requested && canView(s, requested, viewer) ? requested : null;
  const fallback = desktop
    ? [...notes].sort((x, y) => Number(y.pinned) - Number(x.pinned) || y.updatedAt - x.updatedAt)[0] ?? null
    : null;
  // A note that was just deleted (or moved away) falls back instead of showing an error.
  const gone = !!route.noteId && !requested;
  const selected = route.noteId && !gone ? requestedVisible : fallback;

  const compose = () => {
    if (!me) return;
    const target = folder?.id ?? s.folders.filter((f) => f.ownerId === me.id).sort((x, y) => x.order - y.order)[0]?.id;
    const id = a.createNote(target);
    if (id) go({ ...route, noteId: id });
    setPane("note");
  };

  const title = folder ? folder.name : mine ? "All Notes" : `${owner.name.split(" ")[0]}'s notes`;
  const header = !mine ? (
    <ProfileHeader user={owner} folderId={folderId} />
  ) : folder?.visibility === "public" ? (
    <div className="mx-5 mb-1 flex items-center gap-1.5 text-[11.5px] text-neutral-400">
      <IGlobe size={12} /> Public folder · visible on openly.so/{owner.handle}
    </div>
  ) : null;

  const showNote = desktop || (pane === "note" && (!!selected || (!!route.noteId && !gone)));
  const showList = desktop || !showNote;
  return (
    <>
      {showList && (
        <NoteList
          key={folderId}
          title={title}
          notes={notes}
          selectedId={selected?.id ?? null}
          onSelect={(id) => {
            go({ ...route, noteId: id });
            setPane("note");
          }}
          onCompose={mine ? compose : undefined}
          showFolder={folderId === "all" && mine}
          editable={mine}
          header={header}
          footer={mine && !desktop ? <div className="px-2.5 pb-4"><SidebarActivity onOpen={() => setPane("note")} /></div> : null}
          empty={mine ? <EmptyMine onCompose={compose} /> : "No public notes here yet."}
          onBack={() => setPane("side")}
        />
      )}
      {showNote &&
        (route.noteId && !gone && !requestedVisible ? (
          <Missing text="This note is private or no longer exists." onBack={() => setPane("list")} />
        ) : (
          <NoteEditor note={selected} onBack={() => setPane("list")} />
        ))}
      {!desktop && showList && mine && (
        <button onClick={compose} aria-label="New note" className="fixed bottom-[76px] right-5 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-accentstrong text-white shadow-lg">
          <ICompose size={22} />
        </button>
      )}
    </>
  );
}

function EmptyMine({ onCompose }: { onCompose: () => void }) {
  return (
    <span className="flex flex-col items-center gap-3">
      Your notebook is empty. Write anything: a thought, a link, a list.
      <Btn primary onClick={onCompose}>New Note</Btn>
    </span>
  );
}

function BookmarksView({ desktop, pane, setPane }: { desktop: boolean; pane: Pane; setPane: (p: Pane) => void }) {
  const { s, route, go, me } = useStore();
  if (route.view !== "bookmarks") return null;
  const notes = s.notes.filter((n) => !!me && s.bookmarks.includes(n.id) && canView(s, n, me?.id ?? null) && isNotePublic(s, n));
  const selected = notes.find((n) => n.id === route.noteId) ?? (desktop ? notes[0] ?? null : null);
  return (
    <>
      {(desktop || pane === "list") && (
        <NoteList
          title="Bookmarks"
          notes={notes}
          selectedId={selected?.id ?? null}
          onSelect={(id) => (go({ view: "bookmarks", noteId: id }), setPane("note"))}
          showAuthor
          empty={me ? "Bookmark public notes you want to come back to." : "Sign in to bookmark notes."}
          onBack={() => setPane("side")}
        />
      )}
      {(desktop || pane === "note") && <NoteEditor note={selected} onBack={() => setPane("list")} />}
    </>
  );
}

function Missing({ text, onBack }: { text: string; onBack?: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-white text-[13px] text-neutral-500 dark:bg-[#1e1e1e]">
      {text}
      {onBack && <Btn className="md:hidden" onClick={onBack}>Back</Btn>}
    </div>
  );
}

function MobileTabs({ pane, setPane }: { pane: Pane; setPane: (p: Pane) => void }) {
  const { route, go, me } = useStore();
  const hasNew = useHasNewInFollowing();
  const tab = (active: boolean, label: string, icon: React.ReactNode, onClick: () => void) => (
    <button onClick={onClick} className={cx("flex flex-1 flex-col items-center gap-0.5 pt-1.5 text-[10.5px]", active ? "text-accent" : "text-neutral-400")}>
      {icon}
      {label}
    </button>
  );
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex h-[60px] border-t border-black/10 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-white/10 dark:bg-[#1e1e1e]/90">
      {tab(route.view === "notebook" && route.handle === me?.handle, "My Notes", <INotes size={22} />, () => {
        if (!me) return go({ view: "signin" });
        if (route.view === "notebook" && route.handle === me.handle && pane === "list") return setPane("side");
        go({ view: "notebook", handle: me.handle, folderId: "all", noteId: null });
        setPane("list");
      })}
      {tab(route.view === "following", "Following", <span className="relative"><IPeople size={22} />{hasNew && route.view !== "following" && <span className="absolute -right-1 top-0"><NewDot /></span>}</span>, () => (go({ view: "following" }), setPane("list")))}
      {tab(route.view === "explore", "Explore", <ICompass size={22} />, () => (go({ view: "explore" }), setPane("list")))}
    </div>
  );
}

function SignIn() {
  const { a, go } = useStore();
  const start = (fresh: boolean) => {
    a.signIn(fresh);
    // New people land straight in their notebook, inside an empty note, ready to type.
    go({ view: "notebook", handle: "milan", folderId: "all", noteId: fresh ? FIRST_NOTE_ID : null });
  };
  return (
    <div className="flex h-dvh items-center justify-center bg-[#f3f2f1] px-6 text-neutral-900 dark:bg-[#1a1a1a] dark:text-neutral-100">
      <div className="w-full max-w-[320px] text-center">
        <Wordmark className="text-[28px]" />
        <h1 className="mt-6 text-[22px] font-bold tracking-[-0.01em]">Think in public.</h1>
        <p className="mt-2 text-[14px] text-neutral-500">Your notes, thoughts and ideas. Open to the world.</p>
        <button
          onClick={() => start(true)}
          className="mt-8 flex w-full items-center justify-center gap-2 rounded-lg bg-black py-3 text-[15px] font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
        >
          <IX size={15} /> Continue with X
        </button>
        <button onClick={() => go({ view: "explore" })} className="mt-4 text-[13px] text-neutral-500 hover:underline">
          Explore notebooks first
        </button>
        <div className="mt-12 flex flex-col items-center gap-1.5 text-[11.5px] text-neutral-400">
          <span className="flex items-center gap-2"><MockTag /> Mock sign-in. No X account is contacted.</span>
          <button onClick={() => start(false)} className="underline-offset-2 hover:underline">Open the sample notebook instead</button>
        </div>
      </div>
    </div>
  );
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { s, a, me, go, toast } = useStore();
  return (
    <Dialog title="Settings" onClose={onClose} wide>
      <div className="mb-1 text-[12px] font-semibold text-neutral-500">Appearance</div>
      <div className="mb-5 grid grid-cols-3 rounded-lg bg-black/[0.06] p-0.5 dark:bg-white/10">
        {(["system", "light", "dark"] as const).map((t) => (
          <button key={t} onClick={() => a.setTheme(t)} className={cx("rounded-md py-1 capitalize", s.theme === t && "bg-white shadow-sm dark:bg-white/20")}>
            {t}
          </button>
        ))}
      </div>
      {me && (
        <>
          <div className="mb-1 text-[12px] font-semibold text-neutral-500">Account</div>
          <p className="mb-1">Signed in as {me.name} (@{me.handle}) <MockTag /></p>
          <p className="mb-4 text-neutral-500">Public notebook: openly.so/{me.handle}</p>
        </>
      )}
      {me && <DigestSettings />}
      <div className="mb-1 text-[12px] font-semibold text-neutral-500">Prototype</div>
      <p className="mb-3 text-neutral-500">
        People, notes and sign-in are mock. Changes are saved in this browser only. Production will use X OAuth and a real database with access rules on the server.
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Btn onClick={() => (a.reset(), go({ view: "signin" }), onClose())}>Start over</Btn>
        {me ? (
          <Btn onClick={() => (a.signOut(), go({ view: "signin" }), onClose())}>Sign out</Btn>
        ) : (
          <Btn primary onClick={() => (go({ view: "signin" }), onClose())}>Sign in</Btn>
        )}
      </div>
    </Dialog>
  );
}
