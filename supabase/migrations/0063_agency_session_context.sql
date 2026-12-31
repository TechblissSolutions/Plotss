begin;

-- The established account row remains the primary seat for legacy admin tools.
create table plotss_agency.additional_seats (
  agency_id uuid not null references public.broker_profiles(id) on delete cascade,
  account_id uuid not null references public.profiles(id) on delete cascade,
  inventory boolean not null default false,
  status text not null check (status in ('active','suspended','revoked')),
  primary key(agency_id,account_id)
);
create index agency_additional_account on plotss_agency.additional_seats(account_id,agency_id);
create table plotss_agency.session_agency (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  account_id uuid not null references public.profiles(id) on delete cascade,
  agency_id uuid references public.broker_profiles(id) on delete set null
);
alter table plotss_agency.additional_seats enable row level security;
alter table plotss_agency.session_agency enable row level security;
revoke all on plotss_agency.additional_seats,plotss_agency.session_agency from public,anon,authenticated,service_role;

create view plotss_agency.seats as
  select c.broker_id agency_id,c.user_id account_id,c.agency_role seat_role,c.agency_inventory inventory,c.agency_status status,true primary_seat
  from public.account_capabilities c where c.broker_id is not null and (c.agency_status='suspended' or (c.agency_status='active' and c.is_broker_staff))
  union all
  select a.agency_id,a.account_id,'staff',a.inventory,a.status,false from plotss_agency.additional_seats a
  where a.status in ('active','suspended');
revoke all on plotss_agency.seats from public,anon,authenticated,service_role;

create function plotss_agency.owned_session() returns uuid
language sql stable security definer set search_path='' as $$
  select s.id from auth.sessions s
  join plotss_identity.links l on l.provider='supabase' and l.subject=s.user_id::text
  where auth.jwt()->>'iss' in ('http://127.0.0.1:55831/auth/v1','http://127.0.0.1:55731/auth/v1')
    and pg_input_is_valid(auth.jwt()->>'session_id','uuid')
    and s.id=case when pg_input_is_valid(auth.jwt()->>'session_id','uuid') then (auth.jwt()->>'session_id')::uuid end
    and l.account_id=public.current_plotss_account() and l.revoked_at is null and l.subject=auth.jwt()->>'sub';
$$;

create function plotss_agency.active_seat(agency uuid, account uuid, owner_only boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from plotss_agency.seats s join public.profiles p on p.id=s.account_id
    join public.broker_profiles b on b.id=s.agency_id
    where s.agency_id=agency and s.account_id=account and s.status='active' and b.status='active'
      and p.deleted_at is null and p.suspended_at is null and (not owner_only or s.seat_role='owner'));
$$;

create function plotss_agency.selected_seat(actor uuid) returns uuid
language sql stable security definer set search_path='' as $$
  select case when ctx.session_id is not null then
    case when plotss_agency.active_seat(ctx.agency_id,actor) then ctx.agency_id end
    else case when plotss_agency.active_seat(c.broker_id,actor) then c.broker_id end end
  from public.account_capabilities c left join plotss_agency.session_agency ctx
    on ctx.account_id=c.user_id and ctx.session_id=plotss_agency.owned_session() where c.user_id=actor;
$$;

create or replace function plotss_agency.member(agency uuid, account uuid, owner_only boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
  select plotss_agency.active_seat(agency,account,owner_only)
    and (account is distinct from public.current_plotss_account() or agency is not distinct from plotss_agency.selected_seat(account));
$$;

create function plotss_agency.inventory_for(agency uuid, account uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select plotss_agency.member(agency,account) and exists(select 1 from plotss_agency.seats s
    where s.agency_id=agency and s.account_id=account and s.status='active' and (s.inventory or s.seat_role='owner'));
$$;

create or replace function public.is_broker_staff_for(target_broker uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select plotss_agency.inventory_for(target_broker,public.current_plotss_account());
$$;

create function public.agency_session_context() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('supported',plotss_agency.owned_session() is not null,'active',(
    select jsonb_build_object('id',s.agency_id,'owner',s.seat_role='owner','inventory',s.inventory or s.seat_role='owner')
    from plotss_agency.seats s where s.account_id=a.actor and s.agency_id=plotss_agency.selected_seat(a.actor)
  ),'choices',coalesce((select jsonb_agg(to_jsonb(q) order by q.name,q.id) from (
    select s.agency_id id,b.name from plotss_agency.seats s join public.broker_profiles b on b.id=s.agency_id
    where s.account_id=a.actor and plotss_agency.active_seat(s.agency_id,a.actor) order by b.name,s.agency_id limit 100
  ) q),'[]')) from (select public.current_plotss_account() actor) a where public.is_active_account();
$$;

create function public.agency_select_session(agency uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.current_plotss_account(); session_key uuid := plotss_agency.owned_session();
begin
  perform pg_advisory_xact_lock(9410,19);
  if session_key is null or not public.is_active_account() or
    (agency is not null and not plotss_agency.active_seat(agency,actor)) then return false; end if;
  insert into plotss_agency.session_agency values(session_key,actor,agency)
  on conflict(session_id) do update set agency_id=excluded.agency_id where session_agency.account_id=excluded.account_id;
  return found;
end;
$$;

create or replace function public.agency_decide_invitation(invite uuid, decision text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.current_plotss_account(); item plotss_agency.invitations%rowtype;
begin
  perform pg_advisory_xact_lock(9410,19);
  if not public.is_active_account() or decision is null or decision not in ('accept','decline','cancel') then raise insufficient_privilege; end if;
  select * into item from plotss_agency.invitations where id=invite;
  if item.id is null or (decision='cancel' and not plotss_agency.member(item.agency_id,actor,true))
    or (decision<>'cancel' and item.recipient_id<>actor) then raise insufficient_privilege; end if;
  if item.status<>'pending' then return item.status; end if;
  if item.expires_at<=clock_timestamp() then
    update plotss_agency.invitations set status='expired' where id=item.id;
    perform plotss_agency.audit(item.agency_id,item.id,'invitation_expired','{"status":"pending"}','{"status":"expired"}');
    return 'expired';
  end if;
  if decision='accept' then
    if not plotss_agency.active_seat(item.agency_id,item.inviter_id,true) then return 'unavailable'; end if;
    if exists(select 1 from plotss_agency.seats s where s.account_id=actor and s.agency_id=item.agency_id) then return 'conflict'; end if;
    if exists(select 1 from plotss_agency.seats s where s.account_id=actor and s.primary_seat) then
      if plotss_agency.owned_session() is null then return 'conflict'; end if;
      insert into plotss_agency.additional_seats values(item.agency_id,actor,item.inventory,'active')
      on conflict(agency_id,account_id) do update set inventory=excluded.inventory,status=excluded.status;
      perform plotss_agency.audit(item.agency_id,actor,'membership_added','{}',jsonb_build_object('inventory',item.inventory));
    else
      update public.account_capabilities set broker_id=item.agency_id,is_broker_staff=true,
        agency_status='active',agency_role='staff',agency_inventory=item.inventory,is_broker_staff_activated_at=clock_timestamp() where user_id=actor;
      if not found then return 'unavailable'; end if;
      update public.profiles set broker_id=item.agency_id where id=actor;
    end if;
  end if;
  update plotss_agency.invitations set status=case decision when 'accept' then 'accepted' when 'decline' then 'declined' else 'cancelled' end
    where id=item.id returning status into item.status;
  perform plotss_agency.audit(item.agency_id,item.id,'invitation_decided','{"status":"pending"}',jsonb_build_object('status',item.status));
  return item.status;
end;
$$;

alter function public.agency_workspace() set schema plotss_agency;
revoke all on function plotss_agency.agency_workspace() from public,anon,authenticated,service_role;
create function public.agency_workspace() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid := public.current_plotss_account(); agency uuid := plotss_agency.selected_seat(actor);
declare old_result jsonb := plotss_agency.agency_workspace();
declare selected plotss_agency.seats;
begin
  if agency is null then
    if exists(select 1 from plotss_agency.session_agency where session_id=plotss_agency.owned_session()) then
      return old_result || '{"membership":null,"team":[],"sent":[]}';
    end if;
    return old_result;
  end if;
  select * into selected from plotss_agency.seats s where s.agency_id=agency and s.account_id=actor;
  if not selected.primary_seat then
    return old_result || jsonb_build_object('membership',(select jsonb_build_object('id',b.id,'name',b.name,
      'owner',false,'inventory',selected.inventory,'status','active') from public.broker_profiles b where b.id=agency),
      'team','[]'::jsonb,'sent','[]'::jsonb);
  end if;
  if selected.seat_role<>'owner' then return old_result; end if;
  return old_result || jsonb_build_object('team',old_result->'team' || coalesce((select jsonb_agg(jsonb_build_object(
      'id',s.account_id,'name',p.full_name,'role','staff','inventory',s.inventory,
      'status',case when p.deleted_at is not null or p.suspended_at is not null then 'suspended' else s.status end) order by p.full_name,s.account_id)
    from plotss_agency.additional_seats s join public.profiles p on p.id=s.account_id
    where s.agency_id=agency and s.status in ('active','suspended')),'[]'));
end;
$$;

alter function public.agency_change_membership(uuid,text) set schema plotss_agency;
revoke all on function plotss_agency.agency_change_membership(uuid,text) from public,anon,authenticated,service_role;
create function public.agency_change_membership(target uuid, operation text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.current_plotss_account(); agency uuid;
declare prior text; next_status text;
begin
  perform pg_advisory_xact_lock(9410,19);
  if not public.is_active_account() or operation is null or operation not in ('leave','revoke','suspend','restore') then raise insufficient_privilege; end if;
  agency := plotss_agency.selected_seat(actor);
  if operation='leave' and target<>actor then raise insufficient_privilege; end if;
  select s.status into prior from plotss_agency.additional_seats s
  where s.agency_id=agency and s.account_id=target and s.status in ('active','suspended');
  if not found then
    if operation='leave' and exists(select 1 from plotss_agency.session_agency ctx
      where ctx.session_id=plotss_agency.owned_session() and ctx.agency_id is distinct from
        (select broker_id from public.account_capabilities where user_id=actor)) then raise insufficient_privilege; end if;
    perform plotss_agency.agency_change_membership(target,operation);
    return;
  end if;
  if operation<>'leave' and not plotss_agency.member(agency,actor,true) then raise insufficient_privilege; end if;
  next_status := case operation when 'restore' then 'active' when 'suspend' then 'suspended' else 'revoked' end;
  if next_status=prior or (operation='restore' and prior<>'suspended') then return; end if;
  update plotss_agency.additional_seats s set status=next_status where s.agency_id=agency and s.account_id=target;
  if prior='active' then perform plotss_agency.return_open_assignments(agency,target,'assignment_returned'); end if;
  perform plotss_agency.audit(agency,target,'membership_changed',jsonb_build_object('status',prior),jsonb_build_object('status',next_status));
end;
$$;

create function plotss_agency.reject_duplicate_primary_seat() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.broker_id is not null and new.agency_status in ('active','suspended') and exists(
    select 1 from plotss_agency.additional_seats s where s.agency_id=new.broker_id and s.account_id=new.user_id and s.status in ('active','suspended')
  ) then raise check_violation using message='That agency membership is already managed in its team'; end if;
  return new;
end;
$$;
create trigger agency_reject_duplicate_primary after insert or update of broker_id,agency_status on public.account_capabilities
for each row execute function plotss_agency.reject_duplicate_primary_seat();

alter function public.agency_set_owner(uuid,uuid) set schema plotss_agency;
revoke all on function plotss_agency.agency_set_owner(uuid,uuid) from public,anon,authenticated,service_role;
create function public.agency_set_owner(agency uuid, successor uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  if not exists(select 1 from plotss_agency.seats s where s.agency_id=agency and s.account_id=successor and s.primary_seat) then
    raise invalid_parameter_value;
  end if;
  perform plotss_agency.agency_set_owner(agency,successor);
end;
$$;

revoke all on function plotss_agency.owned_session(),plotss_agency.active_seat(uuid,uuid,boolean),plotss_agency.selected_seat(uuid),
  plotss_agency.inventory_for(uuid,uuid),plotss_agency.reject_duplicate_primary_seat() from public,anon,authenticated,service_role;
revoke all on function public.agency_session_context(),public.agency_select_session(uuid),public.agency_workspace(),
  public.agency_change_membership(uuid,text),public.agency_set_owner(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.agency_session_context(),public.agency_select_session(uuid),public.agency_workspace(),
  public.agency_change_membership(uuid,text),public.agency_set_owner(uuid,uuid) to authenticated;

create or replace function plotss_journey.inventory_access(p public.properties, actor uuid) returns boolean
language sql stable set search_path = '' as $$
  select actor is not null and exists (select 1 from public.profiles a
    where a.id=actor and a.deleted_at is null and a.suspended_at is null)
    and case when p.broker_id is not null then plotss_agency.inventory_for(p.broker_id,actor)
      else p.owner_id=actor and exists (select 1 from public.account_capabilities c
        where c.user_id=actor and c.can_sell) end
$$;

create or replace function plotss_journey.marketplace_save_listing(actor uuid, listing uuid, attempt uuid,
  data jsonb, phone text, photos text[] default '{}', documents jsonb default '[]')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  person public.profiles%rowtype;
  cap public.account_capabilities%rowtype;
  p public.properties%rowtype;
  previous plotss_journey.listing_attempts%rowtype;
  target_agency uuid;
  prefix text;
  photo text;
  doc jsonb;
  save_draft boolean := data->'save_draft' = 'true'::jsonb;
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into person from public.profiles where id = actor and suspended_at is null and deleted_at is null;
  if not found then raise insufficient_privilege; end if;
  select * into cap from public.account_capabilities where user_id = actor;
  if phone is null or phone !~ '^\+91[0-9]{10}$' then raise invalid_parameter_value; end if;
  if listing is null then
    if attempt is null or coalesce(cardinality(photos),0) > 6 or jsonb_array_length(documents) > 10
      then raise invalid_parameter_value; end if;
    select * into previous from plotss_journey.listing_attempts where actor_id = actor and attempt_id = attempt;
    if found then
      if previous.abandoned then raise invalid_parameter_value; end if;
      select * into p from public.properties where id = previous.listing_id;
      return jsonb_build_object('id',p.id,'slug',p.slug,'status',p.status,'replayed',true);
    end if;
    target_agency := nullif(data->>'broker_id','')::uuid;
    if target_agency is null then
      if not coalesce(cap.can_sell,false) then raise insufficient_privilege; end if;
    elsif not plotss_agency.inventory_for(target_agency,actor) then
      raise insufficient_privilege;
    end if;
    prefix := actor::text || '/listing-' || attempt::text || '/';
    foreach photo in array coalesce(photos,'{}') loop
      if left(split_part(photo,'/listing-photos/',2),length(prefix)) <> prefix or not exists (
        select 1 from storage.objects where bucket_id = 'listing-photos' and name = split_part(photo,'/listing-photos/',2)
      ) then raise check_violation; end if;
    end loop;
    for doc in select value from jsonb_array_elements(documents) loop
      if nullif(trim(doc->>'name'),'') is null or (doc->>'path' is not null and (
        left(doc->>'path',length(prefix)) <> prefix or not exists (
          select 1 from storage.objects where bucket_id = 'listing-docs' and name = doc->>'path'
        )
      )) then raise check_violation; end if;
    end loop;
    if length(trim(data->>'title')) = 0 or length(trim(data->>'slug')) = 0
      or not exists (select 1 from public.cities where id = (data->>'city_id')::uuid and active is true)
      or not exists (select 1 from public.categories where id = (data->>'category_id')::uuid) then
      raise invalid_parameter_value;
    end if;
    insert into public.properties (title,slug,description,ai_description,listing_type,category_id,city_id,
      micro_market,price,area_value,area_unit,zone_type,status,owner_id,broker_id,hero_image,gallery,lat,lng,details,
      asking_basis,billing_period,chargeable_area_sqft)
    values (data->>'title',data->>'slug',data->>'description',data->>'description',data->>'listing_type',
      (data->>'category_id')::uuid,(data->>'city_id')::uuid,data->>'micro_market',(data->>'price')::numeric,
      (data->>'area_value')::numeric,data->>'area_unit',data->>'zone_type',
      case when save_draft then 'draft' else 'pending' end,actor,target_agency,photos[1],photos,
      (data->>'lat')::numeric,(data->>'lng')::numeric,(coalesce(data->'details','{}'::jsonb) - 'seller_draft')
        || case when save_draft then '{"seller_draft":true}'::jsonb else '{}'::jsonb end,
      data->>'asking_basis',data->>'billing_period',(data->>'chargeable_area_sqft')::numeric)
    returning * into p;
    for doc in select value from jsonb_array_elements(documents) loop
      insert into public.verification_documents (property_id,doc_type,category,status,file_url)
      values (p.id,doc->>'name','Owner supplied','pending',doc->>'path');
    end loop;
    insert into plotss_journey.listing_attempts (actor_id,attempt_id,listing_id) values (actor,attempt,p.id);
  else
    select * into p from public.properties where id = listing for update;
    if not found or p.status = 'sold' or (save_draft and p.status <> 'draft') then raise insufficient_privilege; end if;
    if person.role <> 'admin' and not (
      (p.broker_id is null and p.owner_id = actor and cap.can_sell)
      or (p.broker_id is not null and plotss_agency.inventory_for(p.broker_id,actor))
    ) then raise insufficient_privilege; end if;
    update public.properties set
      description = data->>'description', ai_description = data->>'description',
      price = (data->>'price')::numeric, area_value = (data->>'area_value')::numeric, micro_market = data->>'micro_market',
      lat = (data->>'lat')::numeric,lng = (data->>'lng')::numeric,
      details = ((coalesce(p.details,'{}'::jsonb) - 'review_note') || coalesce(data->'details','{}'::jsonb)) - 'seller_draft'
        || case when save_draft then '{"seller_draft":true}'::jsonb else '{}'::jsonb end,
      asking_basis = case when data ? 'asking_basis' then data->>'asking_basis' else p.asking_basis end,
      billing_period = case when data ? 'billing_period' then data->>'billing_period' else p.billing_period end,
      chargeable_area_sqft = case when data ? 'chargeable_area_sqft' then (data->>'chargeable_area_sqft')::numeric else p.chargeable_area_sqft end,
      status = case when save_draft then 'draft' else 'pending' end
    where id = listing returning * into p;
  end if;

  if p.price is null or p.price <= 0 or p.area_value is null or p.area_value <= 0
     or (p.asking_basis = 'per_sqft' and p.chargeable_area_sqft is null)
     or (listing is null and p.listing_type <> 'sale' and p.billing_period is null) then
    raise check_violation;
  end if;
  insert into public.listing_contacts (property_id,name,phone,owner_type)
  values (p.id,coalesce(nullif(person.full_name,''),'Owner'),phone,case when p.broker_id is null then 'Direct Owner' else 'Broker' end)
  on conflict (property_id) do update set phone = excluded.phone;
  return jsonb_build_object('id',p.id,'slug',p.slug,'status',p.status,'replayed',false);
end;
$$;

create or replace function plotss_journey.can_review_fact(p public.properties, actor uuid) returns boolean
language sql stable set search_path='' as $$
  select public.is_admin() and public.is_active_account() and actor is not null and p.owner_id is distinct from actor
    and (p.broker_id is null or not exists (
      select 1 from plotss_agency.seats s where s.agency_id=p.broker_id and s.account_id=actor))
$$;

create or replace function public.marketplace_change_visit(lead uuid, action text, version integer, assignment integer default null,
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
      select s.account_id,'/dashboard/broker' from public.properties p join plotss_agency.seats s on s.agency_id=p.broker_id
        where p.id=item.property_id and (s.account_id=item.assignee_id or s.seat_role='owner') and plotss_agency.active_seat(p.broker_id,s.account_id)
    ) recipients where recipient is not null and recipient <> actor;
  end if;
  return jsonb_build_object('code','ok','state',item.visit_state,'version',item.visit_version);
end;
$$;

create or replace function public.marketplace_request_availability(lead uuid) returns text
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
      select s.account_id,'/dashboard/broker' from plotss_agency.seats s where s.agency_id=p.broker_id
        and (s.account_id=e.assignee_id or s.seat_role='owner') and plotss_agency.active_seat(p.broker_id,s.account_id)
    ) recipients where recipient<>actor;
  end if;
  return 'pending';
end
$$;

notify pgrst, 'reload schema';
commit;
