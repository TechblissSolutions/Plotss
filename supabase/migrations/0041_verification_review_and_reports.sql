begin;

alter table public.reports drop constraint reports_category_check;
alter table public.reports add constraint reports_category_check
  check (category in ('spam','fraud','misleading','duplicate','inappropriate','other','unavailable','price_differs','details_incorrect'));

alter function public.open_complaint_submission(uuid,uuid,text,uuid,uuid,text,text,text,jsonb) set schema plotss_journey;
revoke all on function plotss_journey.open_complaint_submission(uuid,uuid,text,uuid,uuid,text,text,text,jsonb)
  from public,anon,authenticated,service_role;

create function public.open_complaint_submission(attempt uuid, reporter uuid, contact text,
  listing uuid, subject uuid, category_value text, description_value text, severity_value text,
  attachment jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare duplicate_ref text;
begin
  if category_value in ('unavailable','price_differs','details_incorrect') then
    if listing is null then raise check_violation; end if;
    if reporter is not null and attachment is null then
      if not exists(select 1 from public.profiles where id=reporter and suspended_at is null and deleted_at is null) then
        raise insufficient_privilege;
      end if;
      perform pg_advisory_xact_lock(9411,pg_catalog.hashtext(reporter::text));
      if not exists(select 1 from public.reports where id=attempt) then
        select r.ref into duplicate_ref from public.reports r
        where r.property_id=listing and r.reporter_id=reporter and r.category=category_value
          and r.reported_user_id is not distinct from subject and r.description=description_value and r.severity=severity_value
          and r.status not in ('resolved','dismissed') and r.created_at>=statement_timestamp()-interval '24 hours'
          and not exists(select 1 from public.report_evidence e where e.report_id=r.id)
        order by r.created_at desc,r.id limit 1;
        if duplicate_ref is not null then return jsonb_build_object('code','ok','ref',duplicate_ref); end if;
      end if;
    end if;
  end if;
  return plotss_journey.open_complaint_submission(attempt,reporter,contact,listing,subject,category_value,description_value,severity_value,attachment);
end
$$;
revoke all on function public.open_complaint_submission(uuid,uuid,text,uuid,uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.open_complaint_submission(uuid,uuid,text,uuid,uuid,text,text,text,jsonb) to service_role;

create function public.marketplace_review_document_access(document uuid) returns text
language sql stable security definer set search_path='' as $$
  select d.file_url from public.verification_documents d join public.properties p on p.id=d.property_id
    join storage.objects o on o.bucket_id='listing-docs' and o.name=d.file_url
  where d.id=document and plotss_journey.can_review_fact(p,public.current_plotss_account())
$$;

create function public.marketplace_availability_policy(days integer default null) returns integer
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin() or not public.is_active_account() then raise insufficient_privilege; end if;
  if days is not null then
    if days not between 1 and 30 then raise check_violation; end if;
    update plotss_journey.availability_policy set recent_days=days where singleton;
  end if;
  return (select recent_days from plotss_journey.availability_policy where singleton);
end
$$;

create function public.marketplace_listing_notice(listing_slug text) returns text
language sql stable security definer set search_path='' as $$
  select case when p.status='sold' then 'closed' else 'paused' end
  from public.properties p where p.slug=listing_slug and plotss_journey.availability_scope(p)
    and (p.status='sold' or (p.availability_paused and plotss_journey.eligible_marketplace_offer(p)))
$$;

create or replace function plotss_journey.availability_request_view(listing uuid,buyer uuid) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('state',case when r.state='pending' and r.expires_at<=statement_timestamp() then 'expired' else r.state end,
    'requestedAt',r.requested_at,'answeredAt',r.answered_at,'responseTerms',r.response_terms)
  from plotss_journey.availability_requests r where r.property_id=listing and r.buyer_id=buyer
    and (r.buyer_id=public.current_plotss_account() or plotss_agency.enquiry_access(r.enquiry_id,true))
  order by r.requested_at desc,r.id desc limit 1
$$;

create function plotss_journey.finish_unneeded_availability_request() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if (new.status='closed' and old.status<>'closed') or
    (new.visit_state in ('cancelled','declined') and new.visit_state is distinct from old.visit_state) then
    update plotss_journey.availability_requests set state='closed',answered_at=clock_timestamp()
    where enquiry_id=new.id and state='pending';
  end if;
  return null;
end
$$;
create trigger finish_unneeded_availability_request after update of status,visit_state on public.enquiries
for each row execute function plotss_journey.finish_unneeded_availability_request();

revoke all on function plotss_journey.finish_unneeded_availability_request() from public,anon,authenticated,service_role;
revoke all on function public.marketplace_review_document_access(uuid),public.marketplace_availability_policy(integer) from public,anon;
grant execute on function public.marketplace_review_document_access(uuid),public.marketplace_availability_policy(integer) to authenticated;
revoke all on function public.marketplace_listing_notice(text) from public,anon,authenticated;
grant execute on function public.marketplace_listing_notice(text) to service_role;

create table plotss_journey.document_review_versions (
  document_id uuid primary key references public.verification_documents(id) on delete cascade,
  evidence_version jsonb not null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz not null default clock_timestamp()
);
alter table plotss_journey.document_review_versions enable row level security;
revoke all on plotss_journey.document_review_versions from public,anon,authenticated,service_role;

create function public.marketplace_review_listing_document(document uuid, outcome text, reference text) returns uuid
language plpgsql security definer set search_path='' as $$
declare p public.properties%rowtype; d public.verification_documents%rowtype; o storage.objects%rowtype;
  actor uuid:=public.current_plotss_account();
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into d from public.verification_documents where id=document for update;
  if not found then raise insufficient_privilege; end if;
  select * into p from public.properties where id=d.property_id for update;
  if not plotss_journey.can_review_fact(p,actor) then raise insufficient_privilege; end if;
  if outcome is null or outcome not in ('verified','rejected','pending','action_required') then raise check_violation; end if;
  if outcome='verified' then
    select * into o from storage.objects where bucket_id='listing-docs' and name=d.file_url for share;
    if not found then raise check_violation using message='Attach evidence before recording a review.'; end if;
    insert into plotss_journey.document_review_versions(document_id,evidence_version,reviewed_by)
      values(d.id,plotss_journey.evidence_version(o),actor)
      on conflict(document_id) do update set evidence_version=excluded.evidence_version,reviewed_by=actor,reviewed_at=clock_timestamp();
  else
    delete from plotss_journey.document_review_versions where document_id=d.id;
  end if;
  update public.verification_documents set status=outcome,doc_ref=nullif(left(reference,120),''),
    verified_on=case when outcome='verified' then (statement_timestamp() at time zone 'Asia/Kolkata')::date end where id=d.id;
  update public.properties set is_verified=not exists (
    select 1 from public.verification_documents where property_id=p.id and status<>'verified'
  ) where id=p.id;
  return p.id;
end
$$;
revoke all on function public.marketplace_review_listing_document(uuid,text,text) from public,anon;
grant execute on function public.marketplace_review_listing_document(uuid,text,text) to authenticated;

create or replace function public.marketplace_industrial_land_specs(selected uuid[])
returns table (id uuid, facts jsonb, reported_at timestamptz, available_until timestamptz, asking_terms jsonb, document_states jsonb)
language sql stable security definer set search_path='' as $$
  select p.id,p.details->'land_spec',a.reported_at,p.available_until,plotss_journey.terms(p),
    coalesce((select jsonb_object_agg(doc_type,review) from (
      select d.doc_type,case when bool_or(d.status='verified' and v.evidence_version=plotss_journey.evidence_version(o))
        then 'Reviewed by platform' else 'Evidence supplied' end review
      from public.verification_documents d
      join storage.objects o on o.bucket_id='listing-docs' and o.name=d.file_url
      left join plotss_journey.document_review_versions v on v.document_id=d.id
      where d.property_id=p.id and d.doc_type=any(plotss_journey.land_document_names()) group by d.doc_type
    ) d),'{}'::jsonb)
  from public.properties p join public.categories c on c.id=p.category_id
  left join plotss_journey.land_availability a on a.property_id=p.id
  where cardinality(selected) between 1 and 3 and p.id=any(selected) and c.slug='industrial'
    and p.details ? 'land_spec' and public.marketplace_listing_available(p.id)
$$;

create function plotss_journey.guard_closed_property() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.status='sold' and new.status<>'sold' and plotss_journey.availability_scope(old) then
    raise check_violation using message='A closed warehouse or industrial offer cannot be reopened.';
  end if;
  return new;
end
$$;
create trigger guard_closed_property before update of status on public.properties
for each row execute function plotss_journey.guard_closed_property();
revoke all on function plotss_journey.guard_closed_property() from public,anon,authenticated,service_role;

create or replace function plotss_journey.visit_view(e public.enquiries, p public.properties) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',e.id,'type',e.request_type,'legacyDate',e.visit_date,'state',
    case when e.visit_state='confirmed' and e.requested_start>statement_timestamp() and not public.marketplace_listing_available(p.id) then 'reconfirmation'
      when e.request_type='legacy' and e.visit_date is not null then 'legacy_time' else e.visit_state end,
    'start',e.requested_start,'end',e.requested_end,'version',e.visit_version,'assignmentVersion',e.assignment_version,
    'available',public.marketplace_listing_available(p.id),'availability',case when p.status='sold' then
      case p.listing_type when 'rent' then 'Rented' when 'lease' then 'Leased' else 'Sold' end
      when public.marketplace_listing_available(p.id) then 'Available' else 'Availability needs reconfirmation' end,
    'changedAt',coalesce(e.visit_changed_at,e.created_at),'confirmedAt',e.confirmed_at,'elapsed',coalesce(e.requested_end<=statement_timestamp(),false))
  || case when plotss_journey.availability_scope(p) then jsonb_build_object(
    'freshness',plotss_journey.availability_view(p),
    'availabilityRequest',plotss_journey.availability_request_view(p.id,e.buyer_id),
    'quoteUpdateRequired',plotss_journey.quote_update_required(e,p),
    'canRequestAvailability',e.buyer_id=public.current_plotss_account() and e.contact_shared_at is not null
      and public.marketplace_listing_available(p.id) and e.status<>'closed'
      and coalesce(e.visit_state,'requested') not in ('cancelled','declined')
      and (e.requested_start is null or e.requested_start>statement_timestamp())) else '{}'::jsonb end
$$;

notify pgrst, 'reload schema';
commit;
