-- Creator agrees once at sign-up (creator_set_card_disclosure). On approval, the card code turns on automatically.
-- Applied to the live database on 2027-01-02 as creator_card_code_auto_on.
create or replace function public.creator_set_card_disclosure(p_agree boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.creators set card_disclosure_ok = coalesce(p_agree, false) where user_id = auth.uid();
  if not found then raise exception 'Make your creator profile first.'; end if;
end $$;
revoke all on function public.creator_set_card_disclosure(boolean) from public, anon;
grant execute on function public.creator_set_card_disclosure(boolean) to authenticated;

create or replace function public.creator_auto_card_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v text;
begin
  if new.status = 'approved' and old.status is distinct from 'approved'
     and new.card_disclosure_ok and new.card_code is null then
    loop
      v := public.rand_code('C');
      exit when not exists (select 1 from public.creators where upper(card_code) = upper(v));
    end loop;
    new.card_code := v;
    new.card_on_at := now();
  end if;
  return new;
end $$;

drop trigger if exists creator_auto_card_code_trg on public.creators;
create trigger creator_auto_card_code_trg
  before update of status on public.creators
  for each row execute function public.creator_auto_card_code();
