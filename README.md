# openly — prototype

Think in public. A social notebook that looks and works like Apple Notes.

This is the **interactive prototype** (brief section 17). Everything runs in the browser.

## What's mock and what's real

| Area | Prototype | Production (next step) |
|---|---|---|
| Sign-in | Mock "Continue with X" (signs in as `@milan`) | X OAuth 2.0 via Supabase Auth |
| People, folders, notes | Fictional sample data in `src/lib/mock-data.ts` | Postgres (Supabase) |
| Saving | Autosave to `localStorage` | Server writes with ownership checks |
| Access rules | `canView()` in `src/lib/utils.ts`, applied on every read path | Postgres RLS + server handlers |
| Images | Inlined as data URLs | Supabase Storage |
| X profile links | Toast only (sample accounts don't exist) | Link to x.com/<handle> |
| Report / block | Stored locally | Moderation queue + server-side block |

## Run

```bash
npm install
npm run dev            # http://localhost:3000
npm run preview:build  # dist/openly-preview.html, one self-contained file
```

## Structure

- `src/components/OpenlyApp.tsx` app shell, routing, mobile panes, sign-in, settings
- `src/components/Sidebar.tsx` folders and navigation (rename, reorder by drag or menu, public/private)
- `src/components/NoteList.tsx` Apple Notes-style list (pinned, date sections, sort, search)
- `src/components/Editor.tsx` TipTap editor (first line is the title, autosave, checklists, links, images, visibility)
- `src/components/Social.tsx` profile header, Following, Explore
- `src/lib/store.tsx` state and actions (each one becomes a server call later)

## Rules already modelled

- New notes are private unless their folder is public.
- A note is public when its own Private/Public switch says so. A folder's setting is the default for new notes, can switch all its notes at once, and decides whether the folder (and its name) is listed publicly. Making a folder private makes its notes private.
- Followers get one update per note; edits within 30 minutes are grouped (`MEANINGFUL_GAP`).
- Note links use stable ids: `openly.so/<handle>/<noteId>`.

## Added after first review

- **Onboarding:** one "Continue with X" button, then straight into an empty first note. One dismissible privacy hint. X stays the only sign-in.
- **Share card:** `src/components/Share.tsx` is the 1200×630 link preview design (becomes a `next/og` image route).
- **Import:** paste from Apple Notes or Markdown, or upload .md/.txt/.html files (`src/lib/import.ts`, allow-list sanitiser). Imports are always private.
- **Weekly email digest:** setting + email preview in Settings (mock, nothing is sent).
- **Confirm before going public:** clear one-line confirmation for folders every time, and for notes the first time.
- **Own identity:** teal accent (CSS variables `--accent*`), Inter, own SVG icons. No Apple assets.

## Discovery (see others sooner)

- Sidebar (and the notes list on phones / narrow windows): "Recently updated" from people you follow, plus "Notebooks to follow" until you follow 3 people.
- Quiet dot on Following when something changed since you last opened it (`seenFollowingAt`). No counts.
