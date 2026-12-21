begin;
insert into auth.users(id,email,email_confirmed_at,aud,role)
values ('00000000-0000-4000-8000-000000000601','phase0e-buyer@example.invalid',now(),'authenticated','authenticated');
select public.open_complaint_submission('00000000-0000-4000-8000-000000000611',
 '00000000-0000-4000-8000-000000000601',null,null,'00000000-0000-4000-8000-000000000601','other',
 'Synthetic local report evidence fixture','medium','{"name":"evidence.png","type":"image/png","size":12,"digest":"synthetic"}') as first \gset
select public.open_complaint_submission('00000000-0000-4000-8000-000000000611',
 '00000000-0000-4000-8000-000000000601',null,null,'00000000-0000-4000-8000-000000000601','other',
 'Synthetic local report evidence fixture','medium','{"name":"evidence.png","type":"image/png","size":12,"digest":"synthetic"}') as second \gset
select set_config('plotss.test.complaint_attempts', jsonb_build_array(:'first'::jsonb,:'second'::jsonb)::text,true) \gset
do $$
declare response jsonb := current_setting('plotss.test.complaint_attempts')::jsonb;
begin
  if not ((response->0) @> '{"code":"ok","ready":false}'::jsonb)
    or (response->0) is distinct from (response->1)
    or (select count(*) from public.report_evidence where report_id='00000000-0000-4000-8000-000000000611') <> 1
    or public.finish_complaint_attachment('00000000-0000-4000-8000-000000000611','00000000-0000-4000-8000-000000000601')
    or has_table_privilege('anon','public.reports','INSERT')
    or has_table_privilege('authenticated','public.report_evidence','INSERT') then
    raise exception 'Complaint idempotency, staging or grants regression';
  end if;
end $$;
rollback;
select 'Phase 0E complaint staging, duplicate and direct-write boundaries passed.';
