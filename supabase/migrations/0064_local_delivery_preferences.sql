begin;

alter table plotss_crm.notice_preferences add column channels text[] not null default array['in-app']
  check (cardinality(channels)<=5 and array_position(channels,null) is null and
    channels <@ array['in-app','mail-sink','sms-double','whatsapp-double','push-double']);

create function public.crm_set_notice_channels(requested text[]) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.current_plotss_account();
begin
  perform pg_advisory_xact_lock(9410,19);
  if not public.is_active_account() or requested is null or cardinality(requested)>5
    or array_position(requested,null) is not null
    or not requested <@ array['in-app','mail-sink','sms-double','whatsapp-double','push-double'] then return false; end if;
  if not requested <@ array['in-app'] and coalesce(auth.jwt()->>'iss','') not in
    ('http://127.0.0.1:55731/auth/v1','http://127.0.0.1:55831/auth/v1') then return false; end if;
  insert into plotss_crm.notice_preferences(account_id,channels)
  values(actor,array(select distinct channel from unnest(requested) channel order by channel))
  on conflict(account_id) do update set channels=excluded.channels;
  return true;
end;
$$;

create function public.crm_notice_settings() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('enabled',coalesce(p.enabled,true),'marketing',coalesce(p.marketing,false),
    'locale',coalesce(p.locale,'en-IN'),'quietUntil',p.quiet_until,'channels',coalesce(p.channels,array['in-app']))
  from (select public.current_plotss_account() actor) c
  left join plotss_crm.notice_preferences p on p.account_id=c.actor
  where public.is_active_account();
$$;

revoke all on function public.crm_set_notice_channels(text[]),public.crm_notice_settings()
  from public,anon,authenticated,service_role;
grant execute on function public.crm_set_notice_channels(text[]),public.crm_notice_settings() to authenticated;

create or replace function plotss_crm.queue_follow_up() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.next_action_at is not null and new.requested_stage not in ('won','lost') then
    insert into plotss_crm.outbox(enquiry_id,event_id,recipient,assignment_version,template,purpose,channel,next_attempt)
    select new.enquiry_id,new.event_id,e.assignee_id,new.assignment_version,
      'lead-follow-up','operational',c.channel,new.next_action_at
    from public.enquiries e left join plotss_crm.notice_preferences p on p.account_id=e.assignee_id
    cross join lateral unnest(coalesce(p.channels,array['in-app'])) c(channel)
    where e.id=new.enquiry_id and e.assignee_id is not null
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create or replace function public.crm_notice_preferences(enabled boolean, marketing boolean, locale text, quiet_until timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(9410,19);
  if not public.is_active_account() or enabled is null or marketing is null or locale is null or
    locale not in ('en-IN','en-US','en-AE','ar-AE') or (quiet_until is not null and not isfinite(quiet_until)) then return false; end if;
  insert into plotss_crm.notice_preferences(account_id,enabled,marketing,locale,quiet_until) values(public.current_plotss_account(),enabled,marketing,locale,quiet_until)
  on conflict(account_id) do update set enabled=excluded.enabled,marketing=excluded.marketing,locale=excluded.locale,quiet_until=excluded.quiet_until;
  return true;
end;
$$;

create or replace function plotss_crm.deliver_notice(target uuid, claim uuid, simulate_failure boolean default false)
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
  if not coalesce(preferences.enabled,true) or
    not job.channel=any(coalesce(preferences.channels,array['in-app'])) or (job.purpose='marketing' and not coalesce(preferences.marketing,false)) or not exists (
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

commit;
