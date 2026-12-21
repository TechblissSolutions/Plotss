-- Security assertions with transactional synthetic claims. Live tokens are covered by Playwright.
begin;

create function pg_temp.actor(account text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', concat('00000000-0000-4000-8000-000000000', account),
    'iss', 'http://127.0.0.1:55431/auth/v1', 'role', 'authenticated'
  )::text, true);
$$;
create function pg_temp.check_result(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Agency check failed: %', label; end if;
end;
$$;

insert into auth.users (id,email,email_confirmed_at,aud,role)
select concat('00000000-0000-4000-8000-000000000', n)::uuid, concat('phase0c-fixture-',n,'@example.invalid'),
  now(), 'authenticated','authenticated'
from (values ('101'),('102'),('103'),('104'),('105'),('106'),('107'),('108')) as fixture(n);

insert into public.broker_profiles (id,name,status) values
  ('00000000-0000-4000-8000-000000000111','Agency Alpha','active'),
  ('00000000-0000-4000-8000-000000000112','Agency Bravo','active');
update public.profiles set role='admin' where id='00000000-0000-4000-8000-000000000107';
update public.account_capabilities set broker_id='00000000-0000-4000-8000-000000000111',is_broker_staff=true
  where user_id='00000000-0000-4000-8000-000000000101';
update public.account_capabilities set broker_id='00000000-0000-4000-8000-000000000112',is_broker_staff=true
  where user_id in ('00000000-0000-4000-8000-000000000104','00000000-0000-4000-8000-000000000105');
update public.account_capabilities set can_sell=true where user_id='00000000-0000-4000-8000-000000000102';

insert into public.properties (id,title,slug,listing_type,area_unit,status,owner_id,broker_id) values
  ('00000000-0000-4000-8000-000000000121','Warehouse lease','phase0c-warehouse','lease','acre','live',
    '00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000111'),
  ('00000000-0000-4000-8000-000000000122','Agency industrial land','phase0c-industrial','sale','acre','pending',
    '00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000111'),
  ('00000000-0000-4000-8000-000000000123','Personal industrial land','phase0c-personal','sale','acre','pending',
    '00000000-0000-4000-8000-000000000102',null);
insert into public.enquiries (id,property_id,buyer_id,kind,message) values
  ('00000000-0000-4000-8000-000000000131','00000000-0000-4000-8000-000000000121',
    '00000000-0000-4000-8000-000000000106','enquiry','Warehouse fixture enquiry');
insert into public.verification_documents (property_id,doc_type,file_url) values
  ('00000000-0000-4000-8000-000000000122','Agency fixture','00000000-0000-4000-8000-000000000102/phase0c-title.pdf');

set local role authenticated;
select pg_temp.actor('107');
select public.agency_set_owner('00000000-0000-4000-8000-000000000111','00000000-0000-4000-8000-000000000101');
select public.agency_set_owner('00000000-0000-4000-8000-000000000112','00000000-0000-4000-8000-000000000104');
select pg_temp.actor('101');
select public.agency_create_invitation('phase0c-fixture-102@example.invalid',true);
select public.agency_create_invitation('phase0c-fixture-102@example.invalid',true);
select public.agency_create_invitation('phase0c-nonexistent@example.invalid',true);
select pg_temp.check_result(jsonb_array_length(public.agency_workspace()->'sent')=2,'duplicate pending requests are idempotent and unknown accounts are indistinguishable');
select pg_temp.check_result(not exists (select 1 from jsonb_array_elements(public.agency_workspace()->'sent') v where v->>'recipient_name' is not null),'pending requests never expose recipient existence');
select (elem->>'id') as invitation from jsonb_array_elements(public.agency_workspace()->'sent') elem limit 1 \gset
select pg_temp.actor('103');
select pg_temp.check_result(jsonb_array_length(public.agency_workspace()->'invites')=0,'wrong recipient cannot view an invitation');
do $$ begin
  begin perform public.agency_set_owner('00000000-0000-4000-8000-000000000111','00000000-0000-4000-8000-000000000103');
    raise exception 'A staff caller appointed an owner'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.actor('102');
select (public.agency_workspace()->'invites'->0->>'id') as invitation \gset
select pg_temp.check_result(not public.is_broker_staff_for('00000000-0000-4000-8000-000000000111'),'invite sends no privileges');
select pg_temp.check_result((select count(*)=0 from public.enquiries where id='00000000-0000-4000-8000-000000000131'),'pending invite cannot read lead');
select pg_temp.actor('103');
select set_config('plotss.fixture_invite', :'invitation', true) as ignored \gset
do $$ begin
  begin perform public.agency_decide_invitation(current_setting('plotss.fixture_invite')::uuid,'accept');
    raise exception 'Wrong recipient accepted'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.actor('102');
select pg_temp.check_result(public.agency_decide_invitation(:'invitation','accept')='accepted','intended recipient accepts');
select pg_temp.check_result(public.agency_decide_invitation(:'invitation','accept')='accepted','accept retry is safe');
select pg_temp.check_result(public.is_broker_staff_for('00000000-0000-4000-8000-000000000111'),'inventory scope is applied');
select pg_temp.check_result((select can_sell and can_buy from public.account_capabilities where user_id=public.current_plotss_account()),'personal capabilities retained');
select pg_temp.check_result((select count(*)=0 from public.enquiries where id='00000000-0000-4000-8000-000000000131'),'staff gain no unassigned leads');

select pg_temp.actor('101');
select public.agency_create_invitation('phase0c-fixture-103@example.invalid',false);
select pg_temp.actor('103');
select (public.agency_workspace()->'invites'->0->>'id') as invitation \gset
select pg_temp.check_result(public.agency_decide_invitation(:'invitation','decline')='declined','recipient declines');
select pg_temp.actor('101');
select public.agency_create_invitation('phase0c-fixture-103@example.invalid',false);
select pg_temp.actor('103');
select (public.agency_workspace()->'invites'->0->>'id') as invitation \gset
select pg_temp.actor('101');
select pg_temp.check_result(public.agency_decide_invitation(:'invitation','cancel')='cancelled','owner cancels');
select pg_temp.actor('103');
select pg_temp.check_result(public.agency_decide_invitation(:'invitation','accept')='cancelled','cancelled invitation cannot be accepted');
select pg_temp.actor('101');
select public.agency_create_invitation('phase0c-fixture-103@example.invalid',false);
reset role;
update plotss_agency.invitations set expires_at=now()-interval '1 day'
  where recipient_id='00000000-0000-4000-8000-000000000103' and status='pending';
set local role authenticated;
select pg_temp.actor('103');
select (public.agency_workspace()->'invites'->0->>'id') as invitation \gset
select pg_temp.check_result(public.agency_decide_invitation(:'invitation','accept')='expired','expired invitation cannot be accepted');
select pg_temp.actor('101');
select public.agency_create_invitation('phase0c-fixture-103@example.invalid',false);
select public.agency_create_invitation('phase0c-fixture-105@example.invalid',true);
select public.agency_create_invitation('phase0c-fixture-108@example.invalid',true);
select pg_temp.actor('105');
select (public.agency_workspace()->'invites'->0->>'id') as invitation \gset
select pg_temp.check_result(public.agency_decide_invitation(:'invitation','accept')='conflict','second agency cannot silently transfer staff');
select pg_temp.actor('103');
select (public.agency_workspace()->'invites'->0->>'id') as invitation \gset
select pg_temp.check_result(public.agency_decide_invitation(:'invitation','accept')='accepted','fresh invitation can be accepted');
select pg_temp.check_result(not public.is_broker_staff_for('00000000-0000-4000-8000-000000000111'),'assigned-only staff lack inventory permission');
select pg_temp.actor('101');
select pg_temp.check_result(public.agency_assign_enquiry('00000000-0000-4000-8000-000000000131','00000000-0000-4000-8000-000000000105',0)='unavailable','cannot assign outside agency');
select pg_temp.check_result(public.agency_assign_enquiry('00000000-0000-4000-8000-000000000131','00000000-0000-4000-8000-000000000102',0)='ok','owner assigns A1');
select pg_temp.actor('102');
select pg_temp.check_result((select count(*)=1 from public.plotss_lead_inbox('00000000-0000-4000-8000-000000000111')),'A1 reads only current assigned lead projection');
select pg_temp.actor('103');
select pg_temp.check_result((select count(*)=0 from public.plotss_lead_inbox('00000000-0000-4000-8000-000000000111')),'peer cannot read A1 contact');
do $$ begin
  begin perform public.agency_assign_enquiry('00000000-0000-4000-8000-000000000131',null,1);
    raise exception 'Peer reassigned lead'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.actor('101');
select pg_temp.check_result(public.agency_assign_enquiry('00000000-0000-4000-8000-000000000131','00000000-0000-4000-8000-000000000103',0)='conflict','stale assign version denied');
select pg_temp.check_result(public.agency_assign_enquiry('00000000-0000-4000-8000-000000000131','00000000-0000-4000-8000-000000000103',1)='ok','owner hands off to A2');
select pg_temp.actor('102');
select pg_temp.check_result((select count(*)=0 from public.enquiries where id='00000000-0000-4000-8000-000000000131'),'A1 loses access in the same session');
select pg_temp.actor('103');
select pg_temp.check_result((select count(*)=1 from public.enquiries where id='00000000-0000-4000-8000-000000000131'),'A2 sees contact');
select pg_temp.check_result(not public.can_read_listing_document('00000000-0000-4000-8000-000000000102/phase0c-title.pdf'),'a lead assignment does not grant title document access');
select pg_temp.actor('101');
select public.agency_change_membership('00000000-0000-4000-8000-000000000103','revoke');
select pg_temp.check_result((select assignee_id is null from public.enquiries where id='00000000-0000-4000-8000-000000000131'),'revocation returns enquiry to owner');
select pg_temp.actor('102');
select public.agency_change_membership('00000000-0000-4000-8000-000000000102','leave');
select pg_temp.check_result((select count(*)=1 from public.properties where id='00000000-0000-4000-8000-000000000123'),'departure retains personal listing');
select pg_temp.check_result((select count(*)=0 from public.properties where id='00000000-0000-4000-8000-000000000122'),'historic poster cannot restore agency listing access');
select pg_temp.check_result(not public.can_read_listing_document('00000000-0000-4000-8000-000000000102/phase0c-title.pdf'),'former uploader cannot read agency title document');
select pg_temp.actor('101');
do $$ begin
  begin perform public.agency_change_membership('00000000-0000-4000-8000-000000000101','leave');
    raise exception 'Final owner left'; exception when check_violation then null; end;
end $$;
select pg_temp.actor('106');
select pg_temp.check_result((select count(*)=1 from public.enquiries where id='00000000-0000-4000-8000-000000000131'),'buyer keeps own enquiry');
reset role;
update public.profiles set suspended_at=now() where id='00000000-0000-4000-8000-000000000101';
set local role authenticated;
select pg_temp.actor('108');
select (public.agency_workspace()->'invites'->0->>'id') as invitation \gset
select pg_temp.check_result(public.agency_decide_invitation(:'invitation','accept')='cancelled','suspended inviter leaves no usable invites');
reset role;
select pg_temp.check_result((select count(*)>=3 from plotss_agency.history where target_id='00000000-0000-4000-8000-000000000131'),'assignment history preserves handoffs');
rollback;
select 'Phase 0C agency and lead SQL assertions passed.';
