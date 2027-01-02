-- Adds scans used and scans left to the buyer's download info.
-- Applied to the live database on 2027-01-02 as card_download_scans_left.
create or replace function public.card_download_info(p_session text, p_count boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.card_orders;
  v_funded int;
  v_delivered int;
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
  select t.scans_funded, (select count(*) from public.tribute_scan_credits c where c.card_id = t.id)
    into v_funded, v_delivered
    from public.tribute_cards t where t.code = o.card_code;
  v_funded := coalesce(v_funded, o.scans);
  v_delivered := coalesce(v_delivered, 0);
  return jsonb_build_object(
    'honoree', o.honoree,
    'from_name', o.from_name,
    'occasion', o.occasion,
    'wording', o.wording,
    'scans', o.scans,
    'card_code', o.card_code,
    'scans_funded', v_funded,
    'scans_delivered', v_delivered,
    'scans_left', greatest(0, v_funded - v_delivered),
    'downloads_left', greatest(0, 3 - o.downloads_used)
  );
end $$;
