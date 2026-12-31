-- Executable local DB contract, deliberately outside fresh-migrations.json.
-- The wrapper verifies the disposable DB before this transactional fixture runs.
begin;
create schema plotss_studio_contract;
revoke all on schema plotss_studio_contract from public;
grant usage on schema plotss_studio_contract to authenticated;

create table plotss_studio_contract.projects (
  id uuid primary key,
  client_id uuid not null references public.profiles(id),
  producer_id uuid not null references public.profiles(id),
  reviewer_id uuid not null references public.profiles(id),
  stage text not null default 'brief',
  revision integer not null default 0,
  asset_revision integer not null default 0,
  approved_asset_revision integer,
  check (client_id <> producer_id and producer_id <> reviewer_id and reviewer_id <> client_id)
);
create table plotss_studio_contract.events (
  project_id uuid references plotss_studio_contract.projects(id) not null,
  id text not null,
  account_id uuid not null references public.profiles(id),
  action text not null,
  previous_revision integer not null,
  requested_asset_revision integer,
  asset_revision integer not null,
  observed_at timestamptz not null default transaction_timestamp(),
  primary key (project_id,id),
  unique (project_id,previous_revision)
);

create function plotss_studio_contract.actor() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.profiles
  where id=public.current_plotss_account() and suspended_at is null and deleted_at is null;
$$;
revoke all on function plotss_studio_contract.actor() from public;
grant execute on function plotss_studio_contract.actor() to authenticated;

alter table plotss_studio_contract.projects enable row level security;
alter table plotss_studio_contract.events enable row level security;
grant select on all tables in schema plotss_studio_contract to authenticated;
create policy studio_owned on plotss_studio_contract.projects for select to authenticated
using (plotss_studio_contract.actor() in (client_id,producer_id,reviewer_id));
create policy studio_events_owned on plotss_studio_contract.events for select to authenticated
using (exists (select 1 from plotss_studio_contract.projects p where p.id=project_id));

create function plotss_studio_contract.transition(target uuid, event_id text, expected integer, operation text, reviewed integer default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  person uuid := plotss_studio_contract.actor();
  project plotss_studio_contract.projects;
  prior plotss_studio_contract.events;
  required_actor uuid;
  stage_after text;
  stages_before text[];
begin
  if person is null then return 'denied'; end if;
  select * into project from plotss_studio_contract.projects where id=target for update;
  if not found or person not in (project.client_id, project.producer_id, project.reviewer_id) then return 'denied'; end if;
  select v.actor,v.stages,v.destination into required_actor,stages_before,stage_after from (values
    ('quote',project.producer_id,array['brief'],'quoted'),
    ('accept',project.client_id,array['quoted'],'accepted'),
    ('record-test-deposit',project.producer_id,array['accepted'],'funded'),
    ('attach-assets',project.producer_id,array['funded','assets'],'assets'),
    ('request-review',project.producer_id,array['assets'],'review'),
    ('request-revision',project.reviewer_id,array['review'],'assets'),
    ('approve',project.reviewer_id,array['review'],'approved'),
    ('deliver',project.producer_id,array['approved'],'delivered'),
    ('renew',project.client_id,array['delivered'],'delivered'),
    ('cancel',project.client_id,array['brief','quoted','accepted','funded','assets','review'],'cancelled')
  ) as v(action,actor,stages,destination) where v.action=operation;
  if person is distinct from required_actor then return 'denied'; end if;
  if event_id is null or length(trim(event_id)) not between 1 and 128 then return 'invalid'; end if;
  select * into prior from plotss_studio_contract.events where project_id=target and id=event_id;
  if found then
    if prior.account_id=person and prior.action=operation and prior.previous_revision=expected and prior.requested_asset_revision is not distinct from reviewed then return 'duplicate'; end if;
    return 'conflict';
  end if;
  if project.revision is distinct from expected then return 'conflict'; end if;
  if project.stage <> all(stages_before) then return 'invalid-stage'; end if;
  if operation='approve' and (project.asset_revision=0 or project.asset_revision is distinct from reviewed) then return 'stale-asset'; end if;
  if operation='request-review' and project.asset_revision=0 then return 'missing-assets'; end if;
  if operation='deliver' and project.approved_asset_revision is distinct from project.asset_revision then return 'stale-asset'; end if;
  update plotss_studio_contract.projects set revision=revision+1, stage=stage_after,
    asset_revision=asset_revision+case when operation='attach-assets' then 1 else 0 end,
    approved_asset_revision=case when operation='approve' then asset_revision else approved_asset_revision end
  where id=target returning * into project;
  insert into plotss_studio_contract.events (project_id,id,account_id,action,previous_revision,requested_asset_revision,asset_revision)
  values (target,event_id,person,operation,expected,reviewed,project.asset_revision);
  return 'applied';
end;
$$;
revoke all on function plotss_studio_contract.transition(uuid,text,integer,text,integer) from public;
grant execute on function plotss_studio_contract.transition(uuid,text,integer,text,integer) to authenticated;

create function pg_temp.actor(id text) returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',id,'iss','http://127.0.0.1:55431/auth/v1','role','authenticated')::text,true);
$$;
create function pg_temp.check_result(ok boolean,label text) returns boolean language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Studio contract failed: %',label; end if;
  return true;
end;
$$;

insert into auth.users (id,email,email_confirmed_at,aud,role)
select concat('00000000-0000-4000-8000-000000000',n)::uuid,concat('studio-fixture-',n,'@example.invalid'),now(),'authenticated','authenticated'
from (values ('401'),('402'),('403'),('404'),('405'),('406')) as f(n);
insert into plotss_studio_contract.projects(id,client_id,producer_id,reviewer_id) values
('00000000-0000-4000-8000-000000000409','00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000402','00000000-0000-4000-8000-000000000403'),
('00000000-0000-4000-8000-000000000410','00000000-0000-4000-8000-000000000404','00000000-0000-4000-8000-000000000405','00000000-0000-4000-8000-000000000406');
\set project '00000000-0000-4000-8000-000000000409'
set local role authenticated;
select pg_temp.actor('00000000-0000-4000-8000-000000000404');
select pg_temp.check_result((select array_agg(id::text) from plotss_studio_contract.projects)=array['00000000-0000-4000-8000-000000000410'],'own project only');
select pg_temp.check_result(plotss_studio_contract.transition(:'project','other',0,'accept')='denied','other client cannot act');
select pg_temp.actor('00000000-0000-4000-8000-000000000402');
select pg_temp.check_result(plotss_studio_contract.transition(:'project','quote',0,'quote')='applied','quote');
select pg_temp.check_result(plotss_studio_contract.transition(:'project','quote',0,'quote')='duplicate','idempotent quote');
select pg_temp.actor('00000000-0000-4000-8000-000000000401');
select pg_temp.check_result(plotss_studio_contract.transition(:'project','accept',1,'accept')='applied','accept');
select pg_temp.actor('00000000-0000-4000-8000-000000000402');
select pg_temp.check_result(plotss_studio_contract.transition(:'project','fund',2,'record-test-deposit')='applied','simulated deposit');
select pg_temp.check_result(plotss_studio_contract.transition(:'project','review-early',3,'request-review')='invalid-stage','missing assets');
select pg_temp.check_result(plotss_studio_contract.transition(:'project','assets',3,'attach-assets')='applied','asset revision one');
select pg_temp.check_result(plotss_studio_contract.transition(:'project','review',4,'request-review')='applied','review');
select pg_temp.actor('00000000-0000-4000-8000-000000000403');
select pg_temp.check_result(plotss_studio_contract.transition(:'project','approve-old',5,'approve',0)='stale-asset','old revision denied');
select pg_temp.check_result(plotss_studio_contract.transition(:'project','approve',5,'approve',1)='applied','versioned approval');
select pg_temp.check_result((select count(*)=6 from plotss_studio_contract.events),'exactly six events');
select pg_temp.actor('00000000-0000-4000-8000-000000000404');
select pg_temp.check_result((select count(*)=0 from plotss_studio_contract.events),'other client sees no records');
rollback;
