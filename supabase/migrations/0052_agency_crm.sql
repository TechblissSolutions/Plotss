begin;
create schema plotss_crm;
revoke all on schema plotss_crm from public, anon, authenticated;

create table plotss_crm.leads (
  enquiry_id uuid primary key references public.enquiries(id) on delete cascade,
  stage text not null default 'open' check (stage in ('open','contacted','visit','negotiation','won','lost')),
  revision integer not null default 0,
  next_action_at timestamptz,
  outcome_reason text,
  check (stage<>'lost' or nullif(btrim(outcome_reason),'') is not null)
);
create table plotss_crm.activity (
  enquiry_id uuid not null references plotss_crm.leads(enquiry_id) on delete cascade,
  event_id uuid not null,
  author uuid not null references public.profiles(id),
  revision integer not null,
  assignment_version integer not null,
  requested_stage text not null,
  next_action_at timestamptz,
  outcome_reason text,
  note text,
  occurred_at timestamptz not null default now(),
  primary key(enquiry_id,event_id),
  unique(enquiry_id,revision)
);
alter table plotss_crm.leads enable row level security;
alter table plotss_crm.activity enable row level security;
revoke all on plotss_crm.leads, plotss_crm.activity from public, anon, authenticated;

create function public.crm_change_lead(target uuid,event uuid,expected integer,assigned_version integer,
  next_stage text,next_action timestamptz,reason text default null, note text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare item public.enquiries;
declare state plotss_crm.leads;
declare prior plotss_crm.activity;
declare actor uuid := public.current_plotss_account();
declare cleaned_reason text := nullif(btrim(reason),'');
declare cleaned_note text := nullif(btrim(note),'');
declare following_stage text;
begin
  if event is null or expected is null or assigned_version is null or next_stage is null or
    next_stage not in ('open','contacted','visit','negotiation','won','lost') or
    (next_stage='lost' and cleaned_reason is null) or length(cleaned_reason)>400 or length(cleaned_note)>1500
    or (next_action is not null and not isfinite(next_action)) then return 'invalid'; end if;
  perform pg_advisory_xact_lock(9410,19);
  select * into item from public.enquiries where id=target for update;
  if not found or not plotss_agency.enquiry_access(target,true) or
    not exists(select 1 from public.properties p where p.id=item.property_id and p.broker_id is not null) then return 'denied'; end if;
  if item.assignment_version is distinct from assigned_version then return 'conflict'; end if;
  select * into prior from plotss_crm.activity where enquiry_id=target and event_id=event;
  if found then
    if row(prior.author,prior.revision,prior.assignment_version,prior.requested_stage,prior.next_action_at,prior.outcome_reason,prior.note)
      is not distinct from row(actor,expected+1,assigned_version,next_stage,next_action,cleaned_reason,cleaned_note)
      then return 'duplicate'; end if;
    return 'conflict';
  end if;
  select * into state from plotss_crm.leads where enquiry_id=target;
  if coalesce(state.revision,0)<>expected then return 'conflict'; end if;
  state.stage:=coalesce(state.stage,'open');
  if state.stage in ('won','lost') then return 'closed'; end if;
  following_stage := case state.stage when 'open' then 'contacted' when 'contacted' then 'visit'
    when 'visit' then 'negotiation' when 'negotiation' then 'won' end;
  if next_stage<>state.stage and next_stage<>'lost' and next_stage is distinct from following_stage then return 'transition'; end if;
  insert into plotss_crm.leads values(target,next_stage,expected+1,next_action,cleaned_reason)
  on conflict(enquiry_id) do update set stage=excluded.stage,revision=excluded.revision,
    next_action_at=excluded.next_action_at,outcome_reason=excluded.outcome_reason;
  insert into plotss_crm.activity(enquiry_id,event_id,author,revision,assignment_version,requested_stage,next_action_at,outcome_reason,note)
    values(target,event,actor,expected+1,assigned_version,next_stage,next_action,cleaned_reason,cleaned_note);
  return 'applied';
end;
$$;

create function public.crm_list_leads(agency uuid, only_stage text default null, assignee uuid default null, skip integer default 0)
returns jsonb language sql stable security definer set search_path = '' as $$
  with scoped as materialized (
    select e.id,e.assignee_id,e.assignment_version,e.kind,e.visit_state,e.requested_start,
      e.confirmed_at,e.created_at,p.title,coalesce(c.stage,'open') as stage,
      coalesce(c.revision,0) as revision,c.next_action_at,c.outcome_reason
    from public.enquiries e join public.properties p on p.id=e.property_id
    left join plotss_crm.leads c on c.enquiry_id=e.id
    where p.broker_id=agency and plotss_agency.enquiry_access(e.id,true)
      and (assignee is null or e.assignee_id=assignee)
  ), page as (
    select * from scoped where only_stage is null or stage=only_stage
    order by created_at desc,id limit 50 offset greatest(skip,0)
  )
  select jsonb_build_object('source','marketplace','total',(select count(*) from scoped where only_stage is null or stage=only_stage),
    'counts',coalesce((select jsonb_object_agg(stage,size) from (select stage,count(*) size from scoped group by stage) as counts),'{}'),
    'items',coalesce((select jsonb_agg(to_jsonb(page) order by created_at desc,id) from page),'[]'));
$$;

create function public.crm_lead_activity(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when plotss_agency.enquiry_access(target,true) then coalesce((
    select jsonb_agg(jsonb_build_object('revision',x.revision,'stage',x.requested_stage,'note',x.note,
      'reason',x.outcome_reason,'nextActionAt',x.next_action_at,'at',x.occurred_at) order by x.revision desc)
    from (select * from plotss_crm.activity where enquiry_id=target order by revision desc limit 100) x
  ),'[]') end;
$$;
revoke all on function public.crm_change_lead(uuid,uuid,integer,integer,text,timestamptz,text,text),
  public.crm_list_leads(uuid,text,uuid,integer), public.crm_lead_activity(uuid) from public, anon, authenticated, service_role;
grant execute on function public.crm_change_lead(uuid,uuid,integer,integer,text,timestamptz,text,text),
  public.crm_list_leads(uuid,text,uuid,integer), public.crm_lead_activity(uuid) to authenticated;
commit;
