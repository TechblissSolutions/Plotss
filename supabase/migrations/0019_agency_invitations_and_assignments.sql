begin;

alter table public.account_capabilities
  drop constraint broker_staff_must_can_buy,
  add column agency_role text not null default 'staff' check (agency_role in ('owner', 'staff')),
  add column agency_inventory boolean not null default false,
  add column agency_status text not null default 'revoked' check (agency_status in ('active', 'suspended', 'revoked'));

update public.account_capabilities c
set agency_status = 'active', agency_inventory = true,
    agency_role = case when b.user_id = c.user_id then 'owner' else 'staff' end
from public.broker_profiles b where c.is_broker_staff and c.broker_id = b.id;

create schema plotss_agency;
revoke all on schema plotss_agency from public, anon, authenticated, service_role;

create table plotss_agency.invitations (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.broker_profiles(id) on delete cascade,
  recipient_id uuid not null references plotss_identity.accounts(id) on delete cascade,
  inviter_id uuid not null references plotss_identity.accounts(id) on delete cascade,
  inventory boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default (clock_timestamp() + interval '7 days'),
  check (recipient_id <> inviter_id)
);
create unique index agency_pending_invitation on plotss_agency.invitations (agency_id, recipient_id) where status = 'pending';
create index agency_invitation_recipient on plotss_agency.invitations (recipient_id, created_at desc);

create table plotss_agency.history (
  id bigint generated always as identity primary key,
  actor_id uuid,
  agency_id uuid not null,
  target_id uuid not null,
  event text not null,
  previous jsonb not null default '{}',
  current jsonb not null default '{}',
  happened_at timestamptz not null default clock_timestamp()
);

create table plotss_agency.verified_clerk_contacts (
  account_id uuid primary key references plotss_identity.accounts(id) on delete cascade,
  address text not null
);
create index agency_clerk_contact_address on plotss_agency.verified_clerk_contacts(address);

create table plotss_agency.documents (
  object_name text primary key,
  agency_id uuid not null
);
insert into plotss_agency.documents (object_name, agency_id)
select d.file_url, (array_agg(distinct p.broker_id))[1]
from public.verification_documents d join public.properties p on p.id = d.property_id
where p.broker_id is not null and d.file_url is not null
group by d.file_url
having count(distinct p.broker_id) = 1;

alter table public.enquiries
  add column assignee_id uuid references plotss_identity.accounts(id) on delete set null,
  add column assignment_version integer not null default 0;
create index enquiries_current_assignee on public.enquiries (assignee_id) where assignee_id is not null;

-- Serialize agency transitions, including legacy admin capability updates. Use a
-- statement trigger so the lock precedes row locks on all supported write paths.
create function plotss_agency.lock_changes() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(9410, 19);
  return null;
end;
$$;
create trigger agency_capability_lock before insert or update or delete on public.account_capabilities
for each statement execute function plotss_agency.lock_changes();
create trigger agency_profile_lock before update of suspended_at, deleted_at on public.profiles
for each statement execute function plotss_agency.lock_changes();
create trigger agency_business_lock before update of status on public.broker_profiles
for each statement execute function plotss_agency.lock_changes();

create function plotss_agency.member(agency uuid, account uuid, owner_only boolean default false) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.account_capabilities c
    join public.profiles p on p.id = c.user_id
    join public.broker_profiles b on b.id = c.broker_id
    where b.id = agency and c.user_id = account and c.is_broker_staff and c.agency_status = 'active'
      and b.status = 'active' and p.deleted_at is null and p.suspended_at is null
      and (not owner_only or c.agency_role = 'owner')
  );
$$;

create or replace function public.is_broker_staff_for(target_broker uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select plotss_agency.member(target_broker, public.current_plotss_account()) and exists (
    select 1 from public.account_capabilities
    where user_id = public.current_plotss_account() and (agency_inventory or agency_role = 'owner')
  );
$$;

create function plotss_agency.enquiry_access(lead uuid, mutate boolean default false) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_active_account() and exists (
    select 1 from public.enquiries e join public.properties p on p.id = e.property_id
    where e.id = lead and (
      public.is_admin()
      or (not mutate and e.buyer_id = public.current_plotss_account())
      or (p.broker_id is null and p.owner_id = public.current_plotss_account())
      or (p.broker_id is not null and (
        plotss_agency.member(p.broker_id, public.current_plotss_account(), true)
        or (e.assignee_id = public.current_plotss_account()
          and plotss_agency.member(p.broker_id, public.current_plotss_account()))
      ))
    )
  );
$$;

-- Policies may call the narrow public wrapper. Clients cannot choose the actor.
create function public.can_read_enquiry(lead uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select plotss_agency.enquiry_access(lead);
$$;
revoke all on function public.can_read_enquiry(uuid) from public, anon, authenticated;
grant execute on function public.can_read_enquiry(uuid) to authenticated;
drop policy if exists enquiries_broker_staff on public.enquiries;
drop policy enquiries_read on public.enquiries;
create policy enquiries_read on public.enquiries for select to authenticated using (public.can_read_enquiry(id));

create function plotss_agency.audit(agency uuid, target uuid, action text, old_state jsonb, new_state jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into plotss_agency.history (actor_id, agency_id, target_id, event, previous, current)
  values (public.current_plotss_account(), agency, target, action, old_state, new_state);
$$;

create function plotss_agency.return_open_assignments(agency uuid, assignee uuid, action text)
returns void language plpgsql security definer set search_path = '' as $$
declare item record;
begin
  for item in
    select e.id, e.assignee_id, p.broker_id from public.enquiries e join public.properties p on p.id = e.property_id
    where p.broker_id is not null and (agency is null or p.broker_id = agency)
      and e.assignee_id is not null and (assignee is null or e.assignee_id = assignee)
      and e.status <> 'closed'
    for update of e
  loop
    update public.enquiries set assignee_id = null, assignment_version = assignment_version + 1 where id = item.id;
    perform plotss_agency.audit(item.broker_id, item.id, action, jsonb_build_object('assignee', item.assignee_id), jsonb_build_object('assignee', null));
  end loop;
end;
$$;

create function plotss_agency.normalize_member() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.broker_id is not null and new.broker_id is not null
      and old.broker_id <> new.broker_id and old.agency_status in ('active', 'suspended') then
    raise exception 'End the current membership before assigning another agency' using errcode = '23514';
  end if;
  if new.broker_id is null or (not new.is_broker_staff and new.agency_status <> 'suspended') then
    new.agency_status := 'revoked';
    new.agency_role := 'staff';
    new.agency_inventory := false;
    new.is_broker_staff := false;
  elsif new.is_broker_staff and new.agency_status = 'revoked' then
    new.agency_status := 'active';
    new.agency_inventory := true;
  end if;
  if tg_op = 'UPDATE' and old.agency_role = 'owner' and old.agency_status = 'active'
      and (new.broker_id is distinct from old.broker_id or new.agency_role <> 'owner' or new.agency_status <> 'active') then
    if exists (select 1 from public.broker_profiles where id = old.broker_id) and not exists (
      select 1 from public.account_capabilities c join public.profiles p on p.id = c.user_id
      where c.broker_id = old.broker_id and c.user_id <> old.user_id and c.agency_role = 'owner'
        and c.agency_status = 'active' and c.is_broker_staff and p.suspended_at is null and p.deleted_at is null
    ) then raise exception 'Assign a successor before removing the final owner' using errcode = '23514'; end if;
  end if;
  return new;
end;
$$;
create trigger agency_normalize_member before insert or update on public.account_capabilities
for each row execute function plotss_agency.normalize_member();

create function plotss_agency.member_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and row(old.broker_id, old.agency_role, old.agency_status, old.agency_inventory)
      is distinct from row(new.broker_id, new.agency_role, new.agency_status, new.agency_inventory) then
    if old.broker_id is not null and old.agency_status = 'active'
        and (new.agency_status <> 'active' or new.broker_id is distinct from old.broker_id) then
      perform plotss_agency.return_open_assignments(old.broker_id, old.user_id, 'assignment_returned');
      update plotss_agency.invitations set status = 'cancelled'
      where agency_id = old.broker_id and inviter_id = old.user_id and status = 'pending';
    end if;
    perform plotss_agency.audit(coalesce(new.broker_id, old.broker_id), new.user_id, 'membership_changed',
      jsonb_build_object('role', old.agency_role, 'status', old.agency_status, 'inventory', old.agency_inventory),
      jsonb_build_object('role', new.agency_role, 'status', new.agency_status, 'inventory', new.agency_inventory));
  end if;
  return null;
end;
$$;
create trigger agency_membership_changed after update on public.account_capabilities
for each row when (old.broker_id is not null or new.broker_id is not null) execute function plotss_agency.member_changed();

create function plotss_agency.suspension_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'profiles' then
    if (new.suspended_at is not null and old.suspended_at is null) or (new.deleted_at is not null and old.deleted_at is null) then
      perform plotss_agency.return_open_assignments(null, new.id, 'assignee_suspended');
      update plotss_agency.invitations set status = 'cancelled' where inviter_id = new.id and status = 'pending';
    end if;
  elsif new.status = 'suspended' and old.status <> 'suspended' then
    perform plotss_agency.return_open_assignments(new.id, null, 'agency_suspended');
    update plotss_agency.invitations set status = 'cancelled' where agency_id = new.id and status = 'pending';
  end if;
  return null;
end;
$$;
create trigger agency_profile_suspension after update of suspended_at, deleted_at on public.profiles
for each row execute function plotss_agency.suspension_changed();
create trigger agency_business_suspension after update of status on public.broker_profiles
for each row execute function plotss_agency.suspension_changed();

create function public.agency_create_invitation(address text, inventory boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.current_plotss_account();
  agency uuid;
  recipient uuid;
  created uuid;
begin
  perform pg_advisory_xact_lock(9410, 19);
  select broker_id into agency from public.account_capabilities where user_id = actor;
  if not plotss_agency.member(agency, actor, true) then raise insufficient_privilege; end if;
  if address is null or length(trim(address)) not between 3 and 320 or position('@' in address) = 0 then
    raise invalid_parameter_value;
  end if;
  select (array_agg(u.id))[1] into recipient
  from (
    select l.account_id as id from auth.users u join plotss_identity.links l
      on l.provider = 'supabase' and l.subject = u.id::text and l.revoked_at is null
    where lower(u.email) = lower(trim(address)) and u.email_confirmed_at is not null
    union
    select c.account_id from plotss_agency.verified_clerk_contacts c
    join plotss_identity.links l on l.provider = 'clerk' and l.account_id = c.account_id and l.revoked_at is null
    where c.address = lower(trim(address))
  ) u
  join public.profiles p on p.id = u.id and p.suspended_at is null and p.deleted_at is null
  having count(*) = 1;
  if recipient is null or recipient = actor then return; end if;
  if exists (select 1 from public.account_capabilities where user_id = recipient and broker_id = agency
     and agency_status in ('active', 'suspended')) then return; end if;
  update plotss_agency.invitations set status = 'expired'
  where agency_id = agency and recipient_id = recipient and status = 'pending' and expires_at <= clock_timestamp();
  insert into plotss_agency.invitations (agency_id, recipient_id, inviter_id, inventory)
  values (agency, recipient, actor, coalesce(inventory, false))
  on conflict (agency_id, recipient_id) where status = 'pending' do nothing returning id into created;
  if created is not null then
    perform plotss_agency.audit(agency, created, 'invited', '{}', jsonb_build_object('recipient', recipient, 'inventory', coalesce(inventory, false)));
  end if;
end;
$$;

create function public.agency_remember_clerk_email(account uuid, subject text, address text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if address is null or length(trim(address)) not between 3 and 320 or not exists (
    select 1 from plotss_identity.links l where l.account_id = account and l.subject = agency_remember_clerk_email.subject
      and l.provider = 'clerk' and l.revoked_at is null
  ) then raise insufficient_privilege; end if;
  insert into plotss_agency.verified_clerk_contacts (account_id, address) values (account, lower(trim(address)))
  on conflict (account_id) do update set address = excluded.address;
end;
$$;

create function public.agency_decide_invitation(invite uuid, decision text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.current_plotss_account();
  item plotss_agency.invitations%rowtype;
begin
  perform pg_advisory_xact_lock(9410, 19);
  if not public.is_active_account() or decision is null or decision not in ('accept', 'decline', 'cancel') then
    raise insufficient_privilege;
  end if;
  select * into item from plotss_agency.invitations where id = invite;
  if item.id is null or (decision = 'cancel' and not plotss_agency.member(item.agency_id, actor, true))
     or (decision <> 'cancel' and item.recipient_id <> actor) then raise insufficient_privilege; end if;
  if item.status <> 'pending' then return item.status; end if;
  if item.expires_at <= clock_timestamp() then
    update plotss_agency.invitations set status = 'expired' where id = item.id;
    perform plotss_agency.audit(item.agency_id, item.id, 'invitation_expired', '{"status":"pending"}', '{"status":"expired"}');
    return 'expired';
  end if;
  if decision = 'accept' then
    if not plotss_agency.member(item.agency_id, item.inviter_id, true) then return 'unavailable'; end if;
    if exists (select 1 from public.account_capabilities where user_id = actor and agency_status in ('active', 'suspended')) then
      return 'conflict';
    end if;
    update public.account_capabilities set broker_id = item.agency_id, is_broker_staff = true,
      agency_status = 'active', agency_role = 'staff', agency_inventory = item.inventory,
      is_broker_staff_activated_at = clock_timestamp() where user_id = actor;
    if not found then return 'unavailable'; end if;
    update public.profiles set broker_id = item.agency_id where id = actor;
  end if;
  update plotss_agency.invitations set status = case decision when 'accept' then 'accepted' when 'decline' then 'declined' else 'cancelled' end
    where id = item.id returning status into item.status;
  perform plotss_agency.audit(item.agency_id, item.id, 'invitation_decided', '{"status":"pending"}', jsonb_build_object('status', item.status));
  return item.status;
end;
$$;

create function public.agency_change_membership(target uuid, operation text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_plotss_account(); agency uuid;
begin
  perform pg_advisory_xact_lock(9410, 19);
  select broker_id into agency from public.account_capabilities where user_id = target and agency_status in ('active', 'suspended');
  if not public.is_active_account() or agency is null or operation is null or operation not in ('leave', 'revoke', 'suspend', 'restore')
     or (operation = 'leave' and target <> actor)
     or (operation <> 'leave' and not plotss_agency.member(agency, actor, true)) then raise insufficient_privilege; end if;
  if operation = 'restore' then
    update public.account_capabilities set agency_status = 'active', is_broker_staff = true
      where user_id = target and agency_status = 'suspended';
  elsif operation = 'suspend' then
    update public.account_capabilities set agency_status = 'suspended', is_broker_staff = false where user_id = target;
  else
    update public.account_capabilities set agency_status = 'revoked', is_broker_staff = false, broker_id = null where user_id = target;
    update public.profiles set broker_id = null where id = target;
  end if;
end;
$$;

create function public.agency_set_owner(agency uuid, successor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(9410, 19);
  if not public.is_admin() then raise insufficient_privilege; end if;
  if not plotss_agency.member(agency, successor) then raise invalid_parameter_value; end if;
  update public.account_capabilities set agency_role = 'owner', agency_inventory = true where user_id = successor;
  update public.account_capabilities set agency_role = 'staff'
    where broker_id = agency and user_id <> successor and agency_role = 'owner';
  update public.broker_profiles set user_id = successor where id = agency;
  update plotss_agency.invitations set status = 'cancelled'
    where agency_id = agency and inviter_id <> successor and status = 'pending';
end;
$$;

create function public.agency_assign_enquiry(lead uuid, assignee uuid, expected_version integer) returns text
language plpgsql security definer set search_path = '' as $$
declare item public.enquiries%rowtype; agency uuid;
begin
  perform pg_advisory_xact_lock(9410, 19);
  select * into item from public.enquiries where id = lead for update;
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

create function public.update_enquiry_status(lead uuid, next_status text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare old_status text; agency uuid;
begin
  perform pg_advisory_xact_lock(9410, 19);
  if next_status is null or next_status not in ('open','contacted','visit','closed')
     or not plotss_agency.enquiry_access(lead, true) then raise insufficient_privilege; end if;
  select e.status, p.broker_id into old_status, agency from public.enquiries e join public.properties p on p.id = e.property_id
    where e.id = lead for update of e;
  update public.enquiries set status = next_status, assignee_id = case
    when old_status = 'closed' and next_status <> 'closed' and assignee_id is not null
      and not plotss_agency.member(agency, assignee_id) then null else assignee_id end,
    assignment_version = assignment_version + 1 where id = lead;
  if agency is not null and old_status <> next_status then
    perform plotss_agency.audit(agency, lead, 'lead_status_changed', jsonb_build_object('status',old_status), jsonb_build_object('status',next_status));
  end if;
  return found;
end;
$$;

create function public.agency_workspace() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := public.current_plotss_account(); agency uuid; owner boolean;
begin
  if not public.is_active_account() then raise insufficient_privilege; end if;
  select broker_id into agency from public.account_capabilities where user_id = actor;
  owner := plotss_agency.member(agency, actor, true);
  return jsonb_build_object(
    'membership', (select jsonb_build_object('id', b.id, 'name', b.name, 'owner', owner, 'inventory', public.is_broker_staff_for(b.id), 'status', c.agency_status)
      from public.account_capabilities c join public.broker_profiles b on b.id = c.broker_id
      where c.user_id = actor and b.status = 'active' and c.agency_status in ('active', 'suspended')),
    'invites', coalesce((select jsonb_agg(to_jsonb(i)) from (
      select v.id, b.name as agency_name, p.full_name as inviter_name, v.inventory, v.expires_at,
        case when v.status = 'pending' and v.expires_at <= now() then 'expired' else v.status end as status
      from plotss_agency.invitations v join public.broker_profiles b on b.id = v.agency_id
      left join public.profiles p on p.id = v.inviter_id
      where v.recipient_id = actor order by v.created_at desc limit 40
    ) i), '[]'),
    'sent', case when owner then coalesce((select jsonb_agg(to_jsonb(i)) from (
      select v.id, p.full_name as recipient_name, v.inventory, v.expires_at,
        case when v.status = 'pending' and v.expires_at <= now() then 'expired' else v.status end as status
      from plotss_agency.invitations v join public.profiles p on p.id = v.recipient_id
      where v.agency_id = agency order by v.created_at desc limit 40
    ) i), '[]') else '[]'::jsonb end,
    'team', case when owner then coalesce((select jsonb_agg(to_jsonb(t)) from (
      select c.user_id as id, p.full_name as name, c.agency_role as role, c.agency_inventory as inventory,
        case when p.suspended_at is not null or p.deleted_at is not null then 'suspended' else c.agency_status end as status
      from public.account_capabilities c join public.profiles p on p.id = c.user_id
      where c.broker_id = agency and c.agency_status in ('active', 'suspended') order by c.agency_role, c.user_id
    ) t), '[]') else '[]'::jsonb end);
end;
$$;

create function public.plotss_lead_inbox(agency uuid default null)
returns table(id uuid, listing_id uuid, listing_title text, buyer_name text, buyer_phone text, message text,
  created_at timestamptz, kind text, visit_date date, status text, assignee_id uuid, assignee_name text, assignment_version integer)
language sql stable security definer set search_path = '' as $$
  select e.id, p.id, p.title, b.full_name, b.phone, e.message, e.created_at, e.kind, e.visit_date, e.status,
    e.assignee_id, a.full_name, e.assignment_version
  from public.enquiries e join public.properties p on p.id = e.property_id
  left join public.profiles b on b.id = e.buyer_id
  left join public.profiles a on a.id = e.assignee_id
  where p.broker_id is not distinct from agency and plotss_agency.enquiry_access(e.id, true)
    and ((agency is null and p.owner_id = public.current_plotss_account())
      or (agency is not null and plotss_agency.member(agency, public.current_plotss_account())))
  order by e.created_at desc, e.id limit 200;
$$;

create function plotss_agency.track_document() returns trigger
language plpgsql security definer set search_path = '' as $$
declare agency uuid;
begin
  select broker_id into agency from public.properties where id = new.property_id;
  if agency is not null and new.file_url is not null then
    insert into plotss_agency.documents (object_name, agency_id) values (new.file_url, agency)
    on conflict (object_name) do nothing;
  end if;
  return null;
end;
$$;
create trigger agency_document_attachment after insert or update of file_url, property_id on public.verification_documents
for each row execute function plotss_agency.track_document();

create function public.can_read_listing_document(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_active_account() and (public.is_admin() or case
    when exists (select 1 from plotss_agency.documents d where d.object_name = can_read_listing_document.object_name)
    then exists (select 1 from plotss_agency.documents d where d.object_name = can_read_listing_document.object_name and public.is_broker_staff_for(d.agency_id))
      and not exists (select 1 from public.verification_documents v join public.properties p on p.id = v.property_id
        where v.file_url = can_read_listing_document.object_name and p.broker_id is not null and not public.is_broker_staff_for(p.broker_id))
    else (storage.foldername(object_name))[1] = public.current_plotss_account()::text
      and not exists (select 1 from public.verification_documents v join public.properties p on p.id = v.property_id
        where v.file_url = can_read_listing_document.object_name and p.broker_id is not null)
    end);
$$;

drop policy "docs owner or admin read" on storage.objects;
create policy "authorized listing documents" on storage.objects for select to authenticated
using (bucket_id = 'listing-docs' and public.can_read_listing_document(name));

revoke all on all tables in schema plotss_agency from public, anon, authenticated, service_role;
revoke all on all functions in schema plotss_agency from public, anon, authenticated, service_role;
revoke all on function public.agency_create_invitation(text,boolean), public.agency_decide_invitation(uuid,text),
  public.agency_change_membership(uuid,text), public.agency_set_owner(uuid,uuid), public.agency_assign_enquiry(uuid,uuid,integer),
  public.update_enquiry_status(uuid,text), public.agency_workspace(), public.plotss_lead_inbox(uuid),
  public.can_read_listing_document(text), public.agency_remember_clerk_email(uuid,text,text) from public, anon, authenticated;
grant execute on function public.agency_create_invitation(text,boolean), public.agency_decide_invitation(uuid,text),
  public.agency_change_membership(uuid,text), public.agency_set_owner(uuid,uuid), public.agency_assign_enquiry(uuid,uuid,integer),
  public.update_enquiry_status(uuid,text), public.agency_workspace(), public.plotss_lead_inbox(uuid),
  public.can_read_listing_document(text) to authenticated;
grant execute on function public.agency_remember_clerk_email(uuid,text,text) to service_role;

notify pgrst, 'reload schema';
commit;
