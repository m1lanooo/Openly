# openly

Think in public. A social notebook that looks and works like Apple Notes.

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind · TipTap · Supabase (Postgres, Auth, Storage, EU Frankfurt) · Vercel.

## How it works

- **Sign-in:** X only (Supabase Auth, provider `x`, OAuth 2.0). Until the X app is approved there is a clearly
  marked *Developer sign-in* (email link, only works for Supabase team emails). Turn it off with `NEXT_PUBLIC_DEV_LOGIN=0`.
- **Data:** `src/lib/db.ts` loads what the viewer is allowed to see and pushes the signed-in person's own changes in the
  background (optimistic UI, retries, warns before closing a tab with unsaved changes).
- **Privacy is enforced by the database**, not the app. Row-level security on every table (`supabase/migrations`):
  - a note is visible to others only when its own visibility is `public`;
  - a folder (and its name) is listed only when the folder is `public`;
  - follows, bookmarks, blocks, settings and version history are visible only to their owner.
- **Version history:** the database keeps a private snapshot of a note at most every 10 minutes while it's being edited
  (`note_versions`). Only the author can list or restore versions (restoring keeps the current text as a version too).
  Visitors only see "Updated <date>".
- **Images:** uploaded to the public `note-images` bucket under `<user id>/<random uuid>`; the bucket can't be listed.
- **Links:** `/<handle>`, `/<handle>/<noteId>`, `/<handle>/folder/<folderId>`, `/explore`, `/following`, `/bookmarks`.
  Public notes and notebooks get link previews (`generateMetadata`) and a 1200×630 share image (`/api/og`).

## Run locally

```bash
cp .env.example .env.local
npm install
npm run dev        # http://localhost:3000
npm run typecheck
```

## Database changes

Migrations live in `supabase/migrations` and are applied to the Supabase project `openly` (ref `lwpxfngosrqbnbhvajjl`).
