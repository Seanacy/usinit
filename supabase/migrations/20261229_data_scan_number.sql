-- Data scan thank-you screen: "You are scan number N". N counts only data only scans, oldest first.
-- Returns just a number, nothing about who scanned.

create or replace function public.data_scan_number(p_scan uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from public.scans where id = p_scan and status = 'DATA_ONLY')
    then (select count(*)::int from public.scans s
          where s.status = 'DATA_ONLY'
            and s.created_at <= (select created_at from public.scans where id = p_scan))
    else null
  end;
$$;

grant execute on function public.data_scan_number(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
