-- Card shop: sell "In honor of" tribute cards on the website. Additive only.
-- Two sizes (10 or 20 funded scans). A code from an approved creator takes 15% off and pays the creator 20% of the price paid,
-- credited when the order ships. The scan money goes into the Community Fund; the fund's real paid scans are credited to cards
-- oldest first, so the count on each card's page is the real count.

insert into public.settings(key, value) values
  ('card_shop_on', 'false'::jsonb),
  ('card_price_10_cents', '2500'::jsonb),
  ('card_price_20_cents', '2900'::jsonb),
  ('card_code_discount_pct', '15'::jsonb),
  ('card_code_creator_pct', '20'::jsonb)
on conflict (key) do nothing;

alter table public.community_fund_transactions drop constraint if exists community_fund_transactions_source_check;
alter table public.community_fund_transactions add constraint community_fund_transactions_source_check
  check (source = any (array['admin_deposit','public_gift','supporter_plan','platform_cut','scan_payout','adjustment','host_gift','love_note','tribute_card']));

alter table public.creator_ledger drop constraint if exists creator_ledger_kind_check;
alter table public.creator_ledger add constraint creator_ledger_kind_check
  check (kind = any (array['scan','cashout','adjustment','gift','card']));

alter table public.creators add column if not exists card_code text unique;
alter table public.creators add column if not exists card_on_at timestamptz;
alter table public.creators add column if not exists card_disclosure_ok boolean not null default false;

alter table public.tribute_cards add column if not exists order_id uuid;
alter table public.tribute_cards add column if not exists fund_paid boolean not null default false;

create table if not exists public.card_orders (
  id uuid primary key default gen_random_uuid(),
  stripe_session_id text not null unique,
  status text not null default 'paid' check (status in ('paid', 'printed', 'shipped', 'refunded')),
  scans int not null check (scans in (10, 20)),
  occasion text not null,
  wording text not null,
  honoree text not null,
  from_name text not null default '',
  buyer_email text,
  buyer_name text,
  ship jsonb,
  card_code text not null,
  creator_id uuid references public.creators(id),
  gross_cents int not null,
  creator_cents int not null default 0,
  fund_cents int not null default 0,
  creator_credited boolean not null default false,
  tracking text,
  shipped_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.card_orders enable row level security;

create table if not exists public.tribute_scan_credits (
  scan_id uuid primary key references public.scans(id) on delete cascade,
  card_id uuid not null references public.tribute_cards(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists tribute_scan_credits_card on public.tribute_scan_credits(card_id);
alter table public.tribute_scan_credits enable row level security;

-- The words printed on a card and shown on its page (same wording as the print files).
create or replace function public.tribute_message(p_occasion text, p_wording text, p_honoree text)
returns text language sql immutable set search_path = public as $$
  select rtrim(replace(case p_occasion
    when 'birthday' then 'Happy birthday, {n}. Love was sent into the world in your name today.'
    when 'mothers_day' then 'Happy Mother''s Day, {n}. Love was sent into the world in your name.'
    when 'christmas' then 'This year, our gift is love sent into the world in your name.'
    when 'wedding' then 'Love was sent into the world in your names today.'
    when 'baby' then 'Welcome, {n}. Love was sent into the world in your name.'
    when 'anniversary' then 'Another year of love, and more sent into the world in your names.'
    when 'fathers_day' then '{n}, you gave so much. We sent love into the world in your name.'
    when 'graduation' then 'Love was sent into the world in your name.'
    when 'thank_you' then '{n}, thank you. We sent love into the world in your name.'
    else 'Love was sent into the world in your name.' end, '{n}', p_honoree), '.')
  || ', so ' || case when p_wording = 'good energy' then 'good energy will find its way back to ' else 'blessings will find their way back to ' end
  || case when p_occasion = 'funeral' then 'everyone who loved you.' else 'you all year.' end
$$;

-- Price check for the order page and the checkout. A code only counts when the creator is approved and has turned it on.
create or replace function public.card_quote(p_code text, p_scans int)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_list int; v_c public.creators; v_disc int := 0; v_pct numeric := public.setting_int('card_code_discount_pct');
begin
  v_list := case p_scans when 10 then public.setting_int('card_price_10_cents') when 20 then public.setting_int('card_price_20_cents') end;
  if v_list is null then raise exception 'Pick 10 or 20 scans.'; end if;
  if coalesce(trim(p_code), '') <> '' then
    select * into v_c from public.creators where upper(card_code) = upper(trim(p_code)) and status = 'approved' and card_on_at is not null;
    if v_c.id is not null then v_disc := round(v_list * v_pct / 100.0); end if;
  end if;
  return jsonb_build_object('shop_on', coalesce((select (value #>> '{}')::boolean from public.settings where key = 'card_shop_on'), false),
    'scans', p_scans, 'list_cents', v_list, 'valid', v_c.id is not null, 'creator_name', v_c.name,
    'discount_cents', v_disc, 'price_cents', v_list - v_disc);
end $$;
grant execute on function public.card_quote(text, int) to anon, authenticated;

-- Called only by the payment webhook (service role). Idempotent: the same Stripe session never makes two cards.
create or replace function public.stripe_card_paid(p_session text, p_meta jsonb, p_gross int, p_email text, p_name text, p_ship jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare v_exist public.card_orders; v_scans int := (p_meta->>'scans')::int; v_occ text; v_word text; v_hon text; v_from text;
  v_code text; v_alpha text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int; v_creator uuid; v_cc int := 0; v_fund int; v_order uuid := gen_random_uuid();
begin
  select * into v_exist from public.card_orders where stripe_session_id = p_session;
  if found then return v_exist.card_code; end if;
  if v_scans not in (10, 20) then raise exception 'bad scans'; end if;
  v_occ := case when (p_meta->>'occasion') in ('birthday','mothers_day','christmas','wedding','baby','anniversary','fathers_day','graduation','thank_you','funeral','get_well') then p_meta->>'occasion' else 'other' end;
  v_word := case when p_meta->>'wording' = 'good energy' then 'good energy' else 'blessings' end;
  v_hon := left(trim(coalesce(p_meta->>'honoree', '')), 40);
  v_from := left(trim(coalesce(p_meta->>'from_name', '')), 40);
  if v_hon = '' then raise exception 'missing name'; end if;
  if coalesce(p_meta->>'creator_id', '') <> '' then
    select id into v_creator from public.creators where id = (p_meta->>'creator_id')::uuid;
    if v_creator is not null then v_cc := round(p_gross * public.setting_int('card_code_creator_pct') / 100.0); end if;
  end if;
  v_fund := v_scans * public.setting_int('price_per_scan_cents');
  loop
    v_code := '';
    for i in 1..8 loop v_code := v_code || substr(v_alpha, 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from public.tribute_cards where code = v_code);
  end loop;
  insert into public.tribute_cards(code, occasion, wording, honoree, message, from_name, scans_funded, is_test, fund_paid, order_id)
  values (v_code, v_occ, v_word, v_hon, public.tribute_message(v_occ, v_word, v_hon), v_from, v_scans, false, true, v_order);
  insert into public.card_orders(id, stripe_session_id, scans, occasion, wording, honoree, from_name, buyer_email, buyer_name, ship, card_code, creator_id, gross_cents, creator_cents, fund_cents)
  values (v_order, p_session, v_scans, v_occ, v_word, v_hon, v_from, p_email, p_name, p_ship, v_code, v_creator, p_gross, v_cc, v_fund);
  insert into public.community_fund_transactions(amount_cents, source, gross_cents, fee_cents, platform_cents, stripe_ref, note)
  values (v_fund, 'tribute_card', v_fund, 0, 0, p_session, 'Tribute card: ' || v_scans || ' scans');
  return v_code;
end $$;
revoke all on function public.stripe_card_paid(text, jsonb, int, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.stripe_card_paid(text, jsonb, int, text, text, jsonb) to service_role;

-- Real paid scans from the Community Fund are credited to cards that have paid scans waiting, oldest card first.
-- Never blocks a scan: any problem here is swallowed.
create or replace function public.tribute_credit_scan()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_card uuid;
begin
  begin
    select t.id into v_card from public.tribute_cards t
     where t.active and t.fund_paid and t.scans_funded > (select count(*) from public.tribute_scan_credits x where x.card_id = t.id)
     order by t.created_at, t.id limit 1 for update skip locked;
    if v_card is not null then
      insert into public.tribute_scan_credits(scan_id, card_id) values (new.id, v_card) on conflict do nothing;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists tribute_credit_scan_trg on public.scans;
create trigger tribute_credit_scan_trg after insert on public.scans
  for each row when (new.paid_by = 'community_fund' and new.verified) execute function public.tribute_credit_scan();

-- The card page and the admin list now count the credited scans.
create or replace function public.tribute_page(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t tribute_cards%rowtype;
begin
  select * into t from tribute_cards where code = upper(trim(p_code)) and active;
  if not found then return jsonb_build_object('status', 'none'); end if;
  return jsonb_build_object(
    'status', 'ok', 'honoree', t.honoree, 'occasion', t.occasion, 'wording', t.wording, 'message', t.message, 'from_name', t.from_name,
    'scans_funded', t.scans_funded,
    'scans_delivered', (select count(*) from tribute_scan_credits c where c.card_id = t.id),
    'is_test', t.is_test);
end $$;

create or replace function public.admin_tribute_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', t.id, 'code', t.code, 'occasion', t.occasion, 'wording', t.wording, 'honoree', t.honoree,
      'from_name', t.from_name, 'scans_funded', t.scans_funded, 'active', t.active, 'is_test', t.is_test, 'fund_paid', t.fund_paid,
      'scans_delivered', (select count(*) from tribute_scan_credits c where c.card_id = t.id)
    ) order by t.created_at desc) from tribute_cards t), '[]'::jsonb);
end $$;

-- Admin: orders to print and mail
create or replace function public.admin_card_orders()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', o.id, 'status', o.status, 'scans', o.scans, 'occasion', o.occasion, 'wording', o.wording, 'honoree', o.honoree, 'from_name', o.from_name,
      'buyer_email', o.buyer_email, 'buyer_name', o.buyer_name, 'ship', o.ship, 'card_code', o.card_code, 'gross_cents', o.gross_cents,
      'creator_name', (select c.name from creators c where c.id = o.creator_id), 'creator_cents', o.creator_cents, 'fund_cents', o.fund_cents,
      'tracking', o.tracking, 'created_at', o.created_at) order by o.created_at desc) from card_orders o), '[]'::jsonb);
end $$;

create or replace function public.admin_set_card_order(p_id uuid, p_status text, p_tracking text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o public.card_orders;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if p_status not in ('paid', 'printed', 'shipped', 'refunded') then raise exception 'bad status'; end if;
  select * into o from public.card_orders where id = p_id for update;
  if not found then raise exception 'order not found'; end if;
  update public.card_orders set status = p_status, tracking = coalesce(nullif(trim(p_tracking), ''), tracking),
    shipped_at = case when p_status = 'shipped' then coalesce(shipped_at, now()) else shipped_at end where id = p_id;
  -- The creator is paid when the card ships, so a refunded order never pays out.
  if p_status = 'shipped' and o.creator_id is not null and o.creator_cents > 0 and not o.creator_credited then
    insert into public.creator_ledger(creator_id, amount_cents, kind, ref_id) values (o.creator_id, o.creator_cents, 'card', o.id);
    update public.card_orders set creator_credited = true where id = p_id;
  end if;
  if p_status = 'refunded' then update public.tribute_cards set active = false where code = o.card_code; end if;
end $$;

-- Creator: turn on the card code (must agree to tell followers: FTC) and see sales
create or replace function public.creator_turn_on_card_code(p_agree boolean)
returns text language plpgsql security definer set search_path = public as $$
declare me public.creators; v text;
begin
  select * into me from public.creators where user_id = auth.uid();
  if me.id is null then raise exception 'Make your creator profile first.'; end if;
  if me.status <> 'approved' then raise exception 'Your creator profile has to be approved first.'; end if;
  if not coalesce(p_agree, false) then raise exception 'Check the box first: you must tell followers you get paid when they use your code.'; end if;
  if me.card_code is not null then return me.card_code; end if;
  loop v := public.rand_code('C'); exit when not exists (select 1 from public.creators where upper(card_code) = upper(v)); end loop;
  update public.creators set card_code = v, card_on_at = now(), card_disclosure_ok = true where id = me.id;
  return v;
end $$;
grant execute on function public.creator_turn_on_card_code(boolean) to authenticated;

create or replace function public.creator_card_stats()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when me.id is null then null else jsonb_build_object(
    'status', me.status, 'code', me.card_code,
    'discount_pct', public.setting_int('card_code_discount_pct'), 'creator_pct', public.setting_int('card_code_creator_pct'),
    'sales', (select count(*) from public.card_orders o where o.creator_id = me.id and o.status <> 'refunded'),
    'earned_cents', (select coalesce(sum(o.creator_cents), 0) from public.card_orders o where o.creator_id = me.id and o.creator_credited),
    'pending_cents', (select coalesce(sum(o.creator_cents), 0) from public.card_orders o where o.creator_id = me.id and not o.creator_credited and o.status in ('paid', 'printed'))) end
  from (select 1) x left join public.creators me on me.user_id = auth.uid()
$$;
grant execute on function public.creator_card_stats() to authenticated;

revoke all on function public.admin_card_orders() from public, anon;
revoke all on function public.admin_set_card_order(uuid, text, text) from public, anon;
grant execute on function public.admin_card_orders() to authenticated;
grant execute on function public.admin_set_card_order(uuid, text, text) to authenticated;
