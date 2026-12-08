"use client";
import { EditorContent, useEditor, useEditorState, type Editor as TEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import type { Note } from "@/lib/types";
import { cx, isNotePublic, longDate, noteTitle } from "@/lib/utils";
import {
  IAa, IBookmark, IChecklist, IChevronLeft, IEllipsis, IGlobe, ILink, ILock, IOrdered, IList, IPhoto, IPin, IShare, ITrash,
} from "./Icons";
import { Avatar, Dialog, Btn, FollowBtn, useMenu, XBadge } from "./ui";
import { ShareDialog } from "./Share";
import { listVersions, restoreVersion, uploadImage, type Version } from "@/lib/db";
import { usePublicConfirm } from "./Extras";

const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: true, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
  }),
  TaskList,
  TaskItem.configure({ nested: true }),
  Image.configure({ allowBase64: false }),
  Placeholder.configure({
    placeholder: ({ editor }) => (editor.isEmpty ? "Start typing. The first line becomes the title." : ""),
  }),
];

export function NoteEditor({ note, onBack }: { note: Note | null; onBack?: () => void }) {
  const { s, me } = useStore();
  if (!note) {
    return (
      <section className="flex h-full flex-1 flex-col bg-white dark:bg-[#1e1e1e]">
        <div className="flex h-[52px] items-center px-3 md:hidden">
          {onBack && <BackBtn onClick={onBack} />}
        </div>
        <div className="flex flex-1 items-center justify-center text-[13px] text-neutral-400">No note selected</div>
      </section>
    );
  }
  const mine = !!me && note.ownerId === me.id;
  return <EditorInner key={note.id + (mine ? ":w" : ":r")} note={note} editable={mine} onBack={onBack} publicNow={isNotePublic(s, note)} />;
}

function BackBtn({ onClick, label = "Notes" }: { onClick: () => void; label?: string }) {
  return (
    <button onClick={onClick} className="-ml-1 flex items-center gap-0.5 text-[15px] text-accent md:hidden">
      <IChevronLeft size={22} /> {label}
    </button>
  );
}

function EditorInner({ note, editable, onBack, publicNow }: { note: Note; editable: boolean; onBack?: () => void; publicNow: boolean }) {
  const { s, a, toast, go, me, sync } = useStore();
  const [saved, setSaved] = useState<"saved" | "saving">("saved");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const editor = useEditor({
    extensions,
    content: note.html,
    editable,
    immediatelyRender: false,
    autofocus: editable && !note.html ? "start" : false,
    editorProps: { attributes: { class: "openly-prose", spellcheck: "true" } },
    onUpdate: ({ editor }) => {
      setSaved("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        a.updateNote(note.id, editor.isEmpty ? "" : editor.getHTML());
        setSaved("saved");
      }, 400);
    },
  });
  // Flush pending save when switching notes.
  useEffect(
    () => () => {
      if (timer.current && editor && !editor.isDestroyed) {
        clearTimeout(timer.current);
        a.updateNote(note.id, editor.isEmpty ? "" : editor.getHTML());
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor]
  );

  const author = s.users.find((u) => u.id === note.ownerId)!;
  const folder = s.folders.find((f) => f.id === note.folderId);
  const live = s.notes.find((n) => n.id === note.id) ?? note;

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-white dark:bg-[#1e1e1e]">
      <div className="flex h-[52px] shrink-0 items-center gap-1 border-b border-black/[0.07] px-3 dark:border-white/[0.07]">
        {onBack && <BackBtn onClick={onBack} />}
        {editable && editor ? (
          <EditToolbar editor={editor} note={live} publicNow={publicNow} folderPublic={folder?.visibility === "public"} />
        ) : (
          <ReadToolbar note={live} />
        )}
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[760px] px-6 pb-24 pt-4 md:px-12">
          <div className="mb-4 flex items-center justify-center gap-2 text-center text-[12px] text-neutral-400">
            {editable || live.updatedAt - live.createdAt < 60_000 ? (
              <span>{longDate(live.updatedAt)}</span>
            ) : (
              <span title={`Created ${longDate(live.createdAt)}`}>Updated {longDate(live.updatedAt)}</span>
            )}
            {editable && (
              <span className="transition-opacity">
                {sync === "error" ? "· Not saved yet, retrying…" : saved === "saving" || sync === "saving" ? "· Saving…" : "· Saved"}
              </span>
            )}
          </div>
          {!editable && (
            <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-neutral-500">
              <button
                className="flex items-center gap-2 font-medium text-neutral-800 hover:underline dark:text-neutral-200"
                onClick={() => go({ view: "notebook", handle: author.handle, folderId: "all", noteId: null })}
              >
                <Avatar user={author} size={20} />
                {author.name}
              </button>
              <XBadge user={author} />
              {folder && <span>in {folder.name}</span>}
            </div>
          )}
          {editable && s.onboarding && (
            <div className="mb-4 flex items-center gap-2 rounded-md bg-black/[0.035] px-3 py-2 text-[12.5px] text-neutral-500 dark:bg-white/[0.06] dark:text-neutral-400">
              <ILock size={13} className="shrink-0" />
              <span className="flex-1">Only you can see your notes. Make one public whenever you want to share it.</span>
              <button onClick={() => a.dismissHint()} className="shrink-0 font-medium text-accent hover:underline">Got it</button>
            </div>
          )}
          <EditorContent editor={editor} />
          {!me && !editable && (
            <p className="mt-10 border-t border-black/[0.07] pt-4 text-[13px] text-neutral-500 dark:border-white/[0.07]">
              You're reading {author.name.split(" ")[0]}'s public notebook.{" "}
              <button className="text-accent hover:underline" onClick={() => go({ view: "signin" })}>
                Start your own notebook
              </button>
            </p>
          )}
        </div>
      </div>
    </section>
  );

}


function ReadToolbar({ note }: { note: Note }) {
  const { s, a, toast, go, me } = useStore();
  const followed = !!me && s.follows.notes.includes(note.id);
  const marked = !!me && s.bookmarks.includes(note.id);
  const need = () => {
    toast("Sign in to follow and bookmark");
    go({ view: "signin" });
  };
  return (
    <div className="ml-auto flex items-center gap-1">
      <span className="mr-2 hidden items-center gap-1 text-[12px] text-neutral-400 sm:flex">
        <IGlobe size={13} /> Public note
      </span>
      <FollowBtn
        small
        label="Follow note"
        on={followed}
        onClick={() => {
          if (!me) return need();
          a.toggleFollow("notes", note.id);
          toast(followed ? "Unfollowed note" : "You'll see this note in Following when it changes");
        }}
      />
      <TB
        title={marked ? "Remove bookmark" : "Bookmark"}
        onClick={() => {
          if (!me) return need();
          a.toggleBookmark(note.id);
        }}
      >
        <IBookmark filled={marked} className={marked ? "text-accent" : ""} />
      </TB>
      <ShareBtn note={note} />
    </div>
  );
}

function ShareBtn({ note }: { note: Note }) {
  const { s, toast } = useStore();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TB
        title="Share"
        onClick={() => (isNotePublic(s, note) ? setOpen(true) : toast("Private notes can't be shared. Make it public first."))}
      >
        <IShare />
      </TB>
      {open && <ShareDialog note={note} onClose={() => setOpen(false)} />}
    </>
  );
}

function EditToolbar({ editor, note, publicNow, folderPublic }: { editor: TEditor; note: Note; publicNow: boolean; folderPublic: boolean }) {
  const { s, a, toast, go, me } = useStore();
  const menu = useMenu();
  const confirm = usePublicConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [history, setHistory] = useState(false);
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      b: e.isActive("bold"),
      i: e.isActive("italic"),
      u: e.isActive("underline"),
      task: e.isActive("taskList"),
    }),
  });
  const ch = () => editor.chain().focus();
  const formatMenu = (el: HTMLElement) =>
    menu.openAt(el, [
      { label: "Title", checked: editor.isActive("heading", { level: 1 }), onClick: () => ch().setHeading({ level: 1 }).run() },
      { label: "Heading", checked: editor.isActive("heading", { level: 2 }), onClick: () => ch().setHeading({ level: 2 }).run() },
      { label: "Subheading", checked: editor.isActive("heading", { level: 3 }), onClick: () => ch().setHeading({ level: 3 }).run() },
      { label: "Body", checked: editor.isActive("paragraph"), onClick: () => ch().setParagraph().run() },
      "sep",
      { label: "Bulleted List", icon: <IList size={14} />, checked: editor.isActive("bulletList"), onClick: () => ch().toggleBulletList().run() },
      { label: "Numbered List", icon: <IOrdered size={14} />, checked: editor.isActive("orderedList"), onClick: () => ch().toggleOrderedList().run() },
      { label: "Block Quote", checked: editor.isActive("blockquote"), onClick: () => ch().toggleBlockquote().run() },
    ]);
  const vis = note.visibility;
  return (
    <>
      <div className="flex items-center gap-0.5">
        <TB title="Format" onClick={(e) => formatMenu(e.currentTarget)}>
          <IAa size={18} />
        </TB>
        <span className="mx-1 hidden h-4 w-px bg-black/10 sm:block dark:bg-white/10" />
        <TB title="Bold (⌘B)" active={st.b} onClick={() => ch().toggleBold().run()} className="hidden font-bold sm:flex">
          B
        </TB>
        <TB title="Italic (⌘I)" active={st.i} onClick={() => ch().toggleItalic().run()} className="hidden font-serif italic sm:flex">
          I
        </TB>
        <TB title="Underline (⌘U)" active={st.u} onClick={() => ch().toggleUnderline().run()} className="hidden underline sm:flex">
          U
        </TB>
        <span className="mx-1 hidden h-4 w-px bg-black/10 sm:block dark:bg-white/10" />
        <TB title="Checklist" active={st.task} onClick={() => ch().toggleTaskList().run()}>
          <IChecklist size={17} />
        </TB>
        <TB title="Add image" onClick={() => fileRef.current?.click()}>
          <IPhoto size={17} />
        </TB>
        <TB title="Add link" onClick={() => setLinkOpen(true)}>
          <ILink size={17} />
        </TB>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (f.size > 5_000_000) return toast("Images can be up to 5 MB");
            if (!me) return;
            toast("Uploading image…");
            uploadImage(me.id, f)
              .then((src) => ch().setImage({ src, alt: f.name }).run())
              .catch(() => toast("Couldn't upload that image. Please try again."));
          }}
        />
      </div>
      <div className="ml-auto flex items-center gap-1">
        <button
          onClick={(e) =>
            menu.openAt(e.currentTarget, [
              {
                label: "Private: only you",
                icon: <ILock size={14} />,
                checked: vis === "private",
                onClick: () => {
                  a.setNoteVisibility(note.id, "private");
                  toast("Note is private");
                },
              },
              {
                label: folderPublic ? "Public: anyone with the link" : "Public (folder is private)",
                icon: <IGlobe size={14} />,
                checked: vis === "public",
                onClick: () =>
                  confirm.ask("this note", () => {
                    a.setNoteVisibility(note.id, "public");
                    toast(folderPublic ? "Note is public" : "Marked public. It stays hidden until its folder is public.");
                  }),
              },
            ])
          }
          title={publicNow ? "Visible on your public notebook" : vis === "public" ? "Public, but its folder is private" : "Only you can see this note"}
          className={cx(
            "flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium hover:bg-black/5 dark:hover:bg-white/10",
            publicNow ? "text-[#0a8a4b] dark:text-[#3fcf87]" : "text-neutral-500"
          )}
        >
          {publicNow ? <IGlobe size={14} /> : <ILock size={14} />}
          <span className="hidden sm:inline">{publicNow ? "Public" : vis === "public" ? "Public · folder private" : "Private"}</span>
        </button>
        <ShareBtn note={note} />
        <TB
          title="More"
          onClick={(e) =>
            menu.openAt(e.currentTarget, [
              { label: note.pinned ? "Unpin Note" : "Pin Note", icon: <IPin size={14} />, onClick: () => a.togglePin(note.id) },
              ...s.folders
                .filter((f) => f.ownerId === note.ownerId && f.id !== note.folderId)
                .sort((x, y) => x.order - y.order)
                .map((f) => ({ label: `Move to ${f.name}`, onClick: () => (a.moveNote(note.id, f.id), toast(`Moved to “${f.name}”`)) })),
              "sep" as const,
              { label: "Version History…", onClick: () => setHistory(true) },
              "sep" as const,
              {
                label: "Delete Note",
                icon: <ITrash size={14} />,
                danger: true,
                onClick: () => {
                  a.deleteNote(note.id);
                  toast(`Deleted “${noteTitle(note)}”`, { label: "Undo", run: () => a.restoreNote(note) });
                },
              },
            ])
          }
        >
          <IEllipsis size={18} />
        </TB>
      </div>
      {menu.node}
      {confirm.node}
      {linkOpen && <LinkDialog editor={editor} onClose={() => setLinkOpen(false)} />}
      {history && <HistoryDialog editor={editor} note={note} onClose={() => setHistory(false)} />}
    </>
  );
}

/** Private version history: only the author can see or restore older versions. */
function HistoryDialog({ editor, note, onClose }: { editor: TEditor; note: Note; onClose: () => void }) {
  const { replaceNote, toast } = useStore();
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [sel, setSel] = useState<Version | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    listVersions(note.id)
      .then((v) => (setVersions(v), setSel(v[0] ?? null)))
      .catch(() => (setVersions([]), toast("Couldn't load version history")));
  }, [note.id, toast]);
  const restore = async () => {
    if (!sel) return;
    setBusy(true);
    try {
      const n = await restoreVersion(sel.id);
      editor.commands.setContent(n.html);
      replaceNote(n);
      toast(`Restored the version from ${longDate(sel.createdAt)}`);
      onClose();
    } catch {
      toast("Couldn't restore that version. Please try again.");
      setBusy(false);
    }
  };
  return (
    <Dialog title="Version History" onClose={onClose} wide>
      <p className="mb-3 text-[12px] text-neutral-500">Only you can see older versions. Visitors only see that the note was updated.</p>
      {versions === null ? (
        <p className="py-6 text-center text-neutral-400">Loading…</p>
      ) : versions.length === 0 ? (
        <p className="py-6 text-center text-neutral-400">No earlier versions yet. Openly keeps a version every 10 minutes while you edit.</p>
      ) : (
        <div className="flex h-[min(420px,60vh)] gap-3">
          <ul className="w-[38%] shrink-0 overflow-y-auto rounded-md border border-black/10 dark:border-white/10">
            {versions.map((v) => (
              <li key={v.id}>
                <button
                  onClick={() => setSel(v)}
                  className={cx("block w-full px-2.5 py-2 text-left text-[12.5px]", sel?.id === v.id ? "bg-accent/15" : "hover:bg-black/5 dark:hover:bg-white/5")}
                >
                  <div className="font-medium">{longDate(v.createdAt)}</div>
                  <div className="truncate text-neutral-500">{noteTitle(v)}</div>
                </button>
              </li>
            ))}
          </ul>
          <div className="openly-prose min-w-0 flex-1 overflow-y-auto rounded-md border border-black/10 p-3 text-[13px] dark:border-white/10">
            {sel && <VersionPreview html={sel.html} />}
          </div>
        </div>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn primary disabled={!sel || busy} onClick={restore}>Restore This Version</Btn>
      </div>
    </Dialog>
  );
}

/** Read-only render of an old version, through the same editor schema (so it is sanitised the same way). */
function VersionPreview({ html }: { html: string }) {
  const ed = useEditor({ extensions, content: html, editable: false, immediatelyRender: false }, [html]);
  return <EditorContent editor={ed} />;
}

function LinkDialog({ editor, onClose }: { editor: TEditor; onClose: () => void }) {
  const [url, setUrl] = useState(editor.getAttributes("link").href ?? "");
  const apply = () => {
    let u = url.trim();
    if (!u) {
      editor.chain().focus().unsetLink().run();
      return onClose();
    }
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    if (!/^https?:\/\/[^\s]+$/i.test(u)) return;
    const { empty } = editor.state.selection;
    if (empty) editor.chain().focus().insertContent(`<a href="${u.replace(/"/g, "%22")}">${u.replace(/</g, "&lt;")}</a> `).run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href: u }).run();
    onClose();
  };
  return (
    <Dialog title="Add link" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <input
          autoFocus
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://"
          className="w-full rounded-md border border-black/15 bg-white px-2.5 py-1.5 text-[14px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/30 dark:border-white/15 dark:bg-black/30"
        />
        <div className="mt-4 flex justify-end gap-2">
          <Btn type="button" onClick={onClose}>Cancel</Btn>
          <Btn primary type="submit">Add</Btn>
        </div>
      </form>
    </Dialog>
  );
}

export function TB({
  children, active, className, ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      {...p}
      className={cx(
        "flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-[14px] text-neutral-500 transition-colors hover:bg-black/5 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-neutral-100",
        active && "bg-black/[0.07] text-neutral-900 dark:bg-white/15 dark:text-white",
        className
      )}
    >
      {children}
    </button>
  );
}
