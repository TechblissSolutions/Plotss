-- This file is used twice on the owned disposable project. The pre-migration
-- fixture uses the original Auth UUID and survives a forward-only CLI upgrade.
\if :before_upgrade
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-000000000081', 'upgrade-seller@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000000082', 'upgrade-buyer@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000000083', 'upgrade-admin@example.invalid', 'authenticated', 'authenticated');
insert into public.broker_profiles (id, name, status) values
  ('00000000-0000-4000-8000-000000000084', 'Upgrade Fixture Agency', 'active');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000083';
update public.account_capabilities set can_sell = true, is_broker_staff = true, broker_id = '00000000-0000-4000-8000-000000000084'
where user_id = '00000000-0000-4000-8000-000000000081';
insert into public.properties (id, title, slug, listing_type, area_unit, status, owner_id, broker_id) values
  ('00000000-0000-4000-8000-000000000085', 'Upgrade Fictional Listing', 'phase0b2-upgrade-fictional', 'sale', 'acre', 'live',
   '00000000-0000-4000-8000-000000000081', '00000000-0000-4000-8000-000000000084');
insert into public.enquiries (property_id, buyer_id, kind, message) values
  ('00000000-0000-4000-8000-000000000085', '00000000-0000-4000-8000-000000000082', 'enquiry', 'Upgrade synthetic enquiry');
insert into public.verification_documents (property_id, doc_type, file_url) values
  ('00000000-0000-4000-8000-000000000085', 'Upgrade synthetic document', '00000000-0000-4000-8000-000000000081/phase0b2-upgrade.pdf');
insert into public.admin_audit_log (admin_id, action, target_type, target_id) values
  ('00000000-0000-4000-8000-000000000083', 'upgrade_test', 'listing', '00000000-0000-4000-8000-000000000085');
\else
do $$
begin
  if (select count(*) from plotss_identity.links where provider = 'supabase' and account_id in (
      '00000000-0000-4000-8000-000000000081', '00000000-0000-4000-8000-000000000082', '00000000-0000-4000-8000-000000000083')) <> 3
    or (select count(*) from public.profiles where id in (
      '00000000-0000-4000-8000-000000000081', '00000000-0000-4000-8000-000000000082', '00000000-0000-4000-8000-000000000083')) <> 3
    or not exists (select 1 from public.profiles where id = '00000000-0000-4000-8000-000000000083' and role = 'admin')
    or not exists (select 1 from public.account_capabilities where user_id = '00000000-0000-4000-8000-000000000081' and can_sell and is_broker_staff and broker_id = '00000000-0000-4000-8000-000000000084')
    or not exists (select 1 from public.properties where id = '00000000-0000-4000-8000-000000000085' and owner_id = '00000000-0000-4000-8000-000000000081' and broker_id = '00000000-0000-4000-8000-000000000084')
    or not exists (select 1 from public.enquiries where property_id = '00000000-0000-4000-8000-000000000085' and buyer_id = '00000000-0000-4000-8000-000000000082' and message = 'Upgrade synthetic enquiry')
    or not exists (select 1 from public.verification_documents where property_id = '00000000-0000-4000-8000-000000000085' and file_url = '00000000-0000-4000-8000-000000000081/phase0b2-upgrade.pdf')
    or not exists (select 1 from public.admin_audit_log where target_id = '00000000-0000-4000-8000-000000000085' and admin_id = '00000000-0000-4000-8000-000000000083')
  then raise exception 'The forward upgrade did not preserve the complete synthetic account fixture';
  end if;
end;
$$;
select 'Upgrade preserved three UUIDs and identity mappings, roles, agency membership, ownership, enquiry, audit and private document records.';
\endif
