-- Nonprofit partners (Dec 8, 2026)
-- Partners sign up holders with their own starter codes and get half of Us In It's profit on each of their
-- holders' paid scans for 1 year per holder (admin can extend). Partners have their own admin space with
-- staff logins and per-staff permissions. They never see holder payment handles, locations, other partners,
-- or the Community Fund.

create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  ein text,
  contact_name text,
  email text,
  phone text,
  website text,
  status text not null default 'pending' check (status in ('pending','approved','paused','rejected')),
  agreement_accepted_at timestamptz,
  w9_on_file boolean not null default false,
  code_limit int not null default 30,
  term_days int not null default 365,
  share_pct int not null default 50,
  alerts_on boolean not null default true,
  admin_note text,
  created_at timestamptz not null default now()
);

create table if not exists public.partner_members (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  email text not null,
  name text,
  role text not null default 'staff' check (role in ('owner','staff')),
  perms jsonb not null default '{"holders":true,"codes":true,"money":false,"ad":false,"reports":true,"staff":false}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (partner_id, email)
);
create unique index if not exists partner_members_user_once on public.partner_members(user_id) where user_id is not null and active;

create table if not exists public.partner_holders (
  holder_id uuid primary key references public.holders(id) on delete cascade,
  partner_id uuid not null references public.partners(id) on delete cascade,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.starter_codes add column if not exists partner_id uuid references public.partners(id);
alter table public.starter_codes add column if not exists voided_at timestamptz;
-- allow 'void' status on starter codes
alter table public.starter_codes drop constraint if exists starter_codes_status_check;
alter table public.starter_codes add constraint starter_codes_status_check check (status in ('open','reserved','claimed','void'));
alter table public.house_messages drop constraint if exists house_messages_kind_check;
alter table public.house_messages add constraint house_messages_kind_check check (kind in ('project_promo','positive','partner'));

-- a shut-off (void) code reads as "not found" on the claim page
create or replace function public.get_starter(p_code text)
returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce((select jsonb_build_object('status', status, 'label', label,
     'email_hint', case when status = 'reserved' then regexp_replace(reserved_email, '^(.).*(@.*)$', '\1•••\2') end)
   from starter_codes where code = p_code and status <> 'void'), jsonb_build_object('status', 'none'))
$f$;

create table if not exists public.partner_ledger (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  holder_id uuid references public.holders(id) on delete set null,
  scan_id uuid unique,
  kind text not null default 'scan_share' check (kind in ('scan_share','payout','adjust')),
  amount_cents numeric(12,2) not null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.partner_messages (
  partner_id uuid primary key references public.partners(id) on delete cascade,
  headline text, body text, image_url text, button_text text, button_url text,
  status text not null default 'draft' check (status in ('draft','pending','live','rejected','off')),
  admin_note text,
  house_message_id uuid references public.house_messages(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.partner_alerts (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.partners enable row level security;
alter table public.partner_members enable row level security;
alter table public.partner_holders enable row level security;
alter table public.partner_ledger enable row level security;
alter table public.partner_messages enable row level security;
alter table public.partner_alerts enable row level security;
-- No direct table access; everything goes through the functions below.

-- ---------- helpers ----------
create or replace function public.partner_me()
returns public.partner_members language sql stable security definer set search_path = public as $$
  select m.* from public.partner_members m join public.partners p on p.id = m.partner_id
  where m.user_id = auth.uid() and m.active limit 1
$$;

create or replace function public.partner_can(p_perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select m.role = 'owner' or coalesce((m.perms->>p_perm)::boolean, false)
    from public.partner_members m join public.partners p on p.id = m.partner_id
    where m.user_id = auth.uid() and m.active and p.status = 'approved' limit 1), false)
$$;

-- Link the signed-in user to any staff invite sent to their email.
create or replace function public.partner_accept_invite()
returns void language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  select lower(email) into v_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if v_email is null then return; end if;
  if exists (select 1 from public.partner_members where user_id = auth.uid() and active) then return; end if;
  update public.partner_members set user_id = auth.uid()
   where id = (select id from public.partner_members where lower(email) = v_email and user_id is null and active order by created_at limit 1);
end $$;

-- ---------- signup ----------
create or replace function public.partner_apply(p_name text, p_ein text, p_contact text, p_phone text, p_website text, p_agree boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u auth.users; v_id uuid;
begin
  select * into u from auth.users where id = auth.uid();
  if u.id is null then raise exception 'Log in first.'; end if;
  if not coalesce(p_agree,false) then raise exception 'Please accept the partner agreement.'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'Add your organization name.'; end if;
  if exists (select 1 from public.partner_members where user_id = u.id and active) then raise exception 'You are already part of a partner.'; end if;
  insert into public.partners(name, ein, contact_name, email, phone, website, agreement_accepted_at)
  values (trim(p_name), nullif(trim(p_ein),''), nullif(trim(p_contact),''), lower(u.email), nullif(trim(p_phone),''), nullif(trim(p_website),''), now())
  returning id into v_id;
  insert into public.partner_members(partner_id, user_id, email, name, role, perms)
  values (v_id, u.id, lower(u.email), nullif(trim(p_contact),''), 'owner',
          '{"holders":true,"codes":true,"money":true,"ad":true,"reports":true,"staff":true}'::jsonb);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ---------- dashboard ----------
create or replace function public.partner_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.partner_members; p public.partners; v jsonb; is_owner boolean;
  can_h boolean; can_c boolean; can_m boolean; can_a boolean; can_r boolean; can_s boolean;
begin
  select * into m from public.partner_members where user_id = auth.uid() and active limit 1;
  if m.id is null then return jsonb_build_object('member', false); end if;
  select * into p from public.partners where id = m.partner_id;
  is_owner := m.role = 'owner';
  can_h := is_owner or coalesce((m.perms->>'holders')::boolean,false);
  can_c := is_owner or coalesce((m.perms->>'codes')::boolean,false);
  can_m := is_owner or coalesce((m.perms->>'money')::boolean,false);
  can_a := is_owner or coalesce((m.perms->>'ad')::boolean,false);
  can_r := is_owner or coalesce((m.perms->>'reports')::boolean,false);
  can_s := is_owner or coalesce((m.perms->>'staff')::boolean,false);
  v := jsonb_build_object('member', true,
    'me', jsonb_build_object('name', m.name, 'email', m.email, 'role', m.role,
      'perms', jsonb_build_object('holders',can_h,'codes',can_c,'money',can_m,'ad',can_a,'reports',can_r,'staff',can_s)),
    'partner', jsonb_build_object('id', p.id, 'name', p.name, 'status', p.status, 'w9', p.w9_on_file,
      'code_limit', p.code_limit, 'term_days', p.term_days, 'share_pct', p.share_pct, 'alerts_on', p.alerts_on));
  if p.status <> 'approved' then return v; end if;

  if can_h then
    v := v || jsonb_build_object('holders', coalesce((select jsonb_agg(x order by x->>'started_at' desc) from (
      select jsonb_build_object('id', h.id, 'name', coalesce(h.private_name, h.first_name), 'code', h.holder_code,
        'started_at', ph.started_at, 'ends_at', ph.ends_at, 'status', h.status,
        'scans_week', (select count(*) from public.scans s where s.holder_id = h.id and s.verified and s.created_at > now() - interval '7 days'),
        'scans_total', (select count(*) from public.scans s where s.holder_id = h.id and s.verified and s.created_at >= ph.started_at),
        'paid_scans', (select count(*) from public.scans s where s.holder_id = h.id and s.paid_by <> 'none' and s.created_at >= ph.started_at),
        'last_scan', (select max(s.created_at) from public.scans s where s.holder_id = h.id)) x
      from public.partner_holders ph join public.holders h on h.id = ph.holder_id where ph.partner_id = p.id) t), '[]'::jsonb));
  end if;
  if can_c then
    v := v || jsonb_build_object('codes', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'label', label, 'status', status,
        'created_at', created_at, 'claimed_at', claimed_at, 'voided_at', voided_at) order by created_at desc)
      from public.starter_codes where partner_id = p.id), '[]'::jsonb),
      'open_codes', (select count(*) from public.starter_codes where partner_id = p.id and status = 'open'));
  end if;
  if can_m then
    v := v || jsonb_build_object('money', jsonb_build_object(
      'earned', coalesce((select sum(amount_cents) from public.partner_ledger where partner_id = p.id and kind in ('scan_share','adjust')),0),
      'paid', coalesce((select -sum(amount_cents) from public.partner_ledger where partner_id = p.id and kind = 'payout'),0),
      'balance', coalesce((select sum(amount_cents) from public.partner_ledger where partner_id = p.id),0),
      'this_month', coalesce((select sum(amount_cents) from public.partner_ledger where partner_id = p.id and kind = 'scan_share'
          and created_at >= date_trunc('month', now() at time zone 'America/Chicago') at time zone 'America/Chicago'),0),
      'payouts', coalesce((select jsonb_agg(jsonb_build_object('at', created_at, 'cents', -amount_cents, 'note', note) order by created_at desc)
          from public.partner_ledger where partner_id = p.id and kind = 'payout'), '[]'::jsonb)));
  end if;
  if can_a then
    v := v || jsonb_build_object('ad', (select to_jsonb(pm) - 'partner_id' - 'house_message_id' from public.partner_messages pm where pm.partner_id = p.id));
  end if;
  if can_s then
    v := v || jsonb_build_object('staff', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'email', email, 'name', name, 'role', role,
        'perms', perms, 'joined', user_id is not null) order by role, created_at) from public.partner_members where partner_id = p.id and active), '[]'::jsonb));
  end if;
  return v;
end $$;

-- ---------- codes ----------
create or replace function public.partner_make_codes(p_n int)
returns int language plpgsql security definer set search_path = public as $$
declare m public.partner_members; p public.partners; v_open int; i int; v_code text; v_label int; tries int;
begin
  if not public.partner_can('codes') then raise exception 'You do not have permission to make codes.'; end if;
  select * into m from public.partner_members where user_id = auth.uid() and active limit 1;
  select * into p from public.partners where id = m.partner_id for update;
  select count(*) into v_open from public.starter_codes where partner_id = p.id and status = 'open';
  if p_n < 1 then raise exception 'Make at least 1.'; end if;
  if v_open + p_n > p.code_limit then
    raise exception 'You can have % open codes at a time. You have % open now, so you can make % more.', p.code_limit, v_open, greatest(p.code_limit - v_open, 0);
  end if;
  select coalesce(max(label),0) into v_label from public.starter_codes;
  for i in 1..p_n loop
    tries := 0;
    loop
      v_code := lpad((floor(random()*10000))::int::text, 4, '0');
      exit when not exists (select 1 from public.holders where holder_code = v_code) and not exists (select 1 from public.starter_codes where code = v_code);
      tries := tries + 1; if tries > 500 then raise exception 'No codes left. Contact Us In It.'; end if;
    end loop;
    v_label := v_label + 1;
    insert into public.starter_codes(code, label, partner_id) values (v_code, v_label, p.id);
  end loop;
  return p_n;
end $$;

create or replace function public.partner_void_code(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare m public.partner_members;
begin
  if not public.partner_can('codes') then raise exception 'You do not have permission to change codes.'; end if;
  select * into m from public.partner_members where user_id = auth.uid() and active limit 1;
  update public.starter_codes set status = 'void', voided_at = now()
   where code = p_code and partner_id = m.partner_id and status in ('open','reserved');
  if not found then raise exception 'Only open codes can be shut off. For a holder''s lost card, use Replace card.'; end if;
end $$;

-- Replace a lost card: the holder keeps their account, earnings and history; the old code stops working.
create or replace function public.partner_replace_card(p_holder uuid, p_new_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.partner_members; s public.starter_codes; h public.holders; old_code text;
begin
  if not public.partner_can('codes') then raise exception 'You do not have permission to replace cards.'; end if;
  select * into m from public.partner_members where user_id = auth.uid() and active limit 1;
  if not exists (select 1 from public.partner_holders where holder_id = p_holder and partner_id = m.partner_id) then
    raise exception 'That holder is not one of yours.'; end if;
  select * into s from public.starter_codes where code = trim(p_new_code) and partner_id = m.partner_id for update;
  if not found then raise exception 'Pick one of your open codes.'; end if;
  if s.status <> 'open' then raise exception 'That code is not open.'; end if;
  select * into h from public.holders where id = p_holder for update;
  old_code := h.holder_code;
  perform set_config('usinit.trusted', 'on', true);
  update public.holders set holder_code = s.code where id = h.id;
  update public.starter_codes set status = 'claimed', claimed_holder = h.id, claimed_at = now(),
    reserved_name = coalesce(h.private_name, h.first_name), reserved_at = now() where code = s.code;
  update public.starter_codes set status = 'void', voided_at = now() where code = old_code and status = 'claimed';
  insert into public.account_activity_log(actor, holder_id, action) values (auth.uid(), h.id, 'card_replaced_by_partner ' || coalesce(old_code,'-') || ' -> ' || s.code);
  return jsonb_build_object('ok', true, 'old_code', old_code, 'new_code', s.code);
end $$;

-- ---------- link holders to partners when one of their codes is claimed ----------
create or replace function public.partner_on_code_claimed()
returns trigger language plpgsql security definer set search_path = public as $$
declare p public.partners;
begin
  if new.partner_id is not null and new.status = 'claimed' and new.claimed_holder is not null
     and (old.status is distinct from 'claimed') then
    select * into p from public.partners where id = new.partner_id;
    if not exists (select 1 from public.partner_holders where holder_id = new.claimed_holder) then
      insert into public.partner_holders(holder_id, partner_id, started_at, ends_at)
      values (new.claimed_holder, new.partner_id, now(), now() + make_interval(days => coalesce(p.term_days, 365)));
      if p.alerts_on then
        insert into public.partner_alerts(partner_id, kind, payload)
        values (new.partner_id, 'claimed', jsonb_build_object('code', new.code, 'name', new.reserved_name));
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists partner_code_claimed on public.starter_codes;
create trigger partner_code_claimed after update on public.starter_codes
  for each row execute function public.partner_on_code_claimed();

-- ---------- profit share on every paid scan ----------
create or replace function public.partner_on_scan()
returns trigger language plpgsql security definer set search_path = public as $$
declare ph public.partner_holders; p public.partners;
begin
  if coalesce(new.platform_cents,0) <= 0 then return new; end if;
  select * into ph from public.partner_holders where holder_id = new.holder_id;
  if ph.holder_id is null or new.created_at > ph.ends_at then return new; end if;
  select * into p from public.partners where id = ph.partner_id;
  if p.status not in ('approved','paused') then return new; end if;
  insert into public.partner_ledger(partner_id, holder_id, scan_id, kind, amount_cents)
  values (p.id, new.holder_id, new.id, 'scan_share', round(new.platform_cents * p.share_pct / 100.0, 2))
  on conflict (scan_id) do nothing;
  return new;
end $$;
drop trigger if exists partner_scan_share on public.scans;
create trigger partner_scan_share after insert on public.scans
  for each row execute function public.partner_on_scan();

-- ---------- free public ad ----------
create or replace function public.partner_save_ad(p_headline text, p_body text, p_image text, p_button_text text, p_button_url text, p_submit boolean)
returns void language plpgsql security definer set search_path = public as $$
declare m public.partner_members;
begin
  if not public.partner_can('ad') then raise exception 'You do not have permission to edit the ad.'; end if;
  select * into m from public.partner_members where user_id = auth.uid() and active limit 1;
  if length(coalesce(p_headline,'')) > 70 then raise exception 'Keep the headline under 70 characters.'; end if;
  if length(coalesce(p_body,'')) > 240 then raise exception 'Keep the message under 240 characters.'; end if;
  if coalesce(p_button_url,'') <> '' and p_button_url !~* '^https?://' then raise exception 'The link must start with https://'; end if;
  insert into public.partner_messages(partner_id, headline, body, image_url, button_text, button_url, status, updated_at)
  values (m.partner_id, nullif(trim(p_headline),''), nullif(trim(p_body),''), nullif(trim(p_image),''), nullif(trim(p_button_text),''), nullif(trim(p_button_url),''),
          case when p_submit then 'pending' else 'draft' end, now())
  on conflict (partner_id) do update set headline = excluded.headline, body = excluded.body, image_url = excluded.image_url,
    button_text = excluded.button_text, button_url = excluded.button_url,
    status = case when p_submit then 'pending' else 'draft' end, updated_at = now();
  -- an edit takes the live version down until it's approved again
  update public.house_messages set active = false
   where id = (select house_message_id from public.partner_messages where partner_id = m.partner_id);
end $$;

-- ---------- grant report ----------
create or replace function public.partner_report(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.partner_members; p public.partners;
begin
  if not public.partner_can('reports') then raise exception 'You do not have permission to see reports.'; end if;
  select * into m from public.partner_members where user_id = auth.uid() and active limit 1;
  select * into p from public.partners where id = m.partner_id;
  return jsonb_build_object('partner', p.name, 'from', p_from, 'to', p_to,
    'months', coalesce((select jsonb_agg(x order by x->>'month') from (
      select jsonb_build_object('month', to_char(s.day, 'YYYY-MM'),
        'holders_active', count(distinct s.holder_id),
        'scans', count(*) filter (where s.verified),
        'paid_scans', count(*) filter (where s.paid_by <> 'none'),
        'paid_to_holders_cents', coalesce(sum(s.holder_cents) filter (where s.paid_by <> 'none'),0)) x
      from public.scans s join public.partner_holders ph on ph.holder_id = s.holder_id
      where ph.partner_id = p.id and s.day between p_from and p_to and s.created_at >= ph.started_at
      group by to_char(s.day, 'YYYY-MM')) t), '[]'::jsonb),
    'holders_signed_up', (select count(*) from public.partner_holders where partner_id = p.id and started_at::date <= p_to));
end $$;

-- ---------- staff ----------
create or replace function public.partner_invite_staff(p_email text, p_name text, p_perms jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare m public.partner_members; v_perms jsonb;
begin
  if not public.partner_can('staff') then raise exception 'You do not have permission to manage staff.'; end if;
  select * into m from public.partner_members where user_id = auth.uid() and active limit 1;
  if coalesce(p_email,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a real email.'; end if;
  v_perms := jsonb_build_object('holders', coalesce((p_perms->>'holders')::boolean,false), 'codes', coalesce((p_perms->>'codes')::boolean,false),
    'money', coalesce((p_perms->>'money')::boolean,false), 'ad', coalesce((p_perms->>'ad')::boolean,false),
    'reports', coalesce((p_perms->>'reports')::boolean,false), 'staff', coalesce((p_perms->>'staff')::boolean,false));
  if m.role <> 'owner' then v_perms := v_perms || jsonb_build_object('staff', false); end if;
  insert into public.partner_members(partner_id, email, name, role, perms)
  values (m.partner_id, lower(trim(p_email)), nullif(trim(p_name),''), 'staff', v_perms)
  on conflict (partner_id, email) do update set perms = excluded.perms, name = excluded.name, active = true;
  insert into public.partner_alerts(partner_id, kind, payload)
  values (m.partner_id, 'staff_invite', jsonb_build_object('email', lower(trim(p_email)), 'name', p_name));
end $$;

create or replace function public.partner_set_staff(p_id uuid, p_perms jsonb, p_remove boolean)
returns void language plpgsql security definer set search_path = public as $$
declare m public.partner_members; t public.partner_members;
begin
  if not public.partner_can('staff') then raise exception 'You do not have permission to manage staff.'; end if;
  select * into m from public.partner_members where user_id = auth.uid() and active limit 1;
  select * into t from public.partner_members where id = p_id and partner_id = m.partner_id;
  if t.id is null then raise exception 'Staff member not found.'; end if;
  if t.role = 'owner' then raise exception 'The owner can''t be changed here.'; end if;
  if p_remove then update public.partner_members set active = false, user_id = null where id = t.id; return; end if;
  update public.partner_members set perms = jsonb_build_object(
    'holders', coalesce((p_perms->>'holders')::boolean,false), 'codes', coalesce((p_perms->>'codes')::boolean,false),
    'money', coalesce((p_perms->>'money')::boolean,false), 'ad', coalesce((p_perms->>'ad')::boolean,false),
    'reports', coalesce((p_perms->>'reports')::boolean,false),
    'staff', case when m.role = 'owner' then coalesce((p_perms->>'staff')::boolean,false) else false end)
  where id = t.id;
end $$;

create or replace function public.partner_set_alerts(p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare m public.partner_members;
begin
  select * into m from public.partner_members where user_id = auth.uid() and active and role = 'owner' limit 1;
  if m.id is null then raise exception 'Only the owner can change alerts.'; end if;
  update public.partners set alerts_on = p_on where id = m.partner_id;
end $$;

-- ---------- admin ----------
create or replace function public.admin_partners()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'ein', p.ein, 'contact', p.contact_name, 'email', p.email,
      'phone', p.phone, 'website', p.website, 'status', p.status, 'w9', p.w9_on_file, 'code_limit', p.code_limit, 'term_days', p.term_days,
      'created_at', p.created_at,
      'holders', (select count(*) from public.partner_holders where partner_id = p.id),
      'open_codes', (select count(*) from public.starter_codes where partner_id = p.id and status = 'open'),
      'balance', coalesce((select sum(amount_cents) from public.partner_ledger where partner_id = p.id),0),
      'ad', (select to_jsonb(pm) - 'partner_id' from public.partner_messages pm where pm.partner_id = p.id)) order by p.created_at desc)
    from public.partners p), '[]'::jsonb);
end $$;

create or replace function public.admin_partner_set(p_id uuid, p_field text, p_value text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if p_field = 'status' then update public.partners set status = p_value where id = p_id;
  elsif p_field = 'w9' then update public.partners set w9_on_file = p_value::boolean where id = p_id;
  elsif p_field = 'code_limit' then update public.partners set code_limit = p_value::int where id = p_id;
  elsif p_field = 'term_days' then update public.partners set term_days = p_value::int where id = p_id;
  else raise exception 'unknown field'; end if;
end $$;

-- Extend one holder's partner clock by a year (holder stays active, partner keeps supporting them).
create or replace function public.admin_partner_extend(p_holder uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.partner_holders set ends_at = greatest(ends_at, now()) + interval '365 days' where holder_id = p_holder;
end $$;

create or replace function public.admin_partner_payout(p_id uuid, p_cents int, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if not (select w9_on_file from public.partners where id = p_id) then raise exception 'Get their W-9 before paying a share.'; end if;
  insert into public.partner_ledger(partner_id, kind, amount_cents, note) values (p_id, 'payout', -abs(p_cents), p_note);
end $$;

create or replace function public.admin_partner_ad(p_id uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare pm public.partner_messages; p public.partners; v_hm uuid;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into pm from public.partner_messages where partner_id = p_id;
  select * into p from public.partners where id = p_id;
  if not p_approve then
    update public.partner_messages set status = 'rejected', admin_note = p_note where partner_id = p_id;
    update public.house_messages set active = false where id = pm.house_message_id;
    return;
  end if;
  if pm.house_message_id is null then
    insert into public.house_messages(kind, headline, body, image_url, button_text, button_url, weight, active)
    values ('partner', pm.headline, coalesce(pm.body,'') || ' (' || p.name || ')', pm.image_url, pm.button_text, pm.button_url, 1, true)
    returning id into v_hm;
  else
    update public.house_messages set headline = pm.headline, body = coalesce(pm.body,'') || ' (' || p.name || ')', image_url = pm.image_url,
      button_text = pm.button_text, button_url = pm.button_url, active = true where id = pm.house_message_id;
    v_hm := pm.house_message_id;
  end if;
  update public.partner_messages set status = 'live', admin_note = p_note, house_message_id = v_hm where partner_id = p_id;
end $$;

-- ---------- mailer support (service role only) ----------
create or replace function public.partner_mail_queue()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'payload', a.payload, 'partner', p.name,
     'to', case when a.kind = 'staff_invite' then a.payload->>'email' else p.email end)), '[]'::jsonb)
  from public.partner_alerts a join public.partners p on p.id = a.partner_id
  where a.sent_at is null and a.created_at > now() - interval '3 days'
$$;
revoke execute on function public.partner_mail_queue() from public, anon, authenticated;

create or replace function public.partner_queue_weekly()
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.partner_alerts(partner_id, kind, payload)
  select p.id, 'weekly', jsonb_build_object(
    'holders', (select count(*) from public.partner_holders where partner_id = p.id),
    'new_holders', (select count(*) from public.partner_holders where partner_id = p.id and started_at > now() - interval '7 days'),
    'scans', (select count(*) from public.scans s join public.partner_holders ph on ph.holder_id = s.holder_id
               where ph.partner_id = p.id and s.verified and s.created_at > now() - interval '7 days'),
    'paid_to_holders_cents', (select coalesce(sum(s.holder_cents),0) from public.scans s join public.partner_holders ph on ph.holder_id = s.holder_id
               where ph.partner_id = p.id and s.paid_by <> 'none' and s.created_at > now() - interval '7 days'),
    'share_cents', (select coalesce(sum(amount_cents),0) from public.partner_ledger where partner_id = p.id and kind = 'scan_share' and created_at > now() - interval '7 days'))
  from public.partners p where p.status = 'approved' and p.alerts_on
    and exists (select 1 from public.partner_holders where partner_id = p.id);
end $$;
revoke execute on function public.partner_queue_weekly() from public, anon, authenticated;
revoke execute on function public.partner_on_scan() from public, anon, authenticated;
revoke execute on function public.partner_on_code_claimed() from public, anon, authenticated;
