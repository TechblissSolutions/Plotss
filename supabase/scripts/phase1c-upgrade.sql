\if :before_upgrade
insert into plotss_journey.warehouse_availability(property_id,reported_by,reported_at)
values ('00000000-0000-4000-8000-000000000251','00000000-0000-4000-8000-000000000202','2026-12-12 10:30:00+05:30');
insert into public.properties(id,title,slug,category_id,listing_type,area_unit,area_value,status,owner_id,price,asking_basis,details)
select '00000000-0000-4000-8000-000000000253','Existing opted-in industrial plot','phase1c-upgrade-industrial',id,'sale','sqm',2400,'live',
  '00000000-0000-4000-8000-000000000202',48000000,'total',
  '{"land_spec":{"offered":{"unit":"sqm","value":"2400"},"price":{"basis":"per_unit","unit":"sqm","amount":"20000"}}}'
  from public.categories where slug='industrial';
insert into plotss_journey.land_availability(property_id,reported_by,reported_at)
values ('00000000-0000-4000-8000-000000000253','00000000-0000-4000-8000-000000000202','2026-12-13 10:30:00+05:30');
\else
do $$
begin
  if not exists (select 1 from plotss_journey.availability_events where property_id='00000000-0000-4000-8000-000000000251'
      and actor_id='00000000-0000-4000-8000-000000000202' and source='historical' and revision is null and not price_confirmed
      and reported_at='2026-12-12 10:30:00+05:30')
    or not exists (select 1 from public.marketplace_verification_summaries(array['00000000-0000-4000-8000-000000000253'::uuid])
      where availability->>'source'='historical' and availability->>'state'='due' and availability->>'priceConfirmed'='false'
        and (availability->>'reportedAt')::timestamptz='2026-12-13 10:30:00+05:30')
    or exists (select 1 from plotss_journey.availability_events where property_id='00000000-0000-4000-8000-000000000252')
    or not exists (select 1 from public.properties where id='00000000-0000-4000-8000-000000000253'
      and area_value=2400 and price=48000000 and details#>>'{land_spec,price,amount}'='20000') then
    raise exception 'The Phase 1B historical statements, unknown availability or plot asking terms changed.';
  end if;
end
$$;
select 'Phase 1C preserved exact lister statement times, unknown legacy availability and original plot pricing.';
\endif
