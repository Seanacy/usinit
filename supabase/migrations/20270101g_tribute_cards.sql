-- Tribute cards ("In honor of"). Additive only. Hidden: no public table access, no links to the page.
-- A card has a random code. The page at /honor/<code> looks the card up and shows the name, the message,
-- the giver, how many scans were funded, and how many real (verified) scans have been delivered so far.
create table if not exists public.tribute_cards (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  occasion text not null default 'other',
  wording text not null default 'blessings' check (wording in ('blessings', 'good energy')),
  honoree text not null,
  message text not null default '',
  from_name text not null default '',
  scans_funded int not null default 0 check (scans_funded >= 0),
  active boolean not null default true,
  is_test boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.tribute_cards enable row level security;
-- No policies on purpose: the table is only reachable through the functions below.

create or replace function public.tribute_page(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t tribute_cards%rowtype;
begin
  select * into t from tribute_cards where code = upper(trim(p_code)) and active;
  if not found then return jsonb_build_object('status', 'none'); end if;
  return jsonb_build_object(
    'status', 'ok',
    'honoree', t.honoree,
    'occasion', t.occasion,
    'wording', t.wording,
    'message', t.message,
    'from_name', t.from_name,
    'scans_funded', t.scans_funded,
    'scans_delivered', (select count(*) from scans s where s.content_type = 'tribute' and s.content_id = t.id and s.verified),
    'is_test', t.is_test
  );
end $$;
revoke all on function public.tribute_page(text) from public;
grant execute on function public.tribute_page(text) to anon, authenticated;

create or replace function public.admin_add_tribute(p_occasion text, p_wording text, p_honoree text, p_message text, p_from text, p_scans int, p_test boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text; v_alpha text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if coalesce(trim(p_honoree), '') = '' then raise exception 'Add the name this card honors.'; end if;
  if coalesce(p_scans, 0) < 0 then raise exception 'Scans cannot be negative.'; end if;
  loop
    v_code := '';
    for i in 1..8 loop v_code := v_code || substr(v_alpha, 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from tribute_cards where code = v_code);
  end loop;
  insert into tribute_cards(code, occasion, wording, honoree, message, from_name, scans_funded, is_test)
  values (v_code, coalesce(nullif(trim(p_occasion), ''), 'other'), case when p_wording = 'good energy' then 'good energy' else 'blessings' end,
          trim(p_honoree), coalesce(trim(p_message), ''), coalesce(trim(p_from), ''), coalesce(p_scans, 0), coalesce(p_test, false));
  return v_code;
end $$;

create or replace function public.admin_tribute_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', t.id, 'code', t.code, 'occasion', t.occasion, 'wording', t.wording, 'honoree', t.honoree,
      'from_name', t.from_name, 'scans_funded', t.scans_funded, 'active', t.active, 'is_test', t.is_test,
      'scans_delivered', (select count(*) from scans s where s.content_type = 'tribute' and s.content_id = t.id and s.verified)
    ) order by t.created_at desc) from tribute_cards t), '[]'::jsonb);
end $$;

create or replace function public.admin_set_tribute_active(p_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update tribute_cards set active = p_active where id = p_id;
end $$;

revoke all on function public.admin_add_tribute(text, text, text, text, text, int, boolean) from public, anon;
revoke all on function public.admin_tribute_list() from public, anon;
revoke all on function public.admin_set_tribute_active(uuid, boolean) from public, anon;
grant execute on function public.admin_add_tribute(text, text, text, text, text, int, boolean) to authenticated;
grant execute on function public.admin_tribute_list() to authenticated;
grant execute on function public.admin_set_tribute_active(uuid, boolean) to authenticated;
