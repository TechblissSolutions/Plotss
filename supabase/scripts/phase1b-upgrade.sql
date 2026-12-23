\if :before_upgrade
insert into public.properties(id,title,slug,category_id,listing_type,area_unit,area_value,status,owner_id,price,billing_period,asking_basis,chargeable_area_sqft,details)
select '00000000-0000-4000-8000-000000000251','Existing structured warehouse','phase1b-upgrade-warehouse',id,'rent','sqft',20000,'live',
  '00000000-0000-4000-8000-000000000202',25,'month','per_sqft',19000.125,
  '{"warehouse_spec":{"usable":{"value":"17500","unit":"sqft"},"docks":0,"maintenance":{"status":"included"}}}'
  from public.categories where slug='warehousing';
insert into public.properties(id,title,slug,category_id,listing_type,area_unit,area_value,status,owner_id,price,asking_basis)
select '00000000-0000-4000-8000-000000000252','Existing industrial asset','phase1b-legacy-industrial',id,'sale','acre',1,'live',
  '00000000-0000-4000-8000-000000000202',15000000,'total' from public.categories where slug='industrial';
\else
do $$
begin
  if not exists (select 1 from public.marketplace_warehouse_specs(array['00000000-0000-4000-8000-000000000251'::uuid])
       where facts#>>'{usable,value}'='17500' and facts->>'docks'='0' and facts#>>'{maintenance,status}'='included'
       and (asking_terms->>'chargeable_sqft')::numeric=19000.125)
     or not exists (select 1 from public.marketplace_listings() where id='00000000-0000-4000-8000-000000000252'
       and area_unit='acre' and area_value=1 and price=15000000 and not coalesce(details ? 'industrialPlot',false))
     or exists (select 1 from public.marketplace_industrial_land_specs(array['00000000-0000-4000-8000-000000000252'::uuid]))
  then raise exception 'The populated Phase 1A warehouse or legacy industrial asset changed'; end if;
end $$;
select 'Phase 1B preserved structured warehouse facts, precise billed area, included charges and the unclassified legacy asset.';
\endif
