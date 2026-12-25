-- A few positive messages for the public Daily Dose sign up page, so a new Host can see what they are joining.
create or replace function public.dose_preview()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('message', m.message, 'said_by', m.said_by)), '[]'::jsonb)
  from (select message, said_by from public.kindness_house_messages where active order by random() limit 6) m;
$$;
grant execute on function public.dose_preview() to anon, authenticated;
