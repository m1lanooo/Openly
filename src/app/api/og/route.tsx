import { ImageResponse } from "next/og";
import { blocks } from "@/lib/utils";
import { getProfile, getPublicFolderName, getPublicNote, type PublicProfile } from "@/lib/server";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase-config";

export const runtime = "edge";

const ACCENT = "rgb(47,125,109)";

async function profileById(id: string): Promise<PublicProfile | null> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=id,handle,name,bio,avatar_url&id=eq.${id}&limit=1`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  });
  return r.ok ? ((await r.json()) as PublicProfile[])[0] ?? null : null;
}

/** 1200×630 share card, same layout as the in-app ShareCard. Public content only. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const host = new URL(req.url).host;
  let title = "Think in public.";
  let body = "Your notes, thoughts and ideas. Open to the world.";
  let author: PublicProfile | null = null;
  let folder: string | null = null;
  const n = q.get("n");
  const u = q.get("u");
  if (n) {
    const note = await getPublicNote(n);
    if (note) {
      const b = blocks(note.html);
      title = b[0] || "Untitled";
      body = b.slice(1, 5).join(" ");
      [author, folder] = await Promise.all([profileById(note.owner_id), getPublicFolderName(note.folder_id)]);
    }
  } else if (u) {
    author = await getProfile(u);
    if (author) {
      title = `${author.name}'s notebook`;
      body = author.bio || "Notes, thoughts and ideas, in public.";
    }
  }
  const avatar = author?.avatar_url?.replace("_normal.", "_200x200.");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "white", fontFamily: "sans-serif" }}>
        <div style={{ width: 14, height: "100%", background: ACCENT }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "64px 72px" }}>
          <div style={{ display: "flex", fontSize: 28, color: "#a3a3a3", gap: 12 }}>
            <span style={{ color: "#171717", fontWeight: 700, letterSpacing: -1 }}>openly</span>
            {folder ? <span>· {folder}</span> : null}
          </div>
          <div style={{ marginTop: 36, fontSize: 64, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2, color: "#171717", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
            {title.slice(0, 140)}
          </div>
          <div style={{ marginTop: 24, fontSize: 30, lineHeight: 1.4, color: "#737373", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
            {body.slice(0, 300)}
          </div>
          <div style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: 18, borderTop: "2px solid #eee", paddingTop: 28 }}>
            {author ? (
              avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatar} width={56} height={56} style={{ borderRadius: 999 }} alt="" />
              ) : (
                <div style={{ width: 56, height: 56, borderRadius: 999, background: ACCENT }} />
              )
            ) : null}
            {author ? (
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 28, fontWeight: 700, color: "#171717" }}>{author.name}</span>
                <span style={{ fontSize: 24, color: "#737373" }}>@{author.handle}</span>
              </div>
            ) : null}
            <span style={{ marginLeft: "auto", fontSize: 24, color: "#a3a3a3" }}>{author ? `${host}/${author.handle}` : host}</span>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "cache-control": "public, max-age=300, s-maxage=300" } }
  );
}
