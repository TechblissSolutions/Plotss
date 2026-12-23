\if :before_upgrade
update public.properties set category_id=(select id from public.categories where slug='warehousing'),area_value=20000
  where id='00000000-0000-4000-8000-000000000221';
select public.open_complaint_submission('00000000-0000-4000-8000-000000000241',
  '00000000-0000-4000-8000-000000000203',null,null,'00000000-0000-4000-8000-000000000203',
  'other','Synthetic existing evidence','medium','{"name":"evidence.png","type":"image/png","size":12,"digest":"synthetic"}') as complaint \gset
\else
do $$
begin
  if not exists (select 1 from public.marketplace_warehouse_specs(array['00000000-0000-4000-8000-000000000221'::uuid])
    where facts='{}'::jsonb and reported_at is null and available_until is null)
    or not exists (select 1 from public.properties where id='00000000-0000-4000-8000-000000000221'
      and warehouse_usable_sqft is null and area_value=20000 and price=390000 and billing_period='month')
    or exists (select 1 from public.enquiries where id='00000000-0000-4000-8000-000000000231' and original_terms ? 'warehouse')
    or (select count(*) from public.report_evidence where report_id='00000000-0000-4000-8000-000000000241') <> 1 then
    raise exception 'Phase 1A populated warehouse or private evidence was not preserved';
  end if;
end $$;
select 'Phase 1A preserved an existing warehouse, enquiry snapshot and complaint evidence row.';
\endif
