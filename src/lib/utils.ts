import type { AppState, Folder, Note } from "./types";

/** Ids are UUIDs so new items can be created instantly and saved in the background. */
export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));

/** Stable avatar colour for people without a profile picture. */
export function hueFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** Group edits: a note only produces a new follower update if the last one is older than this. */
export const MEANINGFUL_GAP = 30 * 60 * 1000;

function decode(s: string) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/** Split note HTML into its text blocks (first block is the title, Apple Notes style). */
export function blocks(html: string): string[] {
  return html
    .replace(/<img[^>]*>/gi, " ")
    .split(/<\/(?:p|h[1-6]|li|blockquote|pre)>|<br\s*\/?>/i)
    .map((b) => decode(b.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function noteTitle(n: Pick<Note, "html">) {
  return blocks(n.html)[0] || "New Note";
}

export function notePreview(n: Pick<Note, "html">) {
  const b = blocks(n.html).slice(1).join(" ");
  if (b) return b;
  return /<img/i.test(n.html) ? "Image" : "No additional text";
}

export function hasImage(n: Note) {
  return /<img/i.test(n.html);
}

const DAY = 86400000;
const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Apple Notes list date: time today, "Yesterday", weekday within a week, else d/m/yy. */
export function listDate(t: number, now = Date.now()) {
  const d0 = startOfDay(now);
  if (t >= d0) return new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (t >= d0 - DAY) return "Yesterday";
  if (t >= d0 - 6 * DAY) return new Date(t).toLocaleDateString([], { weekday: "long" });
  return new Date(t).toLocaleDateString([], { day: "numeric", month: "numeric", year: "2-digit" });
}

export function longDate(t: number) {
  const d = new Date(t);
  return (
    d.toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" }) +
    " at " +
    d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  );
}

export function relative(t: number, now = Date.now()) {
  const m = Math.round((now - t) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(t).toLocaleDateString([], { day: "numeric", month: "short" });
}

/** Apple Notes section headers for the notes list. */
export function dateSection(t: number, now = Date.now()) {
  const d0 = startOfDay(now);
  if (t >= d0) return "Today";
  if (t >= d0 - DAY) return "Yesterday";
  if (t >= d0 - 7 * DAY) return "Previous 7 Days";
  if (t >= d0 - 30 * DAY) return "Previous 30 Days";
  const d = new Date(t);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return sameYear ? d.toLocaleDateString([], { month: "long" }) : String(d.getFullYear());
}

/* ------------------------------------------------------------------ */
/* Access rules. In production these live in Postgres RLS + server     */
/* handlers; the prototype applies the same rule to every read path.   */
/* ------------------------------------------------------------------ */

/**
 * A note is public when its own switch says so. A folder's visibility sets the default for
 * new notes, can switch all its notes at once, and decides whether the folder is listed publicly.
 */
export function isNotePublic(_s: AppState, n: Note) {
  return n.visibility === "public";
}

/** Can `viewer` see this note? Owners see everything; everyone else only public notes. */
export function canView(s: AppState, n: Note, viewerId: string | null) {
  if (viewerId && n.ownerId === viewerId) return true;
  if (viewerId && s.blocked.includes(n.ownerId)) return false;
  return isNotePublic(s, n);
}

export function canViewFolder(s: AppState, f: Folder, viewerId: string | null) {
  if (viewerId && f.ownerId === viewerId) return true;
  return f.visibility === "public";
}

export function visibleNotes(s: AppState, viewerId: string | null) {
  return s.notes.filter((n) => canView(s, n, viewerId));
}

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

