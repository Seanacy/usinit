-- Links inside a Host's kindness message.
-- A Host picks words from their message (like "Book") and gives them a web address.
-- Saved as a small list: [{"t":"Book","u":"https://..."}]. Up to 3 links.
-- Only https web addresses, phone numbers (tel:) and email addresses (mailto:) are allowed.
-- When Us In It hides a page, the links are hidden too.

create or replace function public.kindness_links_ok(j jsonb)
returns boolean language plpgsql immutable as $$
declare e jsonb;
begin
  if j is null or jsonb_typeof(j) <> 'array' then return false; end if;
  if jsonb_array_length(j) > 3 then return false; end if;
  for e in select * from jsonb_array_elements(j) loop
    if jsonb_typeof(e) <> 'object' then return false; end if;
    if (select count(*) from jsonb_object_keys(e)) <> 2 then return false; end if;
    if coalesce(jsonb_typeof(e->'t'), '') <> 'string' or coalesce(jsonb_typeof(e->'u'), '') <> 'string' then return false; end if;
    if char_length(btrim(e->>'t')) not between 1 and 40 then return false; end if;
    if char_length(e->>'u') > 300 then return false; end if;
    if (e->>'u') !~ '^(https://[^\s<>"]+|tel:\+?[0-9][0-9 ().-]{5,19}|mailto:[^\s<>"@]+@[^\s<>"@]+)$' then return false; end if;
  end loop;
  return true;
end $$;

alter table public.kindness_places add column if not exists links jsonb not null default '[]'::jsonb;
alter table public.kindness_places drop constraint if exists kindness_places_links_ok;
alter table public.kindness_places add constraint kindness_places_links_ok check (public.kindness_links_ok(links));

-- Public page: now also returns the links (never on a hidden page).
create or replace function public.kindness_page(p_code text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r kindness_places; h jsonb;
begin
  select * into r from kindness_places where code = upper(trim(p_code));
  if not found then return jsonb_build_object('status', 'none'); end if;
  if r.status <> 'claimed' then return jsonb_build_object('status', 'open'); end if;
  if r.user_id is distinct from auth.uid() then
    update kindness_places set scans = scans + 1 where id = r.id;
    insert into kindness_scan_days(place_id, day, n) values (r.id, (now() at time zone 'America/Chicago')::date, 1)
      on conflict (place_id, day) do update set n = kindness_scan_days.n + 1;
  end if;
  select jsonb_build_object('message', m.message, 'said_by', m.said_by) into h
    from kindness_house_messages m where m.active order by random() limit 1;
  if r.hidden then return jsonb_build_object('status', 'claimed', 'hidden', true, 'house', h); end if;
  return jsonb_build_object('status', 'claimed', 'hidden', false,
    'business', r.business_name, 'message', r.message, 'said_by', r.said_by,
    'photo', case when r.photo_hidden then null else r.photo_url end, 'fade', r.fade,
    'biz_font', r.biz_font, 'msg_font', r.msg_font, 'by_font', r.by_font, 'biz_color', r.biz_color,
    'links', r.links, 'house', h);
end $$;

-- Host save: same as before, plus the links list.
create or replace function public.host_save_place(p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r kindness_places; v_photo text; v_prefix text;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  select * into r from kindness_places where id = p_id and user_id = auth.uid();
  if not found then raise exception 'That place is not yours.'; end if;
  if p ? 'business_name' and char_length(trim(coalesce(p->>'business_name', ''))) < 2 then raise exception 'Type your business name.'; end if;
  if p ? 'card_text' and char_length(trim(coalesce(p->>'card_text', ''))) < 1 then raise exception 'The card sentence can not be empty.'; end if;
  if p ? 'links' and not public.kindness_links_ok(p->'links') then
    raise exception 'One of your links is not allowed. Use a web address that starts with https://, a phone number, or an email address.';
  end if;
  v_photo := case when p ? 'photo_url' then nullif(trim(coalesce(p->>'photo_url', '')), '') else r.photo_url end;
  v_prefix := 'https://tebmvynzkoxfmyyclbsj.supabase.co/storage/v1/object/public/photos/' || auth.uid()::text || '/';
  if v_photo is not null and v_photo is distinct from r.photo_url and left(v_photo, char_length(v_prefix)) <> v_prefix then
    raise exception 'Use the photo upload button.';
  end if;
  update kindness_places set
    business_name = case when p ? 'business_name' then left(trim(p->>'business_name'), 30) else business_name end,
    message = case when p ? 'message' then coalesce(nullif(left(trim(p->>'message'), 120), ''), 'Hope your day gets a little kinder.') else message end,
    links = case when p ? 'links' then p->'links' else links end,
    said_by = case when p ? 'said_by' then nullif(left(trim(coalesce(p->>'said_by', '')), 30), '') else said_by end,
    photo_url = v_photo,
    fade = case when p ? 'fade' then (p->>'fade')::smallint else fade end,
    biz_font = case when p ? 'biz_font' then (p->>'biz_font')::smallint else biz_font end,
    msg_font = case when p ? 'msg_font' then (p->>'msg_font')::smallint else msg_font end,
    by_font = case when p ? 'by_font' then (p->>'by_font')::smallint else by_font end,
    biz_color = case when p ? 'biz_color' then p->>'biz_color' else biz_color end,
    card_text = case when p ? 'card_text' then left(trim(p->>'card_text'), 40) else card_text end,
    card_font = case when p ? 'card_font' then (p->>'card_font')::smallint else card_font end,
    card_color = case when p ? 'card_color' then p->>'card_color' else card_color end,
    scan_font = case when p ? 'scan_font' then (p->>'scan_font')::smallint else scan_font end,
    scan_color = case when p ? 'scan_color' then p->>'scan_color' else scan_color end,
    url_color = case when p ? 'url_color' then p->>'url_color' else url_color end,
    qr_color = case when p ? 'qr_color' then p->>'qr_color' else qr_color end,
    qr_size = case when p ? 'qr_size' then p->>'qr_size' else qr_size end
  where id = p_id;
end $$;

-- Admin list now shows each page's links so Us In It can review them.
create or replace function public.admin_kindness_list()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'code', p.code, 'label', p.label, 'status', p.status,
      'business', p.business_name, 'message', p.message, 'links', p.links, 'said_by', p.said_by, 'photo', p.photo_url, 'card_text', p.card_text,
      'hidden', p.hidden, 'photo_hidden', p.photo_hidden, 'scans', p.scans, 'claimed_at', p.claimed_at,
      'email', (select u.email from auth.users u where u.id = p.user_id), 'host_name', p.host_name)
    order by p.status desc, p.created_at desc) from kindness_places p), '[]'::jsonb);
end $$;

revoke all on function public.kindness_links_ok(jsonb) from public, anon;
grant execute on function public.kindness_links_ok(jsonb) to authenticated;
revoke all on function public.host_save_place(uuid, jsonb), public.admin_kindness_list() from public, anon;
grant execute on function public.host_save_place(uuid, jsonb), public.admin_kindness_list() to authenticated;
grant execute on function public.kindness_page(text) to anon, authenticated;
