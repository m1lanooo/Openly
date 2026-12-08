-- A note is public when its own visibility is 'public'. Folder visibility only decides whether the
-- folder (and its name) is listed to others, and is the default for new notes.
alter policy "notes visible to owner or when note and folder are public" on public.notes
  using (owner_id = (select auth.uid()) or visibility = 'public');
alter policy "notes visible to owner or when note and folder are public" on public.notes
  rename to "notes visible to owner or when public";
