-- Run after the notes and folder migrations in a disposable test database.
begin;
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.notes_members select id from auth.users
 where id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
declare a uuid; b uuid; c uuid;
begin
  insert into public.note_folders(name) values ('Root') returning id into a;
  insert into public.note_folders(name,parent_id,depth) values ('Child',a,2) returning id into b;
  insert into public.note_folders(name,parent_id,depth) values ('Leaf',b,3) returning id into c;
  insert into public.notes(title,folder_id) values ('Sample',c);
  begin
    insert into public.note_folders(name,parent_id,depth) values ('Too deep',c,4);
    raise exception 'accepted depth four';
  exception when check_violation then null;
  end;
  begin
    insert into public.note_folders(name,parent_id,depth) values ('Wrong depth',b,2);
    raise exception 'accepted wrong parent depth';
  exception when foreign_key_violation then null;
  end;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
  if exists(select 1 from public.note_folders where id=c) then raise exception 'folder leaked'; end if;
  begin
    insert into public.notes(title,folder_id) values ('Bad',c);
    raise exception 'accepted cross-owner note';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.note_folders(name,parent_id,depth) values ('Bad child',a,2);
    raise exception 'accepted cross-owner parent';
  exception when foreign_key_violation then null;
  end;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
  delete from public.note_folders where id=a;
  if exists(select 1 from public.note_folders where id in (a,b,c)) then raise exception 'folder cascade failed'; end if;
  if not exists(select 1 from public.notes where title='Sample' and folder_id is null) then
    raise exception 'note was not preserved';
  end if;
end $$;
rollback;
