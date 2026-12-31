begin;

create table plotss_studio.sites (
  project_id uuid primary key references plotss_studio.projects(id),
  slug text not null unique check (length(slug) <= 72 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  revision integer not null default 0,
  published_revision integer,
  inactive_domain text unique,
  check (inactive_domain is null or (length(inactive_domain) <= 253 and inactive_domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'))
);
create table plotss_studio.site_versions (
  project_id uuid not null references plotss_studio.sites(project_id),
  revision integer not null,
  content jsonb not null,
  primary key(project_id,revision)
);
alter table plotss_studio.sites add foreign key(project_id,published_revision) references plotss_studio.site_versions;
create table plotss_studio.site_events (
  project_id uuid not null references plotss_studio.sites(project_id),
  event_id uuid not null,
  actor uuid not null references public.profiles(id),
  kind text not null check (kind in ('view','enquiry','save','publish','rollback','unpublish')),
  expected integer not null,
  details jsonb not null,
  created_at timestamptz not null default now(),
  primary key(project_id,event_id)
);
alter table plotss_studio.sites enable row level security;
alter table plotss_studio.site_versions enable row level security;
alter table plotss_studio.site_events enable row level security;
revoke all on plotss_studio.sites, plotss_studio.site_versions, plotss_studio.site_events from public, anon, authenticated;

create function plotss_studio.valid_site_content(target uuid, content jsonb) returns boolean
language plpgsql stable set search_path = '' as $$
declare section jsonb;
declare spec jsonb;
begin
  if jsonb_typeof(content) is distinct from 'object' or pg_column_size(content)>16384 or
    content - array['brand','theme','sections','specs'] <> '{}'::jsonb or
    not coalesce(length(btrim(content->>'brand')) between 1 and 100,false) or
    not coalesce(content->>'theme' in ('architectural','editorial'),false) or
    jsonb_typeof(content->'sections') is distinct from 'array' or jsonb_typeof(content->'specs') is distinct from 'array' then return false; end if;
  if jsonb_array_length(content->'sections') not between 1 and 30 or jsonb_array_length(content->'specs')>40 then return false; end if;
  for section in select value from jsonb_array_elements(content->'sections') loop
    if jsonb_typeof(section) <> 'object' or section - array['kind','label','assetRevision','text'] <> '{}'::jsonb or
      not coalesce(section->>'kind' in ('media','floor-plan','brochure','locality','enquiry','video','model','specifications'),false) or
      not coalesce(length(btrim(section->>'label')) between 1 and 100,false) or
      coalesce(length(section->>'text'),0)>1000 then return false; end if;
    if section ? 'assetRevision' and not exists(select 1 from plotss_studio.asset_versions a
      where a.project_id=target and to_jsonb(a.revision)=section->'assetRevision') then return false; end if;
  end loop;
  for spec in select value from jsonb_array_elements(content->'specs') loop
    if jsonb_typeof(spec)<>'object' or spec - array['label','value'] <> '{}'::jsonb
      or not coalesce(length(btrim(spec->>'label')) between 1 and 100,false)
      or not coalesce(length(btrim(spec->>'value')) between 1 and 200,false) then return false; end if;
  end loop;
  return true;
end;
$$;
revoke all on function plotss_studio.valid_site_content(uuid,jsonb) from public, anon, authenticated;

create function public.studio_change_site(target uuid, event uuid, operation text, expected integer, request jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare site plotss_studio.sites;
declare previous plotss_studio.site_events;
declare project plotss_studio.projects;
declare actor uuid := public.current_plotss_account();
declare permission text;
declare selected_revision integer;
begin
  select * into project from plotss_studio.projects where id=target for update;
  permission := plotss_studio.project_role(target);
  if permission is null or project.stage='cancelled' then return 'denied'; end if;
  if event is null or expected is null or jsonb_typeof(request) is distinct from 'object' or pg_column_size(request)>20000 then return 'invalid'; end if;
  select * into site from plotss_studio.sites where project_id=target;
  select * into previous from plotss_studio.site_events where project_id=target and event_id=event;
  if found then
    if row(previous.actor,previous.kind,previous.expected,previous.details) is not distinct from row(actor,operation,expected,request) then return 'duplicate'; end if;
    return 'conflict';
  end if;
  if operation in ('view','enquiry') then
    if site.revision is null or expected is distinct from coalesce(site.published_revision,site.revision) then return 'stale-preview'; end if;
    if operation='enquiry' and (not coalesce(length(btrim(request->>'message')) between 1 and 1200,false)
      or request - 'message' <> '{}'::jsonb) then return 'invalid'; end if;
    if operation='view' and request <> '{}'::jsonb then return 'invalid'; end if;
  else
    if permission not in ('client','producer') then return 'denied'; end if;
    if expected is distinct from coalesce(site.revision,0) then return 'conflict'; end if;
    if operation='save' then
      if not coalesce(length(request->>'slug') between 1 and 72 and request->>'slug' ~ '^[a-z0-9]+(-[a-z0-9]+)*$',false)
        or not plotss_studio.valid_site_content(target,request->'content') then return 'invalid'; end if;
      begin
        insert into plotss_studio.sites(project_id,slug,revision,inactive_domain)
        values(target,request->>'slug',expected+1,nullif(lower(btrim(request->>'domain')),''))
        on conflict (project_id) do update set slug=excluded.slug,revision=excluded.revision,inactive_domain=excluded.inactive_domain;
      exception when unique_violation then return 'collision';
        when check_violation then return 'invalid-domain';
      end;
      insert into plotss_studio.site_versions values(target,expected+1,request->'content');
    elsif operation in ('publish','rollback','unpublish') then
      if permission<>'client' or project.stage<>'delivered' or site.revision is null then return 'denied'; end if;
      if operation='publish' then selected_revision := site.revision;
      elsif operation='rollback' then
        select revision into selected_revision from plotss_studio.site_versions
        where project_id=target and to_jsonb(revision)=request->'version' and revision<site.revision;
        if not found then return 'invalid-version'; end if;
      end if;
      update plotss_studio.sites set published_revision=selected_revision where project_id=target;
    else return 'invalid';
    end if;
  end if;
  insert into plotss_studio.site_events(project_id,event_id,actor,kind,expected,details) values(target,event,actor,operation,expected,request);
  return 'applied';
end;
$$;

create function public.studio_get_site(slug text, requested_revision integer default null, published boolean default false)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('projectId',s.project_id,'slug',s.slug,'revision',v.revision,
    'latestRevision',s.revision,'publishedRevision',s.published_revision,
    'domain',case when s.inactive_domain is not null then jsonb_build_object('hostname',s.inactive_domain,'state','pending') end,
    'content',v.content - 'sections' || jsonb_build_object('sections',(
      select jsonb_agg(section || jsonb_build_object('fallback', section ? 'assetRevision' and not exists (
        select 1 from plotss_studio.asset_versions a join storage.objects o on o.bucket_id='studio-assets' and o.name=a.object_path
        where a.project_id=s.project_id and to_jsonb(a.revision)=section->'assetRevision'
      )) order by n)
      from jsonb_array_elements(v.content->'sections') with ordinality as blocks(section,n)
    )),
    'metrics',case when plotss_studio.project_role(s.project_id)='client' then (
      select jsonb_build_object('views',count(*) filter(where kind='view'),'enquiries',count(*) filter(where kind='enquiry'))
      from plotss_studio.site_events e where e.project_id=s.project_id) end
  )
  from plotss_studio.sites s join plotss_studio.projects p on p.id=s.project_id
  join plotss_studio.site_versions v on v.project_id=s.project_id and v.revision=case when published then s.published_revision else s.revision end
  where s.slug=studio_get_site.slug and p.stage<>'cancelled' and plotss_studio.project_role(s.project_id) is not null
    and (requested_revision is null or requested_revision=v.revision);
$$;
revoke all on function public.studio_change_site(uuid,uuid,text,integer,jsonb), public.studio_get_site(text,integer,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.studio_change_site(uuid,uuid,text,integer,jsonb), public.studio_get_site(text,integer,boolean)
  to authenticated;

commit;
