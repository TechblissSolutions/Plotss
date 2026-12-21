-- Run only through the owned disposable stack wrapper. All fixtures roll back.
begin;

create function pg_temp.check_access(ok boolean, label text) returns void
language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Access check failed: %', label; end if;
end;
$$;

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-8000-000000000011', 'buyer@example.invalid', '{"full_name":"Test Buyer","phone":"+911234567890"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000000012', 'seller@example.invalid', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000000013', 'staff-a@example.invalid', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000000014', 'staff-b@example.invalid', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000000015', 'admin@example.invalid', '{}', 'authenticated', 'authenticated');

do $$
begin
  perform pg_temp.check_access((
    select count(*) = 1 from public.profiles p join public.account_capabilities a on a.user_id = p.id
    where p.id = '00000000-0000-4000-8000-000000000011' and p.phone = '+911234567890'
      and p.role = 'buyer' and a.can_buy and not a.can_sell and not a.is_broker_staff
  ), 'one profile and buyer capability on signup, with contact phone');
  perform pg_temp.check_access((
    select phone_confirmed_at is null from auth.users where id = '00000000-0000-4000-8000-000000000011'
  ), 'contact phone is unverified');
  perform pg_temp.check_access((
    select count(*) = 1 from public.notifications where user_id = '00000000-0000-4000-8000-000000000011'
  ), 'one welcome notification');
  perform pg_temp.check_access((
    select count(*) = 4 from storage.buckets
    where (id in ('listing-docs', 'complaint-evidence') and not public)
      or (id in ('listing-photos','media') and public)
  ), 'all expected storage buckets and visibility');
  perform pg_temp.check_access((
    select count(*) = 3 from public.cities where active and slug in ('ghaziabad','noida','new-delhi')
  ), 'fresh launch cities');
  perform pg_temp.check_access((
    select count(*) = 4 from public.categories where slug in ('industrial','warehousing','commercial','residential')
  ), 'fresh listing categories');
end;
$$;

update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000015';
insert into public.broker_profiles (id, name, status) values
  ('00000000-0000-4000-8000-000000000021', 'Agency A', 'active'),
  ('00000000-0000-4000-8000-000000000022', 'Agency B', 'active'),
  ('00000000-0000-4000-8000-000000000023', 'Agency C', 'suspended');
update public.account_capabilities set can_sell = true where user_id = '00000000-0000-4000-8000-000000000012';
update public.account_capabilities set is_broker_staff = true, broker_id = '00000000-0000-4000-8000-000000000021'
  where user_id = '00000000-0000-4000-8000-000000000013';
update public.account_capabilities set is_broker_staff = true, broker_id = '00000000-0000-4000-8000-000000000022'
  where user_id = '00000000-0000-4000-8000-000000000014';

-- The Next.js actions use service_role after authorizing seller/admin.
set local role service_role;
insert into public.properties (id, title, slug, listing_type, area_unit, status, owner_id, broker_id) values
  ('00000000-0000-4000-8000-000000000031', 'Owned', 'phase0a-test-owner', 'sale','acre','pending','00000000-0000-4000-8000-000000000012', null),
  ('00000000-0000-4000-8000-000000000032', 'Agency A', 'phase0a-test-agency-a', 'lease','acre','pending','00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000021'),
  ('00000000-0000-4000-8000-000000000033', 'Agency B', 'phase0a-test-agency-b', 'sale','acre','pending',null,'00000000-0000-4000-8000-000000000022'),
  ('00000000-0000-4000-8000-000000000034', 'Suspended Agency', 'phase0a-test-agency-c', 'sale','acre','live',null,'00000000-0000-4000-8000-000000000023'),
  ('00000000-0000-4000-8000-000000000035', 'Sold', 'phase0a-test-sold', 'sale','acre','sold',null,null);
insert into public.listing_contacts (property_id,name,phone)
values ('00000000-0000-4000-8000-000000000031','Test contact','+911234567800');
insert into public.verification_documents (property_id,doc_type,file_url)
values ('00000000-0000-4000-8000-000000000031','Test document','00000000-0000-4000-8000-000000000012/phase0a-private.pdf');
reset role;

insert into storage.objects (bucket_id,name) values
  ('listing-docs','00000000-0000-4000-8000-000000000012/phase0a-private.pdf'),
  ('complaint-evidence','phase0a-private-evidence.pdf');
insert into public.reports (id,category,description,property_id)
values ('00000000-0000-4000-8000-000000000080','other','Synthetic evidence access fixture','00000000-0000-4000-8000-000000000031');
insert into public.report_evidence (report_id,file_path,file_name,file_type,file_size)
values ('00000000-0000-4000-8000-000000000080','phase0a-private-evidence.pdf','fixture.pdf','application/pdf',12);

set local role anon;
do $$
begin
  perform pg_temp.check_access((select count(*) = 0 from public.properties where slug like 'phase0a-test-%'), 'anonymous sees no pending, sold or suspended listings');
  perform pg_temp.check_access(not has_table_privilege(current_user,'public.listing_contacts','SELECT'), 'anonymous contact data denied');
  perform pg_temp.check_access((select count(*) = 0 from storage.objects where name like '%phase0a-private%'), 'anonymous private object denied');
end;
$$;
reset role;

set local role service_role;
update public.properties set status = 'live' where slug = 'phase0a-test-owner';
insert into public.enquiries (property_id,buyer_id,kind,message) values
  ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000011','enquiry','Local enquiry'),
  ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000011','unlock','Local unlock');
update public.properties set status = 'live' where slug = 'phase0a-test-agency-a';
insert into public.enquiries (property_id,buyer_id,kind,message)
values ('00000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000014','enquiry','Agency lead');
update public.properties set status = 'pending' where slug = 'phase0a-test-agency-a';
do $$
declare target uuid;
begin
  perform pg_temp.check_access((select count(*) = 1 from public.marketplace_listings() where slug like 'phase0a-test-%'), 'server catalog shows the approved row only');
  foreach target in array array[
    '00000000-0000-4000-8000-000000000032'::uuid,
    '00000000-0000-4000-8000-000000000034'::uuid,
    '00000000-0000-4000-8000-000000000035'::uuid
  ] loop
    begin
      insert into public.enquiries (property_id,buyer_id,kind)
        values (target,'00000000-0000-4000-8000-000000000011','enquiry');
      raise exception 'Unavailable listing accepted an enquiry';
    exception when check_violation then null;
    end;
  end loop;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}',true) as claims \gset
do $$
begin
  update public.profiles set full_name = 'Updated buyer' where id = auth.uid();
  perform pg_temp.check_access((select full_name = 'Updated buyer' from public.profiles where id = auth.uid()), 'buyer can edit a profile field');
  perform pg_temp.check_access(not has_column_privilege(current_user,'public.profiles','role','UPDATE'), 'role update denied');
  perform pg_temp.check_access(not has_column_privilege(current_user,'public.profiles','broker_id','UPDATE'), 'agency update denied');
  perform pg_temp.check_access(not has_column_privilege(current_user,'public.profiles','suspended_at','UPDATE'), 'suspension update denied');
  perform pg_temp.check_access(not has_column_privilege(current_user,'public.profiles','deleted_at','UPDATE'), 'deletion flag update denied');
  perform pg_temp.check_access(not has_table_privilege(current_user,'public.profiles','INSERT'), 'profile insert denied');
  perform pg_temp.check_access(not has_table_privilege(current_user,'public.account_capabilities','INSERT,UPDATE'), 'capability insert and update denied');
  perform pg_temp.check_access((select count(*) = 1 from public.properties where slug like 'phase0a-test-%'), 'approved listing is visible to buyer');
  perform pg_temp.check_access((select count(*) = 0 from storage.objects where name like '%phase0a-private%'), 'buyer cannot read private fixtures');
  perform pg_temp.check_access((select count(*) = 2 from public.enquiries where buyer_id = auth.uid()), 'buyer sees own interest');
  insert into public.saved_listings (user_id, property_id) values (auth.uid(), '00000000-0000-4000-8000-000000000031');
end;
$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000012","role":"authenticated"}',true) as claims \gset
do $$
begin
  perform pg_temp.check_access((select count(*) = case when to_regprocedure('public.marketplace_buyer_enquiries()') is null then 2 else 1 end from public.enquiries), 'seller sees listing interest according to the installed consent boundary');
  perform pg_temp.check_access((select count(*) = 1 from storage.objects where name like '%phase0a-private%'), 'seller sees only own private document');
  perform pg_temp.check_access((select count(*) = 0 from public.saved_listings), 'seller cannot see buyer shortlist');
end;
$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000013","role":"authenticated"}',true) as claims \gset
do $$
begin
  perform pg_temp.check_access((select count(*) = 1 from public.properties where slug = 'phase0a-test-agency-a'), 'staff A sees own agency pending listing');
  perform pg_temp.check_access((select count(*) = 0 from public.properties where slug = 'phase0a-test-agency-b'), 'staff A does not see agency B pending listing');
  perform pg_temp.check_access((select count(*) = case when to_regprocedure('public.agency_workspace()') is null then 1 else 0 end from public.enquiries where property_id = '00000000-0000-4000-8000-000000000032'), 'agency lead access follows the installed policy');
end;
$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000014","role":"authenticated"}',true) as claims \gset
do $$
begin
  perform pg_temp.check_access((select count(*) = 1 from public.properties where slug = 'phase0a-test-agency-b'), 'staff B sees own agency pending listing');
  perform pg_temp.check_access((select count(*) = 0 from public.properties where slug = 'phase0a-test-agency-a'), 'staff B does not see agency A pending listing');
end;
$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000015","role":"authenticated"}',true) as claims \gset
do $$
begin
  perform pg_temp.check_access(public.is_admin(), 'trusted admin can read');
  perform pg_temp.check_access((select count(*) = 2 from storage.objects where name like '%phase0a-private%'), 'admin can access private evidence and document');
end;
$$;
reset role;
update public.account_capabilities set is_broker_staff = false, broker_id = null
  where user_id = '00000000-0000-4000-8000-000000000013';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000013","role":"authenticated"}',true) as claims \gset
do $$
begin
  perform pg_temp.check_access((select count(*) = 0 from public.properties where slug = 'phase0a-test-agency-a'), 'membership removal takes effect in an existing session');
  perform pg_temp.check_access((select count(*) = 0 from public.enquiries where property_id = '00000000-0000-4000-8000-000000000032'), 'former posting staff cannot read the agency lead');
end;
$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}',true) as claims \gset
do $$
begin
  perform pg_temp.check_access((select count(*) = 1 from public.saved_listings), 'buyer shortlist survives an independent session');
end;
$$;
reset role;
update public.profiles set suspended_at = now() where id = '00000000-0000-4000-8000-000000000012';
set local role anon;
do $$
begin
  perform pg_temp.check_access((select count(*) = 0 from public.properties where slug = 'phase0a-test-owner'), 'suspended seller inventory is unavailable');
end;
$$;
rollback;
select 'Phase 0A role, availability, storage metadata and persistence assertions passed.';
