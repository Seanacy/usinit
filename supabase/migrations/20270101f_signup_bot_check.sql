-- Bot check for every public sign-up (holders, Hosts, advertisers, Ambassadors, creators, partners, starter claims).
-- The website sends { bc: { ms, hp, v } } in the new user's metadata:
--   ms = how long the form was open, hp = hidden "honeypot" box (only bots fill it).
-- Public sign-ups without it, with the hidden box filled, or sent too fast are turned away.
-- Accounts made by Us In It's own server code are not public sign-ups and pass:
--   already confirmed (phone starter claims, data accounts), or the paid ad flow (signup = starter_ad).
create or replace function public.signup_bot_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  bc jsonb := new.raw_user_meta_data -> 'bc';
  ms numeric;
begin
  if new.email is null
     or new.email_confirmed_at is not null
     or new.phone_confirmed_at is not null
     or coalesce(new.raw_user_meta_data ->> 'signup', '') = 'starter_ad' then
    return new;
  end if;
  if bc is null or jsonb_typeof(bc) <> 'object' then
    raise exception 'bot check missing';
  end if;
  if coalesce(bc ->> 'hp', '') <> '' then
    raise exception 'bot check failed';
  end if;
  begin
    ms := (bc ->> 'ms')::numeric;
  exception when others then
    ms := null;
  end;
  if ms is null or ms < 1500 then
    raise exception 'bot check failed';
  end if;
  -- Keep a small note instead of the raw check.
  new.raw_user_meta_data := (new.raw_user_meta_data - 'bc') || jsonb_build_object('bot_check', 'passed');
  return new;
end;
$$;

revoke all on function public.signup_bot_check() from public, anon, authenticated;
grant execute on function public.signup_bot_check() to supabase_auth_admin;

drop trigger if exists signup_bot_check on auth.users;
create trigger signup_bot_check
  before insert on auth.users
  for each row execute function public.signup_bot_check();
