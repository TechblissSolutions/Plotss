begin;
create function pg_temp.assert(test boolean, message text) returns void language plpgsql as $$
begin if test is distinct from true then raise exception '%',message; end if; end $$;
create function pg_temp.actor(id uuid) returns text language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',$1,'role','authenticated','iss','http://127.0.0.1:55431/auth/v1')::text,true)
$$;

\set buyer '00000000-0000-4000-8000-000000002001'
\set other '00000000-0000-4000-8000-000000002002'
\set owner '00000000-0000-4000-8000-000000002003'
\set warehouse '{"kind":"warehouse","deal":"rent","cities":["ghaziabad"],"localities":["Phase 2 test area"],"criteria":{"usable":{"value":"18000","unit":"sqft","priority":"required"},"costBudget":{"value":"550000","unit":"month","priority":"required"},"approach":{"value":"9","unit":"m","priority":"required"},"docks":{"value":"2","unit":"count","priority":"preferred"}}}'
\set land '{"kind":"land","deal":"sale","cities":["ghaziabad"],"localities":["Phase 2 test area"],"criteria":{"contiguous":{"value":"2000","unit":"sqm","priority":"required"},"frontage":{"value":"40","unit":"m","priority":"required"},"approach":{"value":"9","unit":"m","priority":"required"},"power":{"value":"250","unit":"kVA","priority":"required"},"costBudget":{"value":"48500000","unit":"once","priority":"required"}}}'

insert into auth.users(id,email,email_confirmed_at) values
 (:'buyer','phase2-buyer@example.invalid',now()),(:'other','phase2-other@example.invalid',now()),(:'owner','phase2-owner@example.invalid',now());
update public.account_capabilities set can_buy=true where user_id in (:'buyer',:'other');
update public.account_capabilities set can_sell=true,can_buy=false where user_id=:'owner';

with ids as (select (select id from public.cities where slug='ghaziabad') city,
 (select id from public.cities where slug='noida') other_city,(select id from public.categories where slug='warehousing') category)
insert into public.properties(id,owner_id,slug,title,city_id,category_id,micro_market,listing_type,status,price,area_unit,area_value,chargeable_area_sqft,asking_basis,billing_period,lat,lng,details)
select ('00000000-0000-4000-8000-0000000021'||lpad(i::text,2,'0'))::uuid,:'owner','phase2-w'||i,'W'||i,
 case when i=9 then other_city else city end, category,'Phase 2 test area','rent',case when i=10 then 'sold' else 'live' end,
 case when i=4 then 520000 when i=5 then 560000 else 25 end,'sqft',20000,20000,
 case when i in (4,5) then 'total' else 'per_sqft' end,'month',28.641234,77.451234,
 jsonb_build_object('warehouse_spec',
   jsonb_build_object('approach',jsonb_build_object('value',case when i=6 then '7.5' else '9' end,'unit','m'),
     'docks',case when i=7 then 0 else 2 end)
   || case when i=3 then '{}'::jsonb else jsonb_build_object('usable',jsonb_build_object('value',case when i=2 then '17500' when i=4 then '19000' else '18000' end,'unit','sqft')) end
   || case when i=4 then '{"other":{"status":"none"}}'::jsonb when i=5 then '{"maintenance":{"status":"included"}}'::jsonb
        else '{"maintenance":{"status":"stated","amount":"2","basis":"per_sqft","period":"month"},"other":{"status":"none"}}'::jsonb end)
from ids cross join generate_series(1,10) i;

insert into plotss_journey.availability_events(property_id,source,reason,reported_at,revision,terms_version)
select id,'seller','confirmed',statement_timestamp()-(case when title='W8' then interval '8 days' else interval '1 day' end),
 availability_revision,terms_version from public.properties where slug like 'phase2-w%';

insert into public.properties(id,owner_id,slug,title,city_id,category_id,micro_market,listing_type,status,price,area_unit,area_value,asking_basis,billing_period,lat,lng,details)
select ('00000000-0000-4000-8000-0000000022'||lpad(i::text,2,'0'))::uuid,:'owner','phase2-l'||i,'L'||i,c.id,t.id,
 'Phase 2 test area',case when i=4 then 'lease' else 'sale' end,'live',case when i=4 then 1200000 else 48000000 end,
 case when i=5 then 'local' else 'sqm' end,case when i=5 then 2 else 2400 end,'total',case when i=4 then 'year' end,28.642,77.452,
 jsonb_build_object('land_spec',case when i=4 then '{"offered":{"value":"2400","unit":"sqm"},"price":{"basis":"total","amount":"1200000","period":"year"},
  "recurring":{"status":"stated","amount":"10000","payer":"buyer","period":"month"},"deposit":{"status":"stated","amount":"300000","payer":"buyer"}}'::jsonb
  else '{"price":{"basis":"total","amount":"48000000"},"frontage":{"value":"36","unit":"m"},"approach":{"value":"7.5","unit":"m"},
  "power":{"value":"200","unit":"kW"},"activity":"Fabrication","upfront":{"status":"stated","amount":"600000","payer":"buyer"},
  "brokerage":{"status":"none"}}'::jsonb || jsonb_build_object(
    'offered',case when i=5 then '{"value":"2","unit":"local","localLabel":"bigha"}'::jsonb else '{"value":"2400","unit":"sqm"}'::jsonb end,
    'layout',case when i in (2,3) then 'Separate parcels' else 'Single contiguous parcel' end)
  || case when i=2 then '{"largest":{"value":"1200","unit":"sqm"}}'::jsonb else '{}'::jsonb end end)
from public.cities c cross join public.categories t cross join generate_series(1,5) i where c.slug='ghaziabad' and t.slug='industrial';

set local role authenticated;
select pg_temp.actor(:'buyer') \gset
select public.marketplace_change_match_requirement(null,null,'save','Warehouse West',:'warehouse') as requirement \gset
select public.marketplace_change_match_requirement(null,null,'save','Industrial project',:'land') as land_requirement \gset
select pg_temp.assert((select count(*)=2 from public.buyer_match_requirements),'multiple separate owner requirements');
select public.marketplace_property_matches(requirement=>:'requirement') as matches \gset
select pg_temp.assert((:'matches'::jsonb #>> '{counts,meets}')='3' and (:'matches'::jsonb #>> '{counts,confirm}')='2' and
  (:'matches'::jsonb #>> '{counts,outside}')='3','warehouse counts exclude W9/W10 and distinguish uncertainty');
select pg_temp.assert((:'matches'::jsonb #>> '{listings,0,title}')='W1','stable preferences and availability place W1 first');
select pg_temp.assert(exists(select 1 from jsonb_array_elements(:'matches'::jsonb->'listings'->0->'reasons') r
  where r->>'key'='costBudget' and r->>'observed'='540000' and r->>'difference'='10000'),'W1 monthly amount exact');
select public.marketplace_property_matches(requirement=>:'requirement',bucket=>'outside') as outside \gset
select pg_temp.assert(exists(select 1 from jsonb_array_elements(:'outside'::jsonb->'listings') l cross join lateral jsonb_array_elements(l->'reasons') r
  where l->>'title'='W2' and r->>'key'='usable' and r->>'difference'='-500'),'W2 500 square feet short');
select pg_temp.assert(exists(select 1 from jsonb_array_elements(:'outside'::jsonb->'listings') l cross join lateral jsonb_array_elements(l->'reasons') r
  where l->>'title'='W5' and r->>'key'='costBudget' and r->>'difference'='-10000' and r->>'code'='incomplete_cost'),'W5 incomplete nevertheless outside');
select pg_temp.assert(exists(select 1 from jsonb_array_elements(:'outside'::jsonb->'listings') l cross join lateral jsonb_array_elements(l->'reasons') r
  where l->>'title'='W6' and r->>'key'='approach' and r->>'difference'='-1.5'),'W6 narrowest approach');
select public.marketplace_property_matches(requirement=>:'requirement',bucket=>'confirm') as unsure \gset
select pg_temp.assert(exists(select 1 from jsonb_array_elements(:'unsure'::jsonb->'listings') l cross join lateral jsonb_array_elements(l->'reasons') r
  where l->>'title'='W3' and r->>'key'='usable' and r->>'status'='unknown'),'W3 billed area never stands in for usable');
select pg_temp.assert(exists(select 1 from jsonb_array_elements(:'unsure'::jsonb->'listings') l cross join lateral jsonb_array_elements(l->'reasons') r
  where l->>'title'='W4' and r->>'key'='costBudget' and r->>'status'='unknown'),'W4 incomplete total');
select pg_temp.assert(public.marketplace_property_matches(draft=>jsonb_set(:'warehouse'::jsonb #- '{criteria,costBudget}',
 '{criteria,baseBudget}','{"priority":"required","value":"550000","unit":"month"}'))#>>'{counts,meets}'='4','W4 meets explicitly chosen base-only budget');
select pg_temp.assert((public.marketplace_property_matches(requirement=>:'requirement',
 viewport=>'{"south":28,"north":29,"west":77,"east":78}')#>>'{viewportTotal}')='3','consistent map eligibility and group');
select pg_temp.assert(public.marketplace_property_matches(draft=>jsonb_set(:'warehouse'::jsonb,'{cities}','["ghaziabad","noida"]'))
  #>>'{counts,meets}'='4','W9 is eligible only after the buyer explicitly selects its city');
select pg_temp.assert(public.marketplace_property_matches(draft=>jsonb_set(:'warehouse'::jsonb,'{criteria,usable,value}','"21000"'))
  ->'suggestion' @> '{"criterion":"usable","threshold":18000,"added":3}'::jsonb,'one comparable relaxation counts all added options');
select pg_temp.assert(public.marketplace_property_matches(draft=>jsonb_set(:'warehouse'::jsonb,'{criteria,approach}',
  '{"value":"29.527559","unit":"ft","priority":"required"}'),selected=>array['00000000-0000-4000-8000-000000002101'::uuid])
  #>>'{listings,0,group}'='meets','equivalent approach units meet just below the precise threshold');
select pg_temp.assert(public.marketplace_property_matches(draft=>jsonb_set(:'warehouse'::jsonb,'{criteria,approach}',
  '{"value":"29.527560","unit":"ft","priority":"required"}'),selected=>array['00000000-0000-4000-8000-000000002101'::uuid])
  #>>'{listings,0,group}'='outside','a comparable amount fails just above the threshold before display rounding');
select pg_temp.assert((public.marketplace_property_matches(draft=>jsonb_set(:'warehouse'::jsonb,
 '{criteria,recent}','{"priority":"required","value":"yes","unit":"yes"}'))#>>'{counts,meets}')='2','W8 recent requirement changes group');

select set_config('plotss.phase2_test_spec',:'warehouse',true) \gset
reset role;
savepoint exact_freshness;
do $$
declare t timestamptz:=statement_timestamp(); fixture uuid:='00000000-0000-4000-8000-000000002108'; result jsonb;
  spec jsonb:=jsonb_set(current_setting('plotss.phase2_test_spec')::jsonb,'{criteria,recent}','{"priority":"required","value":"yes","unit":"yes"}');
begin
  update plotss_journey.availability_events set reported_at=t-interval '7 days' where property_id=fixture;
  result:=public.marketplace_property_matches(draft=>spec,selected=>array[fixture]);
  perform pg_temp.assert(result#>>'{listings,0,group}'='confirm','W8 exact 7-day boundary needs confirmation');
  update plotss_journey.availability_events set reported_at=t-interval '7 days'+interval '1 microsecond' where property_id=fixture;
  perform pg_temp.assert(public.marketplace_property_matches(draft=>spec,selected=>array[fixture])#>>'{listings,0,group}'='meets',
    'W8 immediately before the freshness boundary meets');
  update plotss_journey.availability_policy set recent_days=6 where singleton;
  perform pg_temp.assert(public.marketplace_property_matches(draft=>spec,selected=>array[fixture])#>>'{listings,0,group}'='confirm',
    'W8 rereads the admin freshness policy');
  update plotss_journey.availability_policy set recent_days=8 where singleton;
  perform pg_temp.assert(public.marketplace_property_matches(draft=>spec,selected=>array[fixture])#>>'{listings,0,group}'='meets',
    'W8 longer configured window preserves a current dated report');
end $$;
rollback to savepoint exact_freshness;
savepoint billed_review;
do $$
declare fixture uuid:='00000000-0000-4000-8000-000000002102'; attached uuid; version jsonb; result jsonb;
  spec jsonb:=jsonb_set(jsonb_set(current_setting('plotss.phase2_test_spec')::jsonb,'{criteria,areaEvidence}',
    '{"priority":"required","value":"yes","unit":"yes"}'),'{criteria,usableEvidence}', '{"priority":"preferred","value":"yes","unit":"yes"}');
begin
  insert into storage.objects(bucket_id,name,version) values ('listing-docs','synthetic/phase2-floor-plan.pdf','fixture-v1');
  insert into public.verification_documents(property_id,doc_type,file_url) values (fixture,'Warehouse floor plan','synthetic/phase2-floor-plan.pdf') returning id into attached;
  select plotss_journey.evidence_version(o) into version from storage.objects o where o.name='synthetic/phase2-floor-plan.pdf';
  insert into plotss_journey.fact_reviews(property_id,fact,fact_revision,document_id,document_kind,evidence_version,decision)
  select p.id,plotss_journey.reviewable_fact(p),p.review_fact_revision,attached,'Warehouse floor plan',version,'matched'
  from public.properties p where p.id=fixture;
  result:=public.marketplace_property_matches(draft=>spec,selected=>array[fixture]);
  perform pg_temp.assert(result#>>'{listings,0,group}'='outside' and result#>'{listings,0,reasons}' @>
    '[{"key":"areaEvidence","status":"met"},{"key":"usableEvidence","status":"unknown"},{"key":"usable","difference":-500}]',
    'W2 a reviewed billed-area measurement cannot validate usable area');
  update public.properties set details=jsonb_set(details,'{warehouse_spec,usable,value}','"18001"') where id=fixture;
  perform pg_temp.assert(public.marketplace_property_matches(draft=>spec,selected=>array[fixture])#>>'{listings,0,group}'='meets',
    'improving comparable usable area cannot turn a met minimum into a failure');
end $$;
rollback to savepoint billed_review;
set local role authenticated;
select pg_temp.actor(:'buyer') \gset
select public.marketplace_property_matches(requirement=>:'land_requirement',bucket=>'outside') as parcels \gset
select pg_temp.assert(exists(select 1 from jsonb_array_elements(:'parcels'::jsonb->'listings') l where l->>'title'='L1'
  and l->'reasons' @> '[{"key":"contiguous","difference":400},{"key":"frontage","difference":-4},{"key":"approach","difference":-1.5},
    {"key":"costBudget","difference":-100000},{"key":"power","code":"units_differ","status":"unknown"}]'),
  'L1 exact margins and incomparable power all remain visible');
select pg_temp.assert(exists(select 1 from jsonb_array_elements(:'parcels'::jsonb->'listings') l where l->>'title'='L2'
  and l->'reasons' @> '[{"key":"contiguous","difference":-800}]'),'L2 separate parcels use only largest');
select pg_temp.assert(exists(select 1 from jsonb_array_elements(:'parcels'::jsonb->'listings') l where l->>'title'='L3'
  and l->'reasons' @> '[{"key":"contiguous","code":"largest_unknown"}]'),'L3 missing largest portion');
select pg_temp.assert(exists(select 1 from jsonb_array_elements(:'parcels'::jsonb->'listings') l where l->>'title'='L5'
  and l->'reasons' @> '[{"key":"contiguous","code":"local_unit"}]'),'L5 no local unit conversion');
select pg_temp.assert(public.marketplace_property_matches(draft=>'{"kind":"land","deal":"lease","cities":["ghaziabad"],
 "localities":["Phase 2 test area"],"criteria":{"costBudget":{"priority":"required","value":"110000","unit":"month"},
 "deposit":{"priority":"preferred","value":"300000","unit":"once"}}}')#>'{listings,0,reasons}'
 @> '[{"key":"costBudget","observed":"110000","status":"met"},{"key":"deposit","observed":"300000","status":"met"}]','L4 annual rent plus recurring, separate deposit');

select pg_temp.actor(:'other') \gset
select pg_temp.assert((select count(*)=0 from public.buyer_match_requirements),'account B cannot select either private requirement');
select pg_temp.actor(:'owner') \gset
select pg_temp.assert((select count(*)=0 from public.buyer_match_requirements),'seller cannot select private buyer requirements');
reset role;
rollback;
select 'Phase 2 deterministic warehouse and land matching fixtures and ownership passed.';

