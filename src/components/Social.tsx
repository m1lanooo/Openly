"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import type { Note, User } from "@/lib/types";
import { blocks, canView, cx, isNotePublic, MEANINGFUL_GAP, notePreview, noteTitle, relative } from "@/lib/utils";
import { IBlock, IChevronLeft, IEllipsis, IFlag, IFolder, ISearch, IShare } from "./Icons";
import { Avatar, Btn, copyText, Dialog, FollowBtn, PUBLIC_HOST, useMenu, XBadge } from "./ui";

/* ---------------- Profile header shown above a visited notebook's notes ---------------- */

export function ProfileHeader({ user, folderId }: { user: User; folderId: string | "all" }) {
  const { s, a, me, toast, go } = useStore();
  const menu = useMenu();
  const [report, setReport] = useState(false);
  const following = !!me && s.follows.users.includes(user.id);
  const folder = folderId !== "all" ? s.folders.find((f) => f.id === folderId) : null;
  const folderFollowed = !!me && !!folder && s.follows.folders.includes(folder.id);
  const blocked = s.blocked.includes(user.id);
  const need = () => (toast("Sign in with X to follow"), go({ view: "signin" }));
  const publicCount = s.notes.filter((n) => n.ownerId === user.id && isNotePublic(s, n)).length;

  return (
    <div className="mx-3 mb-2 border-b border-black/[0.07] px-2 pb-4 pt-1 dark:border-white/[0.07]">
      <div className="flex items-start gap-3">
        <Avatar user={user} size={44} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{user.name}</div>
          <XBadge user={user} />
        </div>
        <button
          aria-label="More"
          onClick={(e) =>
            menu.openAt(e.currentTarget, [
              {
                label: "Copy notebook link",
                icon: <IShare size={14} />,
                onClick: async () => {
                  const ok = await copyText(`https://${PUBLIC_HOST}/${user.handle}`);
                  toast(ok ? "Link copied" : `${PUBLIC_HOST}/${user.handle}`);
                },
              },
              "sep",
              { label: "Report…", icon: <IFlag size={14} />, onClick: () => (me ? setReport(true) : need()) },
              {
                label: blocked ? "Unblock" : "Block",
                icon: <IBlock size={14} />,
                danger: !blocked,
                onClick: () => {
                  if (!me) return need();
                  a.block(user.id, !blocked);
                  toast(blocked ? `Unblocked ${user.name}` : `Blocked ${user.name}. You won't see their notes.`);
                },
              },
            ])
          }
          className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
        >
          <IEllipsis size={17} />
        </button>
      </div>
      <p className="mt-2 text-[13px] leading-snug text-neutral-600 dark:text-neutral-300">{user.bio}</p>
      <div className="mt-1 text-[12px] text-neutral-400">
        {user.location ? `${user.location} · ` : ""}
        {publicCount} public notes · {PUBLIC_HOST}/{user.handle}
      </div>
      {!blocked && (
        <div className="mt-3 flex flex-wrap gap-2">
          <FollowBtn on={following} onClick={() => (me ? (a.toggleFollow("users", user.id), toast(following ? `Unfollowed ${user.name}` : `Following ${user.name}`)) : need())} />
          {folder && (
            <FollowBtn
              on={folderFollowed}
              label={`Follow “${folder.name}”`}
              onClick={() => (me ? (a.toggleFollow("folders", folder.id), toast(folderFollowed ? "Unfollowed folder" : `Following “${folder.name}”`)) : need())}
            />
          )}
        </div>
      )}
      {blocked && <p className="mt-3 text-[12px] text-red-600">You blocked this person.</p>}
      {menu.node}
      {report && (
        <Dialog title={`Report ${user.name}`} onClose={() => setReport(false)}>
          <p className="mb-3 text-neutral-600 dark:text-neutral-300">What's wrong with this notebook?</p>
          <div className="flex flex-col gap-1.5">
            {["Spam", "Harassment or hate", "Impersonation", "Something else"].map((r) => (
              <Btn
                key={r}
                className="text-left"
                onClick={() => {
                  a.report(user.id);
                  setReport(false);
                  toast("Thanks. Report recorded (mock, not sent).");
                }}
              >
                {r}
              </Btn>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ---------------- Following ---------------- */

type Update = { note: Note; kind: "New" | "Updated"; reasons: string[] };

export function useFeed(): Update[] {
  const { s, me } = useStore();
  return useMemo(() => {
    if (!me) return [];
    const map = new Map<string, Update>();
    for (const n of s.notes) {
      if (n.ownerId === me.id || !canView(s, n, me.id)) continue;
      const reasons: string[] = [];
      if (s.follows.users.includes(n.ownerId)) reasons.push("person");
      if (s.follows.folders.includes(n.folderId)) reasons.push("folder");
      if (s.follows.notes.includes(n.id)) reasons.push("note");
      if (!reasons.length) continue;
      // One entry per note, at its last meaningful update: keystrokes are grouped, not listed.
      map.set(n.id, { note: n, kind: n.meaningfulAt - n.createdAt < MEANINGFUL_GAP ? "New" : "Updated", reasons });
    }
    return [...map.values()].sort((x, y) => y.note.meaningfulAt - x.note.meaningfulAt);
  }, [s, me]);
}

export function FollowingView({ onOpen, onBack }: { onOpen: (n: Note) => void; onBack: () => void }) {
  const { s, a, me, go } = useStore();
  useEffect(() => {
    if (me) return () => a.markFollowingSeen(); // everything shown counts as seen once you leave
  }, [me, a]);
  const feed = useFeed();
  const [manage, setManage] = useState(false);
  return (
    <div className="flex h-full min-w-0 flex-1">
      <section className={cx("flex h-full w-full flex-col bg-white md:w-[420px] md:shrink-0 md:border-r md:border-black/[0.08] dark:bg-[#1e1e1e] dark:md:border-black/60", manage && "max-md:hidden")}>
        <div className="flex h-[52px] shrink-0 items-center gap-2 px-4">
          <button onClick={onBack} className="-ml-2 text-accent md:hidden"><IChevronLeft size={22} /></button>
          <div className="flex-1">
            <div className="text-[13px] font-semibold">Following</div>
            <div className="text-[11px] text-neutral-400">New and updated notes, newest first</div>
          </div>
          {me && <button onClick={() => setManage(true)} className="text-[13px] text-accent md:hidden">Manage</button>}
        </div>
        <div className="flex-1 overflow-y-auto px-2.5 pb-20">
          {!me && <Empty text="Sign in to follow people, folders and notes." action={<Btn primary onClick={() => go({ view: "signin" })}>Sign in with X</Btn>} />}
          {me && feed.length === 0 && (
            <Empty
              text="Follow a few notebooks. When they write something new or update a note, it shows up here."
              action={<><SuggestedList /><Btn className="mt-2" onClick={() => go({ view: "explore" })}>Explore more notebooks</Btn></>}
            />
          )}
          {feed.map(({ note, kind, reasons }) => {
            const u = s.users.find((x) => x.id === note.ownerId)!;
            const f = s.folders.find((x) => x.id === note.folderId);
            return (
              <button
                key={note.id}
                onClick={() => onOpen(note)}
                className="flex w-full gap-3 border-b border-black/[0.06] px-2.5 py-3 text-left hover:bg-black/[0.025] dark:border-white/[0.06] dark:hover:bg-white/[0.03]"
              >
                <Avatar user={u} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2 text-[12.5px]">
                    <span className="truncate font-medium">{u.name}</span>
                    <span className="shrink-0 text-neutral-400">{relative(note.meaningfulAt)}</span>
                    <span className={cx("ml-auto shrink-0 rounded px-1.5 text-[10.5px] font-semibold", kind === "New" ? "bg-accentsoft text-accentink" : "bg-black/[0.05] text-neutral-500 dark:bg-white/10 dark:text-neutral-300")}>
                      {kind}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[14px] font-semibold">{noteTitle(note)}</div>
                  <div className="line-clamp-2 text-[13px] leading-snug text-neutral-500 dark:text-neutral-400">{notePreview(note)}</div>
                  <div className="mt-1 flex items-center gap-1 text-[11.5px] text-neutral-400">
                    {f?.visibility === "public" && <><IFolder size={12} /> {f.name}</>}
                    {reasons.includes("note") && <span>· You follow this note</span>}
                    {!reasons.includes("note") && reasons.includes("folder") && <span>· You follow this folder</span>}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
      <section className={cx("h-full flex-1 overflow-y-auto bg-white dark:bg-[#1e1e1e]", manage ? "block" : "max-md:hidden")}>
        <div className="flex h-[52px] items-center px-3 md:hidden">
          <button onClick={() => setManage(false)} className="flex items-center text-[15px] text-accent"><IChevronLeft size={22} />Following</button>
        </div>
        {me && <FollowingManager />}
      </section>
    </div>
  );
}

function FollowingManager() {
  const { s, a, go } = useStore();
  const people = s.users.filter((u) => s.follows.users.includes(u.id));
  const folders = s.folders.filter((f) => s.follows.folders.includes(f.id));
  const notes = s.notes.filter((n) => s.follows.notes.includes(n.id) && canView(s, n, s.meId));
  return (
    <div className="mx-auto max-w-[560px] px-6 py-6 md:px-10 md:py-10">
      <h2 className="text-[20px] font-bold">What you follow</h2>
      <p className="mt-1 text-[13px] text-neutral-500">Calm by design: one entry per note, grouped edits, no counts and no ranking.</p>
      <Group title="People" empty="No one yet.">
        {people.map((u) => (
          <Item key={u.id} onClick={() => go({ view: "notebook", handle: u.handle, folderId: "all", noteId: null })} left={<Avatar user={u} size={26} />} title={u.name} sub={`@${u.handle}`} onUnfollow={() => a.toggleFollow("users", u.id)} />
        ))}
      </Group>
      <Group title="Folders" empty="Follow a folder from someone's notebook.">
        {folders.map((f) => {
          const u = s.users.find((x) => x.id === f.ownerId)!;
          return <Item key={f.id} onClick={() => go({ view: "notebook", handle: u.handle, folderId: f.id, noteId: null })} left={<span className="text-accent"><IFolder size={18} /></span>} title={f.name} sub={u.name} onUnfollow={() => a.toggleFollow("folders", f.id)} />;
        })}
      </Group>
      <Group title="Notes" empty="Follow a single note to see when it grows.">
        {notes.map((n) => {
          const u = s.users.find((x) => x.id === n.ownerId)!;
          return <Item key={n.id} onClick={() => go({ view: "notebook", handle: u.handle, folderId: "all", noteId: n.id })} left={<Avatar user={u} size={26} />} title={noteTitle(n)} sub={u.name} onUnfollow={() => a.toggleFollow("notes", n.id)} />;
        })}
      </Group>
    </div>
  );
}

function Group({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <div className="mt-7">
      <div className="mb-1 text-[12px] font-semibold text-neutral-500">{title}</div>
      <div className="divide-y divide-black/[0.06] border-y border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.06]">
        {children.length ? children : <div className="py-3 text-[13px] text-neutral-400">{empty}</div>}
      </div>
    </div>
  );
}

function Item({ left, title, sub, onClick, onUnfollow }: { left: React.ReactNode; title: string; sub: string; onClick: () => void; onUnfollow: () => void }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <button onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        {left}
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-medium">{title}</span>
          <span className="block truncate text-[12px] text-neutral-500">{sub}</span>
        </span>
      </button>
      <FollowBtn small on onClick={onUnfollow} />
    </div>
  );
}

function Empty({ text, action }: { text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center text-[13px] text-neutral-500">
      <p className="max-w-[280px]">{text}</p>
      {action}
    </div>
  );
}

/* ---------------- Explore ---------------- */

const TOPICS = ["Books", "Startups", "AI", "Design", "Architecture", "Climate", "History", "Games", "Philosophy", "Diary", "Links", "Language", "Running", "Cooking"];
const TOPIC_TERMS: Record<string, string[]> = {
  Startups: ["startup", "founder", "business", "idea"],
  AI: ["ai", "model", "interpretability", "paper"],
  Design: ["design", "typeface", "typography"],
  Diary: ["diary", "december", "monday"],
  Links: ["link", "http"],
  Poetry: ["poem", "gradient"],
  Architecture: ["building", "architect", "stair"],
  Climate: ["energy", "solar", "heat pump", "grid"],
  History: ["history", "archive", "medieval", "1911"],
  Games: ["game", "devlog", "playtest"],
  Language: ["word", "translat"],
  Running: ["run", "marathon", "training"],
};

export function ExploreView({ onBack }: { onBack: () => void }) {
  const { s, me, go, a, toast } = useStore();
  const [q, setQ] = useState("");
  const viewer = me?.id ?? null;
  const people = s.users.filter((u) => u.id !== viewer && !s.blocked.includes(u.id));
  const publicNotes = s.notes.filter((n) => n.ownerId !== viewer && canView(s, n, viewer) && isNotePublic(s, n));

  const ql = q.trim().toLowerCase();
  const terms = TOPIC_TERMS[q] ?? (ql ? [ql] : []);
  const matchPeople = ql ? people.filter((u) => `${u.name} ${u.handle} ${u.bio}`.toLowerCase().includes(ql)) : [];
  const matchNotes = terms.length
    ? publicNotes.filter((n) => {
        const f = s.folders.find((x) => x.id === n.folderId);
        const t = (blocks(n.html).join(" ") + " " + (f?.visibility === "public" ? f.name : "")).toLowerCase();
        return terms.some((x) => t.includes(x));
      })
    : [];
  const active = [...people]
    .map((u) => ({ u, last: Math.max(0, ...publicNotes.filter((n) => n.ownerId === u.id).map((n) => n.meaningfulAt)) }))
    .filter((x) => x.last > 0)
    .sort((x, y) => y.last - x.last);

  const openNote = (n: Note) => {
    const u = s.users.find((x) => x.id === n.ownerId)!;
    go({ view: "notebook", handle: u.handle, folderId: "all", noteId: n.id });
  };
  const openUser = (u: User) => go({ view: "notebook", handle: u.handle, folderId: "all", noteId: null });

  return (
    <section className="h-full min-w-0 flex-1 overflow-y-auto bg-white dark:bg-[#1e1e1e]">
      <div className="flex h-[52px] items-center px-3 md:hidden">
        <button onClick={onBack} className="flex items-center text-[15px] text-accent"><IChevronLeft size={22} />Folders</button>
      </div>
      <div className="mx-auto max-w-[760px] px-5 pb-24 pt-2 md:px-10 md:pt-10">
        <h1 className="text-[24px] font-bold tracking-[-0.01em]">Explore</h1>
        <p className="mt-1 text-[14px] text-neutral-500">Open someone else's notebook. See what they're thinking about.</p>
        <label className="mt-5 flex items-center gap-2 rounded-lg bg-black/[0.05] px-3 py-2 text-neutral-400 dark:bg-white/[0.08]">
          <ISearch size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people and public notes" className="w-full bg-transparent text-[16px] text-neutral-900 outline-none placeholder:text-neutral-400 md:text-[14px] dark:text-neutral-100" />
        </label>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {TOPICS.map((t) => (
            <button
              key={t}
              onClick={() => setQ(q === t ? "" : t)}
              className={cx("rounded-full border px-3 py-1 text-[12.5px]", q === t ? "border-transparent bg-neutral-900 text-white dark:bg-white dark:text-black" : "border-black/10 text-neutral-600 hover:bg-black/[0.04] dark:border-white/15 dark:text-neutral-300 dark:hover:bg-white/5")}
            >
              {t}
            </button>
          ))}
        </div>

        {ql ? (
          <>
            {matchPeople.length > 0 && (
              <Sec title="People">
                {matchPeople.map((u) => <PersonRow key={u.id} u={u} onOpen={() => openUser(u)} />)}
              </Sec>
            )}
            <Sec title="Public notes">
              {matchNotes.length === 0 && <p className="py-3 text-[13px] text-neutral-400">No public notes match “{q}”.</p>}
              {matchNotes.map((n) => <NoteRow key={n.id} n={n} onOpen={() => openNote(n)} />)}
            </Sec>
          </>
        ) : (
          <>
            <Sec title="Interesting notebooks">
              <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
                {people.slice(0, 10).map((u) => {
                  const folders = s.folders.filter((f) => f.ownerId === u.id && f.visibility === "public");
                  const following = !!me && s.follows.users.includes(u.id);
                  return (
                    <div key={u.id} className="flex gap-3 border-b border-black/[0.06] py-3 dark:border-white/[0.06]">
                      <button onClick={() => openUser(u)}><Avatar user={u} size={38} /></button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <button onClick={() => openUser(u)} className="truncate text-[14px] font-semibold hover:underline">{u.name}</button>
                          <XBadge user={u} withHandle={false} />
                        </div>
                        <p className="line-clamp-2 text-[12.5px] leading-snug text-neutral-500">{u.bio}</p>
                        <p className="mt-1 truncate text-[12px] text-neutral-400">{folders.map((f) => f.name).join(" · ")}</p>
                      </div>
                      <div className="pt-1">
                        <FollowBtn small on={following} onClick={() => (me ? a.toggleFollow("users", u.id) : (toast("Sign in with X to follow"), go({ view: "signin" })))} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Sec>
            <Sec title="Recently active writers">
              {active.slice(0, 6).map(({ u, last }) => {
                const n = publicNotes.filter((x) => x.ownerId === u.id).sort((x, y) => y.meaningfulAt - x.meaningfulAt)[0];
                return (
                  <button key={u.id} onClick={() => openNote(n)} className="flex w-full items-center gap-3 border-b border-black/[0.06] py-2.5 text-left dark:border-white/[0.06]">
                    <Avatar user={u} size={26} />
                    <span className="min-w-0 flex-1 truncate text-[13.5px]">
                      <span className="font-medium">{u.name}</span>
                      <span className="text-neutral-500"> wrote in </span>
                      <span className="font-medium">{noteTitle(n)}</span>
                    </span>
                    <span className="shrink-0 text-[12px] text-neutral-400">{relative(last)}</span>
                  </button>
                );
              })}
            </Sec>
            <Sec title="Living notes">
              <p className="-mt-1 mb-2 text-[12.5px] text-neutral-500">Notes their authors keep adding to. Follow one to see it grow.</p>
              {publicNotes
                .filter((n) => n.meaningfulAt - n.createdAt > 20 * 86400000)
                .sort((x, y) => y.meaningfulAt - x.meaningfulAt)
                .slice(0, 5)
                .map((n) => <NoteRow key={n.id} n={n} onOpen={() => openNote(n)} />)}
            </Sec>
          </>
        )}
      </div>
    </section>
  );

  function PersonRow({ u, onOpen }: { u: User; onOpen: () => void }) {
    return (
      <button onClick={onOpen} className="flex w-full items-center gap-3 border-b border-black/[0.06] py-2.5 text-left dark:border-white/[0.06]">
        <Avatar user={u} size={32} />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-medium">{u.name}</span>
          <span className="block truncate text-[12.5px] text-neutral-500">{u.bio}</span>
        </span>
      </button>
    );
  }
}

function NoteRow({ n, onOpen }: { n: Note; onOpen: () => void }) {
  const { s } = useStore();
  const u = s.users.find((x) => x.id === n.ownerId)!;
  const f = s.folders.find((x) => x.id === n.folderId);
  return (
    <button onClick={onOpen} className="block w-full border-b border-black/[0.06] py-2.5 text-left dark:border-white/[0.06]">
      <div className="truncate text-[14px] font-semibold">{noteTitle(n)}</div>
      <div className="truncate text-[13px] text-neutral-500">{notePreview(n)}</div>
      <div className="mt-1 flex items-center gap-1.5 text-[12px] text-neutral-400">
        <Avatar user={u} size={14} /> {u.name}{f?.visibility === "public" ? ` · ${f.name}` : ""} · {relative(n.updatedAt)}
      </div>
    </button>
  );
}

function Sec({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-9">
      <h2 className="mb-1 text-[13px] font-semibold text-neutral-500">{title}</h2>
      {children}
    </div>
  );
}

/* ---------------- Sidebar: what others are doing ---------------- */

/** Notebooks worth following: recently active writers the user doesn't follow yet. */
export function useSuggestions(limit = 4) {
  const { s, me } = useStore();
  return useMemo(() => {
    const viewer = me?.id ?? null;
    return s.users
      .filter((u) => u.id !== viewer && !s.blocked.includes(u.id) && !(viewer && s.follows.users.includes(u.id)))
      .map((u) => ({ u, last: Math.max(0, ...s.notes.filter((n) => n.ownerId === u.id && isNotePublic(s, n)).map((n) => n.meaningfulAt)) }))
      .filter((x) => x.last > 0)
      .sort((x, y) => y.last - x.last)
      .slice(0, limit)
      .map((x) => x.u);
  }, [s, me, limit]);
}

export function useHasNewInFollowing() {
  const { s } = useStore();
  const feed = useFeed();
  return feed.some((f) => f.note.meaningfulAt > (s.seenFollowingAt ?? 0));
}

export function SidebarActivity({ onOpen }: { onOpen: () => void }) {
  const { s, a, me, go, toast } = useStore();
  const feed = useFeed().slice(0, 5);
  const suggestions = useSuggestions(feed.length ? 3 : 4);
  if (!me) return null;
  // Keep suggesting notebooks until the user follows a few people.
  const suggest = s.follows.users.length < 3 && suggestions.length > 0;
  const openNote = (n: Note) => {
    const u = s.users.find((x) => x.id === n.ownerId)!;
    go({ view: "notebook", handle: u.handle, folderId: n.folderId, noteId: n.id });
    onOpen();
  };
  return (
    <>
      {feed.length > 0 && (
        <div>
          <div className="mb-1 mt-5 flex items-center px-2 text-[11px] font-semibold text-neutral-500">
            Recently updated
            <button onClick={() => (go({ view: "following" }), onOpen())} className="ml-auto font-medium text-accent hover:underline">See all</button>
          </div>
          {feed.map(({ note }) => {
            const u = s.users.find((x) => x.id === note.ownerId)!;
            return (
              <button key={note.id} onClick={() => openNote(note)} className="flex w-full items-center gap-2 rounded-md px-2 py-[5px] text-left hover:bg-black/[0.04] max-md:py-2 dark:hover:bg-white/[0.05]">
                <Avatar user={u} size={18} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] max-md:text-[15px]">{noteTitle(note)}</span>
                  <span className="block truncate text-[11px] text-neutral-400">{u.name.split(" ")[0]} · {relative(note.meaningfulAt)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {suggest && (
        <div>
          <div className="mb-1 mt-5 px-2 text-[11px] font-semibold text-neutral-500">{feed.length ? "More to follow" : "Notebooks to follow"}</div>
          {suggestions.map((u) => (
            <div key={u.id} className="flex items-center gap-2 rounded-md px-2 py-[5px] hover:bg-black/[0.04] max-md:py-2 dark:hover:bg-white/[0.05]">
              <button onClick={() => (go({ view: "notebook", handle: u.handle, folderId: "all", noteId: null }), onOpen())} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <Avatar user={u} size={18} />
                <span className="truncate text-[12.5px] max-md:text-[15px]">{u.name}</span>
              </button>
              <button
                onClick={() => (a.toggleFollow("users", u.id), toast(`Following ${u.name}`))}
                className="shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium text-accent hover:bg-accent/10"
              >
                Follow
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function SuggestedList() {
  const { a, go, toast, s, me } = useStore();
  const suggestions = useSuggestions(5);
  return (
    <div className="mt-2 w-full max-w-[320px] text-left">
      {suggestions.map((u) => (
        <div key={u.id} className="flex items-center gap-3 border-b border-black/[0.06] py-2.5 dark:border-white/[0.06]">
          <button onClick={() => go({ view: "notebook", handle: u.handle, folderId: "all", noteId: null })}><Avatar user={u} size={32} /></button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13.5px] font-medium">{u.name}</div>
            <div className="truncate text-[12px] text-neutral-500">{u.bio}</div>
          </div>
          <FollowBtn small on={!!me && s.follows.users.includes(u.id)} onClick={() => (a.toggleFollow("users", u.id), toast(`Following ${u.name}`))} />
        </div>
      ))}
    </div>
  );
}
