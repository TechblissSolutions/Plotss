begin;

create function public.marketplace_close_listing(listing uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.properties%rowtype; actor uuid := public.current_plotss_account();
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into p from public.properties where id = listing for update;
  if not found or not public.is_active_account() or not (
    public.is_admin()
    or (p.broker_id is null and p.owner_id = actor and exists (
      select 1 from public.account_capabilities where user_id = actor and can_sell
    ))
    or (p.broker_id is not null and public.is_broker_staff_for(p.broker_id))
  ) then raise insufficient_privilege; end if;
  if p.status = 'sold' then return true; end if;
  if p.status not in ('live','pending') then return false; end if;
  update public.properties set status = 'sold' where id = listing;
  return found;
end;
$$;

revoke all on function public.marketplace_close_listing(uuid) from public,anon;
grant execute on function public.marketplace_close_listing(uuid) to authenticated;
-- Listing authors use the guarded atomic writer. Staff and admins still use
-- their normal dashboard paths to change listings and moderate evidence.
revoke insert,update,delete on public.properties from anon,authenticated,public;

create function plotss_journey.require_available_save() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not public.marketplace_listing_available(new.property_id) then
    raise exception 'Listing is unavailable' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger journey_save_lock before insert on public.saved_listings
for each statement execute function plotss_agency.lock_changes();
create trigger journey_save_available before insert on public.saved_listings
for each row execute function plotss_journey.require_available_save();
revoke all on function plotss_journey.require_available_save() from public,anon,authenticated,service_role;

-- Owners cannot assign or expose an unlock-only event through a mutation.
create or replace function public.agency_assign_enquiry(lead uuid, assignee uuid, expected_version integer) returns text
language plpgsql security definer set search_path = '' as $$
declare item public.enquiries%rowtype; agency uuid;
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into item from public.enquiries where id = lead and kind = 'enquiry' for update;
  select broker_id into agency from public.properties where id = item.property_id;
  if not plotss_agency.member(agency, public.current_plotss_account(), true) then raise insufficient_privilege; end if;
  if item.assignment_version is distinct from expected_version or item.status = 'closed' then return 'conflict'; end if;
  if assignee is not null and not plotss_agency.member(agency, assignee) then return 'unavailable'; end if;
  if item.assignee_id is distinct from assignee then
    update public.enquiries set assignee_id = assignee, assignment_version = assignment_version + 1 where id = lead;
    perform plotss_agency.audit(agency, lead, 'assignment_changed', jsonb_build_object('assignee', item.assignee_id), jsonb_build_object('assignee', assignee));
  end if;
  return 'ok';
end;
$$;

notify pgrst, 'reload schema';
commit;
