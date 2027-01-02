-- Pending creators can cash out through Stripe (same as approved creators).
-- The hand-pay request (creator_request_cashout) still needs approval.
create or replace function public.payout_owner(p_kind text)
returns uuid
language sql
stable
security definer
set search_path = public
as $function$
  select case p_kind
    when 'holder' then (select id from holders where user_id = auth.uid() and status = 'active')
    when 'creator' then (select id from creators where user_id = auth.uid() and status in ('pending', 'approved'))
    when 'business' then (select id from advertisers where user_id = auth.uid() and status = 'approved') end
$function$;
