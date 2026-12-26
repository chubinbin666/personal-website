alter table public.notes add column deleted_at timestamptz;
grant update(deleted_at) on public.notes to authenticated;
create table public.note_versions (
 note_id uuid references public.notes on delete cascade,
 revision integer, title text not null, body text not null, updated_at timestamptz not null,
 primary key(note_id,revision)
);
alter table public.note_versions enable row level security;
revoke all on public.note_versions from public, anon, authenticated;
grant select on public.note_versions to authenticated;
create policy read_versions on public.note_versions for select to authenticated
 using (exists(select from public.notes n where n.id=note_id));
create function public.snapshot_note() returns trigger language plpgsql security definer
set search_path='' as $$
begin
 insert into public.note_versions values(old.id,old.revision,old.title,old.body,old.updated_at);
 delete from public.note_versions where note_id=old.id and revision in
 (select revision from public.note_versions where note_id=old.id order by revision desc offset 30);
 return new;
end $$;
revoke execute on function public.snapshot_note() from public, anon, authenticated;
create trigger snapshot_note after update on public.notes for each row
 when (old.title is distinct from new.title or old.body is distinct from new.body)
 execute function public.snapshot_note();

create table public.note_files (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null check(length(name) between 1 and 255),
 content text not null check(length(content)<=2800000),
 created_at timestamptz not null default now()
);
create index note_files_owner on public.note_files(owner_id,created_at);
alter table public.note_files enable row level security;
revoke all on public.note_files from public,anon,authenticated;
grant select,insert(name,content),delete on public.note_files to authenticated;
create policy own_files on public.note_files for all to authenticated
 using(owner_id=(select auth.uid()) and exists(select from public.notes_members where user_id=(select auth.uid())))
 with check(owner_id=(select auth.uid()) and exists(select from public.notes_members where user_id=(select auth.uid())));
