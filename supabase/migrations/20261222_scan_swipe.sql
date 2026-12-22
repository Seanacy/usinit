-- One swipe on a placed QR (Dec 22 2026).
-- Scan shows the place's kind message. One swipe shows ONE card, then it ends:
--   1. a paid ad attached to this place (several take turns, one per swipe), else
--   2. ONE kind message from a Daily Dose Host (Hosts take turns, fewest real-world views first), else
--   3. an Us In It house message as filler.
-- A Dose message shown this way counts as a real-world view for that Host.

alter table public.ads add column if not exists kindness_place_ids uuid[] not null default '{}';
alter table public.kindness_places add column if not exists swipe_n integer not null default 0;
alter table public.dose_hosts add column if not exists scan_views integer not null default 0;

-- Only Us In It can attach an ad to a place.
create or replace function public.guard_ad_places()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  if public.is_trusted() then return new; end if;
  if tg_op = 'INSERT' then new.kindness_place_ids := '{}'; else new.kindness_place_ids := old.kindness_place_ids; end if;
  return new;
end $function$;
drop trigger if exists guard_ad_places on public.ads;
create trigger guard_ad_places before insert or update on public.ads for each row execute function public.guard_ad_places();

-- One count per phone, per place, per day.
create table if not exists public.kindness_swipes (
  place_id uuid not null references public.kindness_places(id) on delete cascade,
  device text not null,
  day date not null,
  primary key (place_id, device, day)
);
alter table public.kindness_swipes enable row level security;

create or replace function public.kindness_swipe(p_code text, p_device text)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare r kindness_places; n int; fresh boolean := false; cnt int; a ads; h dose_hosts; hm jsonb; own boolean;
begin
  select * into r from kindness_places where code = upper(trim(p_code)) and status = 'claimed' for update;
  if not found then return jsonb_build_object('kind', 'none'); end if;
  own := auth.uid() is not null and r.user_id is not distinct from auth.uid();
  if not own and dose_device_ok(p_device) then
    insert into kindness_swipes(place_id, device, day) values (r.id, p_device, dose_today()) on conflict do nothing;
    get diagnostics n = row_count;
    fresh := n > 0;
  end if;
  if fresh then
    update kindness_places set swipe_n = swipe_n + 1 where id = r.id returning swipe_n into n;
  else
    n := r.swipe_n;
  end if;

  -- 1. paid ad for this place
  select count(*) into cnt from ads x where x.status = 'active' and x.approved and r.id = any(x.kindness_place_ids);
  if cnt > 0 then
    select * into a from ads x where x.status = 'active' and x.approved and r.id = any(x.kindness_place_ids)
      order by x.created_at, x.id offset ((greatest(n, 1) - 1) % cnt) limit 1;
    if fresh then
      perform set_config('usinit.trusted', 'on', true);
      update ads set views = views + 1 where id = a.id;
    end if;
    return jsonb_build_object('kind', 'ad', 'ad', jsonb_build_object(
      'id', a.id, 'ad_type', a.ad_type, 'headline', a.headline, 'body', a.body, 'image_url', a.image_url,
      'button_text', a.button_text, 'button_url', a.button_url, 'signed_by', a.signed_by,
      'link_text', a.link_text, 'link_mode', a.link_mode,
      'political_committee', a.political_committee, 'political_address', a.political_address,
      'event_start', a.event_start, 'event_address', a.event_address, 'ticket_url', a.ticket_url));
  end if;

  -- 2. one Daily Dose message, Hosts taking turns
  select * into h from dose_hosts x where x.approved and x.active and coalesce(trim(x.message), '') <> ''
    order by x.scan_views, x.created_at, x.id limit 1 for update;
  if found then
    if fresh then
      update dose_hosts set scan_views = scan_views + 1 where id = h.id;
      if h.current_msg_id is not null then update dose_messages set views = views + 1 where id = h.current_msg_id; end if;
    end if;
    return jsonb_build_object('kind', 'dose', 'host', jsonb_build_object(
      'id', h.id, 'code', h.code, 'name', h.name, 'photo', h.photo_url, 'message', h.message, 'social', h.social_url));
  end if;

  -- 3. Us In It's own message as filler
  select jsonb_build_object('message', m.message, 'said_by', m.said_by) into hm
    from kindness_house_messages m where m.active order by random() limit 1;
  if hm is not null then return jsonb_build_object('kind', 'house', 'house', hm); end if;
  return jsonb_build_object('kind', 'none');
end $function$;
grant execute on function public.kindness_swipe(text, text) to anon, authenticated;

-- Admin: attach an ad to places by code. Leave p_codes null to read the current list.
create or replace function public.admin_ad_places(p_ad uuid, p_codes text default null)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare codes text[]; ids uuid[];
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_codes is null then
    return jsonb_build_object('codes', coalesce((select string_agg(k.code, ', ' order by k.code)
      from kindness_places k where k.id = any((select kindness_place_ids from ads where id = p_ad))), ''));
  end if;
  codes := array(select distinct upper(trim(x)) from unnest(string_to_array(p_codes, ',')) x where trim(x) <> '');
  ids := array(select id from kindness_places where code = any(codes) and status = 'claimed');
  perform set_config('usinit.trusted', 'on', true);
  update ads set kindness_place_ids = ids where id = p_ad;
  return jsonb_build_object('set', coalesce(cardinality(ids), 0),
    'unknown', to_jsonb(array(select c from unnest(codes) c where c not in (select code from kindness_places where id = any(ids)))));
end $function$;
revoke execute on function public.admin_ad_places(uuid, text) from anon, public;
grant execute on function public.admin_ad_places(uuid, text) to authenticated;

-- A Host sees how often their message showed in real places.
create or replace function public.dose_my()
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare r dose_hosts;
begin
  if auth.uid() is null then return null; end if;
  select * into r from dose_hosts where owner_id = auth.uid();
  if not found then return null; end if;
  return jsonb_build_object(
    'code', r.code, 'approved', r.approved, 'active', r.active, 'current_msg_id', r.current_msg_id,
    'name', r.name, 'photo', r.photo_url, 'message', r.message, 'social', r.social_url,
    'brought_in', r.brought_in, 'own_views', r.own_views, 'views_used', r.views_used, 'scan_views', r.scan_views,
    'views_left', greatest(r.brought_in + r.boost_views - r.views_used, 0), 'follows', r.follows,
    'likes', coalesce((select sum(likes) from dose_messages where host_id = r.id), 0),
    'loves', coalesce((select sum(loves) from dose_messages where host_id = r.id), 0),
    'pending', (select to_jsonb(m) - 'host_id' from dose_messages m where m.host_id = r.id and m.status = 'pending'),
    'messages', coalesce((select jsonb_agg(to_jsonb(m) - 'host_id' order by m.created_at desc)
        from (select * from dose_messages where host_id = r.id order by created_at desc limit 50) m), '[]'::jsonb));
end $function$;
