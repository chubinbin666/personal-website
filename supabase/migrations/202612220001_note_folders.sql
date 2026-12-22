create table public.note_folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parent_id uuid,
  depth smallint not null default 1,
  parent_depth smallint generated always as (depth - 1) stored,
  name text not null check (length(btrim(name)) between 1 and 80),
  check ((parent_id is null and depth = 1) or (parent_id is not null and depth between 2 and 3)),
  unique (owner_id, id),
  unique (owner_id, id, depth),
  foreign key (owner_id, parent_id, parent_depth)
    references public.note_folders(owner_id, id, depth) on delete cascade
);
create unique index note_folders_sibling_name on public.note_folders
  (owner_id, parent_id, lower(btrim(name))) nulls not distinct;

alter table public.notes add column folder_id uuid;
alter table public.notes add constraint notes_folder_owner_fk
  foreign key (owner_id, folder_id) references public.note_folders(owner_id, id)
  on delete set null (folder_id);
create index notes_folder_owner on public.notes(owner_id,folder_id) where folder_id is not null;

alter table public.note_folders enable row level security;
revoke all on public.note_folders from public, anon, authenticated;
grant select, delete, insert(name,parent_id,depth), update(name) on public.note_folders to authenticated;
grant insert(folder_id), update(folder_id) on public.notes to authenticated;
create policy own_note_folders on public.note_folders for all to authenticated
using (owner_id = (select auth.uid()) and exists (
  select 1 from public.notes_members where user_id = (select auth.uid())
))
with check (owner_id = (select auth.uid()) and exists (
  select 1 from public.notes_members where user_id = (select auth.uid())
));
