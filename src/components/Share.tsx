"use client";
import { useStore } from "@/lib/store";
import type { Note, User } from "@/lib/types";
import { blocks, noteTitle } from "@/lib/utils";
import { IX } from "./Icons";
import { Avatar, Btn, copyText, Dialog, noteUrl, PUBLIC_HOST } from "./ui";
import { VisibilityToggle } from "./Extras";

/**
 * The link-preview card (Open Graph image, 1200×630) shown when a note is shared on X.
 * Production: rendered server-side at /[handle]/[noteId]/opengraph-image with next/og,
 * from the same layout, and only for public notes.
 */
export function ShareCard({ note, author, folderName }: { note: Note; author: User; folderName?: string }) {
  const lines = blocks(note.html).slice(1, 4).join(" ");
  return (
    <div className="relative aspect-[1200/630] w-full overflow-hidden rounded-xl border border-black/10 bg-white text-neutral-900 dark:border-white/10">
      <div className="absolute inset-0 flex flex-col p-[6%]">
        <div className="flex items-center gap-2 text-[clamp(10px,2.2cqw,15px)] text-neutral-400">
          <span className="font-semibold tracking-[-0.02em] text-neutral-900">openly</span>
          {folderName && <span>· {folderName}</span>}
        </div>
        <div className="mt-[4%] line-clamp-2 text-[clamp(16px,5cqw,34px)] font-bold leading-[1.12] tracking-[-0.02em]">{noteTitle(note)}</div>
        <p className="mt-[3%] line-clamp-3 text-[clamp(11px,2.8cqw,18px)] leading-snug text-neutral-500">{lines}</p>
        <div className="mt-auto flex items-center gap-2.5 border-t border-black/[0.08] pt-[3.5%]">
          <Avatar user={author} size={28} />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[clamp(11px,2.5cqw,15px)] font-semibold">{author.name}</div>
            <div className="flex items-center gap-1 text-[clamp(10px,2.2cqw,13px)] text-neutral-500">
              <span className="inline-flex h-3 w-3 items-center justify-center rounded-[3px] bg-neutral-900 text-white"><IX size={7} /></span>
              @{author.handle}
            </div>
          </div>
          <span className="ml-auto text-[clamp(10px,2.2cqw,13px)] text-neutral-400">{PUBLIC_HOST}/{author.handle}</span>
        </div>
      </div>
      <div className="absolute inset-y-0 left-0 w-[1.2%] bg-accentstrong" />
    </div>
  );
}

export function ShareDialog({ note, onClose }: { note: Note; onClose: () => void }) {
  const { s, toast } = useStore();
  const author = s.users.find((u) => u.id === note.ownerId)!;
  const folder = s.folders.find((f) => f.id === note.folderId);
  const url = noteUrl(author.handle, note.id);
  const live = s.notes.find((n) => n.id === note.id) ?? note;
  if (live.visibility !== "public") {
    return (
      <Dialog title="Share note" onClose={onClose}>
        <p className="text-[13.5px]">This note is private. Make it public to get a link anyone can open.</p>
        <div className="mt-4 flex justify-center">
          <VisibilityToggle note={live} size="lg" />
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title="Share note" onClose={onClose} wide>
      <div style={{ containerType: "inline-size" }}>
        <ShareCard note={live} author={author} folderName={folder?.visibility === "public" ? folder.name : undefined} />
      </div>
      <div className="mt-2 flex items-start justify-between gap-3">
        <p className="text-[12px] text-neutral-500">This is how the link looks when posted on X. The link keeps working if you rename the note.</p>
        {note.ownerId === s.meId && <VisibilityToggle note={live} />}
      </div>
      <div className="mt-4 flex items-center gap-2">
        <input readOnly value={url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-md border border-black/15 bg-white px-2.5 py-1.5 text-[13px] text-neutral-600 outline-none dark:border-white/15 dark:bg-black/30 dark:text-neutral-300" />
        <Btn
          primary
          onClick={async () => {
            const ok = await copyText("https://" + url);
            toast(ok ? "Link copied" : "Select the link and copy it");
            if (ok) onClose();
          }}
        >
          Copy link
        </Btn>
      </div>
      <a
        href={`https://x.com/intent/post?url=${encodeURIComponent("https://" + url)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 flex items-center justify-center gap-2 rounded-md bg-black py-2 text-[13px] font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-black"
      >
        <IX size={12} /> Post on X
      </a>
      <p className="mt-2 text-center text-[11px] text-neutral-400">Mock: the openly.so link isn't live yet.</p>
    </Dialog>
  );
}
