\if :before_upgrade
insert into auth.users (id,email,email_confirmed_at,aud,role)
select concat('00000000-0000-4000-8000-000000000', n)::uuid, concat('phase0c-upgrade-',n,'@example.invalid'),
  now(), 'authenticated','authenticated'
from (values ('201'),('202'),('203'),('204'),('205')) as fixture(n);
insert into public.broker_profiles (id,name,user_id,status) values
  ('00000000-0000-4000-8000-000000000211','Upgrade owned agency','00000000-0000-4000-8000-000000000201','active'),
  ('00000000-0000-4000-8000-000000000212','Upgrade ambiguous agency','00000000-0000-4000-8000-000000000204','active');
update public.account_capabilities set broker_id='00000000-0000-4000-8000-000000000211',is_broker_staff=true,can_sell=true
  where user_id in ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000202');
update public.account_capabilities set broker_id='00000000-0000-4000-8000-000000000212',is_broker_staff=true
  where user_id='00000000-0000-4000-8000-000000000205';
update public.profiles set role='admin' where id='00000000-0000-4000-8000-000000000204';
insert into public.properties (id,title,slug,listing_type,area_unit,status,owner_id,broker_id) values
  ('00000000-0000-4000-8000-000000000221','Upgrade warehouse','phase0c-upgrade-warehouse','lease','acre','live',
    '00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000211'),
  ('00000000-0000-4000-8000-000000000222','Upgrade industrial land','phase0c-upgrade-industrial','sale','acre','live',
    '00000000-0000-4000-8000-000000000205','00000000-0000-4000-8000-000000000212');
insert into public.enquiries (id,property_id,buyer_id,kind,message) values
  ('00000000-0000-4000-8000-000000000231','00000000-0000-4000-8000-000000000221','00000000-0000-4000-8000-000000000203','enquiry','Upgrade existing request'),
  ('00000000-0000-4000-8000-000000000232','00000000-0000-4000-8000-000000000222','00000000-0000-4000-8000-000000000203','enquiry','Restricted agency request');
insert into public.verification_documents (property_id,doc_type,file_url) values
  ('00000000-0000-4000-8000-000000000221','Original title document','00000000-0000-4000-8000-000000000202/phase0c-upgrade.pdf');
insert into public.admin_audit_log (admin_id,action,target_type,target_id) values
  ('00000000-0000-4000-8000-000000000204','phase0c_upgrade_fixture','listing','00000000-0000-4000-8000-000000000221');
select public.link_clerk_account(issuer,'phase0c_upgrade_synthetic','00000000-0000-4000-8000-000000000203',null,null)
from plotss_identity.issuers where provider='clerk' and enabled \gset
\else
do $$ begin
  if (select count(*) from plotss_identity.links where provider='supabase' and account_id::text like '00000000-0000-4000-8000-00000000020%') <> 5
     or not exists (select 1 from plotss_identity.links where provider='clerk' and subject='phase0c_upgrade_synthetic'
       and account_id='00000000-0000-4000-8000-000000000203')
     or not exists (select 1 from public.account_capabilities where user_id='00000000-0000-4000-8000-000000000201'
       and agency_role='owner' and agency_status='active')
     or not exists (select 1 from public.account_capabilities where user_id='00000000-0000-4000-8000-000000000202'
       and can_sell and can_buy and agency_role='staff' and agency_inventory)
     or exists (select 1 from public.account_capabilities where broker_id='00000000-0000-4000-8000-000000000212' and agency_role='owner')
     or not exists (select 1 from public.properties where id='00000000-0000-4000-8000-000000000221'
       and owner_id='00000000-0000-4000-8000-000000000202' and broker_id='00000000-0000-4000-8000-000000000211')
     or not exists (select 1 from public.enquiries where id='00000000-0000-4000-8000-000000000231'
       and buyer_id='00000000-0000-4000-8000-000000000203' and message='Upgrade existing request' and assignee_id is null)
     or not exists (select 1 from plotss_agency.documents where object_name='00000000-0000-4000-8000-000000000202/phase0c-upgrade.pdf'
       and agency_id='00000000-0000-4000-8000-000000000211')
     or not exists (select 1 from public.admin_audit_log where admin_id='00000000-0000-4000-8000-000000000204'
       and target_id='00000000-0000-4000-8000-000000000221' and action='phase0c_upgrade_fixture')
  then raise exception 'Phase 0C upgrade fixture did not preserve the original data'; end if;
end $$;
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000205","iss":"http://127.0.0.1:55431/auth/v1","role":"authenticated"}',true) as ignored \gset
do $$ begin
  if exists (select 1 from public.enquiries where id='00000000-0000-4000-8000-000000000232')
  then raise exception 'Ambiguous legacy staff gained lead access'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000201","iss":"http://127.0.0.1:55431/auth/v1","role":"authenticated"}',true) as ignored \gset
do $$ begin
  if not exists (select 1 from public.enquiries where id='00000000-0000-4000-8000-000000000231')
  then raise exception 'Existing lead did not reach the verified owner queue'; end if;
end $$;
rollback;
select 'Phase 0C upgrade preserved UUIDs, provider mappings, permissions, listings, enquiries, document metadata and audit history. Ambiguous agency remained restricted.';
\endif
