\if :before_upgrade
insert into auth.users (id,email,email_confirmed_at,aud,role)
select concat('00000000-0000-4000-8000-000000000', n)::uuid, concat('phase0e-upgrade-',n,'@example.invalid'),
 now(),'authenticated','authenticated' from (values ('201'),('202'),('203')) ids(n);
insert into public.broker_profiles(id,name,user_id,status) values
 ('00000000-0000-4000-8000-000000000211','Synthetic upgrade agency','00000000-0000-4000-8000-000000000201','active');
update public.account_capabilities set broker_id='00000000-0000-4000-8000-000000000211',is_broker_staff=true,can_sell=true
 where user_id in ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000202');
update public.account_capabilities set agency_role='owner' where user_id='00000000-0000-4000-8000-000000000201';
insert into public.properties(id,title,slug,listing_type,area_unit,status,owner_id,broker_id,price,billing_period,asking_basis) values
 ('00000000-0000-4000-8000-000000000221','Synthetic upgrade warehouse','phase0e-upgrade-warehouse','rent','sqft','live',
 '00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000211',390000,'month','total');
insert into public.enquiries(id,property_id,buyer_id,kind,message,request_type,contact_shared_at,visit_state,requested_start,requested_end,
 confirmed_at,confirmed_by,original_terms,assignee_id,assignment_version) values
 ('00000000-0000-4000-8000-000000000231','00000000-0000-4000-8000-000000000221','00000000-0000-4000-8000-000000000203',
 'enquiry','Synthetic existing confirmation','visit',now(),'confirmed',now()+interval '3 days',now()+interval '3 days 1 hour',now(),
 '00000000-0000-4000-8000-000000000202','{"amount":390000,"period":"month"}', '00000000-0000-4000-8000-000000000202',3);
insert into public.verification_documents(property_id,doc_type,file_url) values
 ('00000000-0000-4000-8000-000000000221','Synthetic title','00000000-0000-4000-8000-000000000202/phase0c-upgrade.pdf');
insert into public.notifications(user_id,title,body) values ('00000000-0000-4000-8000-000000000203','Synthetic prior notification','Prior appointment');
insert into plotss_agency.invitations(agency_id,recipient_id,inviter_id,inventory,status) values
 ('00000000-0000-4000-8000-000000000211','00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000201',true,'accepted');
insert into plotss_agency.history(actor_id,agency_id,target_id,event,previous,current) values
 ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000211','00000000-0000-4000-8000-000000000231',
 'assignment_changed','{}','{"version":3}');
select public.link_clerk_account(issuer,'phase0e_upgrade_synthetic','00000000-0000-4000-8000-000000000203',null,null)
 from plotss_identity.issuers where provider='clerk' and enabled \gset
\else
do $$ begin
  if not exists(select 1 from plotss_identity.links where provider='clerk' and subject='phase0e_upgrade_synthetic'
    and account_id='00000000-0000-4000-8000-000000000203')
   or not exists(select 1 from public.account_capabilities where user_id='00000000-0000-4000-8000-000000000201' and agency_role='owner')
   or not exists(select 1 from public.enquiries where id='00000000-0000-4000-8000-000000000231' and assignment_version=3
    and confirmed_by=assignee_id and visit_state='confirmed' and original_terms->>'amount'='390000' and contact_shared_at is not null)
   or not exists(select 1 from public.notifications where title='Synthetic prior notification')
   or not exists(select 1 from plotss_agency.history where target_id='00000000-0000-4000-8000-000000000231')
   or not exists(select 1 from plotss_agency.invitations where recipient_id='00000000-0000-4000-8000-000000000202' and status='accepted')
  then raise exception 'Populated Phase 0D relationships were not preserved'; end if;
end $$;
select 'Phase 0E upgrade preserved the existing identity, agency, consent, price, visit and notification records.';
\endif
