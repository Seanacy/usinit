-- Association group signup (benchmark 15). Additive only. Tracking only: no discount, no revenue share.
create table if not exists public.associations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.associations enable row level security;
alter table public.advertisers add column if not exists assoc_code text;

create or replace function public.admin_add_association(p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Add a name.'; end if;
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from associations where code = v_code);
  end loop;
  insert into associations(name, code) values (trim(p_name), v_code);
  return v_code;
end $$;

create or replace function public.admin_association_summary()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'name', x.name, 'code', x.code, 'active', x.active,
      'signed_up', (select count(*) from advertisers a where a.assoc_code = x.code),
      'approved', (select count(*) from advertisers a where a.assoc_code = x.code and a.status = 'approved'),
      'funded', (select count(*) from advertisers a where a.assoc_code = x.code and a.balance_cents > 0),
      'with_paid_scans', (select count(distinct ad.advertiser_id) from advertisers a join ads ad on ad.advertiser_id = a.id
                          where a.assoc_code = x.code and ad.views > 0)
    ) order by x.created_at) from associations x), '[]'::jsonb);
end $$;

revoke all on function public.admin_add_association(text) from public, anon;
revoke all on function public.admin_association_summary() from public, anon;
grant execute on function public.admin_add_association(text) to authenticated;
grant execute on function public.admin_association_summary() to authenticated;

-- A signed in business attaches itself to an association once (only if it has none yet and the code is real).
create or replace function public.claim_association(p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_ok int;
begin
  update advertisers set assoc_code = upper(p_code)
   where user_id = auth.uid() and assoc_code is null
     and exists (select 1 from associations where code = upper(p_code) and active);
  get diagnostics v_ok = row_count;
  return v_ok > 0;
end $$;
revoke all on function public.claim_association(text) from public, anon;
grant execute on function public.claim_association(text) to authenticated;
