-- Keep the RLS helper functions out of the public API.
create schema if not exists private;
grant usage on schema private to anon, authenticated;
alter function public.folder_is_public(uuid) set schema private;
alter function public.owns_folder(uuid) set schema private;
