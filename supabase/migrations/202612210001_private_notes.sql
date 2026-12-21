create table public.notes_members (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 160),
  body text not null default '' check (length(body)<=100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1
);
create index notes_owner_updated on public.notes(owner_id,updated_at desc,id);
alter table public.notes enable row level security;
alter table public.notes_members enable row level security;
revoke all on public.notes, public.notes_members from public, anon, authenticated;
grant select on public.notes_members to authenticated;
grant select, delete, insert(title,body), update(title,body) on public.notes to authenticated;
create policy own_membership on public.notes_members for select to authenticated
using (user_id = (select auth.uid()));
create policy own_notes on public.notes for all to authenticated
using (owner_id = (select auth.uid()) and exists(select 1 from public.notes_members where user_id=(select auth.uid())))
with check (owner_id = (select auth.uid()) and exists(select 1 from public.notes_members where user_id=(select auth.uid())));
create function public.bump_note_revision() returns trigger language plpgsql
set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke execute on function public.bump_note_revision() from public, anon, authenticated;
create trigger note_changed before update on public.notes
for each row execute function public.bump_note_revision();
