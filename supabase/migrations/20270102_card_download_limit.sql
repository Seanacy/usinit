alter table public.card_orders add column if not exists downloads_used int not null default 0;

create or replace function public.card_download_info(p_session text, p_count boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.card_orders;
begin
  select * into o from public.card_orders where stripe_session_id = p_session;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if p_count then
    update public.card_orders set downloads_used = downloads_used + 1
      where id = o.id and downloads_used < 3
      returning * into o;
    if not found then
      return jsonb_build_object('error', 'limit_reached', 'downloads_left', 0);
    end if;
  end if;
  return jsonb_build_object(
    'honoree', o.honoree,
    'from_name', o.from_name,
    'occasion', o.occasion,
    'wording', o.wording,
    'scans', o.scans,
    'card_code', o.card_code,
    'downloads_left', greatest(0, 3 - o.downloads_used)
  );
end $$;

revoke all on function public.card_download_info(text, boolean) from public;
grant execute on function public.card_download_info(text, boolean) to anon, authenticated;
