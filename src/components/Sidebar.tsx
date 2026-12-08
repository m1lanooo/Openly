"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Folder, User } from "@/lib/types";
import { canView, cx } from "@/lib/utils";
import { IImport, IBookmark, ICompass, IFolder, IGear, IGlobe, ILock, INotes, IPeople, IPlusCircle, ISidebar, ITrash } from "./Icons";
import { Avatar, Btn, Dialog, MockTag, useMenu, XBadge } from "./ui";
import { ImportDialog } from "./Extras";
import { SidebarActivity, useHasNewInFollowing } from "./Social";

export function Wordmark({ className }: { className?: string }) {
  return <span className={cx("font-semibold tracking-[-0.02em]", className)}>openly</span>;
}

type Props = {
  onNavigate: () => void; // mobile: move to the list pane
  onCollapse?: () => void;
  onSettings: () => void;
};

export function Sidebar({ onNavigate, onCollapse, onSettings }: Props) {
  const { s, a, route, go, me, toast } = useStore();
  const menu = useMenu();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [newFolder, setNewFolder] = useState(false);
  const [visDialog, setVisDialog] = useState<Folder | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [delFolder, setDelFolder] = useState<Folder | null>(null);
  const hasNew = useHasNewInFollowing();

  const visiting =
    route.view === "notebook" && route.handle !== me?.handle ? s.users.find((u) => u.handle === route.handle) ?? null : null;

  const myFolders = me ? s.folders.filter((f) => f.ownerId === me.id).sort((x, y) => x.order - y.order) : [];
  const count = (folderId: string | "all", owner: string) =>
    s.notes.filter((n) => n.ownerId === owner && (folderId === "all" || n.folderId === folderId) && canView(s, n, me?.id ?? null)).length;

  const isActive = (handle: string, folderId: string) =>
    route.view === "notebook" && route.handle === handle && route.folderId === folderId;

  const open = (handle: string, folderId: string) => {
    go({ view: "notebook", handle, folderId, noteId: null });
    onNavigate();
  };

  const folderMenu = (f: Folder, el?: HTMLElement, e?: React.MouseEvent) => {
    const items = [
      { label: "Rename Folder", onClick: () => setRenaming(f.id) },
      {
        label: f.visibility === "public" ? "Make Folder Private" : "Make Folder Public…",
        icon: f.visibility === "public" ? <ILock size={14} /> : <IGlobe size={14} />,
        onClick: () =>
          f.visibility === "public"
            ? (a.setFolderVisibility(f.id, "private", true), toast(`“${f.name}” and its notes are private now`))
            : setVisDialog(f),
      },
      { label: "Move Up", onClick: () => moveBy(f, -1) },
      { label: "Move Down", onClick: () => moveBy(f, 1) },
      "sep" as const,
      {
        label: "Delete Folder",
        icon: <ITrash size={14} />,
        danger: true,
        disabled: myFolders.length <= 1,
        onClick: () => (count(f.id, me!.id) ? setDelFolder(f) : removeFolder(f)),
      },
    ];
    if (e) menu.open(e, items);
    else if (el) menu.openAt(el, items);
  };

  const removeFolder = (f: Folder) => {
    a.deleteFolder(f.id);
    toast(`Deleted “${f.name}”`);
    if (route.view === "notebook" && route.handle === me?.handle && route.folderId === f.id) open(me.handle, "all");
  };

  const moveBy = (f: Folder, d: number) => {
    const i = myFolders.findIndex((x) => x.id === f.id);
    const j = i + d;
    if (j < 0 || j >= myFolders.length) return;
    a.reorderFolder(f.id, d < 0 ? myFolders[j].id : myFolders[j + 1]?.id ?? null);
  };

  return (
    <nav className="flex h-full w-full flex-col max-md:pb-[60px] bg-[#f3f2f1] text-[13px] md:w-[224px] md:shrink-0 md:border-r md:border-black/[0.08] dark:bg-[#262626] dark:md:border-black/60">
      <div className="flex h-[52px] shrink-0 items-center gap-2 px-4">
        <Wordmark className="text-[17px]" />
        <MockTag />
        {onCollapse && (
          <button title="Hide sidebar" onClick={onCollapse} className="ml-auto hidden h-7 w-7 items-center justify-center rounded-md text-neutral-500 hover:bg-black/5 md:flex dark:hover:bg-white/10">
            <ISidebar size={17} />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-4">
        {me ? (
          <button
            onClick={() => open(me.handle, "all")}
            className="mb-3 flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-black/5 dark:hover:bg-white/5"
          >
            <Avatar user={me} size={30} />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{me.name}</span>
              <span className="block truncate text-[11.5px] text-neutral-500">openly.so/{me.handle}</span>
            </span>
          </button>
        ) : (
          <div className="mb-3 rounded-lg px-2 py-2">
            <p className="mb-2 text-[12px] text-neutral-500">Browsing as a visitor. Sign in to write and follow.</p>
            <Btn primary className="w-full" onClick={() => go({ view: "signin" })}>Sign in with X</Btn>
          </div>
        )}

        <Row icon={<INotes size={16} />} label="My Notes" onClick={() => (me ? open(me.handle, "all") : go({ view: "signin" }))} />
        <Row icon={<IPeople size={16} />} label="Following" active={route.view === "following"} trailing={hasNew && route.view !== "following" ? <NewDot /> : null} onClick={() => (go({ view: "following" }), onNavigate())} />
        <Row icon={<ICompass size={16} />} label="Explore" active={route.view === "explore"} onClick={() => (go({ view: "explore" }), onNavigate())} />
        <Row icon={<IBookmark size={16} />} label="Bookmarks" active={route.view === "bookmarks"} onClick={() => (go({ view: "bookmarks", noteId: null }), onNavigate())} />

        {visiting && <VisitingSection user={visiting} />}

        {me && (
          <>
            <SectionLabel>My notebook</SectionLabel>
            <Row icon={<IFolder size={16} />} label="All Notes" count={count("all", me.id)} active={isActive(me.handle, "all")} onClick={() => open(me.handle, "all")} />
            <ul
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragId) a.reorderFolder(dragId, null);
                setDragId(null);
              }}
            >
              {myFolders.map((f) => (
                <li
                  key={f.id}
                  draggable={renaming !== f.id}
                  onDragStart={(e) => {
                    setDragId(f.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.stopPropagation();
                    if (dragId && dragId !== f.id) a.reorderFolder(dragId, f.id);
                    setDragId(null);
                  }}
                  className={cx(dragId === f.id && "opacity-40")}
                >
                  {renaming === f.id ? (
                    <RenameInput
                      initial={f.name}
                      onDone={(v) => {
                        if (v !== null) a.renameFolder(f.id, v);
                        setRenaming(null);
                      }}
                    />
                  ) : (
                    <Row
                      icon={<IFolder size={16} />}
                      label={f.name}
                      count={count(f.id, me.id)}
                      trailing={f.visibility === "public" ? <IGlobe size={11} /> : null}
                      title={f.visibility === "public" ? "Public folder" : "Private folder"}
                      active={isActive(me.handle, f.id)}
                      onClick={() => open(me.handle, f.id)}
                      onDoubleClick={() => setRenaming(f.id)}
                      onContextMenu={(e) => folderMenu(f, undefined, e)}
                      onMore={(el) => folderMenu(f, el)}
                    />
                  )}
                </li>
              ))}
            </ul>
            <SidebarActivity onOpen={onNavigate} />
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1 border-t border-black/[0.06] px-2.5 py-2 dark:border-white/[0.06]">
        {me && (
          <button onClick={() => setNewFolder(true)} className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-neutral-600 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/5">
            <IPlusCircle size={16} /> New Folder
          </button>
        )}
        {me && (
          <button title="Import notes" onClick={() => setImporting(true)} className="ml-auto flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10">
            <IImport size={17} />
          </button>
        )}
        <button title="Settings" onClick={onSettings} className=" flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10">
          <IGear size={17} />
        </button>
      </div>

      {menu.node}
      {newFolder && (
        <NameDialog
          title="New Folder"
          onClose={() => setNewFolder(false)}
          onSave={(name) => {
            const id = a.createFolder(name);
            setNewFolder(false);
            if (id && me) open(me.handle, id);
          }}
        />
      )}
      {delFolder && (
        <Dialog title={`Delete “${delFolder.name}”?`} onClose={() => setDelFolder(null)}>
          <p>Its {count(delFolder.id, me!.id)} notes will be deleted too. This can't be undone.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Btn onClick={() => setDelFolder(null)}>Cancel</Btn>
            <Btn className="!bg-red-600 !text-white hover:!bg-red-700" onClick={() => (removeFolder(delFolder), setDelFolder(null))}>Delete</Btn>
          </div>
        </Dialog>
      )}
      {importing && <ImportDialog onClose={() => setImporting(false)} onDone={(id) => (setImporting(false), me && open(me.handle, id))} />}
      {visDialog && <PublicFolderDialog folder={visDialog} onClose={() => setVisDialog(null)} />}
    </nav>
  );

  function VisitingSection({ user }: { user: User }) {
    const folders = s.folders.filter((f) => f.ownerId === user.id && f.visibility === "public").sort((x, y) => x.order - y.order);
    return (
      <>
        <SectionLabel>
          <span className="flex items-center gap-1.5 normal-case">
            <Avatar user={user} size={14} />
            <span className="truncate">{user.name.split(" ")[0]}'s notebook</span>
            <XBadge user={user} withHandle={false} />
          </span>
        </SectionLabel>
        <Row icon={<IFolder size={16} />} label="All Notes" count={count("all", user.id)} active={isActive(user.handle, "all")} onClick={() => open(user.handle, "all")} />
        {folders.map((f) => (
          <Row
            key={f.id}
            icon={<IFolder size={16} />}
            label={f.name}
            count={count(f.id, user.id)}
            trailing={me && s.follows.folders.includes(f.id) ? <span className="text-[10px] font-medium text-accent">Following</span> : null}
            active={isActive(user.handle, f.id)}
            onClick={() => open(user.handle, f.id)}
          />
        ))}
      </>
    );
  }
}

export function NewDot() {
  return <span aria-label="New updates" title="New updates" className="block h-[7px] w-[7px] rounded-full bg-accent" />;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-1 mt-5 px-2 text-[11px] font-semibold text-neutral-500">{children}</div>;
}

function Row({
  icon, label, count, active, onClick, trailing, onContextMenu, onDoubleClick, onMore, title,
}: {
  icon: React.ReactNode;
  label: string;
  count?: number;
  active?: boolean;
  onClick: () => void;
  trailing?: React.ReactNode;
  onContextMenu?: (e: React.MouseEvent) => void;
  onDoubleClick?: () => void;
  onMore?: (el: HTMLElement) => void;
  title?: string;
}) {
  return (
    <div className="group relative">
      <button
        title={title}
        onClick={onClick}
        onContextMenu={onContextMenu}
        onDoubleClick={onDoubleClick}
        className={cx(
          "flex w-full items-center gap-2 rounded-md px-2 py-[5px] text-left max-md:py-2.5 max-md:text-[16px]",
          active ? "bg-black/[0.09] dark:bg-white/[0.1]" : "hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
        )}
      >
        <span className="text-accent">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {trailing && <span className="text-neutral-400">{trailing}</span>}
        {count !== undefined && <span className={cx("text-[12px] text-neutral-400 tabular-nums", onMore && "max-md:hidden md:group-hover:invisible")}>{count}</span>}
      </button>
      {onMore && (
        <button
          aria-label={`${label} options`}
          onClick={(e) => onMore(e.currentTarget)}
          className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-neutral-500 hover:bg-black/10 md:hidden md:h-5 md:w-5 md:group-hover:flex dark:hover:bg-white/10"
        >
          ···
        </button>
      )}
    </div>
  );
}

function RenameInput({ initial, onDone }: { initial: string; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(initial);
  return (
    <div className="flex items-center gap-2 px-2 py-[3px]">
      <span className="text-accent"><IFolder size={16} /></span>
      <input
        autoFocus
        value={v}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => onDone(v)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onDone(v);
          if (e.key === "Escape") onDone(null);
        }}
        className="w-full rounded-[4px] border border-accent bg-white px-1 py-px text-[13px] outline-none ring-2 ring-accent/30 dark:bg-black/40"
      />
    </div>
  );
}

export function NameDialog({ title, onSave, onClose }: { title: string; onSave: (v: string) => void; onClose: () => void }) {
  const [v, setV] = useState("");
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={(e) => (e.preventDefault(), v.trim() && onSave(v))}>
        <input
          autoFocus
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="Folder name, e.g. Random thoughts"
          className="w-full rounded-md border border-black/15 bg-white px-2.5 py-1.5 text-[14px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/30 dark:border-white/15 dark:bg-black/30"
        />
        <p className="mt-2 text-[12px] text-neutral-500">New folders are private. You can make them public any time.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Btn type="button" onClick={onClose}>Cancel</Btn>
          <Btn primary type="submit" disabled={!v.trim()}>Create</Btn>
        </div>
      </form>
    </Dialog>
  );
}

function PublicFolderDialog({ folder, onClose }: { folder: Folder; onClose: () => void }) {
  const { s, a, toast } = useStore();
  const notes = s.notes.filter((n) => n.folderId === folder.id);
  const [all, setAll] = useState(true);
  return (
    <Dialog title={`Make “${folder.name}” public?`} onClose={onClose}>
      <p className="flex gap-2 text-[13.5px] font-medium">
        <IGlobe size={16} className="mt-0.5 shrink-0 text-accent" />
        <span>Anyone on the internet will be able to read “{folder.name}”.</span>
      </p>
      <p className="mt-2 text-neutral-600 dark:text-neutral-300">New notes in it will be public by default. You can make it private again at any time.</p>
      {notes.length > 0 && (
        <label className="mt-3 flex items-start gap-2">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="mt-0.5 accent-accentstrong" />
          <span>
            Also make its {notes.length} existing {notes.length === 1 ? "note" : "notes"} public
            <span className="block text-[12px] text-neutral-500">Leave unticked to keep them private and choose one by one.</span>
          </span>
        </label>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn
          primary
          onClick={() => {
            a.setFolderVisibility(folder.id, "public", all);
            a.confirmPublic();
            toast(`“${folder.name}” is public`);
            onClose();
          }}
        >
          Make Public
        </Btn>
      </div>
    </Dialog>
  );
}
