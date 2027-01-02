-- Creator is paid when a card order is paid (digital cards never ship).
-- Applied to the live database on 2027-01-02 as card_creator_paid_at_purchase.
create or replace function public.card_order_pay_creator()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.creator_id is not null and new.creator_cents > 0 and not new.creator_credited then
    insert into public.creator_ledger(creator_id, amount_cents, kind, ref_id)
      values (new.creator_id, new.creator_cents, 'card', new.id);
    new.creator_credited := true;
  end if;
  return new;
end $$;

drop trigger if exists card_order_pay_creator_trg on public.card_orders;
create trigger card_order_pay_creator_trg
  before insert on public.card_orders
  for each row execute function public.card_order_pay_creator();
