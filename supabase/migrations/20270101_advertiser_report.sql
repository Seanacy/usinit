-- Advertiser results report + email tracking. Additive only. Each advertiser sees only their own numbers.
-- Counts only real paid scans (paid_by = 'advertiser'); free trial scans shown separately.
create or replace function public.advertiser_report_for(p_adv uuid, p_days int default 30)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_adv advertisers;
  v_days int := greatest(1, least(coalesce(p_days, 30), 365));
  v_from timestamptz;
  v_price int;
  r jsonb;
begin
  select * into v_adv from advertisers where id = p_adv;
  if not found then return null; end if;
  v_from := now() - make_interval(days => v_days);
  select coalesce((value #>> '{}')::int, 50) into v_price from settings where key = 'price_per_scan_cents';
  v_price := coalesce(v_price, 50);

  with my_ads as (select id, headline from ads where advertiser_id = v_adv.id),
  s as (
    select sc.*, (sc.created_at at time zone 'America/Chicago') as local_ts
    from scans sc join my_ads a on a.id = sc.content_id
    where sc.content_type = 'ad' and sc.paid_by in ('advertiser','community_fund') and sc.created_at >= v_from
  ),
  paid as (select * from s where paid_by = 'advertiser')
  select jsonb_build_object(
    'advertiser', v_adv.business_name,
    'days', v_days,
    'balance_cents', v_adv.balance_cents,
    'price_cents', v_price,
    'scans_left', floor(v_adv.balance_cents::numeric / v_price),
    'paid_scans', (select count(*) from paid),
    'trial_scans', (select count(*) from s where paid_by = 'community_fund'),
    'people', (select count(distinct coalesce(device_id, id::text)) from paid),
    'holders', (select count(distinct holder_id) from paid),
    'spent_cents', (select coalesce(-sum(t.amount_cents),0) from advertiser_transactions t
                    where t.advertiser_id = v_adv.id and t.kind = 'scan_charge' and t.created_at >= v_from),
    'coupons_saved', (select count(*) from coupons c where c.advertiser_id = v_adv.id and c.created_at >= v_from),
    'walk_ins', (select count(*) from coupons c where c.advertiser_id = v_adv.id and c.created_at >= v_from and c.redeemed_at is not null),
    'taps_all_time', (select coalesce(sum(clicks),0) from ads where advertiser_id = v_adv.id),
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', d, 'n', n) order by d)
              from (select local_ts::date d, count(*) n from paid group by 1) x), '[]'::jsonb),
    'by_hour', coalesce((select jsonb_agg(jsonb_build_object('hour', h, 'n', n) order by h)
              from (select extract(hour from local_ts)::int h, count(*) n from paid group by 1) x), '[]'::jsonb),
    'by_weekday', coalesce((select jsonb_agg(jsonb_build_object('dow', w, 'n', n) order by w)
              from (select extract(dow from local_ts)::int w, count(*) n from paid group by 1) x), '[]'::jsonb),
    'by_zone', coalesce((select jsonb_agg(jsonb_build_object('zone', coalesce(z.name, 'Other'), 'n', n) order by n desc)
              from (select zone_id, count(*) n from paid group by 1) p left join advertising_zones z on z.id = p.zone_id), '[]'::jsonb),
    'by_ad', coalesce((select jsonb_agg(jsonb_build_object('headline', a.headline, 'n', n) order by n desc)
              from (select content_id, count(*) n from paid group by 1) p join my_ads a on a.id = p.content_id), '[]'::jsonb)
  ) into r;
  return r;
end $$;

create or replace function public.advertiser_report(p_days int default 30, p_adv uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_adv is not null and public.is_admin() then v_id := p_adv;
  else select id into v_id from advertisers where user_id = auth.uid();
  end if;
  if v_id is null then return null; end if;
  return public.advertiser_report_for(v_id, p_days);
end $$;

revoke all on function public.advertiser_report_for(uuid, int) from public, anon, authenticated;
grant execute on function public.advertiser_report_for(uuid, int) to service_role;
revoke all on function public.advertiser_report(int, uuid) from public, anon;
grant execute on function public.advertiser_report(int, uuid) to authenticated;

-- Emails to advertisers (monthly report, low balance). Tracks what was sent so nothing sends twice.
create table if not exists public.advertiser_emails_sent (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid not null references public.advertisers(id) on delete cascade,
  kind text not null,
  period text not null,
  sent_at timestamptz not null default now(),
  unique (advertiser_id, kind, period)
);
alter table public.advertiser_emails_sent enable row level security;
-- Switch for the emails. OFF until the owner says go.
insert into public.settings(key, value) values ('advertiser_mailer_on', 'false'::jsonb) on conflict (key) do nothing;
