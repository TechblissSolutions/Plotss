begin;

create table plotss_studio.preview_access (
  project_id uuid not null,
  revision integer not null,
  account_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  primary key(project_id, revision, account_id),
  foreign key(project_id, revision) references plotss_studio.site_versions on delete cascade
);
alter table plotss_studio.preview_access enable row level security;
revoke all on plotss_studio.preview_access from public, anon, authenticated, service_role;

create function public.studio_change_preview(project uuid, revision integer, open_preview boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_plotss_account();
begin
  if actor is null or open_preview is null then return false; end if;
  if not open_preview then
    delete from plotss_studio.preview_access a where (a.project_id,a.revision,a.account_id) = (project,revision,actor);
    return true;
  end if;
  if plotss_studio.project_role(project) is null or not exists (
    select 1 from plotss_studio.sites s join plotss_studio.projects p on p.id=s.project_id
    where s.project_id=project and s.revision=studio_change_preview.revision and p.stage<>'cancelled'
  ) then return false; end if;
  insert into plotss_studio.preview_access values(project, revision, actor, statement_timestamp()+interval '30 minutes')
  on conflict on constraint preview_access_pkey do update set expires_at=excluded.expires_at;
  return true;
end;
$$;

create function public.studio_read_preview(project uuid, site_slug text, revision integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.studio_get_site(site_slug, revision, false)
  where exists (
    select 1 from plotss_studio.preview_access a join plotss_studio.sites s on s.project_id=a.project_id and s.revision=a.revision
    where a.project_id=project and s.slug=site_slug and a.revision=studio_read_preview.revision
      and a.account_id=public.current_plotss_account() and a.expires_at>statement_timestamp()
  );
$$;

create function plotss_studio.published_local_site(site_slug text)
returns table(project_id uuid, revision integer, asset_revision integer, content jsonb)
language sql stable security definer set search_path = '' as $$
  select s.project_id, v.revision, d.asset_revision, v.content
  from plotss_studio.sites s
  join plotss_studio.projects p on p.id=s.project_id and p.stage='delivered'
  join plotss_studio.deliveries d on d.project_id=p.id and d.asset_revision=p.asset_revision
  join plotss_studio.approvals a on a.project_id=p.id and a.asset_revision=d.asset_revision
  join plotss_studio.site_versions v on (v.project_id,v.revision)=(s.project_id,s.published_revision)
  where s.slug=site_slug
    and exists (select 1 from plotss_studio.settings where singleton and enabled)
    and exists (select 1 from plotss_identity.issuers where provider='supabase' and enabled
      and issuer in ('http://127.0.0.1:55731/auth/v1','http://127.0.0.1:55831/auth/v1'));
$$;
revoke all on function plotss_studio.published_local_site(text) from public, anon, authenticated, service_role;

create function public.studio_published_asset(site_slug text, site_revision integer, asset_revision integer) returns text
language sql stable security definer set search_path = '' as $$
  select a.object_path from plotss_studio.published_local_site(site_slug) s
  join plotss_studio.asset_versions a on a.project_id=s.project_id and a.revision=s.asset_revision
  join storage.objects o on o.bucket_id='studio-assets' and o.name=a.object_path
  where s.revision=site_revision and a.revision=studio_published_asset.asset_revision
    and exists (select 1 from jsonb_array_elements(s.content->'sections') b where b->'assetRevision'=to_jsonb(a.revision));
$$;

create function public.studio_get_published_site(site_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('revision',s.revision,'content',jsonb_build_object('brand',s.content->>'brand','theme',s.content->>'theme',
    'specs',coalesce((select jsonb_agg(jsonb_build_object('label',b->>'label','value',b->>'value') order by n)
      from jsonb_array_elements(s.content->'specs') with ordinality blocks(b,n)),'[]'), 'sections',(
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind',b->>'kind','label',b->>'label','text',b->>'text',
      'assetRevision',case when b->'assetRevision'=to_jsonb(s.asset_revision) and a.path is not null then s.asset_revision end,
      'assetType',case when b->'assetRevision'=to_jsonb(s.asset_revision) then reverse(split_part(reverse(a.path),'.',1)) end,
      'fallback',b ? 'assetRevision' and (b->'assetRevision'<>to_jsonb(s.asset_revision) or a.path is null))) order by n)
    from jsonb_array_elements(s.content->'sections') with ordinality blocks(b,n)
  ))) from plotss_studio.published_local_site(site_slug) s
  cross join lateral (select public.studio_published_asset(site_slug,s.revision,s.asset_revision) as path) a;
$$;

create function public.studio_submit_site_enquiry(site_slug text, site_revision integer, event uuid, message text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_plotss_account();
declare target uuid;
declare cleaned text := nullif(btrim(message),'');
begin
  if not public.is_active_account() or event is null or cleaned is null or length(cleaned)>1200 then return false; end if;
  select id into target from plotss_studio.projects where id=(select project_id from plotss_studio.sites where slug=site_slug) for update;
  if not exists (select 1 from plotss_studio.published_local_site(site_slug) s where s.project_id=target and s.revision=site_revision
    and s.content->'sections' @> '[{"kind":"enquiry"}]') then return false; end if;
  insert into plotss_studio.site_events(project_id,event_id,actor,kind,expected,details)
  values(target,event,actor,'enquiry',site_revision,jsonb_build_object('message',cleaned))
  on conflict (project_id,event_id) do nothing;
  return exists(select 1 from plotss_studio.site_events e where e.project_id=target and e.event_id=event
    and e.actor=actor and e.kind='enquiry' and e.expected=site_revision and e.details=jsonb_build_object('message',cleaned));
end;
$$;

create function public.studio_list_sites() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.slug),'[]') from (
    select s.project_id, s.slug, s.revision, s.published_revision, p.title
    from plotss_studio.sites s join plotss_studio.projects p on p.id=s.project_id
    where p.stage<>'cancelled' and (p.client_id=public.current_plotss_account() or exists (
      select 1 from plotss_studio.members m where m.project_id=p.id and m.account_id=public.current_plotss_account()
    )) and plotss_studio.project_role(p.id) is not null
    order by s.slug limit 60
  ) q;
$$;

revoke all on function public.studio_change_preview(uuid,integer,boolean), public.studio_read_preview(uuid,text,integer),
  public.studio_published_asset(text,integer,integer), public.studio_get_published_site(text),
  public.studio_submit_site_enquiry(text,integer,uuid,text), public.studio_list_sites() from public, anon, authenticated, service_role;
grant execute on function public.studio_change_preview(uuid,integer,boolean), public.studio_read_preview(uuid,text,integer),
  public.studio_submit_site_enquiry(text,integer,uuid,text), public.studio_list_sites() to authenticated;
grant execute on function public.studio_get_published_site(text) to anon, authenticated;
grant execute on function public.studio_published_asset(text,integer,integer) to service_role;

commit;
