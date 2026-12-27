-- Apply after 202612210001_private_notes.sql, only after review.
create table public.workspace_sync (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  revision uuid not null default gen_random_uuid(),
  payload text not null check (octet_length(payload) between 2 and 1048576),
  updated_at timestamptz not null default now()
);
alter table public.workspace_sync enable row level security;
revoke all on public.workspace_sync from public, anon, authenticated;
grant select, insert(payload), update(payload), delete on public.workspace_sync to authenticated;
create policy member_snapshot on public.workspace_sync for all to authenticated
using (owner_id=(select auth.uid()) and exists(select 1 from public.notes_members where user_id=(select auth.uid())))
with check (owner_id=(select auth.uid()) and exists(select 1 from public.notes_members where user_id=(select auth.uid())));
create function public.workspace_revision() returns trigger language plpgsql set search_path='' as $$
begin
  new.revision := gen_random_uuid();
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke execute on function public.workspace_revision() from public, anon, authenticated;
create trigger workspace_changed before update on public.workspace_sync
for each row execute function public.workspace_revision();
