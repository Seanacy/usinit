-- All active positive messages, shuffled, for the public swipe page at /dose-host.
create or replace function public.dose_preview_all()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('message', m.message, 'said_by', m.said_by)), '[]'::jsonb)
  from (select message, said_by from public.kindness_house_messages where active order by random()) m;
$$;
grant execute on function public.dose_preview_all() to anon, authenticated;
