-- Daily Dose: online Hosts (creators, kindness pages) share kind messages together.
-- Private: no public sign-up and no menu link. It only opens from a Host's own link or QR (usinit.com/dose/CODE).
-- Us In It adds every Host in Admin and approves each message before it shows.
--
-- Fair swap: each new phone that opens a Host's link or QR (once per phone per day) earns that Host
-- one view of their message in other Hosts' doses. A view counts only after the card stays on screen
-- about 2 seconds, once per phone per day. Earned views are used only by counted views.
-- Room for later (not built): paid boosts and day sponsors. Nothing here charges money.

create table if not exists public.dose_hosts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (char_length(name) between 1 and 40),
  photo_url text check (photo_url is null or photo_url ~ '^https://[^\s<>"]+$'),
  message text not null check (char_length(message) between 1 and 120),
  social_url text check (social_url is null or (char_length(social_url) <= 300 and social_url ~ '^https://[^\s<>"]+$')),
  approved boolean not null default false,
  active boolean not null default true,
  brought_in int not null default 0,   -- scans/taps this Host's link or QR brought in (= views earned)
  views_used int not null default 0,   -- counted views of this Host's message in other Hosts' doses
  own_views int not null default 0,    -- counted views on this Host's own dose
  follows int not null default 0,
  boost_views int not null default 0,  -- later: paid boosts add here. Always 0 for now.
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dose_opens (
  host_id uuid not null references public.dose_hosts(id) on delete cascade,
  device text not null,
  day date not null,
  primary key (host_id, device, day)
);
create table if not exists public.dose_seen (
  host_id uuid not null references public.dose_hosts(id) on delete cascade,
  device text not null,
  day date not null,
  counted text not null default 'none' check (counted in ('own', 'swap', 'none')),
  primary key (host_id, device, day)
);
create table if not exists public.dose_follows (
  host_id uuid not null references public.dose_hosts(id) on delete cascade,
  device text not null,
  created_at timestamptz not null default now(),
  primary key (host_id, device)
);

alter table public.dose_hosts enable row level security;
alter table public.dose_opens enable row level security;
alter table public.dose_seen enable row level security;
alter table public.dose_follows enable row level security;
revoke all on public.dose_hosts, public.dose_opens, public.dose_seen, public.dose_follows from anon, authenticated;

create or replace function public.dose_today() returns date language sql stable as $$ select (now() at time zone 'America/Chicago')::date $$;
create or replace function public.dose_device_ok(p text) returns boolean language sql immutable as $$ select coalesce(p ~ '^[A-Za-z0-9-]{8,64}$', false) $$;

-- Public: a phone opens a Host's link or QR. Counts the scan (once per phone per day) and returns the feed.
-- Order: this Host's own message, then other Hosts with views left, most scans brought in first, then Us In It's messages.
create or replace function public.dose_open(p_code text, p_device text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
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
      'social', h.social_url, 'own', h.own) order by h.own desc, h.brought_in desc, h.created_at), '[]'::jsonb)
    into v_cards
    from (select x.*, x.id = r.id as own from dose_hosts x
          where x.approved and x.active and (x.id = r.id or x.views_used < x.brought_in + x.boost_views)
          order by (x.id = r.id) desc, x.brought_in desc, x.created_at limit 60) h;
  select coalesce(jsonb_agg(jsonb_build_object('id', 'h' || m.id::text, 'message', m.message, 'said_by', m.said_by)), '[]'::jsonb)
    into v_house from (select * from kindness_house_messages where active order by random() limit 10) m;
  return jsonb_build_object('status', 'ok', 'code', r.code, 'cards', v_cards, 'house', v_house);
end $$;

-- Public: a card stayed on screen about 2 seconds. Counted once per Host per phone per day.
-- On the Host's own dose it counts as an own view. Anywhere else it uses one earned view, if any are left.
create or replace function public.dose_view(p_host uuid, p_from_code text, p_device text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r dose_hosts; n int; v_own boolean;
begin
  if not dose_device_ok(p_device) then return; end if;
  select * into r from dose_hosts where id = p_host and approved and active;
  if not found then return; end if;
  if not exists (select 1 from dose_hosts f where f.code = upper(trim(p_from_code)) and f.active) then return; end if;
  v_own := r.code = upper(trim(p_from_code));
  insert into dose_seen(host_id, device, day) values (r.id, p_device, dose_today()) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return; end if;
  if v_own then
    update dose_hosts set own_views = own_views + 1 where id = r.id;
    update dose_seen set counted = 'own' where host_id = r.id and device = p_device and day = dose_today();
  else
    update dose_hosts set views_used = views_used + 1 where id = r.id and views_used < brought_in + boost_views;
    get diagnostics n = row_count;
    if n > 0 then update dose_seen set counted = 'swap' where host_id = r.id and device = p_device and day = dose_today(); end if;
  end if;
end $$;

-- Public: someone tapped Follow on a Host's card. Counted once per phone.
create or replace function public.dose_follow(p_host uuid, p_device text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if not dose_device_ok(p_device) then return; end if;
  if not exists (select 1 from dose_hosts where id = p_host and approved and active) then return; end if;
  insert into dose_follows(host_id, device) values (p_host, p_device) on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then update dose_hosts set follows = follows + 1 where id = p_host; end if;
end $$;

-- Admin: every Host with their numbers.
create or replace function public.admin_dose_list()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return coalesce((select jsonb_agg(to_jsonb(h) || jsonb_build_object(
      'views_left', greatest(h.brought_in + h.boost_views - h.views_used, 0),
      'scans_today', (select count(*) from dose_opens o where o.host_id = h.id and o.day = dose_today()))
    order by h.active desc, h.approved, h.created_at desc) from dose_hosts h), '[]'::jsonb);
end $$;

-- Admin: add a Host (p_id null) or change one. A new or changed message waits for approval again.
create or replace function public.admin_dose_save(p_id uuid, p_name text, p_photo text, p_message text, p_social text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v text; r dose_hosts; v_photo text := nullif(trim(coalesce(p_photo, '')), ''); v_social text := nullif(trim(coalesce(p_social, '')), '');
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 1 then raise exception 'Type the Host''s name.'; end if;
  if char_length(trim(coalesce(p_message, ''))) < 1 then raise exception 'Type the kind message.'; end if;
  if char_length(trim(p_message)) > 120 then raise exception 'The message must be 120 letters or less.'; end if;
  if v_social is not null and v_social !~ '^https://[^\s<>"]+$' then raise exception 'The social link must start with https://'; end if;
  if v_photo is not null and v_photo !~ '^https://[^\s<>"]+$' then raise exception 'Use the photo upload button.'; end if;
  if p_id is null then
    loop v := public.rand_code('D'); exit when not exists (select 1 from dose_hosts where code = v); end loop;
    insert into dose_hosts(code, name, photo_url, message, social_url)
      values (v, left(trim(p_name), 40), v_photo, trim(p_message), v_social) returning * into r;
  else
    update dose_hosts set
      approved = approved and name = left(trim(p_name), 40) and message = trim(p_message) and photo_url is not distinct from v_photo and social_url is not distinct from v_social,
      name = left(trim(p_name), 40), photo_url = v_photo, message = trim(p_message), social_url = v_social, updated_at = now()
    where id = p_id returning * into r;
    if not found then raise exception 'Host not found.'; end if;
  end if;
  return jsonb_build_object('id', r.id, 'code', r.code, 'approved', r.approved);
end $$;

-- Admin: approve a message, or turn a Host off and on.
create or replace function public.admin_dose_set(p_id uuid, p_approved boolean, p_active boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update dose_hosts set approved = p_approved, active = p_active, updated_at = now() where id = p_id;
end $$;

revoke all on function public.dose_open(text, text), public.dose_view(uuid, text, text), public.dose_follow(uuid, text),
  public.admin_dose_list(), public.admin_dose_save(uuid, text, text, text, text), public.admin_dose_set(uuid, boolean, boolean),
  public.dose_today(), public.dose_device_ok(text) from public;
grant execute on function public.dose_open(text, text), public.dose_view(uuid, text, text), public.dose_follow(uuid, text) to anon, authenticated;
grant execute on function public.admin_dose_list(), public.admin_dose_save(uuid, text, text, text, text), public.admin_dose_set(uuid, boolean, boolean) to authenticated;
grant execute on function public.dose_today(), public.dose_device_ok(text) to anon, authenticated;
