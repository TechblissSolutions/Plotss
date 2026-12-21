begin;

alter table plotss_agency.invitations alter column recipient_id drop not null,
  add column request_address text;
create unique index agency_pending_invitation_address on plotss_agency.invitations(agency_id, request_address)
where status = 'pending' and request_address is not null;

-- Persist a pending request for unavailable addresses too. Owner-facing
-- responses and pending rows cannot be used to enumerate Plotss accounts.
create or replace function public.agency_create_invitation(address text, inventory boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.current_plotss_account();
  agency uuid;
  recipient uuid;
  normalized text := lower(trim(address));
  created uuid;
begin
  perform pg_advisory_xact_lock(9410, 19);
  select broker_id into agency from public.account_capabilities where user_id = actor;
  if not plotss_agency.member(agency, actor, true) then raise insufficient_privilege; end if;
  if normalized is null or length(normalized) not between 3 and 320 or position('@' in normalized) = 0
      or normalized ~ '[[:space:][:cntrl:]]' then raise invalid_parameter_value; end if;
  select (array_agg(u.id))[1] into recipient from (
    select l.account_id as id from auth.users u join plotss_identity.links l
      on l.provider = 'supabase' and l.subject = u.id::text and l.revoked_at is null
    where lower(u.email) = normalized and u.email_confirmed_at is not null
    union
    select c.account_id from plotss_agency.verified_clerk_contacts c
    join plotss_identity.links l on l.provider = 'clerk' and l.account_id = c.account_id and l.revoked_at is null
    where c.address = normalized
  ) u join public.profiles p on p.id = u.id and p.suspended_at is null and p.deleted_at is null
  having count(*) = 1;

  update plotss_agency.invitations set status = 'expired', request_address = null
  where agency_id = agency and (recipient_id = recipient or request_address = normalized)
    and status = 'pending' and expires_at <= clock_timestamp();
  if recipient = actor or exists (
    select 1 from public.account_capabilities where user_id = recipient and broker_id = agency and agency_status in ('active', 'suspended')
  ) or exists (
    select 1 from plotss_agency.invitations where agency_id = agency and recipient_id = recipient and status = 'pending'
  ) then recipient := null; end if;
  insert into plotss_agency.invitations (agency_id, recipient_id, inviter_id, inventory, request_address)
  values (agency, recipient, actor, coalesce(inventory, false), normalized)
  on conflict do nothing returning id into created;
  if created is not null then
    perform plotss_agency.audit(agency, created, 'invited', '{}', jsonb_build_object('inventory', coalesce(inventory, false)));
  end if;
end;
$$;

-- The private request address is needed only while an invitation is pending.
create function plotss_agency.clear_request_address() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> 'pending' then new.request_address := null; end if;
  return new;
end;
$$;
create trigger agency_clear_invitation_address before update of status on plotss_agency.invitations
for each row execute function plotss_agency.clear_request_address();
revoke all on function plotss_agency.clear_request_address() from public, anon, authenticated, service_role;

do $$
begin
  execute replace(pg_get_functiondef('public.agency_workspace()'::regprocedure),
    'p.full_name as recipient_name',
    'case when v.status in (''accepted'', ''declined'') then p.full_name end as recipient_name');
  execute replace(pg_get_functiondef('public.agency_workspace()'::regprocedure),
    'join public.profiles p on p.id = v.recipient_id',
    'left join public.profiles p on p.id = v.recipient_id');
  execute replace(pg_get_functiondef('public.agency_decide_invitation(uuid,text)'::regprocedure),
    'item.recipient_id <> actor', 'item.recipient_id is distinct from actor');
end;
$$;

notify pgrst, 'reload schema';
commit;
