\if :before_upgrade
insert into auth.users (id,email,email_confirmed_at,aud,role)
select concat('00000000-0000-4000-8000-000000000', n)::uuid, concat('phase0d-upgrade-',n,'@example.invalid'),
  now(), 'authenticated','authenticated'
from (values ('201'),('202'),('203'),('204'),('205')) as fixture(n);
insert into public.broker_profiles (id,name,user_id,status) values
 ('00000000-0000-4000-8000-000000000211','Upgrade agency','00000000-0000-4000-8000-000000000201','active'),
 ('00000000-0000-4000-8000-000000000212','Upgrade ambiguous agency','00000000-0000-4000-8000-000000000204','active');
update public.account_capabilities set broker_id='00000000-0000-4000-8000-000000000211',is_broker_staff=true,can_sell=true
  where user_id in ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000202');
update public.account_capabilities set agency_role='owner' where user_id='00000000-0000-4000-8000-000000000201';
update public.account_capabilities set broker_id='00000000-0000-4000-8000-000000000212',is_broker_staff=true
  where user_id='00000000-0000-4000-8000-000000000205';
update public.profiles set role='admin' where id='00000000-0000-4000-8000-000000000204';
insert into public.properties (id,title,slug,listing_type,area_unit,status,owner_id,broker_id,price) values
 ('00000000-0000-4000-8000-000000000221','Upgrade warehouse','phase0d-upgrade-warehouse','lease','acre','live',
  '00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000211',390000),
 ('00000000-0000-4000-8000-000000000222','Upgrade industrial land','phase0d-upgrade-industrial','sale','acre','live',
  '00000000-0000-4000-8000-000000000205','00000000-0000-4000-8000-000000000212',15000000);
insert into public.enquiries (id,property_id,buyer_id,kind,message,visit_date,assignee_id,assignment_version) values
 ('00000000-0000-4000-8000-000000000231','00000000-0000-4000-8000-000000000221','00000000-0000-4000-8000-000000000203',
  'enquiry','Historical request with an uncertain afternoon slot','2027-03-12','00000000-0000-4000-8000-000000000202',3),
 ('00000000-0000-4000-8000-000000000232','00000000-0000-4000-8000-000000000222','00000000-0000-4000-8000-000000000203',
  'unlock','Historical unlock',null,null,0);
insert into public.verification_documents (property_id,doc_type,file_url) values
 ('00000000-0000-4000-8000-000000000221','Original title document','00000000-0000-4000-8000-000000000202/phase0c-upgrade.pdf');
insert into public.buyer_requirements (user_id,city,max_budget_cr)
 values ('00000000-0000-4000-8000-000000000203','Ghaziabad',1.5);
insert into plotss_agency.invitations (agency_id,recipient_id,inviter_id,inventory,status)
 values ('00000000-0000-4000-8000-000000000211','00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000201',true,'accepted');
insert into plotss_agency.history (actor_id,agency_id,target_id,event,previous,current)
 values ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000211',
  '00000000-0000-4000-8000-000000000231','assignment_changed','{}','{"version":3}');
select public.link_clerk_account(issuer,'phase0d_upgrade_synthetic','00000000-0000-4000-8000-000000000203',null,null)
from plotss_identity.issuers where provider='clerk' and enabled \gset
\else
do $$ begin
  if (select count(*) from plotss_identity.links where provider='supabase' and account_id::text like '00000000-0000-4000-8000-00000000020%') <> 5
     or not exists (select 1 from plotss_identity.links where provider='clerk' and subject='phase0d_upgrade_synthetic'
       and account_id='00000000-0000-4000-8000-000000000203')
     or not exists (select 1 from public.account_capabilities where user_id='00000000-0000-4000-8000-000000000201'
       and agency_role='owner' and agency_status='active')
     or not exists (select 1 from public.account_capabilities where user_id='00000000-0000-4000-8000-000000000202'
       and can_sell and can_buy and agency_role='staff' and agency_inventory)
     or exists (select 1 from public.account_capabilities where broker_id='00000000-0000-4000-8000-000000000212' and agency_role='owner')
     or not exists (select 1 from public.properties where id='00000000-0000-4000-8000-000000000221'
       and owner_id='00000000-0000-4000-8000-000000000202' and broker_id='00000000-0000-4000-8000-000000000211'
       and price=390000 and billing_period is null and asking_basis is null)
     or not exists (select 1 from public.enquiries where id='00000000-0000-4000-8000-000000000231'
       and buyer_id='00000000-0000-4000-8000-000000000203' and message='Historical request with an uncertain afternoon slot'
       and assignee_id='00000000-0000-4000-8000-000000000202' and assignment_version=3
       and original_terms is null and contact_shared_at is null and visit_state is null and visit_date='2027-03-12')
     or not exists (select 1 from public.enquiries where id='00000000-0000-4000-8000-000000000232'
       and kind='unlock' and contact_shared_at is null)
     or not exists (select 1 from plotss_agency.documents where object_name='00000000-0000-4000-8000-000000000202/phase0c-upgrade.pdf'
       and agency_id='00000000-0000-4000-8000-000000000211')
     or not exists (select 1 from plotss_agency.history where target_id='00000000-0000-4000-8000-000000000231'
       and actor_id='00000000-0000-4000-8000-000000000201' and current->>'version'='3')
     or not exists (select 1 from plotss_agency.invitations where recipient_id='00000000-0000-4000-8000-000000000202'
       and inviter_id='00000000-0000-4000-8000-000000000201' and inventory and status='accepted')
     or not exists (select 1 from public.buyer_requirements where user_id='00000000-0000-4000-8000-000000000203'
       and city='Ghaziabad' and max_budget_cr=1.5 and budget_period is null)
     or exists (select 1 from plotss_journey.visit_events)
  then raise exception 'Phase 0D populated upgrade did not preserve the original record boundaries'; end if;
end $$;
select 'Phase 0D upgrade preserved UUIDs, mapped identities, roles, assignment versions, invitations, records and audit attribution. No historical consent, rates or confirmations were invented.';
\endif
