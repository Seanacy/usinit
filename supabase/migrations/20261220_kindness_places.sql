-- Kindness message pages: one QR code per place (barbershop, clinic, etc).
-- A Host claims a code (or makes their own), writes a quoted message, and can add a photo.
-- Everything public goes through kindness_page(). Hosts edit through host_save_place(),
-- which checks every value against the allowed lists. Admin can hide any message or photo.

create table if not exists public.kindness_places (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label int,
  status text not null default 'open' check (status in ('open', 'claimed')),
  user_id uuid references auth.users(id) on delete set null,
  host_name text,
  business_name text check (char_length(business_name) <= 30),
  message text check (char_length(message) <= 120),
  said_by text check (char_length(said_by) <= 30),
  photo_url text,
  fade smallint not null default 70 check (fade between 55 and 85),
  biz_font smallint not null default 0 check (biz_font between 0 and 5),
  msg_font smallint not null default 1 check (msg_font between 0 and 5),
  by_font smallint not null default 1 check (by_font between 0 and 5),
  biz_color text not null default '#FF6A00' check (biz_color in ('#FFFFFF','#FF6A00','#FFD43B','#74C0FC','#69DB7C','#FF8CC6')),
  card_text text not null default 'One good deed today?' check (char_length(card_text) between 1 and 40),
  card_font smallint not null default 0 check (card_font between 0 and 5),
  card_color text not null default '#111111' check (card_color in ('#111111','#444444','#E85D04','#C92A2A','#1B2A5C','#1864AB','#2B8A3E','#6741D9','#6F4E37','#C2255C')),
  scan_font smallint not null default 0 check (scan_font between 0 and 5),
  scan_color text not null default '#E85D04' check (scan_color in ('#111111','#444444','#E85D04','#C92A2A','#1B2A5C','#1864AB','#2B8A3E','#6741D9','#6F4E37','#C2255C')),
  url_color text not null default '#444444' check (url_color in ('#111111','#444444','#E85D04','#C92A2A','#1B2A5C','#1864AB','#2B8A3E','#6741D9','#6F4E37','#C2255C')),
  qr_color text not null default '#111111' check (qr_color in ('#111111','#C2410C','#1B2A5C','#1F6B33','#A61E1E')),
  qr_size text not null default 'm' check (qr_size in ('s','m','l')),
  hidden boolean not null default false,
  photo_hidden boolean not null default false,
  scans int not null default 0,
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index if not exists kindness_places_user_idx on public.kindness_places(user_id);

create table if not exists public.kindness_scan_days (
  place_id uuid not null references public.kindness_places(id) on delete cascade,
  day date not null,
  n int not null default 0,
  primary key (place_id, day)
);

alter table public.kindness_places enable row level security;
alter table public.kindness_scan_days enable row level security;
drop policy if exists kindness_places_owner_read on public.kindness_places;
create policy kindness_places_owner_read on public.kindness_places for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists kindness_scan_days_admin_read on public.kindness_scan_days;
create policy kindness_scan_days_admin_read on public.kindness_scan_days for select to authenticated
  using (public.is_admin());

-- Public: what a person sees after scanning. Never returns email or user id.
create or replace function public.kindness_page(p_code text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r kindness_places;
begin
  select * into r from kindness_places where code = upper(trim(p_code));
  if not found then return jsonb_build_object('status', 'none'); end if;
  if r.status <> 'claimed' then return jsonb_build_object('status', 'open'); end if;
  if r.user_id is distinct from auth.uid() then
    update kindness_places set scans = scans + 1 where id = r.id;
    insert into kindness_scan_days(place_id, day, n) values (r.id, (now() at time zone 'America/Chicago')::date, 1)
      on conflict (place_id, day) do update set n = kindness_scan_days.n + 1;
  end if;
  if r.hidden then return jsonb_build_object('status', 'claimed', 'hidden', true); end if;
  return jsonb_build_object('status', 'claimed', 'hidden', false,
    'business', r.business_name, 'message', r.message, 'said_by', r.said_by,
    'photo', case when r.photo_hidden then null else r.photo_url end, 'fade', r.fade,
    'biz_font', r.biz_font, 'msg_font', r.msg_font, 'by_font', r.by_font, 'biz_color', r.biz_color);
end $$;

-- A signed-in person claims a printed code that nobody has claimed yet. First one wins.
create or replace function public.claim_kindness(p_code text, p_name text, p_business text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r kindness_places;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if char_length(trim(coalesce(p_business, ''))) < 2 then raise exception 'Type your business name.'; end if;
  if char_length(trim(p_business)) > 30 then raise exception 'Business name must be 30 letters or less.'; end if;
  update kindness_places set status = 'claimed', user_id = auth.uid(), host_name = left(trim(coalesce(p_name, '')), 60),
    business_name = left(trim(p_business), 30), said_by = nullif(left(trim(coalesce(p_name, '')), 30), ''),
    message = 'Hope your day gets a little kinder.', claimed_at = now()
  where code = upper(trim(p_code)) and status = 'open' returning * into r;
  if not found then raise exception 'This code was already claimed.'; end if;
  return jsonb_build_object('id', r.id, 'code', r.code);
end $$;

-- "Become a Host": make a brand new code for yourself. Up to 10 places per person.
create or replace function public.create_my_kindness_place(p_name text, p_business text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v text; r kindness_places;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if char_length(trim(coalesce(p_business, ''))) < 2 then raise exception 'Type your business name.'; end if;
  if char_length(trim(p_business)) > 30 then raise exception 'Business name must be 30 letters or less.'; end if;
  if (select count(*) from kindness_places where user_id = auth.uid()) >= 10 then raise exception 'You can have up to 10 places.'; end if;
  loop v := public.rand_code('K'); exit when not exists (select 1 from kindness_places where code = v); end loop;
  insert into kindness_places(code, status, user_id, host_name, business_name, said_by, message, claimed_at)
  values (v, 'claimed', auth.uid(), left(trim(coalesce(p_name, '')), 60), left(trim(p_business), 30),
    nullif(left(trim(coalesce(p_name, '')), 30), ''), 'Hope your day gets a little kinder.', now())
  returning * into r;
  return jsonb_build_object('id', r.id, 'code', r.code);
end $$;

-- A Host's own places, with scan counts.
create or replace function public.host_my_places()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(to_jsonb(p) - 'user_id' - 'label' - 'host_name' || jsonb_build_object(
      'scans_7d', coalesce((select sum(n) from kindness_scan_days d where d.place_id = p.id and d.day >= (now() at time zone 'America/Chicago')::date - 6), 0)
    ) order by p.created_at) from kindness_places p where p.user_id = auth.uid() and p.status = 'claimed'), '[]'::jsonb);
end $$;

-- A Host saves changes. Only the keys sent are changed. Colors and sizes are checked by the table.
create or replace function public.host_save_place(p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r kindness_places; v_photo text; v_prefix text;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  select * into r from kindness_places where id = p_id and user_id = auth.uid();
  if not found then raise exception 'That place is not yours.'; end if;
  if p ? 'business_name' and char_length(trim(coalesce(p->>'business_name', ''))) < 2 then raise exception 'Type your business name.'; end if;
  if p ? 'card_text' and char_length(trim(coalesce(p->>'card_text', ''))) < 1 then raise exception 'The card sentence can not be empty.'; end if;
  v_photo := case when p ? 'photo_url' then nullif(trim(coalesce(p->>'photo_url', '')), '') else r.photo_url end;
  v_prefix := 'https://tebmvynzkoxfmyyclbsj.supabase.co/storage/v1/object/public/photos/' || auth.uid()::text || '/';
  if v_photo is not null and v_photo is distinct from r.photo_url and left(v_photo, char_length(v_prefix)) <> v_prefix then
    raise exception 'Use the photo upload button.';
  end if;
  update kindness_places set
    business_name = case when p ? 'business_name' then left(trim(p->>'business_name'), 30) else business_name end,
    message = case when p ? 'message' then coalesce(nullif(left(trim(p->>'message'), 120), ''), 'Hope your day gets a little kinder.') else message end,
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

-- Admin tools
create or replace function public.admin_kindness_list()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'code', p.code, 'label', p.label, 'status', p.status,
      'business', p.business_name, 'message', p.message, 'said_by', p.said_by, 'photo', p.photo_url, 'card_text', p.card_text,
      'hidden', p.hidden, 'photo_hidden', p.photo_hidden, 'scans', p.scans, 'claimed_at', p.claimed_at,
      'email', (select u.email from auth.users u where u.id = p.user_id), 'host_name', p.host_name)
    order by p.status desc, p.created_at desc) from kindness_places p), '[]'::jsonb);
end $$;

create or replace function public.admin_kindness_set(p_id uuid, p_hidden boolean, p_photo_hidden boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update kindness_places set hidden = p_hidden, photo_hidden = p_photo_hidden where id = p_id;
end $$;

create or replace function public.admin_kindness_reset_card(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update kindness_places set card_text = 'One good deed today?' where id = p_id;
end $$;

create or replace function public.admin_make_kindness_codes(p_n integer)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare i int; v text; v_label int;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if p_n < 1 or p_n > 50 then raise exception 'Make 1 to 50 at a time.'; end if;
  select coalesce(max(label), 0) into v_label from kindness_places;
  for i in 1..p_n loop
    loop v := public.rand_code('K'); exit when not exists (select 1 from kindness_places where code = v); end loop;
    v_label := v_label + 1;
    insert into kindness_places(code, label, status) values (v, v_label, 'open');
  end loop;
  return p_n;
end $$;

revoke all on function public.claim_kindness(text, text, text), public.create_my_kindness_place(text, text), public.host_my_places(),
  public.host_save_place(uuid, jsonb), public.admin_kindness_list(), public.admin_kindness_set(uuid, boolean, boolean),
  public.admin_kindness_reset_card(uuid), public.admin_make_kindness_codes(integer) from public, anon;
grant execute on function public.claim_kindness(text, text, text), public.create_my_kindness_place(text, text), public.host_my_places(),
  public.host_save_place(uuid, jsonb), public.admin_kindness_list(), public.admin_kindness_set(uuid, boolean, boolean),
  public.admin_kindness_reset_card(uuid), public.admin_make_kindness_codes(integer) to authenticated;
grant execute on function public.kindness_page(text) to anon, authenticated;
