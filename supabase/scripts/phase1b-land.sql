begin;
create function pg_temp.assert(ok boolean, label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'Phase 1B assertion failed: %',label; end if; end $$;

\set seller '00000000-0000-4000-8000-000000000801'
\set buyer '00000000-0000-4000-8000-000000000802'
\set admin '00000000-0000-4000-8000-000000000803'
\set attempt '00000000-0000-4000-8000-000000000811'
\set request '00000000-0000-4000-8000-000000000812'
\set sale '{"offered":{"unit":"sqm","value":"2400"},"price":{"basis":"per_unit","unit":"sqm","amount":"20000"},"layout":"Single contiguous parcel","frontage":{"value":"36","unit":"m"},"approach":{"value":"7.5","unit":"m"},"adjoining":{"value":"12","unit":"m"},"power":{"value":"200","unit":"kW"},"upfront":{"status":"stated","amount":"600000","payer":"buyer"},"tenure":"Freehold"}'

insert into auth.users(id,email,email_confirmed_at) values
  (:'seller','phase1b-sql-seller@example.invalid',now()),
  (:'buyer','phase1b-sql-buyer@example.invalid',now()),
  (:'admin','phase1b-sql-reviewer@example.invalid',now());
update public.account_capabilities set can_sell=true where user_id=:'seller';
update public.profiles set phone='+12025550126' where id=:'buyer';
update public.profiles set role='admin' where id=:'admin';
select id category from public.categories where slug='industrial' \gset
select id city from public.cities where slug='ghaziabad' \gset

select pg_temp.assert(has_function_privilege('service_role','public.marketplace_save_industrial_land(uuid,uuid,uuid,jsonb,text,text[],jsonb)','EXECUTE')
 and not has_function_privilege('anon','public.marketplace_industrial_land_specs(uuid[])','EXECUTE')
 and not has_function_privilege('authenticated','public.marketplace_save_industrial_land(uuid,uuid,uuid,jsonb,text,text[],jsonb)','EXECUTE')
 and not has_column_privilege('authenticated','public.properties','details','SELECT')
 and not has_column_privilege('anon','public.properties','lat','SELECT')
 and not has_table_privilege('authenticated','plotss_journey.land_availability','SELECT'),'writer, facts, coordinates and provenance grants');
select pg_temp.assert(plotss_journey.land_sqm(1000,'sqyd')=836.127360 and plotss_journey.land_sqm(9000,'sqft')=836.127360
 and plotss_journey.land_sqm(1,'local') is null,'exact known units and uncertain local equivalent');
select pg_temp.assert(not plotss_journey.valid_industrial_land(:'sale'::jsonb || '{"parcelRef":"private fixture"}','sale')
 and not plotss_journey.valid_industrial_land(jsonb_set(:'sale'::jsonb,'{price,unit}','"acre"'),'sale')
 and not plotss_journey.valid_industrial_land(:'sale'::jsonb || '{"approach":{"value":"0","unit":"m"}}','sale'),'invalid input rejected');
select public.marketplace_save_industrial_land(:'seller',null,:'attempt',
 jsonb_build_object('category_id',:'category','city_id',:'city','listing_type','sale','title','Synthetic Phase 1B plot',
   'slug','phase1b-sql-plot','lat',28.654321,'lng',77.456789,'land_confirm_availability',true,
   'details',jsonb_build_object('land_spec',:'sale'::jsonb,'review_note','Private Phase 1B review fixture')), '+919876500124')->>'id' plot \gset
select pg_temp.assert((select status='pending' and area_unit='sqm' and price=48000000 from public.properties where id=:'plot'),
 'atomic price, area and pending moderation');
select pg_temp.assert((select reported_by=:'seller' from plotss_journey.land_availability where property_id=:'plot'),'confirmation records the real lister');
select pg_temp.assert((select count(*)=0 from public.marketplace_industrial_land_specs(array[:'plot'::uuid])),'pending land has no public projection');
select set_config('request.jwt.claims',jsonb_build_object('role','authenticated','iss','http://127.0.0.1:55431/auth/v1','sub',:'admin')::text,true) \gset
update public.properties set status='live' where id=:'plot';
select pg_temp.assert((select facts#>>'{offered,value}'='2400' and (asking_terms->>'amount')::numeric=48000000 and
  asking_terms#>>'{land,upfront,amount}'='600000' and reported_at is not null and document_states='{}'
  from public.marketplace_industrial_land_specs(array[:'plot'::uuid])),'approved facts, revised quote and real document states');
select pg_temp.assert((select details->>'industrialPlot'='true' and not details ? 'land_spec' and not details ? 'review_note'
  and lat=28.65 and lng=77.46 from public.marketplace_listings() where id=:'plot'),'public cards have approximate position and no private facts');
select pg_temp.assert((public.marketplace_search('{"landOnly":true,"minPlotSqm":2400,"minFrontage":36,"minApproach":7.5,"landTenure":"Freehold"}')->'ids') ? :'plot'
 and not (public.marketplace_search('{"minApproach":9}')->'ids') ? :'plot','filter before pagination on narrowest road, not adjoining road');
select terms_version version from public.properties where id=:'plot' \gset
select reported_at confirmed from plotss_journey.land_availability where property_id=:'plot' \gset

set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('role','authenticated','iss','http://127.0.0.1:55431/auth/v1','sub',:'buyer')::text,true) \gset
select public.marketplace_submit_enquiry(:'plot',:'request','callback','Question about access',:'version',null,null,true)->>'id' lead \gset
select pg_temp.assert(:'lead' <> '' and (public.marketplace_submit_enquiry(:'plot',:'request','callback','Question about access',
  :'version',null,null,true)->>'replayed')::boolean,'consented enquiry persists once');
reset role;

select public.marketplace_save_industrial_land(:'seller',:'plot',null,jsonb_build_object('details',jsonb_build_object('land_spec',
  jsonb_set(:'sale'::jsonb,'{price,amount}','"21000"'))),'+919876500124') as changed \gset
select pg_temp.assert((select reported_at=:'confirmed' from plotss_journey.land_availability where property_id=:'plot'),'repricing did not reconfirm availability');
select set_config('request.jwt.claims',jsonb_build_object('role','authenticated','iss','http://127.0.0.1:55431/auth/v1','sub',:'admin')::text,true) \gset
update public.properties set status='live' where id=:'plot';
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('role','authenticated','iss','http://127.0.0.1:55431/auth/v1','sub',:'buyer')::text,true) \gset
select pg_temp.assert((select original_terms#>>'{land,price,amount}'='20000' and original_terms#>>'{land,upfront,amount}'='600000'
  and contact_shared_at is not null from public.enquiries where id=:'lead'),'old quote and consent retained');
select pg_temp.assert((public.marketplace_submit_enquiry(:'plot','00000000-0000-4000-8000-000000000813','callback','Stale inquiry',
  :'version',null,null,true)#>>'{terms,land,price,amount}')='21000','stale terms require fresh review');
reset role;
rollback;
select 'Phase 1B industrial land write guards, units, pricing, privacy, search, consent and quote revision passed.';
