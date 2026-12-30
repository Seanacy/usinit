-- Local Impact Report: free biweekly email. Opt in with a tap (resident / business / nonprofit),
-- one click unsubscribe, a draft every two weeks that the owner approves in Admin before anything is sent.

alter table public.update_subscribers
  add column if not exists kind text check (kind in ('resident','business','nonprofit')),
  add column if not exists token uuid not null default gen_random_uuid(),
  add column if not exists report_opt_in boolean not null default false,
  add column if not exists unsubscribed_at timestamptz;
create unique index if not exists update_subscribers_token_key on public.update_subscribers (token);

create table if not exists public.report_issues (
  id uuid primary key default gen_random_uuid(),
  period_start date not null,
  period_end date not null,
  stats jsonb not null,
  subject text not null,
  html text not null,
  status text not null default 'draft' check (status in ('draft','approved','sending','sent','skipped')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  sent_at timestamptz,
  sent_count integer not null default 0);
create unique index if not exists report_issues_period_key on public.report_issues (period_start, period_end);
alter table public.report_issues enable row level security;

-- Sign up (anyone). Only people who tap this get the report.
create or replace function public.subscribe_report(p_email text, p_kind text default null, p_source text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare e text := lower(trim(coalesce(p_email,''))); k text := nullif(lower(trim(coalesce(p_kind,''))), '');
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 254 then
    return jsonb_build_object('ok', false, 'error', 'Please check your email.');
  end if;
  if k is not null and k not in ('resident','business','nonprofit') then k := null; end if;
  insert into public.update_subscribers(email, source, kind, report_opt_in)
  values (e, left(coalesce(p_source,'report'), 30), k, true)
  on conflict (lower(email)) do update
    set report_opt_in = true, unsubscribed_at = null, kind = coalesce(excluded.kind, public.update_subscribers.kind);
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.subscribe_report(text, text, text) to anon, authenticated;

-- One click unsubscribe from the link in every report.
create or replace function public.report_unsubscribe(p_token uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  update public.update_subscribers set report_opt_in = false, unsubscribed_at = now() where token = p_token;
  return found;
end $$;
grant execute on function public.report_unsubscribe(uuid) to anon, authenticated;

-- Real numbers for one period. Server only (the mailer function). Paid and practice scans are kept apart.
create or replace function public.report_stats(p_from date, p_to date)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'period_start', p_from, 'period_end', p_to,
    'paid_period',  (select count(*) from scans where status <> 'DATA_ONLY' and paid_by <> 'none' and day between p_from and p_to),
    'paid_total',   (select count(*) from scans where status <> 'DATA_ONLY' and paid_by <> 'none'),
    'fund_paid_period', (select count(*) from scans where status <> 'DATA_ONLY' and paid_by = 'community_fund' and day between p_from and p_to),
    'advertiser_paid_period', (select count(*) from scans where status <> 'DATA_ONLY' and paid_by not in ('none','community_fund') and day between p_from and p_to),
    'practice_period', (select count(*) from scans where status = 'DATA_ONLY' and day between p_from and p_to),
    'practice_total',  (select count(*) from scans where status = 'DATA_ONLY'),
    'scanners_period', (select count(distinct device_id) from scans where status <> 'DATA_ONLY' and paid_by <> 'none' and day between p_from and p_to),
    'scanners_total',  (select count(distinct device_id) from scans where status <> 'DATA_ONLY' and paid_by <> 'none'),
    'holders', (select count(*) from holders where status = 'active' and not coalesce(data_only,false)),
    'areas', (select count(distinct lower(general_area)) from holders where status = 'active' and not coalesce(data_only,false) and nullif(trim(general_area),'') is not null),
    'zones', (select count(*) from advertising_zones where active and not coalesce(admin_off,false)),
    'footer_address', (select value #>> '{}' from settings where key = 'amb_email_footer_address'));
$$;
revoke all on function public.report_stats(date, date) from public, anon, authenticated;

-- Admin: list issues + subscriber counts, approve a draft.
create or replace function public.admin_report_overview()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'subscribers', (select count(*) from update_subscribers where report_opt_in),
    'by_kind', coalesce((select jsonb_object_agg(coalesce(kind,'not_said'), n) from (select kind, count(*) n from update_subscribers where report_opt_in group by kind) t), '{}'::jsonb),
    'issues', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'period_start', period_start, 'period_end', period_end, 'status', status,
        'subject', subject, 'html', html, 'stats', stats, 'created_at', created_at, 'sent_at', sent_at, 'sent_count', sent_count) order by created_at desc)
      from (select * from report_issues order by created_at desc limit 6) i), '[]'::jsonb));
end $$;
grant execute on function public.admin_report_overview() to authenticated;

create or replace function public.admin_report_approve(p_id uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update report_issues set status = 'approved', approved_at = now() where id = p_id and status = 'draft';
  return found;
end $$;
grant execute on function public.admin_report_approve(uuid) to authenticated;

create or replace function public.admin_report_skip(p_id uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update report_issues set status = 'skipped' where id = p_id and status in ('draft','approved');
  return found;
end $$;
grant execute on function public.admin_report_skip(uuid) to authenticated;
