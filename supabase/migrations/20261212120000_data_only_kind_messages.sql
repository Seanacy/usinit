-- Data only scans: show one of 6 kind house lines, never pay, keep them apart from every other count.

create table if not exists public.data_scan_messages (
  id uuid primary key default gen_random_uuid(),
  body text not null,
  active boolean not null default true,
  weight int not null default 1,
  views int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.data_scan_messages enable row level security;

insert into public.data_scan_messages (body)
select b from unnest(array[
  'Thanks for stopping. The world needs more people like you.',
  'You took a second to care today. That counts.',
  'Whatever you''re carrying today, you don''t have to carry it alone.',
  'Kindness looks good on you.',
  'Somebody out here is glad you scanned. Have a blessed day.',
  'You made today a little better just now.'
]) b
where not exists (select 1 from public.data_scan_messages);

do $mig$
declare d text; n text;
begin
  -- process_scan: data only scans always save as DATA_ONLY and show a kind line
  d := pg_get_functiondef('public.process_scan(text,double precision,double precision,text,text,double precision)'::regprocedure);
  n := replace(d, 'v_ad record; v_tr record;', 'v_ad record; v_dm record; v_tr record;');
  n := replace(n, $s$ -- Free trial: a business on a trial$s$,
$s$ -- Data only account: never paid, always DATA_ONLY, shows one of the kind house lines and nothing else
 if h.data_only then
   v_status := 'DATA_ONLY';
   select * into v_dm from public.data_scan_messages m where m.active order by random() * m.weight desc limit 1;
   if found then
     update public.data_scan_messages set views = views + 1 where id = v_dm.id;
     v_content := jsonb_build_object('type','house','kind','data_kind','id',v_dm.id,'body',v_dm.body);
   end if;
 end if;

 -- Free trial: a business on a trial$s$);
  n := replace(n, $s$'champion', v_is_champ);$s$, $s$'champion', v_is_champ, 'data_only', h.data_only);$s$);
  if n = d or n !~ 'v_dm record' or n !~ 'data_scan_messages' or n !~ '''data_only'', h.data_only' then raise exception 'process_scan patch failed'; end if;
  execute n;

  -- process_any_scan: data only codes never go to the online (digital) path
  d := pg_get_functiondef('public.process_any_scan(text,double precision,double precision,text,text,double precision,text)'::regprocedure);
  n := replace(d, 'if v_street or p_champ is not null or h.digital_code is null then', 'if h.data_only or v_street or p_champ is not null or h.digital_code is null then');
  if n = d then raise exception 'process_any_scan patch failed'; end if;
  execute n;

  -- get_public_holder: tell the scan page it is a data only code; never Give $3 only
  d := pg_get_functiondef('public.get_public_holder(text)'::regprocedure);
  n := replace(d, $s$'give_only', public.holder_give_only(h),$s$, $s$'give_only', public.holder_give_only(h) and not h.data_only, 'data_only', h.data_only,$s$);
  if n = d then raise exception 'get_public_holder patch failed'; end if;
  execute n;

  -- milestone posts: none for data only accounts
  d := pg_get_functiondef('public.milestone_on_scan()'::regprocedure);
  n := replace(d, 'if not h.share_milestones then return new; end if;', 'if not h.share_milestones or h.data_only then return new; end if;');
  if n = d then raise exception 'milestone_on_scan patch failed'; end if;
  execute n;

  -- I'm In neighborhood points: data only scans do not count
  d := pg_get_functiondef('public.im_in_leaderboard()'::regprocedure);
  n := replace(d, 's.verified and s.created_at >= v_start', $s$s.verified and s.status <> 'DATA_ONLY' and s.created_at >= v_start$s$);
  if n = d then raise exception 'im_in_leaderboard patch failed'; end if;
  execute n;

  -- Admin overview: scan counts leave out data only scans, which get their own number
  d := pg_get_functiondef('public.admin_overview()'::regprocedure);
  n := replace(d, $s$'scans_today', (select count(*) from public.scans where day = public.central_today()),$s$,
    $s$'scans_today', (select count(*) from public.scans where day = public.central_today() and status <> 'DATA_ONLY'),
  'data_only_today', (select count(*) from public.scans where day = public.central_today() and status = 'DATA_ONLY'),$s$);
  n := replace(n, $s$'verified_today', (select count(*) from public.scans where day = public.central_today() and verified),$s$,
    $s$'verified_today', (select count(*) from public.scans where day = public.central_today() and verified and status <> 'DATA_ONLY'),$s$);
  if n = d or n !~ 'data_only_today' or n !~ 'verified and status <>' then raise exception 'admin_overview patch failed'; end if;
  execute n;
end $mig$;
