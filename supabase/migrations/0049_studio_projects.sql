begin;

create schema plotss_studio;
revoke all on schema plotss_studio from public, anon, authenticated;

create table plotss_studio.settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
insert into plotss_studio.settings default values;

create table plotss_studio.clients (
  account_id uuid primary key references public.profiles(id),
  created_at timestamptz not null default now()
);
create table plotss_studio.packages (
  code text not null,
  version integer not null,
  currency text not null check (currency in ('AED','USD','INR')),
  setup_minor bigint not null check (setup_minor > 1),
  monthly_minor bigint not null check (monthly_minor > 0),
  primary key (code,version,currency)
);
insert into plotss_studio.packages values
  ('essentials',1,'AED',79900,9900), ('showcase',1,'AED',249900,14900), ('signature',1,'AED',599900,24900);

create table plotss_studio.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references plotss_studio.clients(account_id),
  request_id uuid not null,
  title text not null check (length(title) between 1 and 120),
  brief text not null check (length(brief) between 1 and 4000),
  subtype text not null check (subtype in ('warehouse','industrial-land','villa','apartment','office','retail','agricultural')),
  stage text not null default 'brief' check (stage in ('brief','quoted','accepted','funded','assets','review','approved','paid','delivered','cancelled')),
  revision integer not null default 0,
  asset_revision integer not null default 0,
  created_at timestamptz not null default now(),
  unique (client_id,request_id)
);
create table plotss_studio.members (
  project_id uuid not null references plotss_studio.projects(id),
  account_id uuid not null references public.profiles(id),
  role text not null check (role in ('producer','reviewer')),
  primary key (project_id,role),
  unique (project_id,account_id)
);
create index studio_members_account on plotss_studio.members(account_id,project_id);
create table plotss_studio.quotations (
  project_id uuid primary key references plotss_studio.projects(id),
  package_code text not null,
  package_version integer not null,
  currency text not null,
  setup_minor bigint not null,
  monthly_minor bigint not null,
  accepted_at timestamptz,
  foreign key (package_code,package_version,currency) references plotss_studio.packages
);
create table plotss_studio.milestones (
  project_id uuid not null references plotss_studio.projects(id),
  kind text not null check (kind in ('advance','final')),
  simulated_minor bigint not null check (simulated_minor > 0),
  completed_at timestamptz not null default now(),
  primary key (project_id,kind)
);
create table plotss_studio.assets (
  project_id uuid not null references plotss_studio.projects(id),
  label text not null check (length(label) between 1 and 120),
  primary key (project_id,label)
);
create table plotss_studio.asset_versions (
  project_id uuid not null,
  revision integer not null check (revision > 0),
  label text not null,
  object_path text not null unique,
  primary key (project_id,revision),
  foreign key (project_id,label) references plotss_studio.assets
);
create table plotss_studio.approvals (
  project_id uuid not null,
  asset_revision integer not null,
  reviewer_id uuid not null references public.profiles(id),
  approved_at timestamptz not null default now(),
  primary key (project_id,asset_revision),
  foreign key (project_id,asset_revision) references plotss_studio.asset_versions
);
create table plotss_studio.revision_requests (
  project_id uuid not null,
  project_revision integer not null,
  asset_revision integer not null,
  note text not null check (length(note) between 1 and 1500),
  primary key (project_id,project_revision),
  foreign key (project_id,asset_revision) references plotss_studio.asset_versions
);
create table plotss_studio.deliveries (
  project_id uuid primary key,
  asset_revision integer not null,
  delivered_at timestamptz not null default now(),
  foreign key (project_id,asset_revision) references plotss_studio.approvals
);
create table plotss_studio.subscriptions (
  project_id uuid primary key references plotss_studio.deliveries(project_id),
  periods integer not null default 1 check (periods > 0),
  renewal_at timestamptz not null
);
create table plotss_studio.activity (
  project_id uuid not null references plotss_studio.projects(id),
  event_id uuid not null,
  revision integer not null,
  actor_id uuid not null references public.profiles(id),
  operation text not null,
  details jsonb not null,
  occurred_at timestamptz not null default now(),
  primary key (project_id,event_id),
  unique (project_id,revision)
);

do $$
declare name text;
begin
  for name in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='plotss_studio' and c.relkind='r'
  loop
    execute format('alter table plotss_studio.%I enable row level security',name);
  end loop;
end;
$$;
revoke all on all tables in schema plotss_studio from public, anon, authenticated;

create function plotss_studio.project_role(target uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when p.client_id=public.current_plotss_account() then 'client' else m.role end
  from plotss_studio.projects p
  left join plotss_studio.members m on m.project_id=p.id and m.account_id=public.current_plotss_account()
  where p.id=target and public.is_active_account()
    and (select enabled from plotss_studio.settings where singleton);
$$;
revoke all on function plotss_studio.project_role(uuid) from public, anon, authenticated;

create function plotss_studio.can_access_file(path text, writing boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when split_part(path,'/',1) ~ '^[a-f0-9-]{36}$'
      and pg_input_is_valid(split_part(path,'/',1),'uuid')
    then case when writing
      then plotss_studio.project_role(split_part(path,'/',1)::uuid)='producer'
        and exists (select 1 from plotss_studio.projects where id=split_part(path,'/',1)::uuid and stage in ('funded','assets'))
      else plotss_studio.project_role(split_part(path,'/',1)::uuid) is not null
        and exists (select 1 from plotss_studio.asset_versions where object_path=path)
      end
    else false end;
$$;
revoke all on function plotss_studio.can_access_file(text,boolean) from public, anon, authenticated;
grant execute on function plotss_studio.can_access_file(text,boolean) to authenticated;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('studio-assets','studio-assets',false,20971520,array['application/pdf','image/jpeg','image/png','image/webp','video/mp4','video/webm','model/gltf-binary']);
create policy studio_asset_upload on storage.objects for insert to authenticated
  with check (bucket_id='studio-assets' and plotss_studio.can_access_file(name,true));
create policy studio_asset_read on storage.objects for select to authenticated
  using (bucket_id='studio-assets' and plotss_studio.can_access_file(name,false));

create function public.studio_open_project(request uuid, title text, brief text, subtype text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.current_plotss_account();
  project plotss_studio.projects;
begin
  if not public.is_active_account() or not (select enabled from plotss_studio.settings where singleton) then raise insufficient_privilege; end if;
  insert into plotss_studio.clients(account_id) values(actor) on conflict do nothing;
  insert into plotss_studio.projects(client_id,request_id,title,brief,subtype)
    values(actor,request,btrim(title),btrim(brief),subtype) on conflict do nothing;
  select * into project from plotss_studio.projects p where p.client_id=actor and p.request_id=request;
  if not found or row(project.title,project.brief,project.subtype) is distinct from row(btrim(title),btrim(brief),subtype) then
    raise unique_violation using message='Studio request does not match the existing brief';
  end if;
  return project.id;
end;
$$;

create function public.studio_assign_project(target uuid, producer uuid, reviewer uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare project plotss_studio.projects;
begin
  if not public.is_admin() or not (select enabled from plotss_studio.settings where singleton) then raise insufficient_privilege; end if;
  select * into project from plotss_studio.projects where id=target for update;
  if not found or project.stage<>'brief' or producer is null or reviewer is null or
    producer=reviewer or project.client_id in (producer,reviewer) or
    (select count(*) from public.profiles where id in (producer,reviewer) and deleted_at is null and suspended_at is null)<>2
    then return false; end if;
  delete from plotss_studio.members where project_id=target;
  insert into plotss_studio.members values (target,producer,'producer'),(target,reviewer,'reviewer');
  return true;
end;
$$;

create function public.studio_get_project(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id',p.id,'title',p.title,'brief',p.brief,'subtype',p.subtype,'stage',p.stage,
    'role',plotss_studio.project_role(p.id),'revision',p.revision,'assetRevision',p.asset_revision,
    'quote',(select jsonb_build_object('package',q.package_code,'version',q.package_version,'currency',q.currency,
      'setupMinor',q.setup_minor::text,'monthlyMinor',q.monthly_minor::text,'acceptedAt',q.accepted_at)
      from plotss_studio.quotations q where q.project_id=p.id),
    'assets',coalesce((select jsonb_agg(jsonb_build_object('revision',v.revision,'label',v.label,'path',v.object_path) order by v.revision)
      from plotss_studio.asset_versions v where v.project_id=p.id),'[]'),
    'reviewNotes',coalesce((select jsonb_agg(jsonb_build_object('assetRevision',v.asset_revision,'note',v.note) order by v.project_revision)
      from plotss_studio.revision_requests v where v.project_id=p.id),'[]'),
    'approval',(select jsonb_build_object('assetRevision',a.asset_revision,'approvedAt',a.approved_at)
      from plotss_studio.approvals a where a.project_id=p.id order by a.asset_revision desc limit 1),
    'delivery',(select jsonb_build_object('assetRevision',d.asset_revision,'deliveredAt',d.delivered_at)
      from plotss_studio.deliveries d where d.project_id=p.id),
    'hosting',(select jsonb_build_object('periods',s.periods,'renewalAt',s.renewal_at) from plotss_studio.subscriptions s where s.project_id=p.id),
    'activity',coalesce((select jsonb_agg(jsonb_build_object('revision',a.revision,'action',a.operation,'at',a.occurred_at) order by a.revision)
      from plotss_studio.activity a where a.project_id=p.id),'[]')
  ) from plotss_studio.projects p where id=target and plotss_studio.project_role(target) is not null;
$$;

create function public.studio_list_projects() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'stage',p.stage,'revision',p.revision,
    'role',plotss_studio.project_role(p.id)) order by p.created_at desc,p.id),'[]')
  from (
    select candidate.* from plotss_studio.projects candidate
    where (candidate.client_id=public.current_plotss_account() or exists (
      select 1 from plotss_studio.members m where m.project_id=candidate.id and m.account_id=public.current_plotss_account()
    )) and plotss_studio.project_role(candidate.id) is not null
    order by candidate.created_at desc,candidate.id limit 100
  ) p;
$$;

create function public.studio_change_project(target uuid, event uuid, expected integer, operation text, payload jsonb default '{}')
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.current_plotss_account();
  project plotss_studio.projects;
  prior plotss_studio.activity;
  role text;
  required_role text;
  next_stage text;
  source_stages text[];
  asset_path text := payload->>'path';
  asset_label text := btrim(payload->>'label');
  note text := btrim(payload->>'note');
begin
  select * into project from plotss_studio.projects where id=target for update;
  if not found then return 'denied'; end if;
  role := plotss_studio.project_role(target);
  if role is null then return 'denied'; end if;
  select v.actor,v.source,v.destination into required_role,source_stages,next_stage from (values
    ('quote','producer',array['brief'],'quoted'),
    ('accept','client',array['quoted'],'accepted'),
    ('record-test-deposit','producer',array['accepted'],'funded'),
    ('attach-assets','producer',array['funded','assets'],'assets'),
    ('request-review','producer',array['assets'],'review'),
    ('request-revision','reviewer',array['review'],'assets'),
    ('approve','reviewer',array['review'],'approved'),
    ('record-test-final','producer',array['approved'],'paid'),
    ('deliver','producer',array['paid'],'delivered'),
    ('renew','client',array['delivered'],'delivered'),
    ('cancel','client',array['brief','quoted','accepted','funded','assets','review'],'cancelled')
  ) as v(command,actor,source,destination) where v.command=operation;
  if role is distinct from required_role then return 'denied'; end if;
  if event is null or expected is null or jsonb_typeof(payload) is distinct from 'object'
    or pg_column_size(payload)>8192 then return 'invalid'; end if;
  select * into prior from plotss_studio.activity a where a.project_id=target and a.event_id=event;
  if found then
    if (prior.actor_id,prior.operation,prior.revision,prior.details) is not distinct from
      (actor,operation,expected+1,payload) then return 'duplicate'; end if;
    return 'conflict';
  end if;
  if project.revision is distinct from expected then return 'conflict'; end if;
  if project.stage <> all(source_stages) then return 'invalid-stage'; end if;
  if operation in ('approve','request-revision') and (project.asset_revision=0 or
    payload->'assetRevision' is distinct from to_jsonb(project.asset_revision)) then return 'stale-asset'; end if;

  case operation
    when 'quote' then
      insert into plotss_studio.quotations(project_id,package_code,package_version,currency,setup_minor,monthly_minor)
      select target,code,version,currency,setup_minor,monthly_minor from plotss_studio.packages
      where code=payload->>'package' and currency=payload->>'currency' order by version desc limit 1;
      if not found then return 'invalid-package'; end if;
    when 'accept' then
      update plotss_studio.quotations set accepted_at=now() where project_id=target;
    when 'record-test-deposit' then
      insert into plotss_studio.milestones(project_id,kind,simulated_minor)
        select target,'advance',(setup_minor+1)/2 from plotss_studio.quotations where project_id=target and accepted_at is not null;
      if not found then return 'invalid-stage'; end if;
    when 'attach-assets' then
      if not coalesce(length(asset_label) between 1 and 120,false)
        or not coalesce(asset_path ~ ('^'||target::text||'/[a-zA-Z0-9._-]{1,180}$'),false)
        or not exists (select 1 from storage.objects where bucket_id='studio-assets' and name=asset_path)
        or exists (select 1 from plotss_studio.asset_versions where object_path=asset_path) then return 'invalid-asset'; end if;
      project.asset_revision := project.asset_revision+1;
      insert into plotss_studio.assets values (target,asset_label) on conflict do nothing;
      insert into plotss_studio.asset_versions values (target,project.asset_revision,asset_label,asset_path);
    when 'request-review' then
      if project.asset_revision=0 or exists (select 1 from plotss_studio.revision_requests where project_id=target and asset_revision=project.asset_revision)
        then return 'missing-assets'; end if;
    when 'request-revision' then
      if not coalesce(length(note) between 1 and 1500,false) then return 'invalid'; end if;
      insert into plotss_studio.revision_requests values (target,expected+1,project.asset_revision,note);
    when 'approve' then
      insert into plotss_studio.approvals(project_id,asset_revision,reviewer_id) values (target,project.asset_revision,actor);
    when 'record-test-final' then
      insert into plotss_studio.milestones(project_id,kind,simulated_minor)
      select target,'final',q.setup_minor-m.simulated_minor from plotss_studio.quotations q
      join plotss_studio.milestones m using(project_id) where q.project_id=target and m.kind='advance';
      if not found then return 'invalid-stage'; end if;
    when 'deliver' then
      insert into plotss_studio.deliveries(project_id,asset_revision) values (target,project.asset_revision);
      insert into plotss_studio.subscriptions(project_id,renewal_at) values (target,now()+interval '1 month');
    when 'renew' then
      update plotss_studio.subscriptions set periods=periods+1,renewal_at=greatest(renewal_at,now())+interval '1 month'
      where project_id=target;
    else null;
  end case;
  update plotss_studio.projects set revision=expected+1,stage=next_stage,asset_revision=project.asset_revision where id=target;
  insert into plotss_studio.activity(project_id,event_id,revision,actor_id,operation,details)
  values(target,event,expected+1,actor,operation,payload);
  return 'applied';
end;
$$;

revoke all on function public.studio_open_project(uuid,text,text,text), public.studio_assign_project(uuid,uuid,uuid),
  public.studio_get_project(uuid), public.studio_list_projects(), public.studio_change_project(uuid,uuid,integer,text,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.studio_open_project(uuid,text,text,text), public.studio_assign_project(uuid,uuid,uuid),
  public.studio_get_project(uuid), public.studio_list_projects(), public.studio_change_project(uuid,uuid,integer,text,jsonb)
  to authenticated;

commit;
