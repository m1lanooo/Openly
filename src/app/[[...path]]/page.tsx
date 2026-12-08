import type { Metadata } from "next";
import { blocks } from "@/lib/utils";
import { getProfile, getPublicNote } from "@/lib/server";
import ClientApp from "./client-app";

type Props = { params: Promise<{ path?: string[] }> };

const SITE = "openly";

/** Link previews (X, iMessage, Slack…) for public notebooks and public notes only. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path = [] } = await params;
  const [handle, b, c, d] = path.map(decodeURIComponent);
  if (!handle || ["signin", "following", "explore", "bookmarks"].includes(handle)) return {};
  const profile = await getProfile(handle);
  if (!profile) return { title: `Not found · ${SITE}` };
  const noteId = b === "folder" ? d : b;
  const note = noteId ? await getPublicNote(noteId) : null;
  if (note && note.owner_id === profile.id) {
    const [title = "Untitled", ...rest] = blocks(note.html);
    const description = rest.join(" ").slice(0, 200) || `A note by ${profile.name}`;
    const image = `/api/og?n=${note.id}`;
    return {
      title: `${title} · ${profile.name}`,
      description,
      openGraph: { title, description, type: "article", images: [{ url: image, width: 1200, height: 630 }] },
      twitter: { card: "summary_large_image", title, description, images: [image] },
    };
  }
  const title = `${profile.name} (@${profile.handle}) · ${SITE}`;
  const description = profile.bio || `${profile.name}'s public notebook on openly.`;
  const image = `/api/og?u=${encodeURIComponent(profile.handle)}`;
  void c;
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function Page() {
  return <ClientApp />;
}
