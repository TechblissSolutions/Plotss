-- Run through the guarded disposable launcher. Only synthetic fixtures are written.
begin;
create function pg_temp.pilot_id(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-000000004' || lpad(n::text, 3, '0'))::uuid
$$;
create function pg_temp.pilot_actor(n integer) returns text language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', pg_temp.pilot_id(n), 'role', 'authenticated', 'iss', 'http://127.0.0.1:55431/auth/v1')::text, true)
$$;
create function pg_temp.pilot_assert(ok boolean, explanation text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception '%', explanation; end if;
end
$$;

insert into auth.users (id, email, email_confirmed_at, aud, role)
select pg_temp.pilot_id(n), 'pilot-actor-' || n || '@example.invalid', now(), 'authenticated', 'authenticated'
from generate_series(1,7) n;
update public.profiles set role = 'admin' where id = pg_temp.pilot_id(6);
update public.account_capabilities set can_buy = true where user_id = pg_temp.pilot_id(7);
insert into public.broker_profiles(id,name,status)
select pg_temp.pilot_id(10+n), 'Synthetic pilot agency ' || chr(64+n), 'active' from generate_series(1,5) n;
update public.account_capabilities ac
set broker_id = pg_temp.pilot_id(10+n), is_broker_staff = true
from generate_series(1,5) n where ac.user_id = pg_temp.pilot_id(n);

set local role authenticated;
select pg_temp.pilot_actor(6) \gset
do $$
begin
  for n in 1..5 loop
    perform public.agency_set_owner(pg_temp.pilot_id(10+n), pg_temp.pilot_id(n));
  end loop;
end
$$;
reset role;

create temp table pilot_offers (
  n integer, alias text primary key, agency integer, deal text, area integer, ask integer, approach numeric, attribute integer
);
insert into pilot_offers values
  (1,'R1',1,'rent',18000,25,9,2),
  (2,'R2',1,'rent',17500,530000,9,2),
  (3,'R3',1,'rent',null,510000,9,2),
  (4,'R4',2,'rent',19000,520000,9,2),
  (5,'R5',2,'rent',20000,560000,12,3),
  (6,'R6',2,'rent',21000,525000,7.5,2),
  (7,'R7',3,'rent',18000,540000,9,0),
  (8,'R8',3,'rent',24000,680000,12,4),
  (9,'R9',3,'rent',15000,390000,6,1),
  (10,'R10',4,'rent',22000,590000,10,2),
  (11,'L1',4,'lease',12000,1200000,9,1),
  (12,'L2',4,'lease',16000,170000,12,2),
  (13,'P1',5,'sale',2400,48000000,7.5,36),
  (14,'P2',5,'sale',1200,38000000,9,42),
  (15,'P3',5,'sale',2600,47000000,12,42);

insert into public.properties(id,owner_id,broker_id,city_id,category_id,slug,title,micro_market,status,listing_type,
  price,asking_basis,billing_period,area_unit,area_value,chargeable_area_sqft,lat,lng,details)
select pg_temp.pilot_id(30+o.n),pg_temp.pilot_id(o.agency),pg_temp.pilot_id(10+o.agency),c.id,t.id,
  'phase4-pilot-'||lower(o.alias),o.alias,'Synthetic pilot locality','live',o.deal,o.ask,
  case when o.n=1 then 'per_sqft' else 'total' end,
  case when o.n=11 then 'year' when o.deal<>'sale' then 'month' end,
  case when o.deal='sale' then 'sqm' else 'sqft' end,
  case when o.deal='sale' then case when o.n=14 then 2400 else o.area end else greatest(o.area,20000) end,
  case when o.deal<>'sale' then greatest(o.area,20000) end,28.64,77.45,
  case when o.deal='sale' then
    jsonb_build_object('land_spec',jsonb_build_object(
      'offered',jsonb_build_object('value',(case when o.n=14 then 2400 else o.area end)::text,'unit','sqm'),
      'layout',case when o.n=14 then 'Separate parcels' else 'Single contiguous parcel' end,
      'price',jsonb_build_object('basis','total','amount',o.ask::text),
      'frontage',jsonb_build_object('value',o.attribute::text,'unit','m'),
      'approach',jsonb_build_object('value',o.approach::text,'unit','m'),
      'upfront',case when o.n=13 then '{"status":"stated","amount":"600000","payer":"buyer"}'::jsonb else '{"status":"none"}'::jsonb end,
      'brokerage','{"status":"none"}'::jsonb,'deposit','{"status":"none"}'::jsonb)
      || case when o.n=14 then jsonb_build_object('largest',jsonb_build_object('value',o.area::text,'unit','sqm')) else '{}'::jsonb end)
  else jsonb_build_object('warehouse_spec',jsonb_strip_nulls(jsonb_build_object(
    'usable',case when o.area is not null then jsonb_build_object('value',o.area::text,'unit','sqft') end,
    'approach',jsonb_build_object('value',o.approach::text,'unit','m'),'docks',o.attribute,
    'maintenance',case when o.n=1 then '{"status":"stated","amount":"2","basis":"per_sqft","period":"month"}'::jsonb
      when o.n=11 then '{"status":"stated","amount":"10000","basis":"total","period":"month"}'::jsonb
      when o.n<>4 then '{"status":"none"}'::jsonb end,
    'other','{"status":"none"}'::jsonb,
    'deposit',case when o.n=11 then '{"status":"stated","amount":"300000"}'::jsonb else '{"status":"none"}'::jsonb end,
    'brokerage','{"status":"none"}'::jsonb)))
  end
from pilot_offers o cross join public.cities c join public.categories t
  on t.slug=case when o.deal='sale' then 'industrial' else 'warehousing' end
where c.slug='ghaziabad';

grant select on pilot_offers to authenticated;
set local role authenticated;
do $$
declare offer record;
begin
  for offer in select n,agency from pilot_offers loop
    perform pg_temp.pilot_actor(offer.agency);
    perform pg_temp.pilot_assert(public.marketplace_record_availability(
      pg_temp.pilot_id(30+offer.n),0,null,pg_temp.pilot_id(60+offer.n),'confirm',true)='ok','Pilot owner confirmation failed');
  end loop;
end
$$;
reset role;

create temp table pilot_cases (
  case_no integer, deal text, min_area integer, budget integer, min_approach numeric, frontage integer, meets text[], unsure text[]
);
insert into pilot_cases values
 (1,'rent',18000,550000,9,null,array['R1','R7'],array['R3','R4']),
 (2,'rent',20000,600000,10,null,array['R5','R10'],'{}'),
 (3,'rent',23000,700000,12,null,array['R8'],'{}'),
 (4,'rent',18000,520000,9,null,'{}',array['R3','R4']),
 (5,'rent',25000,700000,9,null,'{}',array['R3']),
 (6,'lease',12000,110000,9,null,array['L1'],'{}'),
 (7,'lease',15000,170000,12,null,array['L2'],'{}'),
 (8,'sale',2000,48500000,9,40,array['P3'],'{}'),
 (9,'sale',2400,48600000,7.5,36,array['P1','P3'],'{}'),
 (10,'sale',3000,50000000,9,40,'{}','{}');

create function pg_temp.pilot_criterion(amount numeric, unit text, priority text default 'required')
returns jsonb language sql immutable as $$
  select jsonb_build_object('value',amount::text,'unit',unit,'priority',priority)
$$;
create temp table pilot_results(case_no integer, bucket text, body jsonb);
grant select on pilot_cases to authenticated;
grant select,insert on pilot_results to authenticated;
set local role authenticated;
select pg_temp.pilot_actor(7) \gset
insert into pilot_results
select q.case_no,bucket,public.marketplace_property_matches(bucket=>bucket,draft=>jsonb_build_object(
  'kind',case when q.deal='sale' then 'land' else 'warehouse' end,
  'deal',q.deal,'cities',jsonb_build_array('ghaziabad'),'localities',jsonb_build_array('Synthetic pilot locality'),
  'criteria',jsonb_build_object(
    case when q.deal='sale' then 'contiguous' else 'usable' end,
    pg_temp.pilot_criterion(q.min_area,case when q.deal='sale' then 'sqm' else 'sqft' end),
    'costBudget',pg_temp.pilot_criterion(q.budget,case when q.deal='sale' then 'once' else 'month' end),
    'approach',pg_temp.pilot_criterion(q.min_approach,'m'))
  || case when q.frontage is not null then jsonb_build_object('frontage',pg_temp.pilot_criterion(q.frontage,'m')) else '{}'::jsonb end
  || case when q.case_no=1 then jsonb_build_object('docks',pg_temp.pilot_criterion(2,'count','preferred')) else '{}'::jsonb end))
from pilot_cases q cross join (values ('meets'),('confirm'),('outside')) g(bucket);
reset role;

with observed as (
  select r.case_no,r.bucket,array(select x->>'title' from jsonb_array_elements(r.body->'listings') x order by x->>'title') aliases,
    (r.body->'counts'->>r.bucket)::integer listed
  from pilot_results r
), expected as (
  select q.case_no,o.bucket,o.aliases,o.listed,
    case o.bucket
      when 'meets' then array(select unnest(q.meets) order by 1)
      when 'confirm' then array(select unnest(q.unsure) order by 1)
      else array(select alias from pilot_offers f where f.deal=q.deal and not(alias=any(q.meets||q.unsure)) order by alias)
    end expected_aliases
  from pilot_cases q join observed o using(case_no)
)
select pg_temp.pilot_assert(aliases=expected_aliases and listed=cardinality(expected_aliases),
  format('Q%s %s expected %s got %s (total %s)',case_no,bucket,expected_aliases,aliases,listed))
from expected;
select pg_temp.pilot_assert((select body#>>'{listings,0,title}'='R1' from pilot_results where case_no=1 and bucket='meets'),
  'Q1 ranks R1 above R7');
select pg_temp.pilot_assert(exists(select 1 from pilot_results r cross join lateral jsonb_array_elements(r.body->'listings') l
  where r.case_no=1 and r.bucket='outside' and l->>'title'='R2' and l->'reasons' @> '[{"key":"usable","difference":-500}]')
  and exists(select 1 from pilot_results r cross join lateral jsonb_array_elements(r.body->'listings') l
  where r.case_no=1 and r.bucket='outside' and l->>'title'='R6' and l->'reasons' @> '[{"key":"approach","difference":-1.5}]'),
  'Q1 uses exact usable area and approach margins');
select pg_temp.pilot_assert(exists(select 1 from pilot_results r cross join lateral jsonb_array_elements(r.body->'listings') l
  where r.case_no=8 and r.bucket='outside' and l->>'title'='P1' and l->'reasons' @>
    '[{"key":"costBudget","difference":-100000},{"key":"frontage","difference":-4},{"key":"approach","difference":-1.5}]')
  and exists(select 1 from pilot_results r cross join lateral jsonb_array_elements(r.body->'listings') l
  where r.case_no=8 and r.bucket='outside' and l->>'title'='P2' and l->'reasons' @> '[{"key":"contiguous","difference":-800}]'),
  'Q8 retains all shortfalls and does not sum disconnected parcels');
select pg_temp.pilot_assert((select body#>'{listings,0,reasons}' @> '[{"key":"costBudget","observed":"110000","status":"met"}]'
  from pilot_results where case_no=6 and bucket='meets'),'Q6 canonical recurring cost excludes the deposit');
select jsonb_build_object('requirement','Q'||case_no,'bucket',bucket,
  'offers',array(select x->>'title' from jsonb_array_elements(body->'listings') x order by x->>'title'))
from pilot_results order by case_no,bucket;
select jsonb_build_object('evaluated',count(*),'one_or_more',count(*) filter(where (body#>>'{counts,meets}')::integer>=1),
  'two_or_more',count(*) filter(where (body#>>'{counts,meets}')::integer>=2))
from pilot_results where bucket='meets';
rollback;
