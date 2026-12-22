-- Run after the notes and folder migrations in a disposable test database.
begin;
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.notes_members select id from auth.users
 where id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
declare a uuid;b uuid;c uuid;
begin
 insert into public.note_folders(name) values('A') returning id into a;
 insert into public.note_folders(name,depth,parent_id) values('B',2,a) returning id into b;
 insert into public.note_folders(name) values('C') returning id into c;
 perform public.move_note_folder(a,c);
 if (select depth from public.note_folders where id=b)<>3 then raise exception 'depth mismatch';end if;
 begin
  perform public.move_note_folder(c,b);
  raise exception 'cycle allowed';
 exception when check_violation or foreign_key_violation then null;
 end;
 perform public.move_note_folder(a,null);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 begin
  perform public.move_note_folder(a,null);
  raise exception 'cross owner';
 exception when no_data_found then null;
 end;
end $$;
rollback;
