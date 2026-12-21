begin;

create function plotss_journey.needs_assignee(item public.enquiries) returns boolean
language sql stable set search_path = '' as $$
  select item.status <> 'closed' or coalesce(
    item.visit_state in ('requested','confirmed','reconfirmation') and item.requested_start > statement_timestamp(), false
  );
$$;
revoke all on function plotss_journey.needs_assignee(public.enquiries) from public,anon,authenticated,service_role;

create or replace function plotss_agency.return_open_assignments(agency uuid, assignee uuid, action text)
returns void language plpgsql security definer set search_path = '' as $$
declare item record;
begin
  for item in
    select e.id, e.assignee_id, p.broker_id from public.enquiries e join public.properties p on p.id = e.property_id
    where p.broker_id is not null and (agency is null or p.broker_id = agency)
      and e.assignee_id is not null and (assignee is null or e.assignee_id = assignee)
      and plotss_journey.needs_assignee(e)
    for update of e
  loop
    update public.enquiries set assignee_id = null, assignment_version = assignment_version + 1 where id = item.id;
    perform plotss_agency.audit(item.broker_id, item.id, action,
      jsonb_build_object('assignee', item.assignee_id), jsonb_build_object('assignee', null));
  end loop;
end;
$$;

create or replace function public.agency_assign_enquiry(lead uuid, assignee uuid, expected_version integer) returns text
language plpgsql security definer set search_path = '' as $$
declare item public.enquiries%rowtype; agency uuid;
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into item from public.enquiries where id = lead and kind = 'enquiry' for update;
  select broker_id into agency from public.properties where id = item.property_id;
  if not plotss_agency.member(agency, public.current_plotss_account(), true) then raise insufficient_privilege; end if;
  if item.assignment_version is distinct from expected_version or not plotss_journey.needs_assignee(item) then return 'conflict'; end if;
  if assignee is not null and not plotss_agency.member(agency, assignee) then return 'unavailable'; end if;
  if item.assignee_id is distinct from assignee then
    update public.enquiries set assignee_id = assignee, assignment_version = assignment_version + 1 where id = lead;
    perform plotss_agency.audit(agency, lead, 'assignment_changed',
      jsonb_build_object('assignee', item.assignee_id), jsonb_build_object('assignee', assignee));
  end if;
  return 'ok';
end;
$$;

-- Re-read already unlocked contacts under the same live availability rule as a fresh unlock.
create function public.marketplace_unlocked_contacts()
returns table(property_id uuid, name text, phone text)
language sql stable security definer set search_path = '' as $$
  select c.property_id, c.name, c.phone from public.listing_contacts c
  where plotss_journey.can_buy() and public.marketplace_listing_available(c.property_id) and exists (
    select 1 from public.enquiries e where e.property_id = c.property_id and e.kind = 'unlock'
      and e.buyer_id = public.current_plotss_account()
  );
$$;
revoke all on function public.marketplace_unlocked_contacts() from public,anon,service_role;
grant execute on function public.marketplace_unlocked_contacts() to authenticated;

-- Later availability changes affect travel instructions for future visits.
-- The historical confirmation remains an appointment record.
create or replace function plotss_journey.visit_view(e public.enquiries, p public.properties) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',e.id,'type',e.request_type,'legacyDate',e.visit_date,'state',
    case when e.visit_state = 'confirmed' and e.requested_start > statement_timestamp()
      and not public.marketplace_listing_available(p.id) then 'reconfirmation'
      when e.request_type = 'legacy' and e.visit_date is not null then 'legacy_time' else e.visit_state end,
    'start',e.requested_start,'end',e.requested_end,'version',e.visit_version,'assignmentVersion',e.assignment_version,
    'available',public.marketplace_listing_available(p.id),'availability',case when p.status = 'sold' then
      case p.listing_type when 'rent' then 'Rented' when 'lease' then 'Leased' else 'Sold' end
      when public.marketplace_listing_available(p.id) then 'Available' else 'Availability needs reconfirmation' end,
    'changedAt',coalesce(e.visit_changed_at,e.created_at),'confirmedAt',e.confirmed_at,
    'elapsed',coalesce(e.requested_end <= statement_timestamp(),false));
$$;

notify pgrst, 'reload schema';
commit;
