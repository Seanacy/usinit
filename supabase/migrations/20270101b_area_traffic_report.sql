-- Area foot traffic report (admin only). Additive: one new function, no tables changed.
-- Privacy: only verified scans by holders who are in the location pool. No coordinates, IDs or names.
-- Any group smaller than the minimum (setting crowd_min_scans, default 3) is hidden and counted as "hidden".
create or replace function public.admin_area_traffic_report(p_from date default null, p_to date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_min int; r jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select coalesce((value #>> '{}')::int, 3) into v_min from settings where key = 'crowd_min_scans';
  v_min := greatest(coalesce(v_min, 3), 3);
  with b as (
    select coalesce(nullif(trim(h.general_area), ''), 'Area not labeled') area,
           extract(hour from s.created_at at time zone 'America/Chicago')::int hr,
           extract(dow from s.created_at at time zone 'America/Chicago')::int dow,
           s.device_id
    from scans s join holders h on h.id = s.holder_id
    where s.verified and h.in_location_pool
      and (p_from is null or s.day >= p_from) and (p_to is null or s.day <= p_to)
  ),
  a as (select area, count(*) n, count(distinct device_id) people from b group by 1),
  ah as (select area, hr, count(*) n from b group by 1,2),
  ad as (select area, dow, count(*) n from b group by 1,2)
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'min_group', v_min,
    'total_scans', (select count(*) from b),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('area', area, 'scans', n, 'people', people) order by n desc) from a where n >= v_min), '[]'::jsonb),
    'by_area_hour', coalesce((select jsonb_agg(jsonb_build_object('area', area, 'hour', hr, 'scans', n) order by area, hr) from ah where n >= v_min), '[]'::jsonb),
    'by_area_weekday', coalesce((select jsonb_agg(jsonb_build_object('area', area, 'dow', dow, 'scans', n) order by area, dow) from ad where n >= v_min), '[]'::jsonb),
    'hidden_scans', (select coalesce(sum(n),0) from a where n < v_min)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_area_traffic_report(date, date) from public, anon;
grant execute on function public.admin_area_traffic_report(date, date) to authenticated;
