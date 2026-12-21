begin;

alter table public.report_evidence add column ready boolean not null default true;
alter table public.report_evidence add column content_digest text;
create unique index report_evidence_managed_path on public.report_evidence(file_path) where content_digest is not null;
drop policy if exists reports_public_insert on public.reports;
drop policy if exists report_evidence_insert on public.report_evidence;
revoke insert on public.reports, public.report_evidence from anon, authenticated;

drop policy if exists "Admin evidence access" on storage.objects;
create policy "Admin reads ready complaint evidence" on storage.objects for select to authenticated
using (bucket_id = 'complaint-evidence' and public.is_admin() and exists (
  select 1 from public.report_evidence where file_path = storage.objects.name and ready
));

-- The app validates the session, attachment bytes and reporter identity before using this server-only writer.
create function public.open_complaint_submission(attempt uuid, reporter uuid, contact text,
  listing uuid, subject uuid, category_value text, description_value text, severity_value text,
  attachment jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare found_report public.reports%rowtype; item public.report_evidence%rowtype;
  identity text := coalesce(reporter::text, lower(contact), attempt::text);
begin
  if reporter is not null and not exists (select 1 from public.profiles where id = reporter
    and suspended_at is null and deleted_at is null) then raise insufficient_privilege; end if;
  if attachment is not null and reporter is null then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(9411, pg_catalog.hashtext(identity));
  select * into found_report from public.reports where id = attempt;
  if found then
    if (found_report.reporter_id,found_report.reporter_email,found_report.property_id,found_report.reported_user_id,
        found_report.category,found_report.description,found_report.severity) is distinct from
       (reporter,contact,listing,subject,category_value,description_value,severity_value) then
      return jsonb_build_object('code','conflict');
    end if;
    select * into item from public.report_evidence where report_id = attempt and content_digest is not null;
    if item.content_digest is distinct from attachment->>'digest' then return jsonb_build_object('code','conflict'); end if;
  else
    if (reporter is not null or contact is not null) and (select count(*) from public.reports
      where created_at >= statement_timestamp() - interval '24 hours' and
        ((reporter is not null and reporter_id = reporter) or (reporter is null and lower(reporter_email) = lower(contact)))) >= 5 then
      return jsonb_build_object('code','limit');
    end if;
    insert into public.reports (id,reporter_id,reporter_email,property_id,reported_user_id,category,description,severity)
    values (attempt,reporter,contact,listing,subject,category_value,description_value,severity_value) returning * into found_report;
    if attachment is not null then
      insert into public.report_evidence (report_id,file_path,file_name,file_type,file_size,uploaded_by,ready,content_digest)
      values (attempt,attempt::text || '/' || gen_random_uuid()::text,attachment->>'name',attachment->>'type',
        (attachment->>'size')::integer,reporter,false,attachment->>'digest') returning * into item;
    end if;
  end if;
  return jsonb_build_object('code','ok','ref',found_report.ref,'path',item.file_path,'ready',item.ready);
end;
$$;

create function public.finish_complaint_attachment(attempt uuid, reporter uuid) returns boolean
language sql security definer set search_path = '' as $$
  with updated as (
    update public.report_evidence e set ready = true
    where e.report_id = attempt and e.uploaded_by = reporter and e.content_digest is not null
      and exists (select 1 from storage.objects o where o.bucket_id = 'complaint-evidence' and o.name = e.file_path
        and (o.metadata->>'size')::integer = e.file_size and o.metadata->>'mimetype' = e.file_type)
    returning 1
  ) select exists (select 1 from updated);
$$;

revoke all on function public.open_complaint_submission(uuid,uuid,text,uuid,uuid,text,text,text,jsonb),
  public.finish_complaint_attachment(uuid,uuid) from public,anon,authenticated;
grant execute on function public.open_complaint_submission(uuid,uuid,text,uuid,uuid,text,text,text,jsonb),
  public.finish_complaint_attachment(uuid,uuid) to service_role;

commit;
