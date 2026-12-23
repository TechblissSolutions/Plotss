begin;

alter table public.properties
  add column availability_paused boolean not null default false,
  add column availability_revision bigint not null default 0;

create table plotss_journey.availability_policy (
  singleton boolean primary key default true check (singleton),
  recent_days integer not null check (recent_days between 1 and 30)
);
insert into plotss_journey.availability_policy (recent_days) values (7);

create table plotss_journey.availability_events (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  source text not null check (source in ('seller','agency','historical')),
  reason text not null check (reason in ('confirmed','paused','historical')),
  reported_at timestamptz not null default clock_timestamp(),
  revision bigint,
  terms_version bigint,
  price_confirmed boolean not null default false,
  request_key uuid,
  unique (property_id,request_key)
);
create index availability_events_latest on plotss_journey.availability_events(property_id,reported_at desc,id desc);

-- Known historical statements have a date and actor. The old tables did
-- not capture the offer revision or the lister's role at the time.
insert into plotss_journey.availability_events(property_id,actor_id,source,reason,reported_at)
select property_id,reported_by,'historical','historical',reported_at from plotss_journey.warehouse_availability
union all
select property_id,reported_by,'historical','historical',reported_at from plotss_journey.land_availability;

create table plotss_journey.availability_requests (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  requested_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  state text not null default 'pending' check (state in ('pending','answered','expired','closed')),
  answered_event uuid references plotss_journey.availability_events(id),
  answered_at timestamptz,
  response_terms jsonb
);
create unique index availability_request_once on plotss_journey.availability_requests(property_id,buyer_id) where state='pending';
create index availability_request_recent on plotss_journey.availability_requests(property_id,buyer_id,requested_at desc,id desc);
create index availability_request_buyer_rate on plotss_journey.availability_requests(buyer_id,requested_at desc);

create function plotss_journey.availability_scope(p public.properties) returns boolean
language sql stable set search_path='' as $$
  select exists (select 1 from public.categories c where c.id=p.category_id
    and ((c.slug='warehousing' and p.listing_type in ('rent','lease'))
      or (c.slug='industrial' and p.details ? 'land_spec')))
$$;

create function plotss_journey.inventory_access(p public.properties, actor uuid) returns boolean
language sql stable set search_path='' as $$
  select actor is not null and exists (select 1 from public.profiles a
    where a.id=actor and a.deleted_at is null and a.suspended_at is null)
    and case when p.broker_id is not null then plotss_agency.member(p.broker_id,actor,true)
      else p.owner_id=actor and exists(select 1 from public.account_capabilities c where c.user_id=actor and c.can_sell) end
$$;

create function plotss_journey.eligible_marketplace_offer(p public.properties) returns boolean
language sql stable set search_path='' as $$
  select p.status='live' and (p.available_until is null or p.available_until>statement_timestamp())
    and case when p.broker_id is not null then exists (
      select 1 from public.broker_profiles b where b.id=p.broker_id and b.status='active')
      else p.owner_id is null or exists (select 1 from public.profiles o where o.id=p.owner_id and o.deleted_at is null and o.suspended_at is null) end
$$;

create or replace function public.marketplace_listing_available(listing_id uuid) returns boolean
language sql security definer stable set search_path='' as $$
  select exists(select 1 from public.properties p where p.id=listing_id and not p.availability_paused
    and plotss_journey.eligible_marketplace_offer(p))
$$;

create function plotss_journey.version_availability_offer() returns trigger
language plpgsql set search_path='' as $$
begin
  new.availability_revision := old.availability_revision;
  if row(new.category_id,new.city_id,new.owner_id,new.broker_id,new.area_value,new.area_unit,new.available_until,
     new.price,new.listing_type,new.asking_basis,new.billing_period,new.chargeable_area_sqft,new.details->'warehouse_spec',new.details->'land_spec')
     is distinct from row(old.category_id,old.city_id,old.owner_id,old.broker_id,old.area_value,old.area_unit,old.available_until,
     old.price,old.listing_type,old.asking_basis,old.billing_period,old.chargeable_area_sqft,old.details->'warehouse_spec',old.details->'land_spec')
  then new.availability_revision := old.availability_revision+1; end if;
  return new;
end
$$;
create trigger property_offer_availability_revision before update on public.properties
for each row execute function plotss_journey.version_availability_offer();

create function plotss_journey.fresh_availability(reported timestamptz, reported_revision bigint, current_revision bigint, at_time timestamptz, days integer)
returns boolean language sql immutable set search_path='' as $$
  select coalesce(isfinite(reported) and reported_revision=current_revision and reported<=at_time
    and at_time<reported+days*interval '24 hours',false)
$$;

create function plotss_journey.availability_view(p public.properties) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object(
    'state',case when p.status='sold' then 'closed' when p.availability_paused then 'paused'
      when not plotss_journey.eligible_marketplace_offer(p) then 'unavailable'
      when a.reason='confirmed' and plotss_journey.fresh_availability(a.reported_at,a.revision,p.availability_revision,statement_timestamp(),policy.recent_days) then 'recent'
      when a.reason in ('confirmed','historical') and a.reported_at<=statement_timestamp() and isfinite(a.reported_at) then 'due'
      else 'unknown' end,
    'reportedAt',case when a.reason in ('confirmed','historical') and a.reported_at<=statement_timestamp() and isfinite(a.reported_at) then a.reported_at end,
    'source',case when a.reason in ('confirmed','historical') and a.reported_at<=statement_timestamp() and isfinite(a.reported_at) then a.source end,
    'until',p.available_until,
    'priceConfirmed',not p.availability_paused and plotss_journey.eligible_marketplace_offer(p) and coalesce(
      a.reason='confirmed' and a.price_confirmed and plotss_journey.fresh_availability(a.reported_at,a.revision,p.availability_revision,statement_timestamp(),policy.recent_days),false))
  from plotss_journey.availability_policy policy
  left join lateral (select e.* from plotss_journey.availability_events e
    where e.property_id=p.id and e.reason<>'paused' order by e.reported_at desc,e.id desc limit 1) a on true
$$;

-- The old create/edit confirmation controls still use the same guarded writers.
create function plotss_journey.capture_explicit_availability() returns trigger
language plpgsql security definer set search_path='' as $$
declare p public.properties%rowtype;
begin
  select * into p from public.properties where id=new.property_id;
  if plotss_journey.inventory_access(p,new.reported_by) and plotss_journey.availability_scope(p) then
    insert into plotss_journey.availability_events(property_id,actor_id,source,reason,reported_at,revision,terms_version,request_key)
    values (p.id,new.reported_by,case when p.broker_id is null then 'seller' else 'agency' end,'confirmed',new.reported_at,
      p.availability_revision,p.terms_version,gen_random_uuid());
  end if;
  return new;
end
$$;
create trigger record_warehouse_availability after insert or update of reported_at on plotss_journey.warehouse_availability
for each row execute function plotss_journey.capture_explicit_availability();
create trigger record_land_availability after insert or update of reported_at on plotss_journey.land_availability
for each row execute function plotss_journey.capture_explicit_availability();

create function plotss_journey.resolve_availability_requests(p public.properties, event uuid, terminal text) returns void
language plpgsql set search_path='' as $$
declare item plotss_journey.availability_requests%rowtype;
begin
  update plotss_journey.availability_requests set state='expired'
    where property_id=p.id and state='pending' and expires_at<=statement_timestamp();
  for item in update plotss_journey.availability_requests
    set state=terminal,answered_event=event,answered_at=clock_timestamp(),
      response_terms=case when terminal='answered' then plotss_journey.terms(p) end
    where property_id=p.id and state='pending'
    returning *
  loop
    if not coalesce((select value->>'notifyInApp'='false' from public.site_settings where key='features'),false) then
      insert into public.notifications(user_id,title,body,link) values(item.buyer_id,'Availability update',
        case when terminal='closed' then 'The listing closed. Check your enquiry history for the visit status.'
          else 'The lister responded to your availability request. Check your enquiry and the current terms.' end,
        '/dashboard/buyer#enquiries');
    end if;
  end loop;
end
$$;

create function plotss_journey.finish_closed_availability() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status='sold' and old.status<>'sold' then
    perform plotss_journey.resolve_availability_requests(new,null,'closed');
  end if;
  return null;
end
$$;
create trigger finish_closed_availability after update of status on public.properties
for each row execute function plotss_journey.finish_closed_availability();

create function public.marketplace_record_availability(listing uuid, expected_revision bigint, previous_event uuid,
  request_key uuid, operation text, confirm_price boolean default false) returns text
language plpgsql security definer set search_path='' as $$
declare p public.properties%rowtype; actor uuid:=public.current_plotss_account();
  last_event uuid; saved_event uuid;
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into p from public.properties where id=listing for update;
  if not found or not plotss_journey.inventory_access(p,actor) or not plotss_journey.availability_scope(p) then
    raise insufficient_privilege;
  end if;
  if request_key is null or operation is null or operation not in ('confirm','pause') or confirm_price is null
      or (operation='pause' and confirm_price) then return 'invalid'; end if;
  if exists(select 1 from plotss_journey.availability_events a where a.property_id=listing and a.request_key=marketplace_record_availability.request_key
    and a.actor_id=actor and a.revision=expected_revision
    and a.reason=case when operation='pause' then 'paused' else 'confirmed' end and a.price_confirmed=confirm_price) then return 'ok'; end if;
  if not plotss_journey.eligible_marketplace_offer(p) then return 'unavailable'; end if;
  select id into last_event from plotss_journey.availability_events where property_id=listing order by reported_at desc,id desc limit 1;
  if p.availability_revision is distinct from expected_revision or last_event is distinct from previous_event then return 'conflict'; end if;
  if operation='pause' and p.availability_paused then return 'ok'; end if;
  update public.properties set availability_paused=(operation='pause') where id=p.id returning * into p;
  insert into plotss_journey.availability_events(property_id,actor_id,source,reason,revision,terms_version,price_confirmed,request_key)
  values (p.id,actor,case when p.broker_id is null then 'seller' else 'agency' end,
    case when operation='pause' then 'paused' else 'confirmed' end,p.availability_revision,p.terms_version,confirm_price,request_key)
  on conflict on constraint availability_events_property_id_request_key_key do nothing returning id into saved_event;
  if saved_event is null then raise check_violation; end if;
  if operation='pause' then
    perform plotss_journey.interrupt_visits(array[p.id],false,'The lister temporarily paused the listing.');
  else
    perform plotss_journey.resolve_availability_requests(p,saved_event,'answered');
  end if;
  return 'ok';
end
$$;

create function public.marketplace_request_availability(lead uuid) returns text
language plpgsql security definer set search_path='' as $$
declare p public.properties%rowtype; e public.enquiries%rowtype; actor uuid:=public.current_plotss_account();
  deadline timestamptz;
begin
  perform pg_advisory_xact_lock(9410,19);
  if not plotss_journey.can_buy() then raise insufficient_privilege; end if;
  select * into e from public.enquiries where id=lead and buyer_id=actor and kind='enquiry' and contact_shared_at is not null;
  if not found then raise insufficient_privilege; end if;
  select * into p from public.properties where id=e.property_id;
  if not public.marketplace_listing_available(p.id) or not plotss_journey.availability_scope(p)
    or e.visit_state in ('cancelled','declined') or (e.request_type='visit' and e.requested_start<=statement_timestamp())
    or e.status='closed' then return 'unavailable'; end if;
  update plotss_journey.availability_requests set state='expired'
    where property_id=p.id and buyer_id=actor and state='pending' and expires_at<=statement_timestamp();
  if exists(select 1 from plotss_journey.availability_requests where property_id=p.id and buyer_id=actor and state='pending') then return 'pending'; end if;
  if (select count(*) from plotss_journey.availability_requests
      where buyer_id=actor and requested_at>=statement_timestamp()-interval '24 hours')>=10 then return 'limit'; end if;
  deadline := least(statement_timestamp()+interval '7 days',e.requested_start,p.available_until);
  insert into plotss_journey.availability_requests(property_id,buyer_id,enquiry_id,expires_at)
    values(p.id,actor,e.id,deadline);
  if not coalesce((select value->>'notifyInApp'='false' from public.site_settings where key='features'),false) then
    insert into public.notifications(user_id,title,body,link)
    select recipient,'Availability confirmation requested','A buyer asked for an update before travelling.',link from (
      select p.owner_id recipient,'/dashboard/seller' link where p.broker_id is null and plotss_journey.inventory_access(p,p.owner_id)
      union
      select c.user_id,'/dashboard/broker' from public.account_capabilities c where c.broker_id=p.broker_id
        and ((c.user_id=e.assignee_id and plotss_agency.member(p.broker_id,c.user_id))
             or (c.agency_role='owner' and plotss_agency.member(p.broker_id,c.user_id,true)))
    ) recipients where recipient<>actor;
  end if;
  return 'pending';
end
$$;

create function plotss_journey.availability_request_view(listing uuid,buyer uuid) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('state',case when r.state='pending' and r.expires_at<=statement_timestamp() then 'expired' else r.state end,
    'requestedAt',r.requested_at,'answeredAt',r.answered_at,'responseTerms',r.response_terms)
  from plotss_journey.availability_requests r where r.property_id=listing and r.buyer_id=buyer
  order by r.requested_at desc,r.id desc limit 1
$$;

create function public.marketplace_availability_workspace() returns setof jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.id,'title',p.title,'slug',p.slug,'revision',p.availability_revision,
    'event',a.id,'eligible',plotss_journey.eligible_marketplace_offer(p),'paused',p.availability_paused,
    'availability',plotss_journey.availability_view(p),'terms',plotss_journey.terms(p),
    'pending',(select count(*) from plotss_journey.availability_requests r join public.enquiries e on e.id=r.enquiry_id
      where r.property_id=p.id and r.state='pending' and r.expires_at>statement_timestamp() and e.status<>'closed'))
  from public.properties p
  left join lateral (select id from plotss_journey.availability_events where property_id=p.id order by reported_at desc,id desc limit 1) a on true
  where p.status in ('live','pending') and plotss_journey.availability_scope(p)
    and plotss_journey.inventory_access(p,public.current_plotss_account())
  order by p.created_at desc,p.id limit 200
$$;

create function public.marketplace_my_availability_request(listing uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('enquiry',e.id,'request',plotss_journey.availability_request_view(e.property_id,e.buyer_id))
  from public.enquiries e where e.property_id=listing and e.buyer_id=public.current_plotss_account()
    and e.kind='enquiry' and e.contact_shared_at is not null and e.status<>'closed' and plotss_journey.can_buy()
    and coalesce(e.visit_state,'requested') not in ('cancelled','declined')
    and (e.request_type<>'visit' or e.requested_start>statement_timestamp())
  order by e.created_at desc,e.id desc limit 1
$$;

alter table plotss_journey.availability_policy enable row level security;
alter table plotss_journey.availability_events enable row level security;
alter table plotss_journey.availability_requests enable row level security;
revoke all on plotss_journey.availability_policy,plotss_journey.availability_events,plotss_journey.availability_requests
  from public,anon,authenticated,service_role;
revoke all on function plotss_journey.availability_scope(public.properties),plotss_journey.inventory_access(public.properties,uuid),
  plotss_journey.eligible_marketplace_offer(public.properties),plotss_journey.version_availability_offer(),
  plotss_journey.fresh_availability(timestamptz,bigint,bigint,timestamptz,integer),plotss_journey.availability_view(public.properties),
  plotss_journey.capture_explicit_availability(),plotss_journey.resolve_availability_requests(public.properties,uuid,text),
  plotss_journey.finish_closed_availability(),plotss_journey.availability_request_view(uuid,uuid)
  from public,anon,authenticated,service_role;
revoke all on function public.marketplace_record_availability(uuid,bigint,uuid,uuid,text,boolean),
  public.marketplace_request_availability(uuid),public.marketplace_availability_workspace(),
  public.marketplace_my_availability_request(uuid) from public,anon;
grant execute on function public.marketplace_record_availability(uuid,bigint,uuid,uuid,text,boolean),
  public.marketplace_request_availability(uuid),public.marketplace_availability_workspace(),
  public.marketplace_my_availability_request(uuid) to authenticated;

commit;
