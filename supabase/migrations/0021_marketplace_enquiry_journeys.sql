begin;

alter table public.properties
  add column asking_basis text check (asking_basis in ('total','per_sqft')),
  add column billing_period text check (billing_period in ('month','year')),
  add column chargeable_area_sqft numeric check (chargeable_area_sqft > 0),
  add column available_until timestamptz,
  add column terms_version bigint not null default 0,
  add constraint asking_period_requires_rental check (listing_type <> 'sale' or billing_period is null);

alter table public.enquiries
  add column request_type text not null default 'legacy' check (request_type in ('legacy','callback','visit')),
  add column contact_shared_at timestamptz,
  add column visit_state text check (visit_state in ('requested','confirmed','declined','cancelled','reconfirmation')),
  add column requested_start timestamptz,
  add column requested_end timestamptz,
  add column visit_version integer not null default 0,
  add column visit_changed_at timestamptz,
  add column confirmed_at timestamptz,
  add column confirmed_by uuid references public.profiles(id) on delete set null,
  add column original_terms jsonb,
  add constraint valid_structured_visit check (
    (request_type <> 'visit' and requested_start is null and requested_end is null and visit_state is null)
    or (request_type = 'visit' and requested_start is not null and requested_end > requested_start and visit_state is not null)
  );

create schema plotss_journey;
revoke all on schema plotss_journey from public, anon, authenticated, service_role;

create table plotss_journey.submissions (
  actor_id uuid references public.profiles(id) on delete cascade,
  submission_id uuid,
  payload jsonb not null,
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  primary key (actor_id, submission_id)
);
create table plotss_journey.visit_events (
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  version integer not null,
  actor_id uuid references public.profiles(id) on delete set null,
  state text not null,
  reason text,
  starts_at timestamptz,
  ends_at timestamptz,
  happened_at timestamptz not null default clock_timestamp(),
  primary key (enquiry_id, version)
);
create table plotss_journey.price_history (
  property_id uuid not null references public.properties(id) on delete cascade,
  terms_version bigint not null,
  terms jsonb not null,
  superseded_at timestamptz not null default clock_timestamp(),
  primary key (property_id, terms_version)
);

create index enquiries_buyer_journey on public.enquiries (buyer_id, created_at desc) where kind = 'enquiry';
create index enquiries_property_open_visit on public.enquiries (property_id, requested_start)
  where visit_state in ('requested','confirmed','reconfirmation');

create or replace function public.marketplace_listing_available(listing_id uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.properties p
    where p.id = listing_id and p.status = 'live'
      and (p.available_until is null or p.available_until > statement_timestamp())
      and (p.broker_id is null or exists (
        select 1 from public.broker_profiles b where b.id = p.broker_id and b.status = 'active'
      ))
      and (p.broker_id is not null or p.owner_id is null or exists (
        select 1 from public.profiles o where o.id = p.owner_id and o.deleted_at is null and o.suspended_at is null
      ))
  );
$$;

create function plotss_journey.terms(p public.properties) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('type',p.listing_type,'amount',p.price,'basis',coalesce(p.asking_basis,
    case when p.listing_type = 'sale' then 'total' else 'unknown' end),
    'period',p.billing_period,'chargeable_sqft',p.chargeable_area_sqft,'version',p.terms_version);
$$;

create function plotss_journey.record_terms_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.terms_version := old.terms_version;
  if row(new.price,new.listing_type,new.asking_basis,new.billing_period,new.chargeable_area_sqft,new.area_value,new.area_unit)
      is distinct from row(old.price,old.listing_type,old.asking_basis,old.billing_period,old.chargeable_area_sqft,old.area_value,old.area_unit)
      or new.status is distinct from old.status or new.available_until is distinct from old.available_until then
    if old.status = 'live' then
      insert into plotss_journey.price_history (property_id,terms_version,terms)
        values (old.id,old.terms_version,plotss_journey.terms(old)) on conflict do nothing;
    end if;
    new.terms_version := old.terms_version + 1;
  end if;
  return new;
end;
$$;
-- Use the agency lock first so reassignment, suspensions, acceptance and closure serialize.
create trigger journey_property_lock before update or delete on public.properties
for each statement execute function plotss_agency.lock_changes();
create trigger journey_terms_version before update on public.properties
for each row execute function plotss_journey.record_terms_change();

create or replace function plotss_agency.enquiry_access(lead uuid, mutate boolean default false) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_active_account() and exists (
    select 1 from public.enquiries e join public.properties p on p.id = e.property_id
    where e.id = lead and (
      (not mutate and e.buyer_id = public.current_plotss_account())
      or (e.kind = 'enquiry' and (
        public.is_admin()
        or (p.broker_id is null and p.owner_id = public.current_plotss_account())
        or (p.broker_id is not null and (
          plotss_agency.member(p.broker_id, public.current_plotss_account(), true)
          or (e.assignee_id = public.current_plotss_account()
            and plotss_agency.member(p.broker_id, public.current_plotss_account()))
        ))
      ))
    )
  );
$$;

-- The historical admin policy also grants SELECT and would bypass the new privacy decision.
drop policy if exists enquiries_admin on public.enquiries;
revoke insert, update, delete on public.enquiries from authenticated, anon, public;

create function plotss_journey.can_buy() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_active_account() and exists (
    select 1 from public.account_capabilities c where c.user_id = public.current_plotss_account() and c.can_buy
  );
$$;

create function public.marketplace_reveal_contact(listing uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_plotss_account(); contact public.listing_contacts%rowtype; quota integer;
begin
  perform pg_advisory_xact_lock(9410,19);
  if not plotss_journey.can_buy() then raise insufficient_privilege; end if;
  if not public.marketplace_listing_available(listing) then return jsonb_build_object('code','unavailable'); end if;
  select * into contact from public.listing_contacts where property_id = listing;
  if not found or nullif(contact.phone,'') is null then return jsonb_build_object('code','unavailable'); end if;
  if not exists (select 1 from public.enquiries where property_id = listing and buyer_id = actor and kind = 'unlock') then
    select coalesce(case when value->>'unlockLimitPerDay' ~ '^[0-9]{1,4}$'
      then (value->>'unlockLimitPerDay')::integer end,20) into quota from public.site_settings where key = 'features';
    if (select count(*) from public.enquiries where buyer_id = actor and kind = 'unlock'
        and created_at >= clock_timestamp() - interval '24 hours') >= coalesce(quota,20) then
      return jsonb_build_object('code','limit');
    end if;
    insert into public.enquiries (property_id,buyer_id,kind,message) values (listing,actor,'unlock','Contact unlocked');
  end if;
  return jsonb_build_object('code','ok','name',contact.name,'phone',contact.phone,'ownerType',contact.owner_type);
end;
$$;

create function plotss_journey.valid_window(starts timestamptz, ends timestamptz) returns boolean
language sql volatile set search_path = '' as $$
  select coalesce(starts > clock_timestamp() and starts <= clock_timestamp() + interval '365 days'
    and ends >= starts + interval '15 minutes' and ends <= starts + interval '1 day',false);
$$;

create function plotss_journey.visit_event(item public.enquiries, actor uuid, reason text) returns void
language plpgsql set search_path = '' as $$
begin
  insert into plotss_journey.visit_events (enquiry_id,version,actor_id,state,reason,starts_at,ends_at)
  values (item.id,item.visit_version,actor,item.visit_state,reason,item.requested_start,item.requested_end);
  insert into public.notifications (user_id,title,body,link)
  values (item.buyer_id,'Site visit update',case item.visit_state
    when 'requested' then 'Visit requested. Waiting for confirmation.'
    when 'confirmed' then 'Your requested visit time was confirmed.'
    when 'declined' then 'Your visit request was declined.'
    when 'cancelled' then 'Your visit is cancelled.'
    else 'Availability needs reconfirmation.' end,'/dashboard/buyer#enquiries');
end;
$$;

create function public.marketplace_submit_enquiry(listing uuid, submission uuid, request text, note text,
  terms_version bigint, starts timestamptz default null, ends timestamptz default null, consent boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_plotss_account(); p public.properties%rowtype; item public.enquiries%rowtype;
  prior plotss_journey.submissions%rowtype; payload jsonb; cleaned text := trim(coalesce(note,''));
begin
  perform pg_advisory_xact_lock(9410,19);
  if not plotss_journey.can_buy() then raise insufficient_privilege; end if;
  if submission is null or request is null or request not in ('callback','visit')
      or length(cleaned) not between 3 and 1000 or consent is distinct from true then
    return jsonb_build_object('code','invalid');
  end if;
  payload := jsonb_build_object('listing',listing,'request',request,'note',cleaned,
    'version',terms_version,'starts',starts,'ends',ends);
  select * into prior from plotss_journey.submissions where actor_id = actor and submission_id = submission;
  if found then
    if prior.payload <> payload then return jsonb_build_object('code','reused'); end if;
    return (select jsonb_build_object('code','ok','id',id,'state',visit_state,'replayed',true)
      from public.enquiries where id = prior.enquiry_id);
  end if;
  select * into p from public.properties where id = listing for update;
  if not found or not public.marketplace_listing_available(listing) then return jsonb_build_object('code','unavailable'); end if;
  if p.terms_version is distinct from terms_version then
    return jsonb_build_object('code','terms_changed','terms',plotss_journey.terms(p));
  end if;
  if (request = 'visit' and not plotss_journey.valid_window(starts,ends))
    or (request = 'callback' and (starts is not null or ends is not null)) then
    return jsonb_build_object('code','time_invalid');
  end if;
  if (select count(*) from public.enquiries where buyer_id = actor and kind = 'enquiry'
      and created_at >= clock_timestamp() - interval '24 hours') >= 10 then
    return jsonb_build_object('code','limit');
  end if;
  if not exists (select 1 from public.profiles where id = actor and nullif(trim(phone),'') is not null) then
    return jsonb_build_object('code','phone_required');
  end if;
  insert into public.enquiries (buyer_id,property_id,kind,message,request_type,contact_shared_at,visit_state,
    requested_start,requested_end,visit_date,visit_changed_at,original_terms)
  values (actor,listing,'enquiry',cleaned,request,clock_timestamp(),case when request = 'visit' then 'requested' end,
    starts,ends,(starts at time zone 'Asia/Kolkata')::date,clock_timestamp(),
    plotss_journey.terms(p) || jsonb_build_object('seen_at',clock_timestamp())) returning * into item;
  insert into plotss_journey.submissions values (actor,submission,payload,item.id);
  if request = 'visit' then
    perform plotss_journey.visit_event(item,actor,null);
  else
    insert into public.notifications (user_id,title,body,link)
    values (actor,'Callback requested','The recipient can follow up on your request.','/dashboard/buyer#enquiries');
  end if;
  insert into public.notifications (user_id,title,body,link)
  select recipient,'New listing enquiry','A buyer sent a request. Open the dashboard to review it.',
    case when p.broker_id is null then '/dashboard/seller' else '/dashboard/broker' end
  from (
    select p.owner_id as recipient where p.broker_id is null and p.owner_id is not null
    union
    select c.user_id from public.account_capabilities c
      where p.broker_id is not null and c.broker_id = p.broker_id and plotss_agency.member(p.broker_id,c.user_id,true)
  ) recipients where recipient <> actor;
  return jsonb_build_object('code','ok','id',item.id,'state',item.visit_state,'replayed',false);
end;
$$;

create function public.marketplace_change_visit(lead uuid, action text, version integer, assignment integer default null,
  starts timestamptz default null, ends timestamptz default null, reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_plotss_account(); item public.enquiries%rowtype; buyer boolean; next_state text;
  public_reason text;
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into item from public.enquiries where id = lead for update;
  if not found or item.kind <> 'enquiry' or not public.is_active_account() then raise insufficient_privilege; end if;
  buyer := item.buyer_id = actor;
  if not buyer and not plotss_agency.enquiry_access(lead,true) then raise insufficient_privilege; end if;
  if item.request_type <> 'visit' then return jsonb_build_object('code','invalid'); end if;
  if item.visit_version is distinct from version or (not buyer and item.assignment_version is distinct from assignment)
    then return jsonb_build_object('code','conflict','state',item.visit_state,'version',item.visit_version); end if;
  case action
    when 'revise' then
      if not buyer or item.visit_state not in ('requested','confirmed','reconfirmation') then raise insufficient_privilege; end if;
      if not plotss_journey.valid_window(starts,ends) then return jsonb_build_object('code','time_invalid'); end if;
      if not public.marketplace_listing_available(item.property_id) then return jsonb_build_object('code','unavailable'); end if;
      next_state := 'requested';
      public_reason := case when item.visit_state = 'confirmed' then 'The buyer released the previous confirmation and requested a new time.'
        else 'The buyer revised the requested time.' end;
    when 'confirm' then
      if buyer or item.visit_state not in ('requested','reconfirmation') then raise insufficient_privilege; end if;
      if starts is not null or ends is not null then return jsonb_build_object('code','invalid'); end if;
      if not public.marketplace_listing_available(item.property_id) then return jsonb_build_object('code','unavailable'); end if;
      if item.requested_start <= clock_timestamp() then return jsonb_build_object('code','time_invalid'); end if;
      next_state := 'confirmed';
    when 'decline' then
      if buyer or item.visit_state not in ('requested','reconfirmation') then raise insufficient_privilege; end if;
      next_state := 'declined';
      public_reason := case reason when 'slot_unavailable' then 'The requested time is unavailable.'
        when 'listing_unavailable' then 'The listing is unavailable.' else 'The recipient could not accommodate the visit.' end;
    when 'cancel' then
      if item.visit_state not in ('requested','confirmed','reconfirmation') then return jsonb_build_object('code','conflict'); end if;
      next_state := 'cancelled';
      public_reason := case when buyer then 'The buyer cancelled the visit.'
        when reason = 'slot_unavailable' then 'The confirmed time is unavailable.' else 'The recipient cancelled the visit.' end;
    else return jsonb_build_object('code','invalid');
  end case;
  update public.enquiries
  set visit_state = next_state, visit_version = visit_version + 1, visit_changed_at = clock_timestamp(),
    requested_start = case when action = 'revise' then starts else requested_start end,
    requested_end = case when action = 'revise' then ends else requested_end end,
    visit_date = case when action = 'revise' then (starts at time zone 'Asia/Kolkata')::date else visit_date end,
    confirmed_at = case when action = 'confirm' then clock_timestamp() when action = 'revise' then null else confirmed_at end,
    confirmed_by = case when action = 'confirm' then actor when action = 'revise' then null else confirmed_by end
  where id = lead returning * into item;
  perform plotss_journey.visit_event(item,actor,public_reason);
  if buyer then
    insert into public.notifications (user_id,title,body,link)
    select recipient,'Site visit update','The buyer changed their visit request.',link from (
      select coalesce(item.assignee_id,p.owner_id) as recipient, '/dashboard/seller' as link
        from public.properties p where p.id = item.property_id and p.broker_id is null
      union
      select c.user_id,'/dashboard/broker' from public.properties p join public.account_capabilities c on c.broker_id = p.broker_id
        where p.id = item.property_id and (c.user_id = item.assignee_id or c.agency_role = 'owner') and plotss_agency.member(p.broker_id,c.user_id)
    ) recipients where recipient is not null and recipient <> actor;
  end if;
  return jsonb_build_object('code','ok','state',item.visit_state,'version',item.visit_version);
end;
$$;

create function plotss_journey.interrupt_visits(listings uuid[], permanent boolean, reason text) returns void
language plpgsql set search_path = '' as $$
declare item public.enquiries%rowtype;
begin
  for item in
    update public.enquiries e set visit_state = case when permanent then 'cancelled' else 'reconfirmation' end,
      visit_version = visit_version + 1, visit_changed_at = clock_timestamp()
    where e.property_id = any(listings) and e.requested_start > clock_timestamp()
      and (e.visit_state = 'confirmed' or (permanent and e.visit_state in ('requested','reconfirmation')))
    returning e.*
  loop
    perform plotss_journey.visit_event(item,public.current_plotss_account(),reason);
  end loop;
end;
$$;

create function plotss_journey.availability_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare targets uuid[]; reason text;
begin
  if tg_table_name = 'properties' then
    if new.status = 'sold' and old.status <> 'sold' then
      reason := case new.listing_type when 'rent' then 'The property was rented.'
        when 'lease' then 'The property was leased.' else 'The property was sold.' end;
      perform plotss_journey.interrupt_visits(array[new.id],true,reason);
    elsif (old.status = 'live' and new.status <> 'live')
      or (new.available_until is distinct from old.available_until and
        (new.available_until <= clock_timestamp() or old.available_until <= clock_timestamp()))
      or old.broker_id is distinct from new.broker_id then
      perform plotss_journey.interrupt_visits(array[new.id],false,'Listing availability needs reconfirmation.');
    end if;
  elsif tg_table_name = 'broker_profiles' then
    if old.status is distinct from new.status and new.status = 'suspended' then
      select array_agg(id) into targets from public.properties where broker_id = new.id;
      perform plotss_journey.interrupt_visits(targets,false,'Agency availability needs reconfirmation.');
    end if;
  elsif (old.suspended_at is null and new.suspended_at is not null)
    or (old.deleted_at is null and new.deleted_at is not null) then
    select array_agg(id) into targets from public.properties where owner_id = new.id and broker_id is null;
    perform plotss_journey.interrupt_visits(targets,false,'Listing availability needs reconfirmation.');
  end if;
  return null;
end;
$$;

create trigger journey_listing_availability after update of status, available_until, broker_id on public.properties
for each row execute function plotss_journey.availability_changed();
create trigger journey_agency_availability after update of status on public.broker_profiles
for each row execute function plotss_journey.availability_changed();
create trigger journey_owner_availability after update of suspended_at, deleted_at on public.profiles
for each row execute function plotss_journey.availability_changed();

create function plotss_journey.visit_view(e public.enquiries, p public.properties) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',e.id,'type',e.request_type,'legacyDate',e.visit_date,'state',
    case when e.visit_state = 'confirmed' and not public.marketplace_listing_available(p.id) then 'reconfirmation'
      when e.request_type = 'legacy' and e.visit_date is not null then 'legacy_time' else e.visit_state end,
    'start',e.requested_start,'end',e.requested_end,'version',e.visit_version,'assignmentVersion',e.assignment_version,
    'available',public.marketplace_listing_available(p.id),'availability',case when p.status = 'sold' then
      case p.listing_type when 'rent' then 'Rented' when 'lease' then 'Leased' else 'Sold' end
      when public.marketplace_listing_available(p.id) then 'Available' else 'Availability needs reconfirmation' end,
    'changedAt',coalesce(e.visit_changed_at,e.created_at),'confirmedAt',e.confirmed_at);
$$;

create function public.marketplace_buyer_enquiries() returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select plotss_journey.visit_view(e,p) || jsonb_build_object('title',p.title,'slug',p.slug,'message',e.message,
    'originalTerms',e.original_terms,'currentTerms',case when public.marketplace_listing_available(p.id) then plotss_journey.terms(p) end,
    'history',coalesce((select jsonb_agg(to_jsonb(events) order by events.version) from (
      select version,state,reason,starts_at,ends_at,happened_at from plotss_journey.visit_events
      where enquiry_id = e.id order by version desc limit 20
    ) events),'[]'::jsonb))
  from public.enquiries e join public.properties p on p.id = e.property_id
  where public.is_active_account() and e.buyer_id = public.current_plotss_account() and e.kind = 'enquiry'
  order by coalesce(e.visit_changed_at,e.created_at) desc limit 100;
$$;

create function public.marketplace_visit_details(leads uuid[]) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select plotss_journey.visit_view(e,p)
  from public.enquiries e join public.properties p on p.id = e.property_id
  where e.id = any(leads) and cardinality(leads) <= 200 and e.kind = 'enquiry'
    and plotss_agency.enquiry_access(e.id,true);
$$;

create or replace function public.plotss_lead_inbox(agency uuid default null)
returns table(id uuid, listing_id uuid, listing_title text, buyer_name text, buyer_phone text, message text,
  created_at timestamptz, kind text, visit_date date, status text, assignee_id uuid, assignee_name text, assignment_version integer)
language sql stable security definer set search_path = '' as $$
  select e.id, p.id, p.title, case when e.contact_shared_at is not null then b.full_name end,
    case when e.contact_shared_at is not null then b.phone end,
    e.message, e.created_at, e.kind, e.visit_date, e.status, e.assignee_id, a.full_name, e.assignment_version
  from public.enquiries e join public.properties p on p.id = e.property_id
  left join public.profiles b on b.id = e.buyer_id and b.deleted_at is null and b.suspended_at is null
  left join public.profiles a on a.id = e.assignee_id
  where e.kind = 'enquiry' and p.broker_id is not distinct from agency and plotss_agency.enquiry_access(e.id,true)
    and ((agency is null and p.owner_id = public.current_plotss_account())
      or (agency is not null and plotss_agency.member(agency,public.current_plotss_account())))
  order by e.created_at desc, e.id limit 200;
$$;

revoke all on all functions in schema plotss_journey from public, anon, authenticated, service_role;
revoke all on all tables in schema plotss_journey from public, anon, authenticated, service_role;
revoke all on function public.marketplace_reveal_contact(uuid),
  public.marketplace_submit_enquiry(uuid,uuid,text,text,bigint,timestamptz,timestamptz,boolean),
  public.marketplace_change_visit(uuid,text,integer,integer,timestamptz,timestamptz,text),
  public.marketplace_buyer_enquiries(),public.marketplace_visit_details(uuid[]) from public,anon;
grant execute on function public.marketplace_reveal_contact(uuid),
  public.marketplace_submit_enquiry(uuid,uuid,text,text,bigint,timestamptz,timestamptz,boolean),
  public.marketplace_change_visit(uuid,text,integer,integer,timestamptz,timestamptz,text),
  public.marketplace_buyer_enquiries(),public.marketplace_visit_details(uuid[]) to authenticated;

notify pgrst, 'reload schema';
commit;
