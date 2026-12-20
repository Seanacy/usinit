-- Us In It's own messages. They rotate in on every other scan of any Host page.
create table if not exists public.kindness_house_messages (
  id uuid primary key default gen_random_uuid(),
  message text not null check (char_length(message) between 1 and 120),
  said_by text not null default 'Us In It' check (char_length(said_by) <= 30),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.kindness_house_messages enable row level security;
drop policy if exists kindness_house_admin_all on public.kindness_house_messages;
create policy kindness_house_admin_all on public.kindness_house_messages for all to authenticated using (is_admin()) with check (is_admin());

insert into public.kindness_house_messages(message, said_by) values
 ('Be the reason someone smiles today.', 'Us In It'),
 ('One small kindness can change a whole day.', 'Us In It'),
 ('Someone you meet today is carrying more than you know.', 'Us In It')
on conflict do nothing;

create or replace function public.admin_house_msg_save(p_id uuid, p_message text, p_said_by text, p_active boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if p_id is null then
    insert into kindness_house_messages(message, said_by, active) values (trim(p_message), coalesce(nullif(trim(p_said_by),''), 'Us In It'), coalesce(p_active, true)) returning id into v;
  else
    update kindness_house_messages set message = trim(p_message), said_by = coalesce(nullif(trim(p_said_by),''), 'Us In It'), active = coalesce(p_active, true) where id = p_id returning id into v;
  end if;
  return v;
end $$;

create or replace function public.admin_house_msg_delete(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  delete from kindness_house_messages where id = p_id;
end $$;

revoke execute on function public.admin_house_msg_save(uuid,text,text,boolean) from public, anon;
revoke execute on function public.admin_house_msg_delete(uuid) from public, anon;
grant execute on function public.admin_house_msg_save(uuid,text,text,boolean) to authenticated;
grant execute on function public.admin_house_msg_delete(uuid) to authenticated;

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
    'house', h);
end $$;
