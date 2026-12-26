-- Run after the notes and folder migrations in a disposable test database.
begin;
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.notes_members select id from auth.users
 where id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into public.notes(title) values('v0');
insert into public.note_files(name,content) values('sample','QQ==');
do $$ begin
 for i in 1..32 loop update public.notes set title='v'||i; end loop;
 update public.notes set deleted_at=now();
 if (select count(*) from public.note_versions)<>30 then raise exception 'version cap'; end if;
 update public.notes set deleted_at=null;
 if not exists(select from public.notes where title='v32' and deleted_at is null) then raise exception 'restore'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select from public.note_versions) or exists(select from public.note_files) then raise exception 'cross account'; end if;
end $$;
rollback;
