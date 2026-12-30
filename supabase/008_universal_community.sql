-- Universal community designs: new submissions have no weapon association.
-- Keep historical weapon tags and votes intact; the new public listing never exposes tags.
-- Older cached clients remain functional through their original RPCs.
begin;
alter table ez_private.crosshairs alter column weapon drop not null;
create index if not exists ez_player_design_lookup on ez_private.crosshairs(lower(nickname),share_code) where status in ('pending','approved');
create unique index if not exists ez_unique_universal_design on ez_private.crosshairs(lower(nickname),share_code) where weapon is null and status in ('pending','approved');

create or replace function public.ez_list_designs(p_query text default '', p_sort text default 'popular', p_offset integer default 0, p_limit integer default 25)
returns table(id uuid,nickname text,share_code text,created_at timestamptz,votes integer,voted boolean)
language sql stable security definer set search_path = '' as $$
  select c.id,c.nickname,c.share_code,c.created_at,coalesce(v.total,0),
    exists(select 1 from ez_private.votes own where own.crosshair_id=c.id and own.voter=auth.uid())
  from ez_private.crosshairs c
  left join (select crosshair_id,count(*)::integer as total from ez_private.votes group by crosshair_id) v on v.crosshair_id=c.id
  where c.status='approved'
    and (coalesce(p_query,'')='' or position(lower(left(btrim(p_query),64)) in lower(c.nickname))>0 or position(lower(left(btrim(p_query),64)) in lower(c.share_code))>0)
  order by case when p_sort='popular' then coalesce(v.total,0) end desc nulls last,c.created_at desc,c.id desc
  limit greatest(1,least(coalesce(p_limit,25),41)) offset greatest(0,least(coalesce(p_offset,0),5000));
$$;

create or replace function ez_private.submit_design(p_nickname text,p_code text,p_legacy_weapon text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  guest uuid := auth.uid();
  clean_name text := btrim(p_nickname);
  new_id uuid;
begin
  if guest is null then raise exception 'Anonymous session required.'; end if;
  if clean_name is null or char_length(clean_name) not between 1 and 32 or clean_name ~ '[[:cntrl:]]' then raise exception 'Enter a player name between 1 and 32 characters.'; end if;
  if p_legacy_weapon is not null and p_legacy_weapon not in ('shotgun','axe','supershotgun','gl','pl','rpg','ng','superng','ac','autorifle','sniperrifle','flamethrower','ic','knife','tranq','medikit','railgun','spanner') then raise exception 'Invalid weapon.'; end if;
  if not ez_private.valid_code(p_code) then raise exception 'Invalid TFC crosshair code.'; end if;
  -- Serialize submissions to protect rate limits even during concurrent requests.
  perform pg_advisory_xact_lock(49201612::bigint);
  if exists(select 1 from ez_private.crosshairs where lower(nickname)=lower(clean_name) and share_code=p_code and status in ('pending','approved')) then
    raise exception 'This player already has this design submitted.';
  end if;
  if (select count(*) from ez_private.crosshairs where submitter=guest and created_at>now()-interval '1 hour')>=3 then raise exception 'Submission limit reached. Try again later.'; end if;
  if (select count(*) from ez_private.crosshairs where submitter=guest and created_at>now()-interval '1 day')>=10 then raise exception 'Daily submission limit reached.'; end if;
  if (select count(*) from ez_private.crosshairs where status='pending')>=150 or (select count(*) from ez_private.crosshairs where created_at>now()-interval '1 day')>=100 then raise exception 'The community moderation queue is full. Try again later.'; end if;
  insert into ez_private.crosshairs(submitter,nickname,weapon,share_code) values(guest,clean_name,p_legacy_weapon,p_code) returning id into new_id;
  return new_id;
end;
$$;

-- New clients send only a nickname and design code.
create or replace function public.ez_submit_design(p_nickname text,p_code text)
returns uuid language sql security definer set search_path = '' as $$
  select ez_private.submit_design(p_nickname,p_code,null::text);
$$;

-- Compatibility for cached pages that still send a weapon.
-- The universal duplicate check and all submission limits apply to both versions.
create or replace function public.ez_submit_crosshair(p_nickname text,p_weapon text,p_code text)
returns uuid language sql security definer set search_path = '' as $$
  select ez_private.submit_design(p_nickname,p_code,p_weapon);
$$;

revoke all on function ez_private.submit_design(text,text,text) from public, anon, authenticated;
revoke all on function public.ez_list_designs(text,text,integer,integer) from public, anon, authenticated;
revoke all on function public.ez_submit_design(text,text) from public, anon, authenticated;
revoke all on function public.ez_submit_crosshair(text,text,text) from public, anon, authenticated;
grant execute on function public.ez_list_designs(text,text,integer,integer) to anon, authenticated;
grant execute on function public.ez_submit_design(text,text) to authenticated;
grant execute on function public.ez_submit_crosshair(text,text,text) to authenticated;

notify pgrst, 'reload schema';
commit;
