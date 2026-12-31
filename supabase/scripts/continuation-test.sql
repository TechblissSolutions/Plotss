begin;
create function pg_temp.actor(id uuid, level text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',id,'iss','http://127.0.0.1:55431/auth/v1','role','authenticated','aal',level)::text,true);
$$;
create function pg_temp.expect(ok boolean, message text) returns text language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Continuation assertion failed: %', message; end if;
  return 'PASS '||message;
end;
$$;

\set owner '00000000-0000-4000-8000-000000009001'
\set draft '00000000-0000-4000-8000-000000009002'
\set admin '00000000-0000-4000-8000-000000009003'
\set producer '00000000-0000-4000-8000-000000009004'
\set reviewer '00000000-0000-4000-8000-000000009005'
\set outside '00000000-0000-4000-8000-000000009006'
select pg_temp.expect(exists(select 1 from public.properties where id=:'draft' and owner_id=:'owner' and status='draft')
  and exists(select 1 from public.account_capabilities where user_id=:'owner' and can_sell),'pre-upgrade data preserved');
insert into auth.users(id,email,email_confirmed_at,aud,role)
select id,concat('continuation-fixture-',right(id::text,4),'@example.invalid'),now(),'authenticated','authenticated'
from unnest(array[:'admin',:'producer',:'reviewer',:'outside']::uuid[]) as id;
update public.profiles set role='admin' where id=:'admin';
update plotss_studio.settings set enabled=false;
select pg_temp.expect(not (select enabled from plotss_studio.settings),'Studio feature can be disabled transactionally');
update plotss_studio.settings set enabled=true;

set local role authenticated;
select pg_temp.actor(:'owner');
select pg_temp.expect(public.plotss_export_own_account()->'profile'->>'id'=:'owner','actor-scoped account export');
select pg_temp.expect(jsonb_array_length(public.plotss_export_own_account()->'listings')=1,'own draft included in export');
select pg_temp.expect(public.plotss_change_own_account('delete')='active-listings','active draft blocks closure');
select pg_temp.expect(public.plotss_change_own_account('disable-seller')='active-listings','active draft blocks seller disabling');
select public.studio_open_project('00000000-0000-4000-8000-000000009010','Test studio brief','Local geometry','warehouse') as project \gset
select pg_temp.expect(public.studio_open_project('00000000-0000-4000-8000-000000009010','Test studio brief','Local geometry','warehouse')=:'project','brief retry uses the same project');
select pg_temp.expect(not public.is_admin(),'Studio client has no Marketplace admin role');
select pg_temp.actor(:'outside');
select pg_temp.expect(public.studio_get_project(:'project') is null,'unrelated client denied project');
select pg_temp.expect(not (public.plotss_export_own_account()->'profile'->>'id'=:'owner'),'unrelated client denied other account data');
select pg_temp.actor(:'admin');
select pg_temp.expect(public.studio_assign_project(:'project',:'producer',:'reviewer'),'admin assigns existing account members');
select pg_temp.actor(:'producer');
select pg_temp.expect(public.studio_change_project(:'project','00000000-0000-4000-8000-000000009011',0,'quote','{"package":"essentials","currency":"AED"}')='applied','producer records versioned quote');
select pg_temp.expect(public.studio_change_project(:'project','00000000-0000-4000-8000-000000009011',0,'quote','{"package":"essentials","currency":"AED"}')='duplicate','exact event is idempotent');
select pg_temp.expect(public.studio_change_project(:'project','00000000-0000-4000-8000-000000009011',0,'quote','{"package":"showcase","currency":"AED"}')='conflict','event collision preserves quote');
select pg_temp.actor(:'owner');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),1,'accept')='applied','client accepts own quote');
select pg_temp.actor(:'producer');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),2,'record-test-deposit')='applied','advance clears asset gate');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),3,'request-review')='invalid-stage','review requires an asset');
insert into storage.objects(bucket_id,name) values('studio-assets',:'project'||'/revision-one.pdf');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),3,'attach-assets',
  jsonb_build_object('path',:'project'||'/revision-one.pdf','label','Plans'))='applied','private uploaded asset attached');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),4,'request-review')='applied','producer requests review');
select pg_temp.actor(:'reviewer');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),5,'approve','{"assetRevision":0}')='stale-asset','previous asset cannot be approved');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),5,'request-revision','{"assetRevision":1,"note":"Current section needs dimensions"}')='applied','reviewer records a revision request');
select pg_temp.actor(:'producer');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),6,'request-review')='missing-assets','rejected asset cannot be resubmitted unchanged');
insert into storage.objects(bucket_id,name) values('studio-assets',:'project'||'/revision-two.pdf');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),6,'attach-assets',
  jsonb_build_object('path',:'project'||'/revision-two.pdf','label','Plans'))='applied','second version retains first');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),7,'request-review')='applied','revised asset enters review');
select pg_temp.actor(:'reviewer');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),8,'approve','{"assetRevision":2}')='applied','reviewer approves exact current version');
select pg_temp.actor(:'producer');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),9,'deliver')='invalid-stage','delivery requires final simulated payment');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),9,'record-test-final')='applied','final simulated payment recorded');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),10,'deliver')='applied','delivery starts hosting period');
select pg_temp.actor(:'owner');
select pg_temp.expect(public.studio_change_project(:'project',gen_random_uuid(),11,'renew')='applied','client renews hosting');
select pg_temp.expect(public.studio_get_project(:'project')->'hosting'->>'periods'='2','hosting state is durable');
select pg_temp.expect(public.studio_change_site(:'project',gen_random_uuid(),'save',0,
  '{"slug":"local-continuation-mini","domain":"pilot.example.invalid","content":{"brand":"Local Studio","theme":"editorial","sections":[{"kind":"floor-plan","label":"Approved plan","assetRevision":2},{"kind":"enquiry","label":"Enquiry"}],"specs":[{"label":"Area","value":"700 sqm"}]}}')='applied','mini-site saved with scoped assets and inactive domain');
select pg_temp.expect(public.studio_change_site(:'project',gen_random_uuid(),'save',1,
  '{"slug":"local-continuation-mini","content":{"brand":"Revised Studio","theme":"architectural","sections":[{"kind":"locality","label":"Locality"}],"specs":[]}}')='applied','second mini-site version saved');
select pg_temp.expect(public.studio_change_site(:'project',gen_random_uuid(),'publish',2,'{}')='applied','client simulates publication of current version');
select pg_temp.expect(public.studio_get_site('local-continuation-mini',null,true)->>'revision'='2','published pointer selects current version');
select pg_temp.expect(public.studio_change_site(:'project',gen_random_uuid(),'rollback',2,'{"version":1}')='applied','publication rolled back to a historical version');
select pg_temp.expect(public.studio_get_site('local-continuation-mini',null,true)->'content'->>'brand'='Local Studio','rollback does not alter the saved version');
select pg_temp.expect(public.studio_get_site('local-continuation-mini',1,false) is null,'stale private preview is unavailable');
select pg_temp.expect(public.studio_change_site(:'project',gen_random_uuid(),'view',1,'{}')='applied','local view recorded against publication');
select pg_temp.expect(public.studio_change_site(:'project',gen_random_uuid(),'enquiry',1,'{"message":"Local review enquiry"}')='applied','local enquiry persists without messaging');
select pg_temp.expect(public.studio_get_site('local-continuation-mini',null,true)->'metrics'->>'enquiries'='1','authorized metrics count enquiry');
select pg_temp.expect(public.studio_read_preview(:'project','local-continuation-mini',2) is null,'draft preview starts closed');
select pg_temp.expect(public.studio_change_preview(:'project',2,true),'project member opens exact draft preview');
select pg_temp.expect(public.studio_read_preview(:'project','local-continuation-mini',2)->>'revision'='2','open preview returns the current revision');
select pg_temp.actor(:'outside');
select pg_temp.expect(public.studio_read_preview(:'project','local-continuation-mini',2) is null,'another account cannot reuse a preview');
select pg_temp.expect(not public.studio_change_preview(:'project',2,true),'another account cannot open a draft preview');
select pg_temp.expect(public.studio_get_published_site('local-continuation-mini')->'content'->>'brand'='Local Studio',
  'local publication presents approved historical revision');
select pg_temp.expect(not (public.studio_get_published_site('local-continuation-mini') ?| array['projectId','domain','metrics']),
  'local public projection excludes internal identifiers, domain and metrics');
select gen_random_uuid() as studio_contact \gset
select pg_temp.expect(public.studio_submit_site_enquiry('local-continuation-mini',1,:'studio_contact','Synthetic public question'),
  'ordinary actor records a local enquiry for the published revision');
select pg_temp.expect(public.studio_submit_site_enquiry('local-continuation-mini',1,:'studio_contact','Synthetic public question'),
  'exact public enquiry retry succeeds');
select pg_temp.expect(not public.studio_submit_site_enquiry('local-continuation-mini',2,gen_random_uuid(),'Stale page question'),
  'unpublished revision cannot receive a public enquiry');
select pg_temp.actor(:'owner');
select pg_temp.expect(public.studio_get_site('local-continuation-mini',null,true)->'metrics'->>'enquiries'='2','the public retry writes one enquiry');
reset role;
update plotss_studio.preview_access set expires_at=statement_timestamp()-interval '1 second' where project_id=:'project' and revision=2;
set local role authenticated;
select pg_temp.actor(:'owner');
select pg_temp.expect(public.studio_read_preview(:'project','local-continuation-mini',2) is null,'expired preview is unavailable');
select pg_temp.expect(public.studio_change_preview(:'project',2,true),'current member may reopen an expired preview');
select pg_temp.expect(public.studio_change_preview(:'project',2,false),'current member may revoke their preview');
select pg_temp.expect(public.studio_read_preview(:'project','local-continuation-mini',2) is null,'revoked preview stays unavailable');
select pg_temp.expect(public.studio_change_site(:'project',gen_random_uuid(),'save',2,
  '{"slug":"local-continuation-mini","content":{"brand":"Unapproved media revision","theme":"architectural","sections":[{"kind":"floor-plan","label":"Old material","assetRevision":1}],"specs":[]}}')='applied','site revision can retain a previously rejected asset privately');
select pg_temp.expect(public.studio_change_site(:'project',gen_random_uuid(),'publish',3,'{}')='applied','client simulates publishing updated site copy');
select pg_temp.expect(public.studio_get_published_site('local-continuation-mini')->'content'->'sections'->0 @> '{"fallback":true}'
  and not (public.studio_get_published_site('local-continuation-mini')->'content'->'sections'->0 ? 'assetRevision'), 'obsolete asset is excluded and shows a public fallback');
select pg_temp.expect(public.studio_change_site(:'project',gen_random_uuid(),'rollback',3,'{"version":1}')='applied','publication returns to the approved asset revision');
select pg_temp.actor(:'producer');
select public.studio_open_invoice(:'project',0) as invoice \gset
select pg_temp.expect(public.studio_open_invoice(:'project',0)=:'invoice','opening the same setup invoice is idempotent');
select pg_temp.expect(public.studio_bill_event(:'invoice',gen_random_uuid(),2,1,'installment','AED',79900)='order','sandbox rejects out-of-order installments');
select pg_temp.expect(public.studio_bill_event(:'invoice','00000000-0000-4000-8000-000000009081',1,1,'installment','AED',30000)='applied','sandbox first installment stored');
select pg_temp.expect(public.studio_bill_event(:'invoice','00000000-0000-4000-8000-000000009081',1,1,'installment','AED',30000)='duplicate','sandbox payment replay does not double-charge');
select pg_temp.expect(public.studio_get_invoices(:'project')->0->>'settled'='false','partial payment grants no settlement');
select pg_temp.expect(public.studio_bill_event(:'invoice',gen_random_uuid(),2,1,'installment','AED',49900)='applied','sandbox settles exact price');
select pg_temp.expect(public.studio_bill_event(:'invoice',gen_random_uuid(),3,1,'refund','AED',80000)='limit','refund cannot exceed captured amount');
select pg_temp.expect(public.studio_bill_event(:'invoice',gen_random_uuid(),3,1,'credit','AED',1000)='applied','credit event reduces net settlement');
select pg_temp.expect(public.studio_get_invoices(:'project')->0->>'returnedMinor'='1000','exact credit balance serialized as decimal string');
select public.studio_open_invoice(:'project',1) as recurring \gset
select pg_temp.expect(public.studio_bill_event(:'recurring',gen_random_uuid(),1,1,'renewal','AED')='unsettled','renewal denied before settlement');
select pg_temp.expect(public.studio_bill_event(:'recurring',gen_random_uuid(),1,1,'installment','AED',9900)='applied','recurring service invoice settles');
select pg_temp.expect(public.studio_bill_event(:'recurring',gen_random_uuid(),2,1,'renewal','AED')='applied','paid sandbox period renews');
select pg_temp.actor(:'owner');
select public.studio_open_project(gen_random_uuid(),'Cancelled project','Local brief','villa') as cancelled \gset
select pg_temp.expect(public.studio_change_site(:'cancelled',gen_random_uuid(),'save',0,
  '{"slug":"local-continuation-mini","content":{"brand":"Duplicate slug","theme":"editorial","sections":[{"kind":"locality","label":"Location"}],"specs":[]}}')='collision','second project cannot claim an existing slug');
select pg_temp.expect(public.studio_change_project(:'cancelled',gen_random_uuid(),0,'cancel')='applied','client can cancel a brief');
select public.studio_open_project(gen_random_uuid(),'USD project','Synthetic alternate currency','office') as usd_project \gset
select pg_temp.actor(:'admin');
select pg_temp.expect(public.studio_add_package_version('test-usd',1,'USD',75025,9925),'admin persists an explicit USD package version');
select pg_temp.expect(public.studio_assign_project(:'usd_project',:'producer',:'reviewer'),'USD project keeps scoped members');
select pg_temp.actor(:'producer');
select pg_temp.expect(public.studio_change_project(:'usd_project',gen_random_uuid(),0,'quote','{"package":"test-usd","currency":"USD"}')='applied','USD quote snapshots package cents');
select pg_temp.actor(:'owner');
select pg_temp.expect(public.studio_change_project(:'usd_project',gen_random_uuid(),1,'accept')='applied','client accepts USD quote');
select pg_temp.actor(:'producer');
select public.studio_open_invoice(:'usd_project',0);
select pg_temp.expect((public.studio_get_invoices(:'usd_project')->0)->>'currency'='USD' and
  (public.studio_get_invoices(:'usd_project')->0)->>'totalMinor'='75025','USD invoice retains exact amount and currency');
select pg_temp.actor(:'outside');
select pg_temp.expect(not exists(select 1 from storage.objects where bucket_id='studio-assets'),'other client cannot list private assets');
select pg_temp.expect(public.studio_get_site('local-continuation-mini',null,true) is null,'unrelated session cannot read a simulated publication');
select pg_temp.expect(public.studio_get_invoices(:'project')='[]','unrelated session cannot read invoices');
reset role;
update public.profiles set suspended_at=now() where id=:'producer';
set local role authenticated;
select pg_temp.actor(:'producer');
select pg_temp.expect(public.studio_get_project(:'project') is null,'suspended producer loses access');
reset role;
update public.profiles set suspended_at=null where id=:'producer';
update public.properties set status='sold' where id=:'draft';
set local role authenticated;
select pg_temp.actor(:'producer');
select pg_temp.expect(public.studio_get_project(:'project')->>'stage'='delivered','reactivation resumes scoped project');
select pg_temp.actor(:'owner');
select pg_temp.expect(public.plotss_change_own_account('disable-seller')='ok','seller disables access after closing inventory');
select pg_temp.expect(public.plotss_change_own_account('delete')='ok','closing account preserves identity and disables access');
select pg_temp.expect(public.plotss_export_own_account() is null and public.studio_get_project(:'project') is null,'closed account loses export and Studio access');
reset role;
select pg_temp.expect((select deleted_at is not null from public.profiles where id=:'owner'),'soft closure preserves stable account key');

\set agency '00000000-0000-4000-8000-000000009020'
\set listing '00000000-0000-4000-8000-000000009021'
\set lead '00000000-0000-4000-8000-000000009022'
\set notice_event '00000000-0000-4000-8000-000000009023'
select set_config('request.jwt.claims','{}',true);
insert into public.broker_profiles(id,name,user_id,status) values (:'agency','Continuation agency',:'reviewer','active');
update public.account_capabilities set broker_id=:'agency',is_broker_staff=true,agency_status='active',
  agency_role='owner',agency_inventory=true where user_id=:'reviewer';
update public.account_capabilities set broker_id=:'agency',is_broker_staff=true,agency_status='active',
  agency_role='staff',agency_inventory=false where user_id=:'producer';
insert into public.properties(id,title,slug,listing_type,area_unit,owner_id,broker_id,status,city_id)
values(:'listing','Continuation agency listing','continuation-agency-listing','sale','acre',:'reviewer',:'agency','live',
  (select id from public.cities where slug='ghaziabad'));
insert into public.enquiries(id,property_id,buyer_id,message,kind) values(:'lead',:'listing',:'outside','Synthetic follow-up','enquiry');
set local role authenticated;
select pg_temp.actor(:'reviewer');
select pg_temp.expect(public.agency_assign_enquiry(:'lead',:'producer',0)='ok','existing agency assignment writer assigns CRM lead');
select pg_temp.actor(:'producer');
select pg_temp.expect(public.crm_change_lead(:'lead',:'notice_event',0,1,'contacted',statement_timestamp()-interval '1 minute',null,'Synthetic contact note')='applied','assigned staff writes versioned CRM note');
select pg_temp.expect(public.crm_list_leads(:'agency','contacted',null,0)->'counts'->>'contacted'='1','pipeline and list count reconcile');
select pg_temp.expect(public.crm_set_filter(:'agency','contacted',true),'staff saves filters for their agency');
select pg_temp.expect(public.crm_get_filter(:'agency') @> '{"stage":"contacted","mine":true}','staff retrieves persisted filter');
select pg_temp.expect(jsonb_array_length(public.crm_lead_activity(:'lead'))=1,'actor reads saved CRM timeline');
select pg_temp.actor(:'outside');
select pg_temp.expect(public.crm_get_filter(:'agency') is null and not public.crm_set_filter(:'agency','won',false),'outside account cannot read or change agency filters');
select pg_temp.expect(public.crm_lead_activity(:'lead') is null,'buyer cannot see CRM note');
reset role;
-- The worker normally claims any due reminder. Keep existing local jobs out of
-- this isolated test transaction so each claim exercises the fixture lead.
update plotss_crm.outbox set
  next_attempt=case when state='queued' then 'infinity'::timestamptz else next_attempt end,
  lease_expires=case when state='leased' then 'infinity'::timestamptz else lease_expires end
where enquiry_id<>:'lead' and state in ('queued','leased');
select notice_id as notice,lease_id as claim from plotss_crm.lease_notices(1) \gset
select pg_temp.expect((select enquiry_id=:'lead' from plotss_crm.outbox where id=:'notice'),'worker claims the isolated fixture reminder');
select pg_temp.expect(not exists(select 1 from plotss_crm.lease_notices(1)),'second worker cannot lease active claim');
select pg_temp.expect(plotss_crm.deliver_notice(:'notice',gen_random_uuid())='expired-lease','wrong worker cannot commit delivery');
update plotss_crm.outbox set lease_expires=statement_timestamp()-interval '1 second' where id=:'notice';
select notice_id as recovered_notice,lease_id as recovered_claim from plotss_crm.lease_notices(1) \gset
select pg_temp.expect(:'recovered_notice'=:'notice' and :'recovered_claim'<>:'claim','an expired worker lease is reclaimed under a new claim');
select pg_temp.expect(plotss_crm.deliver_notice(:'notice',:'claim')='expired-lease','the interrupted worker cannot commit after reclaim');
\set claim :recovered_claim
select pg_temp.expect(plotss_crm.deliver_notice(:'notice',:'claim',true)='retry','transient delivery failure schedules retry');
update plotss_crm.outbox set next_attempt=statement_timestamp() where id=:'notice';
select notice_id as notice,lease_id as claim from plotss_crm.lease_notices(1) \gset
select pg_temp.expect(plotss_crm.deliver_notice(:'notice',:'claim',true)='retry','second failure schedules bounded retry');
update plotss_crm.outbox set next_attempt=statement_timestamp() where id=:'notice';
select notice_id as notice,lease_id as claim from plotss_crm.lease_notices(1) \gset
select pg_temp.expect(plotss_crm.deliver_notice(:'notice',:'claim',true)='dead-letter','third failure moves to dead letter');
select pg_temp.expect(plotss_crm.retry_notice(:'notice'),'operator can recover dead letter');
select notice_id as notice,lease_id as claim from plotss_crm.lease_notices(1) \gset
select pg_temp.expect(plotss_crm.deliver_notice(:'notice',:'claim')='delivered','recovered row delivers to existing in-app inbox');
select pg_temp.expect((select count(*) from public.notifications where id=:'notice' and user_id=:'producer')=1,'one private notification from the entire retry sequence');
set local role authenticated;
select pg_temp.actor(:'producer');
select pg_temp.expect(public.crm_change_lead(:'lead',gen_random_uuid(),1,1,'visit',statement_timestamp()-interval '1 minute')='applied','next CRM state queues a new reminder');
select pg_temp.actor(:'reviewer');
select pg_temp.expect(public.agency_assign_enquiry(:'lead',null,1)='ok','agency reassigns without altering CRM history');
select pg_temp.expect(public.crm_change_lead(:'lead',gen_random_uuid(),2,1,'negotiation',null)='conflict','stale assignment cannot commit a CRM transition');
select pg_temp.actor(:'producer');
select pg_temp.expect(public.crm_lead_activity(:'lead') is null,'old assignee loses timeline access');
reset role;
select notice_id as notice,lease_id as claim from plotss_crm.lease_notices(1) \gset
select pg_temp.expect(plotss_crm.deliver_notice(:'notice',:'claim')='cancelled','outbox cancels after recipient reassignment');
set local role authenticated;
select pg_temp.actor(:'reviewer');
select pg_temp.expect(public.agency_assign_enquiry(:'lead',:'producer',2)='ok','agency valid reassignment increments the version');
select pg_temp.actor(:'producer');
select pg_temp.expect(public.crm_notice_preferences(false,false,'en-IN',null),'recipient can opt out of the reminder channel');
select pg_temp.expect(public.crm_change_lead(:'lead',gen_random_uuid(),2,3,'visit',statement_timestamp()-interval '1 minute')='applied',
  'assigned producer schedules a reminder after reassignment');
reset role;
select notice_id as notice,lease_id as claim from plotss_crm.lease_notices(1) \gset
select pg_temp.expect(plotss_crm.deliver_notice(:'notice',:'claim')='cancelled','outbox cancels the opted-out recipient');
set local role authenticated;
select pg_temp.actor(:'producer');
select pg_temp.expect(public.crm_notice_preferences(true,false,'en-IN',statement_timestamp()+interval '1 hour'),'quiet period stored');
select pg_temp.expect(public.crm_change_lead(:'lead',gen_random_uuid(),3,3,'negotiation',statement_timestamp()-interval '1 minute')='applied','next reminder queued while recipient is quiet');
reset role;
select notice_id as notice,lease_id as claim from plotss_crm.lease_notices(1) \gset
select pg_temp.expect(plotss_crm.deliver_notice(:'notice',:'claim')='quiet-period','worker defers a reminder until quiet period ends');
select pg_temp.expect(not exists(select 1 from plotss_crm.lease_notices(1)),'deferred reminder cannot be claimed early');
set local role authenticated;
select pg_temp.actor(:'producer');
select pg_temp.expect(public.crm_notice_preferences(true,false,'en-AE',null),'operational locale and marketing preference stored separately');
select pg_temp.expect(not public.crm_set_notice_channels(array['remote-email']),'unrecognized notification destination denied');
select pg_temp.expect(public.crm_set_notice_channels(array['mail-sink','sms-double','whatsapp-double','push-double','mail-sink']),
  'recipient opts into the four local test sinks with duplicate preference entries normalized');
select pg_temp.expect(public.crm_notice_settings() @> '{"channels":["mail-sink","sms-double","whatsapp-double","push-double"],"marketing":false,"locale":"en-AE"}',
  'own preference shows independent consent and locale');
select pg_temp.actor(:'outside');
select pg_temp.expect(public.crm_notice_settings()->'channels'='["in-app"]'::jsonb,'other account has separate channel defaults');
select pg_temp.actor(:'producer');
select public.crm_change_lead(:'lead',gen_random_uuid(),4,3,'negotiation',statement_timestamp()-interval '1 minute') as next_result \gset
select pg_temp.expect(:'next_result'='applied','CRM reschedules the reminder for the selected synthetic channels');
reset role;
select id as marketing_job from plotss_crm.outbox where enquiry_id=:'lead' and channel='push-double' \gset
update plotss_crm.outbox set purpose='marketing' where id=:'marketing_job';
create temporary table current_notice_outcomes as select plotss_crm.deliver_notice(notice_id,lease_id) as result
  from plotss_crm.lease_notices(10);
select pg_temp.expect((select count(*) from current_notice_outcomes where result='delivered')=3 and
  (select count(*) from current_notice_outcomes where result='cancelled')=1,'operational sinks deliver while marketing opt-out cancels its job');
select pg_temp.expect((select array_agg(r.channel order by r.channel) from plotss_crm.sink_receipts r
  join plotss_crm.outbox q on q.id=r.notice_id where q.enquiry_id=:'lead' and r.locale='en-AE')
  =array['mail-sink','sms-double','whatsapp-double'],'three localized sink receipts store channel metadata with no recipient address');
select pg_temp.expect(not exists(select 1 from plotss_crm.lease_notices(10)),'completed sink notices cannot be delivered twice');
update plotss_ads.settings set enabled=true;
set local role authenticated;
select pg_temp.actor(:'admin');
select public.ads_draft(:'listing',now()-interval '1 minute',now()+interval '1 day',200,100,1) as campaign \gset
select pg_temp.expect(public.ads_candidate('Ghaziabad') is null,'unapproved sponsorship excluded');
select pg_temp.expect(public.ads_review(:'campaign',true),'admin approves synthetic sponsorship');
select pg_temp.actor(:'outside');
select pg_temp.expect(public.ads_candidate('Ghaziabad') is null and not public.ads_owner_consent(:'campaign',true),
  'unapproved owner and outside buyer cannot activate a campaign');
select pg_temp.expect(public.ads_campaign_summary(:'campaign') is null,'buyer cannot observe sponsorship budget');
select pg_temp.actor(:'reviewer');
select pg_temp.expect(public.ads_owner_consent(:'campaign',true),'listing owner specifically consents to the approved campaign');
select pg_temp.actor(:'outside');
select pg_temp.expect(public.ads_candidate('Ghaziabad')->>'label'='Sponsored','sponsored result carries explicit label');
select pg_temp.expect(public.ads_impression(:'campaign','00000000-0000-4000-8000-000000009086')='applied','first sandbox impression records spend');
select pg_temp.expect(public.ads_impression(:'campaign','00000000-0000-4000-8000-000000009086')='duplicate','sandbox impression retry preserves budget');
select pg_temp.expect(public.ads_impression(:'campaign',gen_random_uuid())='denied','per-viewer cap enforced');
select pg_temp.actor(:'producer');
select pg_temp.expect(public.ads_impression(:'campaign',gen_random_uuid())='applied','second eligible viewer can receive separate sponsorship');
select pg_temp.actor(:'reviewer');
select pg_temp.expect(public.ads_candidate('Ghaziabad') is null,'exhausted campaign is excluded');
select pg_temp.expect(public.ads_campaign_summary(:'campaign') @> '{"impressions":2,"spentMinor":"200","budgetMinor":"200"}',
  'owner can reconcile exactly two impressions and budget without viewer identities');
select pg_temp.expect(public.ads_owner_consent(:'campaign',false),'listing owner can withdraw campaign consent');
rollback;
