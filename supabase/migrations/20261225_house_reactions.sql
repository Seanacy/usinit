-- Thumbs on Us In It's own messages too.
alter table public.kindness_house_messages add column if not exists likes int not null default 0, add column if not exists loves int not null default 0;
create table if not exists public.kindness_house_reactions (
  msg_id uuid not null references public.kindness_house_messages(id) on delete cascade,
  device text not null,
  level int not null check (level in (1,2)),
  primary key (msg_id, device)
);
alter table public.kindness_house_reactions enable row level security;

create or replace function public.dose_react_house(p_msg uuid, p_device text, p_level integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_likes int; v_loves int;
begin
  if not dose_device_ok(p_device) then return null; end if;
  if p_level not in (0, 1, 2) then return null; end if;
  if not exists (select 1 from kindness_house_messages where id = p_msg and active) then return null; end if;
  if p_level = 0 then
    delete from kindness_house_reactions where msg_id = p_msg and device = p_device;
  else
    insert into kindness_house_reactions(msg_id, device, level) values (p_msg, p_device, p_level)
      on conflict (msg_id, device) do update set level = excluded.level;
  end if;
  update kindness_house_messages set
    likes = (select count(*) from kindness_house_reactions where msg_id = p_msg and level = 1),
    loves = (select count(*) from kindness_house_reactions where msg_id = p_msg and level = 2)
    where id = p_msg returning likes, loves into v_likes, v_loves;
  return jsonb_build_object('level', p_level, 'likes', v_likes, 'loves', v_loves);
end $function$;
grant execute on function public.dose_react_house(uuid, text, integer) to anon, authenticated;

create or replace function public.dose_preview_all()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'message', m.message, 'said_by', m.said_by, 'likes', m.likes, 'loves', m.loves)), '[]'::jsonb)
  from (select id, message, said_by, likes, loves from public.kindness_house_messages where active order by random()) m;
$$;
grant execute on function public.dose_preview_all() to anon, authenticated;

create or replace function public.dose_open(p_code text, p_device text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare r dose_hosts; n int; v_cards jsonb; v_house jsonb;
begin
  select * into r from dose_hosts where code = upper(trim(p_code));
  if not found or not r.active then return jsonb_build_object('status', 'none'); end if;
  if dose_device_ok(p_device) then
    insert into dose_opens(host_id, device, day) values (r.id, p_device, dose_today()) on conflict do nothing;
    get diagnostics n = row_count;
    if n > 0 then update dose_hosts set brought_in = brought_in + 1 where id = r.id; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name, 'photo', h.photo_url, 'message', h.message,
      'social', h.social_url, 'own', h.own, 'bg', case when h.bg_hidden then null else h.bg_url end, 'fade', h.bg_fade, 'name_font', h.name_font, 'msg_font', h.msg_font, 'accent', h.accent,
      'likes', coalesce((select m.likes from dose_messages m where m.id = h.current_msg_id), 0),
      'loves', coalesce((select m.loves from dose_messages m where m.id = h.current_msg_id), 0)) order by h.own desc, h.brought_in desc, h.created_at), '[]'::jsonb)
    into v_cards
    from (select x.*, x.id = r.id as own from dose_hosts x
          where x.approved and x.active and (x.id = r.id or x.views_used < x.brought_in + x.boost_views)
          order by (x.id = r.id) desc, x.brought_in desc, x.created_at limit 60) h;
  select coalesce(jsonb_agg(jsonb_build_object('id', 'h' || m.id::text, 'message', m.message, 'said_by', m.said_by, 'likes', m.likes, 'loves', m.loves)), '[]'::jsonb)
    into v_house from (select * from kindness_house_messages where active order by random() limit 10) m;
  return jsonb_build_object('status', 'ok', 'code', r.code, 'cards', v_cards, 'house', v_house);
end $function$;
