begin;

create or replace function public.studio_submit_site_enquiry(site_slug text, site_revision integer, event uuid, message text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare caller_id uuid := public.current_plotss_account();
declare project_key uuid;
declare cleaned text := nullif(btrim(message),'');
begin
  if not public.is_active_account() or event is null or cleaned is null or length(cleaned)>1200 then return false; end if;
  select id into project_key from plotss_studio.projects where id=(select project_id from plotss_studio.sites where slug=site_slug) for update;
  if not exists (select 1 from plotss_studio.published_local_site(site_slug) s where s.project_id=project_key and s.revision=site_revision
    and s.content->'sections' @> '[{"kind":"enquiry"}]') then return false; end if;
  insert into plotss_studio.site_events(project_id,event_id,actor,kind,expected,details)
  values(project_key,event,caller_id,'enquiry',site_revision,jsonb_build_object('message',cleaned))
  on conflict (project_id,event_id) do nothing;
  return exists(select 1 from plotss_studio.site_events e where e.project_id=project_key and e.event_id=event
    and e.actor=caller_id and e.kind='enquiry' and e.expected=site_revision and e.details=jsonb_build_object('message',cleaned));
end;
$$;

commit;
