-- Daily Dose Hosts sign up themselves. One account = one Dose page.
-- Every version of a Host's name/photo/message/link is kept in dose_messages (history), with its own views and thumbs.
-- A new or changed version waits for Us In It's OK. The old approved version keeps showing until then.
-- Thumbs: level 1 = liked, level 2 = really liked. One vote per phone per message.

alter table public.dose_hosts add column if not exists owner_id uuid unique references auth.users(id) on delete set null;
alter table public.dose_hosts add column if not exists current_msg_id uuid;

create table if not exists public.dose_messages (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.dose_hosts(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  photo_url text check (photo_url is null or photo_url ~ '^https://[^\s<>"]+$'),
  message text not null check (char_length(message) between 1 and 120),
  social_url text check (social_url is null or (char_length(social_url) <= 300 and social_url ~ '^https://[^\s<>"]+$')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  views int not null default 0,
  likes int not null default 0,
  loves int not null default 0,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists dose_messages_host_idx on public.dose_messages (host_id, created_at desc);
create unique index if not exists dose_messages_one_pending on public.dose_messages (host_id) where status = 'pending';

create table if not exists public.dose_reactions (
  msg_id uuid not null references public.dose_messages(id) on delete cascade,
  device text not null,
  level smallint not null check (level in (1, 2)),
  created_at timestamptz not null default now(),
  primary key (msg_id, device)
);

alter table public.dose_messages enable row level security;
alter table public.dose_reactions enable row level security;
revoke all on public.dose_messages, public.dose_reactions from anon, authenticated;

-- Internal: make a version the live one.
create or replace function public.dose_apply_msg(p_msg uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare m dose_messages;
begin
  select * into m from dose_messages where id = p_msg;
  if not found then return; end if;
  update dose_messages set status = 'approved', decided_at = now() where id = m.id;
  update dose_hosts set name = m.name, photo_url = m.photo_url, message = m.message, social_url = m.social_url,
    current_msg_id = m.id, approved = true, updated_at = now() where id = m.host_id;
end $$;
revoke all on function public.dose_apply_msg(uuid) from public, anon, authenticated;

create or replace function public.dose_check_fields(p_name text, p_photo text, p_message text, p_social text)
returns void language plpgsql stable security definer set search_path to 'public' as $$
declare v_prefix text;
begin
  if char_length(trim(coalesce(p_name, ''))) < 1 then raise exception 'Type your name.'; end if;
  if char_length(trim(p_name)) > 40 then raise exception 'Your name must be 40 letters or less.'; end if;
  if char_length(trim(coalesce(p_message, ''))) < 1 then raise exception 'Type your kind message.'; end if;
  if char_length(trim(p_message)) > 120 then raise exception 'The message must be 120 letters or less.'; end if;
  if nullif(trim(coalesce(p_social, '')), '') is not null and trim(p_social) !~ '^https://[^\s<>"]+$' then
    raise exception 'The social link must start with https://';
  end if;
  if char_length(coalesce(p_social, '')) > 300 then raise exception 'The social link is too long.'; end if;
  v_prefix := 'https://tebmvynzkoxfmyyclbsj.supabase.co/storage/v1/object/public/photos/' || auth.uid()::text || '/';
  if nullif(trim(coalesce(p_photo, '')), '') is not null and left(trim(p_photo), char_length(v_prefix)) <> v_prefix then
    raise exception 'Use the photo upload button.';
  end if;
end $$;
revoke all on function public.dose_check_fields(text, text, text, text) from public, anon, authenticated;

-- A signed in person makes their Dose page. Nothing shows until Us In It approves.
create or replace function public.dose_signup(p_name text, p_photo text, p_message text, p_social text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v text; r dose_hosts; v_photo text := nullif(trim(coalesce(p_photo, '')), ''); v_social text := nullif(trim(coalesce(p_social, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign up or log in first.'; end if;
  if exists (select 1 from dose_hosts where owner_id = auth.uid()) then raise exception 'You already have a Daily Dose page.'; end if;
  perform dose_check_fields(p_name, p_photo, p_message, p_social);
  loop v := public.rand_code('D'); exit when not exists (select 1 from dose_hosts where code = v); end loop;
  insert into dose_hosts(code, name, photo_url, message, social_url, owner_id)
    values (v, left(trim(p_name), 40), v_photo, trim(p_message), v_social, auth.uid()) returning * into r;
  insert into dose_messages(host_id, name, photo_url, message, social_url)
    values (r.id, left(trim(p_name), 40), v_photo, trim(p_message), v_social);
  return jsonb_build_object('code', r.code);
end $$;

-- A Host changes their name, photo, message or link. The new version waits for OK.
create or replace function public.dose_edit(p_name text, p_photo text, p_message text, p_social text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r dose_hosts; v_photo text := nullif(trim(coalesce(p_photo, '')), ''); v_social text := nullif(trim(coalesce(p_social, '')), '');
  v_name text := left(trim(coalesce(p_name, '')), 40); v_msg text := trim(coalesce(p_message, '')); cur dose_messages; pend dose_messages;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  select * into r from dose_hosts where owner_id = auth.uid();
  if not found then raise exception 'You do not have a Daily Dose page yet.'; end if;
  perform dose_check_fields(p_name, p_photo, p_message, p_social);
  select * into pend from dose_messages where host_id = r.id and status = 'pending';
  select * into cur from dose_messages where id = r.current_msg_id;
  -- same as what is already live and nothing is waiting: nothing to do
  if found and pend.id is null and cur.name = v_name and cur.message = v_msg and cur.photo_url is not distinct from v_photo and cur.social_url is not distinct from v_social then
    return jsonb_build_object('changed', false);
  end if;
  if pend.id is not null and pend.name = v_name and pend.message = v_msg and pend.photo_url is not distinct from v_photo and pend.social_url is not distinct from v_social then
    return jsonb_build_object('changed', false);
  end if;
  delete from dose_messages where host_id = r.id and status = 'pending';
  insert into dose_messages(host_id, name, photo_url, message, social_url) values (r.id, v_name, v_photo, v_msg, v_social);
  return jsonb_build_object('changed', true);
end $$;

-- A Host's own page: live message, numbers, waiting version, and every version they have had.
create or replace function public.dose_my()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r dose_hosts;
begin
  if auth.uid() is null then return null; end if;
  select * into r from dose_hosts where owner_id = auth.uid();
  if not found then return null; end if;
  return jsonb_build_object(
    'code', r.code, 'approved', r.approved, 'active', r.active, 'current_msg_id', r.current_msg_id,
    'name', r.name, 'photo', r.photo_url, 'message', r.message, 'social', r.social_url,
    'brought_in', r.brought_in, 'own_views', r.own_views, 'views_used', r.views_used,
    'views_left', greatest(r.brought_in + r.boost_views - r.views_used, 0), 'follows', r.follows,
    'likes', coalesce((select sum(likes) from dose_messages where host_id = r.id), 0),
    'loves', coalesce((select sum(loves) from dose_messages where host_id = r.id), 0),
    'pending', (select to_jsonb(m) - 'host_id' from dose_messages m where m.host_id = r.id and m.status = 'pending'),
    'messages', coalesce((select jsonb_agg(to_jsonb(m) - 'host_id' order by m.created_at desc)
        from (select * from dose_messages where host_id = r.id order by created_at desc limit 50) m), '[]'::jsonb));
end $$;

-- Public: a phone gives a Host's message a thumbs up (1) or two thumbs up (2). 0 takes it back. One vote per phone per message.
create or replace function public.dose_react(p_host uuid, p_device text, p_level int)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r dose_hosts;
begin
  if not dose_device_ok(p_device) then return null; end if;
  if p_level not in (0, 1, 2) then return null; end if;
  select * into r from dose_hosts where id = p_host and approved and active and current_msg_id is not null;
  if not found then return null; end if;
  if p_level = 0 then
    delete from dose_reactions where msg_id = r.current_msg_id and device = p_device;
  else
    insert into dose_reactions(msg_id, device, level) values (r.current_msg_id, p_device, p_level)
      on conflict (msg_id, device) do update set level = excluded.level;
  end if;
  update dose_messages set
    likes = (select count(*) from dose_reactions where msg_id = r.current_msg_id and level = 1),
    loves = (select count(*) from dose_reactions where msg_id = r.current_msg_id and level = 2)
    where id = r.current_msg_id;
  return jsonb_build_object('level', p_level);
end $$;

-- A counted view also counts on the message that was showing.
create or replace function public.dose_view(p_host uuid, p_from_code text, p_device text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r dose_hosts; n int; v_own boolean; v_counted boolean := false;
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
    v_counted := true;
  else
    update dose_hosts set views_used = views_used + 1 where id = r.id and views_used < brought_in + boost_views;
    get diagnostics n = row_count;
    if n > 0 then update dose_seen set counted = 'swap' where host_id = r.id and device = p_device and day = dose_today(); v_counted := true; end if;
  end if;
  if v_counted and r.current_msg_id is not null then update dose_messages set views = views + 1 where id = r.current_msg_id; end if;
end $$;

-- Admin: list now also shows the waiting version, owner email and thumbs.
create or replace function public.admin_dose_list()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return coalesce((select jsonb_agg(to_jsonb(h) || jsonb_build_object(
      'views_left', greatest(h.brought_in + h.boost_views - h.views_used, 0),
      'scans_today', (select count(*) from dose_opens o where o.host_id = h.id and o.day = dose_today()),
      'owner_email', (select u.email from auth.users u where u.id = h.owner_id),
      'likes', coalesce((select sum(likes) from dose_messages where host_id = h.id), 0),
      'loves', coalesce((select sum(loves) from dose_messages where host_id = h.id), 0),
      'pending', (select to_jsonb(m) from dose_messages m where m.host_id = h.id and m.status = 'pending'))
    order by (exists (select 1 from dose_messages m where m.host_id = h.id and m.status = 'pending')) desc, h.active desc, h.approved, h.created_at desc) from dose_hosts h), '[]'::jsonb);
end $$;

-- Admin: approve or reject a waiting version.
create or replace function public.admin_dose_decide(p_msg uuid, p_ok boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_ok then perform dose_apply_msg(p_msg);
  else update dose_messages set status = 'rejected', decided_at = now() where id = p_msg and status = 'pending'; end if;
end $$;

-- Admin: approve or turn off a Host. Approving also makes any waiting version live.
create or replace function public.admin_dose_set(p_id uuid, p_approved boolean, p_active boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare pend uuid; h dose_hosts; cur dose_messages; v_new uuid;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select id into pend from dose_messages where host_id = p_id and status = 'pending';
  if p_approved and pend is not null then
    perform dose_apply_msg(pend);
  elsif p_approved then
    -- a Host Us In It added by hand: give the live words a history row the first time (or after an edit)
    select * into h from dose_hosts where id = p_id;
    select * into cur from dose_messages where id = h.current_msg_id;
    if cur.id is null or cur.name <> h.name or cur.message <> h.message or cur.photo_url is distinct from h.photo_url or cur.social_url is distinct from h.social_url then
      insert into dose_messages(host_id, name, photo_url, message, social_url, status, decided_at)
        values (h.id, h.name, h.photo_url, h.message, h.social_url, 'approved', now()) returning id into v_new;
      update dose_hosts set current_msg_id = v_new where id = p_id;
    end if;
  end if;
  update dose_hosts set approved = p_approved, active = p_active, updated_at = now() where id = p_id;
end $$;

revoke all on function public.dose_signup(text, text, text, text), public.dose_edit(text, text, text, text), public.dose_my(),
  public.dose_react(uuid, text, int), public.dose_view(uuid, text, text), public.admin_dose_list(), public.admin_dose_decide(uuid, boolean),
  public.admin_dose_set(uuid, boolean, boolean) from public, anon;
grant execute on function public.dose_signup(text, text, text, text), public.dose_edit(text, text, text, text), public.dose_my(),
  public.admin_dose_list(), public.admin_dose_decide(uuid, boolean), public.admin_dose_set(uuid, boolean, boolean) to authenticated;
grant execute on function public.dose_react(uuid, text, int), public.dose_view(uuid, text, text) to anon, authenticated;
