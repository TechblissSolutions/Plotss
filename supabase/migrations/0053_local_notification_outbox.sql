begin;

create table plotss_crm.notice_preferences (
  account_id uuid primary key references public.profiles(id),
  enabled boolean not null default true,
  marketing boolean not null default false,
  locale text not null default 'en-IN' check (locale in ('en-IN','en-US','en-AE','ar-AE')),
  quiet_until timestamptz
);
create table plotss_crm.outbox (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null,
  event_id uuid not null,
  recipient uuid not null references public.profiles(id),
  assignment_version integer not null,
  template text not null check (template in ('lead-follow-up','lead-assigned')),
  purpose text not null check (purpose in ('operational','marketing')),
  channel text not null check (channel in ('in-app','mail-sink','sms-double','whatsapp-double','push-double')),
  state text not null default 'queued' check (state in ('queued','leased','delivered','cancelled','dead-letter')),
  attempts integer not null default 0,
  next_attempt timestamptz not null default now(),
  lease uuid,
  lease_expires timestamptz,
  foreign key (enquiry_id,event_id) references plotss_crm.activity(enquiry_id,event_id) on delete cascade,
  unique (enquiry_id,event_id,recipient,channel)
);
create index crm_outbox_due on plotss_crm.outbox(next_attempt,id) where state in ('queued','leased');
create table plotss_crm.sink_receipts (
  notice_id uuid primary key references plotss_crm.outbox(id) on delete cascade,
  channel text not null,
  template text not null,
  locale text not null,
  received_at timestamptz not null default now()
);
alter table plotss_crm.notice_preferences enable row level security;
alter table plotss_crm.outbox enable row level security;
alter table plotss_crm.sink_receipts enable row level security;
revoke all on plotss_crm.notice_preferences,plotss_crm.outbox,plotss_crm.sink_receipts from public, anon, authenticated;

create function plotss_crm.queue_follow_up() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.next_action_at is not null and new.requested_stage not in ('won','lost') then
    insert into plotss_crm.outbox(enquiry_id,event_id,recipient,assignment_version,template,purpose,channel,next_attempt)
    select new.enquiry_id,new.event_id,e.assignee_id,new.assignment_version,
      'lead-follow-up','operational','in-app',new.next_action_at
    from public.enquiries e where e.id=new.enquiry_id and e.assignee_id is not null
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function plotss_crm.queue_follow_up() from public, anon, authenticated;
create trigger queue_crm_follow_up after insert on plotss_crm.activity
for each row execute function plotss_crm.queue_follow_up();

create function public.crm_notice_preferences(enabled boolean, marketing boolean, locale text, quiet_until timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_account() or enabled is null or marketing is null or locale is null or
    locale not in ('en-IN','en-US','en-AE','ar-AE') or (quiet_until is not null and not isfinite(quiet_until)) then return false; end if;
  insert into plotss_crm.notice_preferences values(public.current_plotss_account(),enabled,marketing,locale,quiet_until)
  on conflict(account_id) do update set enabled=excluded.enabled,marketing=excluded.marketing,locale=excluded.locale,quiet_until=excluded.quiet_until;
  return true;
end;
$$;
revoke all on function public.crm_notice_preferences(boolean,boolean,text,timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.crm_notice_preferences(boolean,boolean,text,timestamptz) to authenticated;

create function plotss_crm.lease_notices(batch_size integer)
returns table(notice_id uuid,lease_id uuid) language sql security definer set search_path = '' as $$
  update plotss_crm.outbox q set state='leased',lease=gen_random_uuid(),lease_expires=statement_timestamp()+interval '2 minutes'
  from (select id from plotss_crm.outbox
    where (state='queued' and next_attempt<=statement_timestamp())
      or (state='leased' and lease_expires<=statement_timestamp())
    order by next_attempt,id limit least(greatest(batch_size,1),50) for update skip locked) jobs
  where jobs.id=q.id returning q.id,q.lease;
$$;

create function plotss_crm.deliver_notice(target uuid, claim uuid, simulate_failure boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare job plotss_crm.outbox;
declare preferences plotss_crm.notice_preferences;
declare title text;
declare message text;
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into job from plotss_crm.outbox where id=target for update;
  if not found or job.state<>'leased' or job.lease is distinct from claim or job.lease_expires<=statement_timestamp()
    then return 'expired-lease'; end if;
  select * into preferences from plotss_crm.notice_preferences where account_id=job.recipient;
  if not coalesce(preferences.enabled,true) or (job.purpose='marketing' and not coalesce(preferences.marketing,false)) or not exists (
    select 1 from public.enquiries e
    join public.properties p on p.id=e.property_id
    join plotss_crm.leads l on l.enquiry_id=e.id
    join plotss_crm.activity a on a.enquiry_id=e.id and a.revision=l.revision
    where e.id=job.enquiry_id and e.assignee_id=job.recipient and e.assignment_version=job.assignment_version
      and a.event_id=job.event_id and l.stage not in ('won','lost')
      and plotss_agency.member(p.broker_id,job.recipient)
  ) then
    update plotss_crm.outbox set state='cancelled',lease=null,lease_expires=null where id=target;
    return 'cancelled';
  end if;
  if preferences.quiet_until>statement_timestamp() then
    update plotss_crm.outbox set state='queued',next_attempt=preferences.quiet_until,lease=null,lease_expires=null where id=target;
    return 'quiet-period';
  end if;
  if simulate_failure then
    update plotss_crm.outbox set state=case when job.attempts+1>=3 then 'dead-letter' else 'queued' end,
      attempts=job.attempts+1,next_attempt=statement_timestamp()+make_interval(secs=>60*(job.attempts+1)),
      lease=null,lease_expires=null where id=target;
    return case when job.attempts+1>=3 then 'dead-letter' else 'retry' end;
  end if;
  if job.channel='in-app' then
    title := case when preferences.locale='ar-AE' then 'متابعة الاستفسار' else 'Lead follow-up' end;
    message := case when preferences.locale='ar-AE' then 'راجع موعد المتابعة في لوحة الوكالة.' else 'Review the scheduled follow-up in your agency dashboard.' end;
    insert into public.notifications(id,user_id,title,body,link) values(target,job.recipient,title,message,'/dashboard/broker')
    on conflict(id) do nothing;
  else
    insert into plotss_crm.sink_receipts values(target,job.channel,job.template,coalesce(preferences.locale,'en-IN'),now())
    on conflict(notice_id) do nothing;
  end if;
  update plotss_crm.outbox set state='delivered',attempts=job.attempts+1,lease=null,lease_expires=null where id=target;
  return 'delivered';
end;
$$;

create function plotss_crm.retry_notice(target uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update plotss_crm.outbox set state='queued',attempts=0,next_attempt=now()
  where id=target and state='dead-letter';
  return found;
end;
$$;
revoke all on function plotss_crm.lease_notices(integer), plotss_crm.deliver_notice(uuid,uuid,boolean), plotss_crm.retry_notice(uuid)
  from public, anon, authenticated, service_role;
commit;
