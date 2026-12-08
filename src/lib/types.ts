export type Visibility = "public" | "private";

export interface User {
  id: string;
  handle: string; // X username, also the public notebook slug: openly.so/<handle>
  name: string;
  bio: string;
  avatarUrl?: string | null; // X profile picture
  xId?: string | null; // X account identifier (null for dev-fallback accounts)
  isDev?: boolean; // signed in with the temporary dev fallback, not X
  joinedAt: number;
  location?: string;
}

export interface Folder {
  id: string;
  ownerId: string;
  name: string;
  visibility: Visibility;
  order: number;
  createdAt: number;
}

export interface Note {
  id: string; // stable id: public links keep working when the title changes
  ownerId: string;
  folderId: string;
  html: string;
  visibility: Visibility;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  /** Last update that counts for followers. Keystrokes within 30 min are grouped into one. */
  meaningfulAt: number;
}

export interface Follows {
  users: string[];
  folders: string[];
  notes: string[];
}

export type ThemePref = "system" | "light" | "dark";

export interface AppState {
  meId: string | null; // null = signed-out visitor
  users: User[];
  folders: Folder[];
  notes: Note[];
  follows: Follows;
  bookmarks: string[];
  blocked: string[];
  reported: string[];
  theme: ThemePref;
  sort: "edited" | "created" | "title";
  /** Show the one-line privacy hint to a brand-new user until dismissed. */
  onboarding?: boolean;
  /** Set after the user has confirmed going public once. */
  confirmedPublic?: boolean;
  /** Weekly email digest of followed notebooks (setting stored; sending not built yet). */
  /** When the user last opened Following (for the quiet "new" dot). */
  seenFollowingAt?: number;
  digest?: { on: boolean; day: string; email: string };
}

export type Route =
  | { view: "notebook"; handle: string; folderId: string | "all"; noteId: string | null }
  | { view: "following"; noteId?: null }
  | { view: "explore"; query?: string }
  | { view: "bookmarks"; noteId: string | null }
  | { view: "signin" };
