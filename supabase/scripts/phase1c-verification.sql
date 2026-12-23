begin;
create function pg_temp.assert(ok boolean, label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'Phase 1C assertion failed: %',label; end if; end $$;
create function pg_temp.actor(account uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','iss','http://127.0.0.1:55431/auth/v1','sub',account)::text,true); end $$;

\set seller '00000000-0000-4000-8000-000000000901'
\set buyer '00000000-0000-4000-8000-000000000902'
\set admin '00000000-0000-4000-8000-000000000903'
\set warehouse '00000000-0000-4000-8000-000000000904'
\set land '00000000-0000-4000-8000-000000000905'
\set unknown '00000000-0000-4000-8000-000000000906'
\set document '00000000-0000-4000-8000-000000000907'
\set event '00000000-0000-4000-8000-000000000908'
\set firstkey '00000000-0000-4000-8000-000000000909'

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 (:'seller','phase1c-seller@example.invalid',now(),'{"phone":"+12025550127"}'),
 (:'buyer','phase1c-buyer@example.invalid',now(),'{"phone":"+12025550129"}'),
 (:'admin','phase1c-reviewer@example.invalid',now(),'{}');
update public.account_capabilities set can_sell=true where user_id=:'seller';
update public.profiles set role='admin' where id=:'admin';

select id as wc from public.categories where slug='warehousing' \gset
select id as lc from public.categories where slug='industrial' \gset
select id as city from public.cities where slug='ghaziabad' \gset
insert into public.properties(id,slug,title,category_id,city_id,owner_id,status,listing_type,price,area_unit,area_value,
 asking_basis,billing_period,chargeable_area_sqft,zone_type,lat,lng,details) values
 (:'warehouse','phase1c-sql-warehouse','Synthetic warehouse',:'wc',:'city',:'seller','live','rent',25,'sqft',20000,
  'per_sqft','month',20000,'Phase 1C SQL zone',28.611234,77.420321,
  '{"warehouse_spec":{"usable":{"value":"17500","unit":"sqft"},"maintenance":{"status":"stated","amount":"2","basis":"per_sqft","period":"month"}}}'),
 (:'unknown','phase1c-sql-unknown','Legacy warehouse',:'wc',:'city',:'seller','live','lease',25000,'sqft',20000,
  'total','year',null,'Phase 1C SQL zone',28.621234,77.429321,'{}'),
 (:'land','phase1c-sql-land','Synthetic industrial plot',:'lc',:'city',:'seller','live','sale',48000000,'sqm',2400,
  'total',null,null,'Phase 1C SQL zone',28.632134,77.441321,
  '{"land_spec":{"offered":{"unit":"sqm","value":"2400"},"price":{"basis":"per_unit","unit":"sqm","amount":"20000"},
     "activity":"Fabrication","upfront":{"status":"stated","amount":"600000","payer":"buyer"}}}');
insert into plotss_journey.availability_events(id,property_id,actor_id,source,reason,revision,terms_version,reported_at)
values (:'event',:'warehouse',:'seller','seller','confirmed',0,0,statement_timestamp()-interval '8 days');
insert into storage.objects(bucket_id,name,version)
values ('listing-docs',:'seller'||'/synthetic-private-site-plan.pdf','before-replacement');
insert into public.verification_documents(id,property_id,doc_type,file_url)
values (:'document',:'land','Site plan',:'seller'||'/synthetic-private-site-plan.pdf');

select pg_temp.assert(not has_table_privilege('authenticated','plotss_journey.fact_reviews','SELECT') and
  not has_table_privilege('authenticated','plotss_journey.availability_events','SELECT') and
  not has_function_privilege('anon','public.marketplace_request_availability(uuid)','EXECUTE'),'private history and mutators');
select pg_temp.assert((select availability->>'state'='unknown' from public.marketplace_verification_summaries(array[:'unknown'::uuid])),
  'legacy record has unknown availability');
select pg_temp.assert((select fact->>'state'='supplied' from public.marketplace_verification_summaries(array[:'land'::uuid],true)),
  'an uploaded file does not match an area');

do $$
declare t timestamptz:=statement_timestamp(); w public.properties%rowtype;
  filters jsonb:='{"zone":"Phase 1C SQL zone","recent":true}';
  viewport jsonb:='{"south":28,"north":29,"west":77,"east":78}';
begin
  select * into w from public.properties where slug='phase1c-sql-warehouse';
  perform pg_temp.assert(plotss_journey.fresh_availability(t,0,0,t,7),'T included');
  perform pg_temp.assert(plotss_journey.fresh_availability(t-interval '7 days'+interval '1 microsecond',0,0,t,7),'just before deadline');
  perform pg_temp.assert(not plotss_journey.fresh_availability(t-interval '7 days'-interval '1 microsecond',0,0,t,7),'after deadline');
  update plotss_journey.availability_events set reported_at=t-interval '7 days' where property_id=w.id;
  perform pg_temp.assert(plotss_journey.availability_view(w)->>'state'='due'
    and public.marketplace_search(filters)->>'total'='0'
    and public.marketplace_search(filters,viewport)->>'total'='0','exact deadline excluded in public, search and map');
  update plotss_journey.availability_events set reported_at=t-interval '7 days'+interval '1 microsecond' where property_id=w.id;
  perform pg_temp.assert(plotss_journey.availability_view(w)->>'state'='recent'
    and public.marketplace_search(filters)->>'total'='1'
    and public.marketplace_search(filters,viewport)->>'total'='1','just before deadline included in all public reads');
  update plotss_journey.availability_events set reported_at=t+interval '1 microsecond' where property_id=w.id;
  perform pg_temp.assert(plotss_journey.availability_view(w)->>'state'='unknown'
    and public.marketplace_search(filters)->>'total'='0','future timestamp cannot earn recent');
  update plotss_journey.availability_events set reported_at=t-interval '8 days' where property_id=w.id;
end
$$;

set local role authenticated;
select pg_temp.actor(:'buyer') \gset
select public.marketplace_submit_enquiry(:'warehouse','00000000-0000-4000-8000-000000000911','visit','Can I check the approach before leaving?',0,
  now()+interval '2 days',now()+interval '2 days 1 hour',true)->>'id' as lead \gset
select pg_temp.assert(public.marketplace_request_availability(:'lead')='pending' and public.marketplace_request_availability(:'lead')='pending',
  'requests coalesce through ordinary buyer session');
select pg_temp.actor(:'seller') \gset
select pg_temp.assert(public.marketplace_change_visit(:'lead','confirm',0,0)->>'state'='confirmed','stale listing alone does not cancel or block the visit');
select pg_temp.assert(public.marketplace_record_availability(:'warehouse',0,:'event',:'firstkey','confirm',true)='ok'
  and public.marketplace_record_availability(:'warehouse',0,:'event',:'firstkey','confirm',true)='ok','seller retry is exactly once');
reset role;
select pg_temp.assert((select count(*)=1 from plotss_journey.availability_events where request_key=:'firstkey') and
  (select count(*)=1 from plotss_journey.availability_requests where enquiry_id=:'lead' and state='answered') and
  (select count(*)=1 from public.notifications where user_id=:'buyer' and title='Availability update'),'one event, request and response notice');
select pg_temp.assert((select visit_state='confirmed' and visit_version=1 and original_terms->>'amount'='25' and contact_shared_at is not null
  from public.enquiries where id=:'lead'),'availability response preserved exact visit and original quote');
update public.properties set description='Synthetic update to disclosure wording' where id=:'warehouse';
select pg_temp.assert((select availability_revision=0 and plotss_journey.availability_view(p)->>'state'='recent'
  from public.properties p where p.id=:'warehouse') and
  (select count(*)=2 from plotss_journey.availability_events where property_id=:'warehouse'),
  'an unrelated listing edit leaves the offer revision and explicit confirmation intact');
select id as previous from plotss_journey.availability_events where request_key=:'firstkey' \gset
set local role authenticated;
select pg_temp.actor(:'seller') \gset
select pg_temp.assert(public.marketplace_record_availability(:'warehouse',0,:'previous','00000000-0000-4000-8000-000000000912','pause',false)='ok','seller pauses');
reset role;
select pg_temp.assert(not public.marketplace_listing_available(:'warehouse') and
  (select visit_state='reconfirmation' from public.enquiries where id=:'lead'),'pause hides listing and interrupts confirmed visit');
select id as pause_event from plotss_journey.availability_events where request_key='00000000-0000-4000-8000-000000000912' \gset
update public.properties set price=26 where id=:'warehouse';
set local role authenticated;
select pg_temp.actor(:'seller') \gset
select pg_temp.assert(public.marketplace_record_availability(:'warehouse',0,:'pause_event','00000000-0000-4000-8000-000000000913','confirm',false)='conflict','stale offer cannot restore inventory');
select pg_temp.assert(public.marketplace_record_availability(:'warehouse',1,:'pause_event','00000000-0000-4000-8000-000000000913','confirm',false)='ok','explicit restore');
select pg_temp.actor(:'buyer') \gset
select pg_temp.assert((select result->>'state'='reconfirmation' and (result->>'quoteUpdateRequired')::boolean and
  result#>>'{originalTerms,amount}'='25' and result#>>'{currentTerms,amount}'='26'
  from public.marketplace_buyer_enquiries() result where result->>'id'=:'lead'),'restore leaves visit requiring explicit action and preserves quote history');
select pg_temp.assert(public.marketplace_accept_updated_quote(:'lead',1)='ok','buyer accepts revised quote separately');
select pg_temp.actor(:'seller') \gset
select pg_temp.assert(public.marketplace_change_visit(:'lead','confirm',2,0)->>'state'='confirmed','recipient reconfirms after buyer acceptance');
select pg_temp.assert(public.marketplace_close_listing(:'warehouse') and public.marketplace_close_listing(:'warehouse'),'idempotent close');
select pg_temp.assert(public.marketplace_record_availability(:'warehouse',1,null,'00000000-0000-4000-8000-000000000914','confirm',true)='unavailable','closed listing cannot be revived');
reset role;
select pg_temp.assert((select count(*)=1 from plotss_journey.visit_events where enquiry_id=:'lead' and state='cancelled'),'only one cancellation');

set local role authenticated;
select pg_temp.actor(:'admin') \gset
select (public.marketplace_fact_review_workspace(:'land')->'documents'->0->'version') as evidence \gset
reset role;
update storage.objects set version='replaced' where name=:'seller'||'/synthetic-private-site-plan.pdf';
set local role authenticated;
select pg_temp.actor(:'admin') \gset
select pg_temp.assert(public.marketplace_review_fact(:'land',0,:'document',:'evidence',null,'matched',null,null)='conflict','replacement rejects stale review');
select (public.marketplace_fact_review_workspace(:'land')->'documents'->0->'version') as replacement \gset
select pg_temp.assert(public.marketplace_review_fact(:'land',0,:'document',:'replacement',null,'matched',null,null)='ok','reviewer matches stated site-plan area');
reset role;
select pg_temp.assert((select fact->>'state'='matched' and fact#>>'{fact,value}'='2400'
  and not fact ? 'reviewer_id' and not fact ? 'evidence_version' from public.marketplace_verification_summaries(array[:'land'::uuid],true)),
  'public fact summary omits private evidence and actor');
savepoint reviewer_conflict;
update public.properties set owner_id=:'admin' where id=:'land';
set local role authenticated;
select pg_temp.actor(:'admin') \gset
select pg_temp.assert(public.marketplace_fact_review_workspace(:'land') is null,'reviewer cannot review own listing');
rollback to savepoint reviewer_conflict;
savepoint attachment_removal;
set local role authenticated;
select pg_temp.actor(:'seller') \gset
select pg_temp.assert(public.marketplace_change_area_evidence(:'land','Site plan',:'document',:'evidence',null)='conflict',
  'an older editor cannot remove a replaced document');
select pg_temp.assert(public.marketplace_change_area_evidence(:'land','Site plan',:'document',:'replacement',null)='saved',
  'current listing owner can detach private evidence');
reset role;
select pg_temp.assert((select fact->>'state'='outdated' from public.marketplace_verification_summaries(array[:'land'::uuid],true)) and
  exists(select 1 from storage.objects where name=:'seller'||'/synthetic-private-site-plan.pdf'),
  'detaching evidence invalidates the public match and retains the file');
rollback to savepoint attachment_removal;
savepoint evidence_expiry;
do $$
declare t timestamptz:=statement_timestamp(); plot uuid;
begin
  select id into plot from public.properties where slug='phase1c-sql-land';
  update plotss_journey.fact_reviews set expires_at=t+interval '1 microsecond' where property_id=plot;
  perform pg_temp.assert((select fact->>'state'='matched' from public.marketplace_verification_summaries(array[plot],true)),
    'area review remains current immediately before evidence expiry');
  update plotss_journey.fact_reviews set expires_at=t where property_id=plot;
  perform pg_temp.assert((select fact->>'state'='outdated' from public.marketplace_verification_summaries(array[plot],true)),
    'area review is outdated at evidence expiry');
end
$$;
rollback to savepoint evidence_expiry;
update public.properties set area_value=2500,price=50000000,details=jsonb_set(details,'{land_spec,offered,value}','"2500"') where id=:'land';
select pg_temp.assert((select fact->>'state'='outdated' from public.marketplace_verification_summaries(array[:'land'::uuid],true)),
  'editing the plot area invalidates the old match');
select pg_temp.assert((select count(*)=1 from plotss_journey.fact_reviews where property_id=:'land' and fact->>'value'='2400'),
  'old review is retained');

select (public.open_complaint_submission('00000000-0000-4000-8000-000000000915',:'buyer',null,:'land',null,'price_differs',
  'Synthetic buyer reports a different asking price.','medium',null)->>'ref') as report_ref \gset
select pg_temp.assert(public.open_complaint_submission('00000000-0000-4000-8000-000000000916',:'buyer',null,:'land',null,'price_differs',
  'Synthetic buyer reports a different asking price.','medium',null)->>'ref'=:'report_ref' and
  (select status='live' and price=50000000 from public.properties where id=:'land'),'duplicate complaint private and no automatic property change');
rollback;
select 'Phase 1C freshness boundaries, availability, requests, evidence, closure, consent and complaint checks passed.';
