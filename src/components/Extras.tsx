"use client";
import { useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { markdownToHtml, sanitizeHtml, splitPasted } from "@/lib/import";
import { cx, notePreview, noteTitle } from "@/lib/utils";
import { IFolder, IGlobe, ILock } from "./Icons";
import type { Note } from "@/lib/types";
import { useFeed } from "./Social";
import { Avatar, Btn, Dialog, MockTag } from "./ui";

/* ---------------- Ask once before anything goes public ---------------- */

export function usePublicConfirm() {
  const { s, a } = useStore();
  const [pending, setPending] = useState<{ what: string; run: () => void } | null>(null);
  const ask = (what: string, run: () => void) => (s.confirmedPublic ? run() : setPending({ what, run }));
  const node = pending ? (
    <Dialog title="Make it public?" onClose={() => setPending(null)}>
      <p className="flex gap-2 text-[13.5px]">
        <IGlobe size={16} className="mt-0.5 shrink-0 text-accent" />
        <span>Anyone on the internet will be able to read {pending.what}.</span>
      </p>
      <p className="mt-2 text-[12px] text-neutral-500">You can make it private again at any time. We'll only ask this once.</p>
      <div className="mt-5 flex justify-end gap-2">
        <Btn onClick={() => setPending(null)}>Cancel</Btn>
        <Btn primary onClick={() => (a.confirmPublic(), pending.run(), setPending(null))}>Make Public</Btn>
      </div>
    </Dialog>
  ) : null;
  return { ask, node };
}

/* ---------------- One-tap Private / Public switch ---------------- */

export function VisibilityToggle({ note, size = "sm", onPublic }: { note: Note; size?: "sm" | "lg"; onPublic?: () => void }) {
  const { a, toast } = useStore();
  const confirm = usePublicConfirm();
  const on = note.visibility === "public";
  const flip = () =>
    on
      ? (a.setNoteVisibility(note.id, "private"), toast("Private: only you can see this note"))
      : confirm.ask("this note", () => {
          a.setNoteVisibility(note.id, "public");
          toast("Public: anyone with the link can read it");
          onPublic?.();
        });
  return (
    <>
      <button
        role="switch"
        aria-checked={on}
        onClick={flip}
        title={on ? "Public: anyone can read this note. Tap to make private." : "Private: only you can see this note. Tap to make public."}
        className={cx(
          "flex items-center gap-2 rounded-full border font-medium transition-colors",
          size === "lg" ? "px-3.5 py-2 text-[14px]" : "px-2.5 py-1 text-[12.5px]",
          on ? "border-accent/40 bg-accentsoft text-accentink" : "border-black/10 text-neutral-600 hover:bg-black/[0.04] dark:border-white/15 dark:text-neutral-300 dark:hover:bg-white/[0.06]"
        )}
      >
        {on ? <IGlobe size={14} /> : <ILock size={14} />}
        {on ? "Public" : "Private"}
        <span className={cx("relative inline-block h-[16px] w-[28px] rounded-full transition-colors", on ? "bg-accentstrong" : "bg-black/20 dark:bg-white/25")}>
          <span className={cx("absolute top-[2px] h-[12px] w-[12px] rounded-full bg-white shadow transition-all", on ? "left-[14px]" : "left-[2px]")} />
        </span>
      </button>
      {confirm.node}
    </>
  );
}

/* ---------------- Import from Apple Notes / Markdown ---------------- */

export function ImportDialog({ onClose, onDone }: { onClose: () => void; onDone: (folderId: string) => void }) {
  const { s, a, me, toast } = useStore();
  const [tab, setTab] = useState<"paste" | "files">("paste");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<{ name: string; html: string }[]>([]);
  const myFolders = s.folders.filter((f) => f.ownerId === me?.id).sort((x, y) => x.order - y.order);
  const [target, setTarget] = useState<string>("__new");
  const fileRef = useRef<HTMLInputElement>(null);

  const pasted = splitPasted(text).map(markdownToHtml);
  const items = tab === "paste" ? pasted : files.map((f) => f.html);

  const readFiles = async (list: FileList | null) => {
    if (!list) return;
    const out: { name: string; html: string }[] = [];
    for (const f of [...list].slice(0, 200)) {
      if (f.size > 2_000_000) continue;
      const raw = await f.text();
      const isHtml = /\.html?$/i.test(f.name) || /^\s*</.test(raw);
      let html = isHtml ? sanitizeHtml(raw) : markdownToHtml(raw);
      // Use the file name as the title when the file doesn't start with one.
      const base = f.name.replace(/\.(md|markdown|txt|html?)$/i, "");
      if (!/^<h1>/.test(html) && base && !html.replace(/<[^>]+>/g, "").trim().startsWith(base)) html = `<h1>${base.replace(/</g, "&lt;")}</h1>` + html;
      out.push({ name: f.name, html });
    }
    setFiles(out);
  };

  const doImport = () => {
    const r = a.importNotes(target === "__new" ? { newFolder: "Imported" } : { folderId: target }, items);
    if (!r) return;
    toast(`Imported ${r.count} ${r.count === 1 ? "note" : "notes"}. They're private.`);
    onDone(r.folderId);
  };

  return (
    <Dialog title="Import notes" onClose={onClose} wide>
      <div className="mb-3 grid grid-cols-2 rounded-lg bg-black/[0.06] p-0.5 dark:bg-white/10">
        {(["paste", "files"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cx("rounded-md py-1", tab === t && "bg-white shadow-sm dark:bg-white/20")}>
            {t === "paste" ? "Paste text" : "Upload files"}
          </button>
        ))}
      </div>
      {tab === "paste" ? (
        <>
          <textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={9}
            placeholder={"Paste a note from Apple Notes, or any Markdown.\n\nThe first line becomes the title.\n\n===\n\nA line with only === starts another note."}
            className="w-full resize-y rounded-md border border-black/15 bg-white px-2.5 py-2 font-mono text-[12.5px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/30 dark:border-white/15 dark:bg-black/30"
          />
          <p className="mt-1 text-[12px] text-neutral-500">In Apple Notes, select a note's text with ⌘A, copy it and paste it here.</p>
        </>
      ) : (
        <>
          <button
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => (e.preventDefault(), readFiles(e.dataTransfer.files))}
            className="flex w-full flex-col items-center gap-1 rounded-lg border border-dashed border-black/20 px-4 py-8 text-center hover:bg-black/[0.02] dark:border-white/20 dark:hover:bg-white/[0.03]"
          >
            <span className="font-medium">Choose or drop files</span>
            <span className="text-[12px] text-neutral-500">Markdown (.md), text (.txt) or HTML exports. One file becomes one note.</span>
          </button>
          <input ref={fileRef} type="file" multiple accept=".md,.markdown,.txt,.html,.htm,text/markdown,text/plain,text/html" hidden onChange={(e) => readFiles(e.target.files)} />
          {files.length > 0 && <p className="mt-2 text-[12px] text-neutral-500">{files.length} files ready: {files.slice(0, 4).map((f) => f.name).join(", ")}{files.length > 4 ? "…" : ""}</p>}
        </>
      )}
      {items.length > 0 && (
        <div className="mt-3 max-h-[120px] overflow-y-auto rounded-md border border-black/10 bg-white px-3 py-1 dark:border-white/10 dark:bg-black/20">
          {items.slice(0, 20).map((h, i) => (
            <div key={i} className="truncate border-b border-black/[0.05] py-1.5 last:border-0 dark:border-white/[0.06]">
              <span className="font-medium">{noteTitle({ html: h })}</span>
              <span className="text-neutral-500"> · {notePreview({ html: h })}</span>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
          <IFolder size={15} className="text-accent" />
          <select value={target} onChange={(e) => setTarget(e.target.value)} className="rounded-md border border-black/15 bg-white px-1.5 py-1 dark:border-white/15 dark:bg-black/30">
            <option value="__new">New folder “Imported”</option>
            {myFolders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
        <span className="text-[12px] text-neutral-500">Imported notes are private.</span>
        <div className="ml-auto flex gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn primary disabled={!items.length} onClick={doImport}>
            Import{items.length ? ` ${items.length}` : ""}
          </Btn>
        </div>
      </div>
    </Dialog>
  );
}

/* ---------------- Weekly email digest (mock) ---------------- */

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function DigestSettings() {
  const { s, a } = useStore();
  const d = s.digest ?? { on: false, day: "Sunday", email: "" };
  const [preview, setPreview] = useState(false);
  return (
    <div className="mb-5">
      <div className="mb-1 flex items-center gap-2 text-[12px] font-semibold text-neutral-500">Weekly email <MockTag /></div>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={d.on} onChange={(e) => a.setDigest({ ...d, on: e.target.checked })} className="mt-0.5 accent-accentstrong" />
        <span>Send me one quiet email a week with what changed in notebooks I follow.</span>
      </label>
      {d.on && (
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-5">
          <input
            type="email"
            value={d.email}
            onChange={(e) => a.setDigest({ ...d, email: e.target.value })}
            placeholder="you@example.com"
            className="min-w-0 flex-1 rounded-md border border-black/15 bg-white px-2 py-1 outline-none focus:border-accent dark:border-white/15 dark:bg-black/30"
          />
          <select value={d.day} onChange={(e) => a.setDigest({ ...d, day: e.target.value })} className="rounded-md border border-black/15 bg-white px-1.5 py-1 dark:border-white/15 dark:bg-black/30">
            {DAYS.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
      )}
      <button onClick={() => setPreview(true)} className="mt-2 pl-5 text-[12.5px] text-accent hover:underline">Preview this week's email</button>
      <p className="pl-5 text-[11.5px] text-neutral-400">X doesn't always share an email address, so we ask for it here. Nothing is sent from the prototype.</p>
      {preview && <DigestPreview day={d.day} onClose={() => setPreview(false)} />}
    </div>
  );
}

function DigestPreview({ day, onClose }: { day: string; onClose: () => void }) {
  const { s } = useStore();
  const week = useFeed().filter((u) => Date.now() - u.note.meaningfulAt < 7 * 86400000);
  const byAuthor = new Map<string, typeof week>();
  for (const u of week) byAuthor.set(u.note.ownerId, [...(byAuthor.get(u.note.ownerId) ?? []), u]);
  return (
    <Dialog title={`Email preview · every ${day}`} onClose={onClose} wide>
      <div className="rounded-lg border border-black/10 bg-white p-6 text-neutral-900">
        <div className="text-[15px] font-semibold tracking-[-0.02em]">openly</div>
        <h3 className="mt-4 text-[18px] font-bold">This week in notebooks you follow</h3>
        <p className="mt-1 text-[13px] text-neutral-500">{week.length ? `${week.length} notes were written or updated.` : "Quiet week. Nothing changed."}</p>
        {[...byAuthor.entries()].map(([uid, list]) => {
          const u = s.users.find((x) => x.id === uid)!;
          return (
            <div key={uid} className="mt-5">
              <div className="flex items-center gap-2 text-[13px] font-semibold"><Avatar user={u} size={20} /> {u.name}</div>
              {list.map(({ note, kind }) => (
                <div key={note.id} className="mt-2 border-l-2 border-accentstrong/40 pl-3">
                  <div className="text-[13.5px] font-semibold">{noteTitle(note)} <span className="text-[11px] font-normal text-neutral-400">{kind === "New" ? "new" : "updated"}</span></div>
                  <div className="line-clamp-2 text-[12.5px] text-neutral-500">{notePreview(note)}</div>
                </div>
              ))}
            </div>
          );
        })}
        <p className="mt-6 border-t border-black/10 pt-3 text-[11px] text-neutral-400">One email a week. No ranking, no counts. Unsubscribe in one click.</p>
      </div>
    </Dialog>
  );
}
