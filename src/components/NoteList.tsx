"use client";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useStore } from "@/lib/store";
import type { Note } from "@/lib/types";
import { blocks, cx, dateSection, hasImage, isNotePublic, listDate, notePreview, noteTitle } from "@/lib/utils";
import { IShare, IChevronLeft, ICompose, IFolder, IGlobe, IList, IPin, ISearch, ITrash, IPhoto, ILock } from "./Icons";
import { Avatar, useMenu, type MenuItem } from "./ui";
import { usePublicConfirm } from "./Extras";
import { ShareDialog } from "./Share";

type Props = {
  title: string;
  notes: Note[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCompose?: () => void;
  showFolder?: boolean;
  showAuthor?: boolean;
  editable?: boolean;
  header?: ReactNode;
  footer?: ReactNode;
  empty?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
};

export function NoteList({ title, notes, selectedId, onSelect, onCompose, showFolder, showAuthor, editable, header, footer, empty, onBack, backLabel = "Folders" }: Props) {
  const { s, a, toast } = useStore();
  const [q, setQ] = useState("");
  const [sharing, setSharing] = useState<Note | null>(null);
  const menu = useMenu();
  const confirm = usePublicConfirm();
  // Touch: long-press a note for its menu (iOS doesn't send contextmenu).
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; fired: boolean } | null>(null);
  const longPress = (n: Note) =>
    editable
      ? {
          onPointerDown: (e: React.PointerEvent) => {
            if (e.pointerType !== "touch") return;
            const { clientX, clientY } = e;
            const p = { fired: false, timer: setTimeout(() => { p.fired = true; menu.open({ clientX, clientY }, noteMenu(n)); }, 500) };
            press.current = p;
          },
          onPointerUp: () => press.current && clearTimeout(press.current.timer),
          onPointerMove: () => press.current && clearTimeout(press.current.timer),
          onClickCapture: (e: React.MouseEvent) => {
            if (press.current?.fired) { e.stopPropagation(); e.preventDefault(); press.current = null; }
          },
        }
      : {};

  const sorted = useMemo(() => {
    const k = s.sort;
    const ql = q.trim().toLowerCase();
    const list = ql ? notes.filter((n) => blocks(n.html).join(" ").toLowerCase().includes(ql)) : notes;
    return [...list].sort((x, y) =>
      k === "title" ? noteTitle(x).localeCompare(noteTitle(y)) : k === "created" ? y.createdAt - x.createdAt : y.updatedAt - x.updatedAt
    );
  }, [notes, q, s.sort]);

  const pinned = sorted.filter((n) => n.pinned);
  const rest = sorted.filter((n) => !n.pinned);
  const groups: [string, Note[]][] = [];
  if (pinned.length) groups.push(["Pinned", pinned]);
  if (s.sort === "title") {
    if (rest.length) groups.push(["Notes", rest]);
  } else {
    for (const n of rest) {
      const sec = dateSection(s.sort === "created" ? n.createdAt : n.updatedAt);
      const g = groups.find((x) => x[0] === sec && x[1] !== pinned);
      if (g) g[1].push(n);
      else groups.push([sec, [n]]);
    }
  }

  const noteMenu = (n: Note): MenuItem[] => [
    { label: n.pinned ? "Unpin Note" : "Pin Note", icon: <IPin size={14} />, onClick: () => a.togglePin(n.id) },
    {
      label: n.visibility === "public" ? "Make Private" : "Make Public",
      icon: n.visibility === "public" ? <ILock size={14} /> : <IGlobe size={14} />,
      onClick: () =>
        n.visibility === "public" ? a.setNoteVisibility(n.id, "private") : confirm.ask("this note", () => a.setNoteVisibility(n.id, "public")),
    },
    { label: "Share…", icon: <IShare size={14} />, onClick: () => setSharing(n) },
    "sep",
    { label: "Delete Note", icon: <ITrash size={14} />, danger: true, onClick: () => (a.deleteNote(n.id), toast(`Deleted “${noteTitle(n)}”`, { label: "Undo", run: () => a.restoreNote(n) })) },
  ];

  return (
    <section className="flex h-full w-full flex-col border-r border-black/[0.08] bg-white md:w-[300px] md:shrink-0 lg:w-[320px] dark:border-black/60 dark:bg-[#1e1e1e]">
      <div className="flex h-[52px] shrink-0 items-center gap-2 px-3">
        {onBack && (
          <button onClick={onBack} className="-ml-1 flex items-center text-[15px] text-accent md:hidden">
            <IChevronLeft size={22} />
            {backLabel}
          </button>
        )}
        <div className={cx("min-w-0 flex-1", onBack && "max-md:text-center")}>
          <div className="truncate text-[13px] font-semibold">{title}</div>
          <div className="text-[11px] text-neutral-400">{notes.length} {notes.length === 1 ? "note" : "notes"}</div>
        </div>
        <button
          title="Sort"
          onClick={(e) =>
            menu.openAt(e.currentTarget, [
              { label: "Date Edited", checked: s.sort === "edited", onClick: () => a.setSort("edited") },
              { label: "Date Created", checked: s.sort === "created", onClick: () => a.setSort("created") },
              { label: "Title", checked: s.sort === "title", onClick: () => a.setSort("title") },
            ])
          }
          className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
        >
          <IList size={17} />
        </button>
        {onCompose && (
          <button
            title="New Note (⌥N)"
            onClick={onCompose}
            className="flex max-md:hidden h-8 w-8 items-center justify-center rounded-md text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ICompose size={18} />
          </button>
        )}
      </div>
      <div className="px-3 pb-2">
        <label className="flex items-center gap-1.5 rounded-md bg-black/[0.05] px-2 py-[5px] text-neutral-400 dark:bg-white/[0.08]">
          <ISearch size={14} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            className="w-full bg-transparent text-[13px] text-neutral-900 outline-none placeholder:text-neutral-400 dark:text-neutral-100 max-md:text-[16px]"
          />
        </label>
      </div>
      <div className="flex-1 overflow-y-auto pb-20">
        {header}
        {sorted.length === 0 && (
          <div className="px-6 py-16 text-center text-[13px] text-neutral-400">{q ? "No results" : empty ?? "No notes"}</div>
        )}
        {groups.map(([label, list]) => (
          <div key={label} className="mb-2">
            <div className="sticky top-0 z-[1] bg-white/95 px-5 pb-1 pt-3 text-[12px] font-semibold text-neutral-800 backdrop-blur dark:bg-[#1e1e1e]/95 dark:text-neutral-200">
              {label}
            </div>
            <ul className="px-2.5">
              {list.map((n, i) => {
                const sel = n.id === selectedId;
                const author = showAuthor ? s.users.find((u) => u.id === n.ownerId) : null;
                const folder = showFolder || showAuthor ? s.folders.find((f) => f.id === n.folderId) : null;
                const pub = isNotePublic(s, n);
                return (
                  <li key={n.id}>
                    <button
                      onClick={() => onSelect(n.id)}
                      onContextMenu={editable ? (e) => menu.open(e, noteMenu(n)) : undefined}
                      {...longPress(n)}
                      className={cx(
                        "group relative block w-full rounded-md px-3 py-2 text-left",
                        sel ? "bg-accentsoft" : "hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold text-neutral-900 dark:text-neutral-100">{noteTitle(n)}</span>
                        {editable && pub && <IGlobe size={11} className="shrink-0 text-neutral-400" aria-label="Public" />}
                      </div>
                      <div className="mt-px flex gap-2 text-[12.5px]">
                        <span className="shrink-0 text-neutral-700 dark:text-neutral-300">{listDate(s.sort === "created" ? n.createdAt : n.updatedAt)}</span>
                        <span className="truncate text-neutral-500 dark:text-neutral-400">{notePreview(n)}</span>
                      </div>
                      {(folder || author) && (
                        <div className="mt-0.5 flex items-center gap-1 text-[12px] text-neutral-400">
                          {author ? <Avatar user={author} size={14} /> : <IFolder size={13} />}
                          <span className="truncate">{author ? `${author.name}${folder?.visibility === "public" ? ` · ${folder.name}` : ""}` : folder!.name}</span>
                        </div>
                      )}
                      {hasImage(n) && (
                        <IPhoto size={14} className="absolute right-3 top-2.5 text-neutral-300 dark:text-neutral-600" />
                      )}
                    </button>
                    {i < list.length - 1 && !sel && list[i + 1]?.id !== selectedId && (
                      <div className="mx-3 h-px bg-black/[0.06] dark:bg-white/[0.06]" />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {footer}
      </div>
      {menu.node}
      {confirm.node}
      {sharing && <ShareDialog note={sharing} onClose={() => setSharing(null)} />}
    </section>
  );
}
