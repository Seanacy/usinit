-- Member counts on the Community Fund page. Hidden until active holders (last 7 days) reach the threshold.
insert into public.settings(key, value) values ('member_counts_threshold', '45'::jsonb)
on conflict (key) do nothing;

create or replace function public.public_member_counts()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_threshold int := coalesce((select (value)::text::int from settings where key = 'member_counts_threshold'), 45);
  v_active int;
begin
  select count(distinct h) into v_active from (
    select holder_id h from scans where created_at > now() - interval '7 days'
    union select holder_id from give_views where last_at > now() - interval '7 days'
    union select holder_id from digital_scans where created_at > now() - interval '7 days'
  ) x where h is not null;
  if v_active < v_threshold then
    return json_build_object('show', false);
  end if;
  return json_build_object(
    'show', true,
    'active', v_active,
    'holders', (select count(*) from holders where status <> 'removed'),
    'supporters', (select count(*) from supporter_plans where status = 'active')
  );
end $$;
grant execute on function public.public_member_counts() to anon, authenticated;
