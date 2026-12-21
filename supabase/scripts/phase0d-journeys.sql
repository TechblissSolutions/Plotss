begin;
create function pg_temp.assert(ok boolean, label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'Phase 0D assertion failed: %',label; end if; end $$;

create function pg_temp.actor(suffix text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('role','authenticated','iss','http://127.0.0.1:55431/auth/v1',
    'sub','00000000-0000-4000-8000-000000000'||suffix)::text,true);
end;
$$;

insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at)
select ('00000000-0000-4000-8000-000000000'||n)::uuid,
  'phase0d-sql-'||n||'@example.com',jsonb_build_object('full_name','Fixture '||n,'phone','+12025550123'),now()
from unnest(array['301','302','303','304','305','306','307']) n;
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000307';
insert into public.broker_profiles (id,user_id,name,status) values
 ('00000000-0000-4000-8000-000000000311','00000000-0000-4000-8000-000000000303','Warehouse agency','active'),
 ('00000000-0000-4000-8000-000000000312','00000000-0000-4000-8000-000000000306','Peer agency','active');
update public.account_capabilities set is_broker_staff = true, agency_status = 'active', agency_role = 'staff',
 broker_id = '00000000-0000-4000-8000-000000000311'
where user_id in ('00000000-0000-4000-8000-000000000303','00000000-0000-4000-8000-000000000304','00000000-0000-4000-8000-000000000305');
update public.account_capabilities set is_broker_staff = true, agency_status = 'active',
 broker_id = '00000000-0000-4000-8000-000000000312'
where user_id = '00000000-0000-4000-8000-000000000306';
update public.account_capabilities set can_sell = true where user_id = '00000000-0000-4000-8000-000000000302';

insert into public.properties (id,title,slug,listing_type,area_unit,area_value,price,asking_basis,billing_period,chargeable_area_sqft,status,owner_id,broker_id)
values
 ('00000000-0000-4000-8000-000000000321','Fixture warehouse','phase0d-sql-warehouse','rent','sqft',20000,25,'per_sqft','month',20000,'live','00000000-0000-4000-8000-000000000303','00000000-0000-4000-8000-000000000311'),
 ('00000000-0000-4000-8000-000000000322','Fixture land','phase0d-sql-land','sale','acre',2,40000000,'total',null,null,'live','00000000-0000-4000-8000-000000000302',null),
 ('00000000-0000-4000-8000-000000000323','Expired fixture','phase0d-sql-expired','lease','sqft',20000,450000,'total','month',null,'live','00000000-0000-4000-8000-000000000302',null);
update public.properties set available_until = now() - interval '1 day' where id = '00000000-0000-4000-8000-000000000323';
insert into public.listing_contacts (property_id,name,phone) values
 ('00000000-0000-4000-8000-000000000321','Fixture owner','+12025550124'),
 ('00000000-0000-4000-8000-000000000322','Fixture seller','+12025550125');

set local role authenticated;
select pg_temp.actor('307');
select public.agency_set_owner('00000000-0000-4000-8000-000000000311','00000000-0000-4000-8000-000000000303');
select pg_temp.actor('301');
select pg_temp.assert(public.marketplace_reveal_contact('00000000-0000-4000-8000-000000000321')->>'code' = 'ok','buyer reveal');
select pg_temp.assert(public.marketplace_reveal_contact('00000000-0000-4000-8000-000000000323')->>'code' = 'unavailable','expired contact denied');
select pg_temp.assert((select count(*)=1 from public.marketplace_unlocked_contacts()),'buyer can revisit available unlocked contact');
select pg_temp.actor('303');
select pg_temp.assert((select count(*)=0 from public.marketplace_unlocked_contacts()),'other account cannot read the unlock');
select pg_temp.assert((select count(*)=0 from public.enquiries where kind='unlock'),'owner cannot read unlock identity');
select pg_temp.assert((select count(*)=0 from public.plotss_lead_inbox('00000000-0000-4000-8000-000000000311')),'unlock absent in recipient inbox');

select pg_temp.actor('301');
select (now() + interval '2 days')::text as starts, (now() + interval '2 days 1 hour')::text as ends \gset
select public.marketplace_submit_enquiry('00000000-0000-4000-8000-000000000321',
 '00000000-0000-4000-8000-000000000331','visit','Warehouse visit',0,:'starts',:'ends',true)->>'id' as lead \gset
select pg_temp.assert((public.marketplace_submit_enquiry('00000000-0000-4000-8000-000000000321',
 '00000000-0000-4000-8000-000000000331','visit','Warehouse visit',0,:'starts',:'ends',true)->>'replayed')::boolean,'same request safely reconciles');
select pg_temp.assert(public.marketplace_submit_enquiry('00000000-0000-4000-8000-000000000321',
 '00000000-0000-4000-8000-000000000331','visit','Different request',0,:'starts',:'ends',true)->>'code'='reused','mismatched reuse denied');
select pg_temp.assert((select count(*)=1 from public.enquiries where request_type='visit'),'exactly one visit');
select pg_temp.assert((select count(*)=1 from public.notifications where title='Site visit update'),'exactly one initial notice');
select pg_temp.assert((select result->'originalTerms'->>'amount'='25' from public.marketplace_buyer_enquiries() result),'asking terms captured');
select pg_temp.assert(public.marketplace_submit_enquiry('00000000-0000-4000-8000-000000000321',
 '00000000-0000-4000-8000-000000000335','callback','No consent',0,null,null,false)->>'code'='invalid','callback requires consent');
select pg_temp.assert(public.marketplace_submit_enquiry('00000000-0000-4000-8000-000000000321',
 '00000000-0000-4000-8000-000000000336','visit','Past visit',0,now()-interval '1 hour',now(),true)->>'code'='time_invalid','past visit denied');
select public.marketplace_submit_enquiry('00000000-0000-4000-8000-000000000321',
 '00000000-0000-4000-8000-000000000337','callback','Please call back',0,null,null,true)->>'id' as callback \gset

select pg_temp.actor('303');
select pg_temp.assert((select buyer_phone is not null from public.plotss_lead_inbox('00000000-0000-4000-8000-000000000311') where id=:'callback'),'explicit callback grants scoped contact');
select pg_temp.assert(public.agency_assign_enquiry(:'lead','00000000-0000-4000-8000-000000000304',0)='ok','assign without granting inventory');
select pg_temp.actor('304');
select pg_temp.assert(not public.is_broker_staff_for('00000000-0000-4000-8000-000000000311'),'visit assignee lacks inventory');
select pg_temp.assert(public.marketplace_change_visit(:'lead','confirm',0,1,:'starts',:'ends')->>'code'='invalid','recipient cannot supply a different slot');
select pg_temp.assert(public.marketplace_change_visit(:'lead','confirm',0,1)->>'state'='confirmed','eligible assignee confirms exact slot');
select pg_temp.assert((select requested_start=:'starts' and confirmed_by=public.current_plotss_account() from public.enquiries where id=:'lead'),'confirmed actor and instant');
select pg_temp.actor('305');
select pg_temp.assert((select count(*)=0 from public.enquiries where id=:'lead'),'peer cannot read lead');
select pg_temp.actor('306');
select pg_temp.assert((select count(*)=0 from public.marketplace_visit_details(array[:'lead'::uuid,:'callback'::uuid])),'other agency has no appointment data');
select pg_temp.actor('303');
select pg_temp.assert(public.agency_assign_enquiry(:'lead','00000000-0000-4000-8000-000000000305',1)='ok','reassign visit');
select pg_temp.actor('304');
select pg_temp.assert((select count(*)=0 from public.enquiries where id=:'lead'),'old assignee loses access');
select pg_temp.actor('305');
select pg_temp.assert((select visit_state='confirmed' from public.enquiries where id=:'lead'),'handover preserves confirmed visit');
select public.update_enquiry_status(:'lead','closed');
select pg_temp.actor('303');
select public.agency_change_membership('00000000-0000-4000-8000-000000000305','revoke');
select pg_temp.assert((select assignee_id is null and visit_state='confirmed' and assignment_version=4 from public.enquiries where id=:'lead'),'future visit returns to owner despite closed sales stage');
select pg_temp.assert(public.agency_assign_enquiry(:'lead','00000000-0000-4000-8000-000000000304',4)='ok','owner can hand off the future visit after internal closure');
select pg_temp.actor('301');
select pg_temp.assert(public.marketplace_change_visit(:'lead','revise',0,null,:'starts',:'ends')->>'code'='conflict','stale revision refused');
select pg_temp.assert(public.marketplace_change_visit(:'lead','revise',1,null,now()+interval '4 days',now()+interval '4 days 1 hour')->>'state'='requested','revision releases old confirmation');
select pg_temp.actor('304');
select pg_temp.assert(public.marketplace_change_visit(:'lead','confirm',2,5)->>'state'='confirmed','confirm revised slot');

reset role;
update public.properties set price = 30, status = 'pending' where id = '00000000-0000-4000-8000-000000000321';
set local role authenticated;
select pg_temp.actor('301');
select pg_temp.assert((select result->>'state'='reconfirmation' and result->'originalTerms'->>'amount'='25'
 from public.marketplace_buyer_enquiries() result where result->>'id'=:'lead'),'temporary moderation releases travel confirmation and keeps price');
reset role;
select pg_temp.actor('307');
update public.properties set status = 'live' where id = '00000000-0000-4000-8000-000000000321';
set local role authenticated;
select pg_temp.actor('301');
select pg_temp.assert(public.marketplace_submit_enquiry('00000000-0000-4000-8000-000000000321',
 '00000000-0000-4000-8000-000000000333','callback','Stale displayed price',0,null,null,true)->>'code'='terms_changed','stale asking terms cannot be submitted');
select pg_temp.assert((select result->'currentTerms'->>'amount'='30' and result->'originalTerms'->>'amount'='25'
 from public.marketplace_buyer_enquiries() result where result->>'id'=:'lead'),'approved new and original prices remain distinct');
reset role;
insert into public.enquiries(id,buyer_id,property_id,kind,message,request_type,contact_shared_at,visit_state,
 requested_start,requested_end,confirmed_at,confirmed_by)
values ('00000000-0000-4000-8000-000000000338','00000000-0000-4000-8000-000000000301',
 '00000000-0000-4000-8000-000000000321','enquiry','Past synthetic confirmation','visit',now()-interval '3 days',
 'confirmed',now()-interval '1 day 1 hour',now()-interval '1 day',now()-interval '2 days','00000000-0000-4000-8000-000000000303');
set local role authenticated;
select pg_temp.actor('303');
select pg_temp.assert(public.marketplace_close_listing('00000000-0000-4000-8000-000000000321'),'owner closes warehouse');
select pg_temp.assert(public.marketplace_close_listing('00000000-0000-4000-8000-000000000321'),'closure retry is safe');
select pg_temp.actor('301');
select pg_temp.assert((select result->>'state'='cancelled' and result->>'availability'='Rented'
 from public.marketplace_buyer_enquiries() result where result->>'id'=:'lead'),'future visit cancelled with rental label');
select pg_temp.assert((select result->'history'->5->>'reason'='The property was rented.'
 from public.marketplace_buyer_enquiries() result where result->>'id'=:'lead'),'buyer reads exact closure event');
select pg_temp.assert(public.marketplace_reveal_contact('00000000-0000-4000-8000-000000000321')->>'code'='unavailable','previous unlock cannot disclose closed owner contact');
select pg_temp.assert((select count(*)=0 from public.marketplace_unlocked_contacts()),'dashboard contact read respects closure');
select pg_temp.assert((select result->>'state'='confirmed' and (result->>'elapsed')::boolean
 from public.marketplace_buyer_enquiries() result where result->>'id'='00000000-0000-4000-8000-000000000338'),'past confirmation remains historical after closure');
reset role;
select pg_temp.assert((select count(*)=1 from plotss_journey.visit_events where enquiry_id=:'lead' and state='cancelled'),'closure emits one cancellation');
select pg_temp.assert((select count(*)=1 from plotss_journey.price_history where property_id='00000000-0000-4000-8000-000000000321' and terms->>'amount'='25'),'published historical price preserved');

update public.properties set available_until = now() + interval '7 days' where id = '00000000-0000-4000-8000-000000000323';
select terms_version as lease_terms from public.properties where id = '00000000-0000-4000-8000-000000000323' \gset
set local role authenticated;
select pg_temp.actor('301');
select public.marketplace_submit_enquiry('00000000-0000-4000-8000-000000000322',
 '00000000-0000-4000-8000-000000000343','visit','Sale visit',0,:'starts',:'ends',true)->>'id' as sale_visit \gset
select pg_temp.assert(public.marketplace_change_visit(:'sale_visit','revise',0,null,now()+interval '3 days',now()+interval '3 days 1 hour')->>'state'='requested','buyer can revise a pending visit');
select public.marketplace_submit_enquiry('00000000-0000-4000-8000-000000000323',
 '00000000-0000-4000-8000-000000000344','visit','Lease visit',:lease_terms,:'starts',:'ends',true) as lease_submission \gset
select pg_temp.assert(:'lease_submission'::jsonb->>'code'='ok','buyer can request a published lease visit');
select :'lease_submission'::jsonb->>'id' as lease_visit \gset
select pg_temp.actor('302');
select pg_temp.assert(public.marketplace_change_visit(:'sale_visit','decline',1,0,null,null,'slot_unavailable')->>'state'='declined','seller can decline a revised request');
select pg_temp.assert(public.marketplace_change_visit(:'lease_visit','confirm',0,0)->>'state'='confirmed','seller confirms the exact lease window');
reset role;
update public.profiles set suspended_at = now() where id = '00000000-0000-4000-8000-000000000302';
set local role authenticated;
select pg_temp.actor('301');
select pg_temp.assert((select result->>'state'='declined' and exists (select 1 from jsonb_array_elements(result->'history') as event where event->>'reason'='The requested time is unavailable.')
 from public.marketplace_buyer_enquiries() result where result->>'id'=:'sale_visit'),'buyer sees only the public decline reason');
select pg_temp.assert((select result->>'state'='reconfirmation' and result->>'available'='false'
 from public.marketplace_buyer_enquiries() result where result->>'id'=:'lease_visit'),'suspension releases a future lease visit');
select pg_temp.assert(public.marketplace_reveal_contact('00000000-0000-4000-8000-000000000323')->>'code'='unavailable','suspension denies new contact');
reset role;
update public.profiles set suspended_at = null where id = '00000000-0000-4000-8000-000000000302';
set local role authenticated;
select pg_temp.actor('302');
select pg_temp.assert(public.marketplace_change_visit(:'lease_visit','confirm',2,0)->>'state'='confirmed','restored owner explicitly reconfirms');
select pg_temp.assert(public.marketplace_close_listing('00000000-0000-4000-8000-000000000323'),'lease closure persists');
select pg_temp.actor('301');
select pg_temp.assert((select result->>'state'='cancelled' and result->>'availability'='Leased' from public.marketplace_buyer_enquiries() result
 where result->>'id'=:'lease_visit'),'lease closure cancels the reconfirmed visit with a Leased label');
reset role;

create function pg_temp.reject_test_contact() returns trigger language plpgsql as $$
begin
  if new.phone = '+919000000099' then raise check_violation; end if;
  return new;
end;
$$;
create trigger fixture_contact_failure before insert on public.listing_contacts
for each row execute function pg_temp.reject_test_contact();

do $$
declare fixture jsonb;
begin
  select jsonb_build_object('title','Atomic fixture','slug','phase0d-atomic','listing_type','sale',
    'category_id',(select id from public.categories limit 1),'city_id',(select id from public.cities where active limit 1),
    'price',400000,'area_value',1,'area_unit','acre','asking_basis','total') into fixture;
  begin
    perform public.marketplace_save_listing('00000000-0000-4000-8000-000000000302',null,
      '00000000-0000-4000-8000-000000000341',fixture,'+919000000099');
    raise exception 'Fixture contact failure did not stop the listing';
  exception when check_violation then null;
  end;
  perform pg_temp.assert(not exists(select 1 from public.properties where slug='phase0d-atomic'),
    'contact failure rolled back the listing and all references');
  begin
    perform public.marketplace_save_listing('00000000-0000-4000-8000-000000000302',null,
      '00000000-0000-4000-8000-000000000342',fixture,'+919000000098',
      array['http://127.0.0.1:55431/storage/v1/object/public/listing-photos/00000000-0000-4000-8000-000000000302/listing-00000000-0000-4000-8000-000000000342/missing.png']);
    raise exception 'Missing upload was attached';
  exception when check_violation then null;
  end;
  perform pg_temp.assert(not exists(select 1 from public.properties where slug='phase0d-atomic'),'failed upload left no listing');
end;
$$;
rollback;
select 'Phase 0D enquiry, consent, availability and asking-terms SQL assertions passed.';
