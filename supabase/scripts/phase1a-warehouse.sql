begin;
create function pg_temp.assert(ok boolean, label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'Phase 1A assertion failed: %',label; end if; end $$;

\set seller '00000000-0000-4000-8000-000000000701'
\set buyer '00000000-0000-4000-8000-000000000702'
\set admin '00000000-0000-4000-8000-000000000703'
\set attempt '00000000-0000-4000-8000-000000000711'

insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at)
values (:'seller','phase1a-seller@example.invalid','{"full_name":"Warehouse fixture"}',now()),
       (:'buyer','phase1a-buyer@example.invalid','{"full_name":"Warehouse buyer","phone":"+12025550123"}',now()),
       (:'admin','phase1a-admin@example.invalid','{"full_name":"Warehouse reviewer"}',now());
update public.account_capabilities set can_sell=true where user_id=:'seller';
update public.profiles set role='admin' where id=:'admin';
select set_config('request.jwt.claims',
  jsonb_build_object('role','authenticated','iss','http://127.0.0.1:55431/auth/v1','sub',:'admin')::text,true) \gset

select id as category from public.categories where slug='warehousing' \gset
select id as city from public.cities where slug='ghaziabad' \gset

select public.marketplace_save_listing(:'seller',null,:'attempt',
  jsonb_build_object('category_id',:'category','city_id',:'city','listing_type','rent','title','Synthetic Phase 1A warehouse',
    'slug','phase1a-sql-warehouse','area_unit','sqft','area_value',20000,'price',25,'asking_basis','per_sqft','billing_period','month',
    'chargeable_area_sqft',20000,'lat',28.654321,'lng',77.456789,'warehouse_confirm_availability',true,
    'details','{"warehouse_spec":{"usable":{"value":"17500","unit":"sqft"},"docks":0,"maintenance":{"status":"stated","amount":"2","basis":"per_sqft","period":"month"}}}'::jsonb),
  '+919876500124')->>'id' warehouse \gset
select pg_temp.assert((select status='pending' and warehouse_usable_sqft=17500 from public.properties where id=:'warehouse'),'authorized write, moderation and generated usable area');
select pg_temp.assert((select reported_by=:'seller' from plotss_journey.warehouse_availability where property_id=:'warehouse'),'explicit attribution');
update public.properties set status='live' where id=:'warehouse';
select pg_temp.assert((select facts#>>'{maintenance,amount}'='2' and asking_terms->>'amount'='25'
  and asking_terms->>'chargeable_sqft'='20000' and reported_at is not null
  from public.marketplace_warehouse_specs(array[:'warehouse'::uuid])),'bounded atomic quote projection');
select pg_temp.assert((select not details ? 'warehouse_spec' and lat=28.65 and lng=77.46 from public.marketplace_listings() where id=:'warehouse'),'card has only approximate position and no specs');
select pg_temp.assert(not has_function_privilege('authenticated','public.marketplace_save_listing(uuid,uuid,uuid,jsonb,text,text[],jsonb)','EXECUTE')
  and not has_function_privilege('anon','public.marketplace_warehouse_specs(uuid[])','EXECUTE')
  and not has_column_privilege('authenticated','public.properties','warehouse_usable_sqft','SELECT')
  and not has_column_privilege('anon','public.properties','lat','SELECT')
  and not has_function_privilege('authenticated','public.marketplace_search(jsonb,jsonb)','EXECUTE')
  and not has_table_privilege('authenticated','plotss_journey.warehouse_availability','SELECT'),'ordinary API roles cannot access privileged warehouse data or writes');
select pg_temp.assert(not (public.marketplace_search('{"type":"rent","minUsable":18000}') -> 'ids') ? :'warehouse','usable area is separate from the advertised area');
select terms_version as original_version from public.properties where id=:'warehouse' \gset

set local role authenticated;
select set_config('request.jwt.claims',
  jsonb_build_object('role','authenticated','iss','http://127.0.0.1:55431/auth/v1','sub',:'buyer')::text,true) \gset
select public.marketplace_submit_enquiry(:'warehouse','00000000-0000-4000-8000-000000000712',
  'callback','Can a truck enter?',:'original_version',null,null,true)->>'id' lead \gset
select pg_temp.assert((public.marketplace_submit_enquiry(:'warehouse','00000000-0000-4000-8000-000000000712',
  'callback','Can a truck enter?',:'original_version',null,null,true)->>'replayed')::boolean,'idempotent warehouse enquiry');
reset role;

select reported_at as confirmation from plotss_journey.warehouse_availability where property_id=:'warehouse' \gset
select public.marketplace_save_listing(:'seller',:'warehouse',null,
  '{"price":25,"area_value":20000,"details":{"warehouse_spec":{"usable":{"value":"17500","unit":"sqft"},"docks":0,"maintenance":{"status":"included"}}}}',
  '+919876500124');
select pg_temp.assert((select reported_at=:'confirmation' from plotss_journey.warehouse_availability where property_id=:'warehouse'),'unrelated edit did not refresh availability');
select pg_temp.assert((select count(*)=0 from public.marketplace_warehouse_specs(array[:'warehouse'::uuid])),'pending edit is hidden');
select set_config('request.jwt.claims',
  jsonb_build_object('role','authenticated','iss','http://127.0.0.1:55431/auth/v1','sub',:'admin')::text,true) \gset
update public.properties set status='live' where id=:'warehouse';
set local role authenticated;
select set_config('request.jwt.claims',
  jsonb_build_object('role','authenticated','iss','http://127.0.0.1:55431/auth/v1','sub',:'buyer')::text,true) \gset
select pg_temp.assert((select original_terms#>>'{warehouse,maintenance,amount}'='2' from public.enquiries where id=:'lead'),'original quote retained');
select pg_temp.assert((public.marketplace_submit_enquiry(:'warehouse','00000000-0000-4000-8000-000000000713',
  'callback','Review updated maintenance',:'original_version',null,null,true)#>>'{terms,warehouse,maintenance,status}')='included','stale version needs review of the new terms');
reset role;
rollback;
select 'Phase 1A warehouse permissions, availability provenance, history, pricing revision and public projection passed.';
