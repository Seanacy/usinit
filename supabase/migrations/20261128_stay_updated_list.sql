-- Stay updated list: email only, no account. Applied via MCP as stay_updated_list.
create table if not exists public.update_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null, source text, holder_code text,
  created_at timestamptz not null default now());
create unique index if not exists update_subscribers_email_key on public.update_subscribers (lower(email));
alter table public.update_subscribers enable row level security;
-- subscribe_updates(p_email, p_source, p_holder) for anon; admin_update_subscribers() for admins (see MCP migration for bodies)
