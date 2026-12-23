\if :before_upgrade
with original(property_id,at) as (values
  ('00000000-0000-4000-8000-000000000251'::uuid,'2026-12-12 10:30:00+05:30'::timestamptz),
  ('00000000-0000-4000-8000-000000000253'::uuid,'2026-12-13 10:30:00+05:30'::timestamptz)
), stamped as (
  update plotss_journey.availability_events e set source='historical',reason='historical',revision=null,terms_version=null
  from original o where e.property_id=o.property_id and e.reported_at=o.at returning e.property_id
)
insert into plotss_journey.availability_events(property_id,actor_id,reported_at,source,reason)
select o.property_id,'00000000-0000-4000-8000-000000000202',o.at,'historical','historical'
from original o where not exists (select 1 from stamped s where s.property_id=o.property_id);
insert into public.buyer_requirements(id,user_id,city,category,min_area_sqft,max_area_sqft,max_budget_cr,transaction_type,budget_period,notes)
values ('00000000-0000-4000-8000-000000000254','00000000-0000-4000-8000-000000000203','Ghaziabad','Warehousing',20000,35000,
  0.055,'lease','month','Synthetic original legacy requirement');
\else
do $$
begin
  if not exists (select 1 from public.buyer_requirements where id='00000000-0000-4000-8000-000000000254'
    and user_id='00000000-0000-4000-8000-000000000203' and city='Ghaziabad' and category='Warehousing'
    and min_area_sqft=20000 and max_area_sqft=35000 and max_budget_cr=0.055 and transaction_type='lease' and budget_period='month'
    and notes='Synthetic original legacy requirement') or exists (select 1 from public.buyer_match_requirements) then
    raise exception 'The legacy advertised-area or base-price requirement changed during the Phase 2 upgrade.';
  end if;
end $$;
select 'Phase 2 preserved the legacy requirement UUID, owner, advertised-area range and base-price cadence.';
\endif
