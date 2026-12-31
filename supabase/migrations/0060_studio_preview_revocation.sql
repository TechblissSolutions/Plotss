begin;

create or replace function public.studio_change_preview(project uuid, revision integer, open_preview boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_plotss_account();
begin
  if actor is null or open_preview is null then return false; end if;
  if not open_preview then
    delete from plotss_studio.preview_access a
    where (a.project_id,a.revision,a.account_id) = (project,studio_change_preview.revision,actor);
    return true;
  end if;
  if plotss_studio.project_role(project) is null or not exists (
    select 1 from plotss_studio.sites s join plotss_studio.projects p on p.id=s.project_id
    where s.project_id=project and s.revision=studio_change_preview.revision and p.stage<>'cancelled'
  ) then return false; end if;
  insert into plotss_studio.preview_access values(project, studio_change_preview.revision, actor, statement_timestamp()+interval '30 minutes')
  on conflict on constraint preview_access_pkey do update set expires_at=excluded.expires_at;
  return true;
end;
$$;

commit;
