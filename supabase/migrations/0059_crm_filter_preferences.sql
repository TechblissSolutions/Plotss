begin;

create table plotss_crm.filters (
  account_id uuid not null references public.profiles(id) on delete cascade,
  agency_id uuid not null references public.broker_profiles(id) on delete cascade,
  stage text check (stage in ('open','contacted','visit','negotiation','won','lost')),
  mine boolean not null default false,
  primary key(account_id,agency_id)
);
alter table plotss_crm.filters enable row level security;
revoke all on plotss_crm.filters from public, anon, authenticated, service_role;

create function public.crm_get_filter(agency uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('stage',f.stage,'mine',coalesce(f.mine,false))
  from (select public.current_plotss_account() as actor) c
  left join plotss_crm.filters f on f.account_id=c.actor and f.agency_id=agency
  where plotss_agency.member(agency,c.actor);
$$;

create function public.crm_set_filter(agency uuid, stage text, mine boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_plotss_account();
begin
  perform pg_advisory_xact_lock(9410,19);
  if not plotss_agency.member(agency,actor) or mine is null
    or (stage is not null and stage not in ('open','contacted','visit','negotiation','won','lost')) then return false; end if;
  insert into plotss_crm.filters values(actor,agency,stage,mine)
  on conflict (account_id,agency_id) do update set stage=excluded.stage,mine=excluded.mine;
  return true;
end;
$$;
revoke all on function public.crm_get_filter(uuid),public.crm_set_filter(uuid,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.crm_get_filter(uuid),public.crm_set_filter(uuid,text,boolean) to authenticated;

commit;
