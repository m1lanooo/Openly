import type { Route } from "./types";

/** Paths that are app pages, so they can't be anyone's handle. */
export const RESERVED = new Set(["signin", "following", "explore", "bookmarks", "auth", "api", "settings", "about", "privacy", "terms"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** URL scheme: /handle, /handle/<noteId>, /handle/folder/<folderId>[/<noteId>], /following, /explore?q=, /bookmarks[/<noteId>] */
export function routeFromUrl(loc: { pathname: string; search: string }): Route {
  const parts = loc.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const [a, b, c, d] = parts;
  if (!a || a === "signin") return { view: "signin" };
  if (a === "following") return { view: "following" };
  if (a === "explore") return { view: "explore", query: new URLSearchParams(loc.search).get("q") ?? undefined };
  if (a === "bookmarks") return { view: "bookmarks", noteId: b && UUID.test(b) ? b : null };
  if (b === "folder" && c && UUID.test(c)) return { view: "notebook", handle: a, folderId: c, noteId: d && UUID.test(d) ? d : null };
  return { view: "notebook", handle: a, folderId: "all", noteId: b && UUID.test(b) ? b : null };
}

export function pathFor(r: Route): string {
  switch (r.view) {
    case "signin":
      return "/signin";
    case "following":
      return "/following";
    case "explore":
      return r.query ? `/explore?q=${encodeURIComponent(r.query)}` : "/explore";
    case "bookmarks":
      return r.noteId ? `/bookmarks/${r.noteId}` : "/bookmarks";
    case "notebook": {
      const base = `/${encodeURIComponent(r.handle)}`;
      const f = r.folderId !== "all" ? `/folder/${r.folderId}` : "";
      return base + f + (r.noteId ? `/${r.noteId}` : "");
    }
  }
}
