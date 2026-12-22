grant update(parent_id,depth) on public.note_folders to authenticated;
create function public.move_note_folder(source_id uuid,target_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare old_depth int; next_depth int:=1;
begin
  select depth into strict old_depth from public.note_folders where id=source_id for update;
  if target_id is not null then
    select depth+1 into strict next_depth from public.note_folders where id=target_id for update;
  end if;
  -- One statement lets the composite FK check the final depths of the whole subtree.
  with recursive moved(id) as (
    select source_id union all
    select f.id from public.note_folders f join moved m on f.parent_id=m.id
  )
  update public.note_folders f set depth=depth+next_depth-old_depth,
    parent_id=case when f.id=source_id then target_id else parent_id end
    where f.id in (select id from moved);
end $$;
revoke execute on function public.move_note_folder(uuid,uuid) from public,anon;
grant execute on function public.move_note_folder(uuid,uuid) to authenticated;
