-- Sponsor messages (Dec 12 2026): an ad that is a kind message, signed by any name,
-- with an optional link on a few words or on the whole message.
-- The message text lives in ads.headline, the link in ads.button_url (so approval and tap counts work as before).
alter table public.ads add column if not exists signed_by text;
alter table public.ads add column if not exists link_text text;
alter table public.ads add column if not exists link_mode text not null default 'none';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ads_link_mode_check') then
    alter table public.ads add constraint ads_link_mode_check check (link_mode in ('none','words','sentence'));
  end if;
end $$;

-- Changing the name or the link words also goes back for approval.
create or replace function public.guard_ad()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare content_changed boolean;
begin
 if public.is_trusted() then
   if new.status = 'active' then new.approved := true; end if;
   return new;
 end if;
 if tg_op = 'INSERT' then new.status := 'pending'; new.approved := false; new.views := 0; new.clicks := 0; return new; end if;
 new.views := old.views; new.clicks := old.clicks; new.advertiser_id := old.advertiser_id;
 new.trial_started_at := old.trial_started_at; new.trial_until := old.trial_until; new.trial_last_shown := old.trial_last_shown; new.trial_views := old.trial_views;
 -- Any change to what people see (including the coupon and a sponsor message's name or link words) goes back to Us In It for approval.
 content_changed := new.headline is distinct from old.headline or new.body is distinct from old.body
   or new.image_url is distinct from old.image_url or new.button_url is distinct from old.button_url
   or new.button_text is distinct from old.button_text or new.ad_type is distinct from old.ad_type
   or new.political_committee is distinct from old.political_committee
   or new.coupon_text is distinct from old.coupon_text or new.coupon_terms is distinct from old.coupon_terms
   or new.signed_by is distinct from old.signed_by or new.link_text is distinct from old.link_text or new.link_mode is distinct from old.link_mode;
 if content_changed then new.status := 'pending'; new.approved := false;
 elsif old.status = 'active' and new.status = 'paused' then null;
 elsif old.status = 'paused' and new.status = 'active' and old.approved then null;
 else new.status := old.status; new.approved := old.approved; end if;
 return new;
end $function$;

-- Scan content carries the sponsor name and link settings.
do $$
declare r record; d text; d2 text;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('process_scan','process_digital_scan') loop
    d := pg_get_functiondef(r.oid);
    if position('''signed_by''' in d) > 0 then continue; end if;
    d2 := regexp_replace(d, '''political_address'',\s*(\w+)\.political_address',
      '''political_address'',\1.political_address,''signed_by'',\1.signed_by,''link_text'',\1.link_text,''link_mode'',\1.link_mode', 'g');
    if d2 = d then raise exception 'pattern not found'; end if;
    execute d2;
  end loop;
end $$;

-- Allow the new ad type, and longer text (150) for messages.
alter table public.ads drop constraint ads_ad_type_check;
alter table public.ads add constraint ads_ad_type_check check (ad_type = any (array['standard','event','political','outreach','message']));
alter table public.ads drop constraint ads_headline_check;
alter table public.ads add constraint ads_headline_check check (char_length(headline) <= case when ad_type = 'message' then 150 else 60 end);
alter table public.ads add constraint ads_signed_by_check check (signed_by is null or char_length(signed_by) <= 60);
alter table public.ads add constraint ads_link_text_check check (link_text is null or char_length(link_text) <= 80);
