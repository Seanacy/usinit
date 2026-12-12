-- Data only kind lines: a display name under each line (shown like paid message names). Display only.
alter table public.data_scan_messages add column if not exists signed_by text;
update public.data_scan_messages set signed_by = v.n from (values
  ('Thanks for stopping. The world needs more people like you.', 'Maria'),
  ('You took a second to care today. That counts.', 'DeShawn'),
  ('Whatever you''re carrying today, you don''t have to carry it alone.', 'Kevin'),
  ('Kindness looks good on you.', 'Aisha'),
  ('Somebody out here is glad you scanned. Have a blessed day.', 'Tom'),
  ('You made today a little better just now.', 'Rosa')
) v(b, n) where body = v.b;

do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.process_scan(text,double precision,double precision,text,text,double precision)'::regprocedure);
  n := replace(d, $s$'kind','data_kind','id',v_dm.id,'body',v_dm.body)$s$, $s$'kind','data_kind','id',v_dm.id,'body',v_dm.body,'signed_by',v_dm.signed_by)$s$);
  if n = d then raise exception 'process_scan patch failed'; end if;
  execute n;
end $mig$;
