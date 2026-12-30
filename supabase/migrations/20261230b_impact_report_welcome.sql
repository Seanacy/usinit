alter table public.update_subscribers add column if not exists welcome_sent_at timestamptz;
create or replace function public.report_mail_pending()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'welcome', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'email', email, 'kind', kind, 'token', token))
       from update_subscribers where report_opt_in and welcome_sent_at is null and unsubscribed_at is null), '[]'::jsonb),
    'readers', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'email', email, 'kind', kind, 'token', token))
       from update_subscribers where report_opt_in and unsubscribed_at is null and welcome_sent_at is not null), '[]'::jsonb));
$$;
revoke all on function public.report_mail_pending() from public, anon, authenticated;
