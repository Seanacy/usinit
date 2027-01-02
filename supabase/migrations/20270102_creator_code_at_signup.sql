-- Creator code is issued at sign-up (no approval wait).
-- A creator's code works while status is 'pending' or 'approved'.
-- Admin pulls a code by suspending or rejecting the creator (any status other than pending or approved).

-- 1) Agreeing to the FTC disclosure at sign-up gives the creator a code right away.
create or replace function public.creator_set_card_disclosure(p_agree boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v text; me public.creators;
begin
  select * into me from public.creators where user_id = auth.uid();
  if me.id is null then raise exception 'Make your creator profile first.'; end if;
  if not coalesce(p_agree, false) then
    update public.creators set card_disclosure_ok = false where id = me.id;
    return;
  end if;
  if me.card_code is null then
    loop
      v := public.rand_code('C');
      exit when not exists (select 1 from public.creators where upper(card_code) = upper(v));
    end loop;
    update public.creators set card_disclosure_ok = true, card_code = v, card_on_at = now() where id = me.id;
  else
    update public.creators set card_disclosure_ok = true where id = me.id;
  end if;
end $$;

-- 2) Code check: pending or approved creators only.
create or replace function public.card_quote(p_code text, p_scans int)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_list int; v_c public.creators; v_disc int := 0; v_pct numeric := public.setting_int('card_code_discount_pct');
begin
  v_list := case p_scans when 10 then public.setting_int('card_price_10_cents') when 20 then public.setting_int('card_price_20_cents') end;
  if v_list is null then raise exception 'Pick 10 or 20 scans.'; end if;
  if coalesce(trim(p_code), '') <> '' then
    select * into v_c from public.creators where upper(card_code) = upper(trim(p_code)) and status in ('pending', 'approved') and card_on_at is not null;
    if v_c.id is not null then v_disc := round(v_list * v_pct / 100.0); end if;
  end if;
  return jsonb_build_object('shop_on', coalesce((select (value #>> '{}')::boolean from public.settings where key = 'card_shop_on'), false),
    'scans', p_scans, 'list_cents', v_list, 'valid', v_c.id is not null, 'creator_name', v_c.name,
    'discount_cents', v_disc, 'price_cents', v_list - v_disc);
end $$;
grant execute on function public.card_quote(text, int) to anon, authenticated;
