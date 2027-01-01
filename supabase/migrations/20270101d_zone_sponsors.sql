-- Zone sponsor (benchmark 30). A sponsor is the only advertiser shown in its own zone until its prepaid scans are used.
-- Safe by design: with no sponsorship rows the scan function behaves exactly as before.
-- Others are only blocked while the sponsor has an active approved ad AND enough ad money, so a broke sponsor never blocks paying advertisers.
create table if not exists public.zone_sponsorships (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid not null references public.advertisers(id) on delete cascade,
  zone_id uuid not null references public.advertising_zones(id) on delete cascade,
  scan_cap int not null check (scan_cap between 1 and 100000),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null default now() + interval '90 days',
  ended_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.zone_sponsorships enable row level security;

create or replace function public.admin_start_sponsorship(p_adv uuid, p_zone uuid, p_cap int default 1000, p_days int default 90)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if not exists (select 1 from advertising_zones where id = p_zone and advertiser_id = p_adv) then
    raise exception 'That zone does not belong to that business.';
  end if;
  if exists (select 1 from zone_sponsorships where zone_id = p_zone and active and ended_at is null and ends_at > now()) then
    raise exception 'That zone already has a sponsor.';
  end if;
  insert into zone_sponsorships(advertiser_id, zone_id, scan_cap, ends_at)
  values (p_adv, p_zone, p_cap, now() + make_interval(days => least(greatest(coalesce(p_days, 90), 1), 365)))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_end_sponsorship(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update zone_sponsorships set ended_at = now(), active = false where id = p_id and ended_at is null;
end $$;

create or replace function public.admin_sponsorship_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'starts_at') desc) from (
    select jsonb_build_object(
      'id', sp.id, 'business', a.business_name, 'zone', z.name, 'scan_cap', sp.scan_cap,
      'used', u.n, 'left', greatest(sp.scan_cap - u.n, 0),
      'starts_at', sp.starts_at, 'ends_at', sp.ends_at,
      'running', (sp.active and sp.ended_at is null and sp.ends_at > now() and u.n < sp.scan_cap),
      'sponsor_balance_cents', a.balance_cents) x
    from zone_sponsorships sp
    join advertisers a on a.id = sp.advertiser_id
    join advertising_zones z on z.id = sp.zone_id
    cross join lateral (select count(*) n from scans ss
      where ss.zone_id = sp.zone_id and ss.paid_by = 'advertiser' and ss.created_at >= sp.starts_at
        and ss.content_id in (select id from ads where advertiser_id = sp.advertiser_id)) u
  ) t), '[]'::jsonb);
end $$;

revoke all on function public.admin_start_sponsorship(uuid, uuid, int, int) from public, anon;
revoke all on function public.admin_end_sponsorship(uuid) from public, anon;
revoke all on function public.admin_sponsorship_list() from public, anon;
grant execute on function public.admin_start_sponsorship(uuid, uuid, int, int) to authenticated;
grant execute on function public.admin_end_sponsorship(uuid) to authenticated;
grant execute on function public.admin_sponsorship_list() to authenticated;

-- Add one clause to the ad picker inside process_scan. Done as an exact text edit so nothing else changes.
do $do$
declare
  src text; pos int; anchor text := 'and extract(dow from v_local)::int = any(a.days)'; newsrc text;
  clause text := $c$
       and not exists (
         select 1 from public.zone_sponsorships sp
         join public.advertising_zones sz on sz.id = sp.zone_id
         where sp.active and sp.ended_at is null and sp.ends_at > now() and sp.advertiser_id <> a.advertiser_id
           and sz.active and not sz.admin_off
           and public.dist_m(sz.lat, sz.lng, p_lat, p_lng) <= sz.radius_m
           and (select count(*) from public.scans ss where ss.zone_id = sp.zone_id and ss.paid_by = 'advertiser' and ss.created_at >= sp.starts_at
                  and ss.content_id in (select id from public.ads where advertiser_id = sp.advertiser_id)) < sp.scan_cap
           and exists (select 1 from public.ads sa join public.advertisers sv on sv.id = sa.advertiser_id
                  where sa.advertiser_id = sp.advertiser_id and sa.status = 'active' and sa.approved and sv.status = 'approved' and sv.balance_cents >= v_price))$c$;
begin
  src := pg_get_functiondef('public.process_scan(text,double precision,double precision,text,text,double precision)'::regprocedure);
  if position('zone_sponsorships' in src) > 0 then raise exception 'already patched'; end if;
  pos := strpos(src, anchor);
  if pos = 0 or pos < strpos(src, 'into v_ad') then raise exception 'anchor not where expected'; end if;
  newsrc := substr(src, 1, pos + length(anchor) - 1) || clause || substr(src, pos + length(anchor));
  execute newsrc;
end $do$;
