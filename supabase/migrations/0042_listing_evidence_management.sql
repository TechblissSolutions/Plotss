begin;

create or replace function public.guard_document_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.file_url is distinct from old.file_url then
    new.status := 'pending'; new.verified_on := null; new.doc_ref := null;
  elsif public.current_plotss_account() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'pending'; new.verified_on := null; new.doc_ref := null;
    else
      new.status := old.status; new.verified_on := old.verified_on; new.doc_ref := old.doc_ref;
    end if;
  end if;
  return new;
end
$$;

create function plotss_journey.area_evidence_kinds(p public.properties) returns text[]
language sql stable set search_path = '' as $$
  select case when c.slug='warehousing' and p.listing_type in ('rent','lease')
    then array['Warehouse floor plan','Warehouse measurement schedule']
    when c.slug='industrial' and p.details ? 'land_spec' then array['Site plan']
    else array[]::text[] end
  from public.categories c where c.id=p.category_id
$$;

create function public.marketplace_editable_area_evidence(listing uuid) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind',k.name,'id',d.id,'attached',d.file_url is not null,
    'version',case when o.id is not null then plotss_journey.evidence_version(o) end)
  from public.properties p
  cross join lateral unnest(plotss_journey.area_evidence_kinds(p)) k(name)
  left join lateral (
    select v.id,v.file_url from public.verification_documents v where v.property_id=p.id and v.doc_type=k.name
    order by (v.file_url is not null) desc,v.id limit 1
  ) d on true
  left join storage.objects o on o.bucket_id='listing-docs' and o.name=d.file_url
  where p.id=listing and p.status<>'sold' and plotss_journey.inventory_access(p,public.current_plotss_account())
$$;

create function public.marketplace_change_area_evidence(listing uuid, kind text, prior_document uuid,
  prior_version jsonb, new_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_plotss_account(); p public.properties%rowtype;
  d public.verification_documents%rowtype; o storage.objects%rowtype; current_version jsonb;
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into p from public.properties where id=listing for update;
  if not found or p.status='sold' or not plotss_journey.inventory_access(p,actor) then raise insufficient_privilege; end if;
  if kind is null or not coalesce(kind=any(plotss_journey.area_evidence_kinds(p)),false) then return 'invalid'; end if;
  select * into d from public.verification_documents v where v.property_id=p.id and v.doc_type=kind
    order by (v.file_url is not null) desc,v.id limit 1 for update;
  if d.id is distinct from prior_document then return 'conflict'; end if;
  if d.file_url is not null then
    select * into o from storage.objects where bucket_id='listing-docs' and name=d.file_url for share;
    if found then current_version := plotss_journey.evidence_version(o); end if;
  end if;
  if current_version is distinct from prior_version then return 'conflict'; end if;
  if new_path is not null then
    if (storage.foldername(new_path))[1] is distinct from actor::text
      or new_path !~ '^[0-9a-f-]{36}/listing-[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png)$'
      or exists (select 1 from public.verification_documents v where v.file_url=new_path)
      or exists (select 1 from plotss_agency.documents a where a.object_name=new_path) then return 'invalid'; end if;
    perform 1 from storage.objects where bucket_id='listing-docs' and name=new_path
      and metadata->>'mimetype' in ('application/pdf','image/jpeg','image/png') for share;
    if not found then return 'invalid'; end if;
  end if;
  if d.id is null then
    if new_path is null then return 'invalid'; end if;
    insert into public.verification_documents(property_id,doc_type,file_url) values (p.id,kind,new_path);
  else
    if d.file_url is not distinct from new_path then return 'conflict'; end if;
    update public.verification_documents set file_url=new_path where id=d.id;
  end if;
  return 'saved';
end
$$;

create or replace function public.marketplace_availability_workspace() returns setof jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.id,'title',p.title,'slug',p.slug,'revision',p.availability_revision,
    'event',a.id,'eligible',plotss_journey.eligible_marketplace_offer(p),'paused',p.availability_paused,
    'availability',plotss_journey.availability_view(p),'terms',plotss_journey.terms(p),
    'pending',case when plotss_journey.eligible_marketplace_offer(p) then
      (select count(*) from plotss_journey.availability_requests r join public.enquiries e on e.id=r.enquiry_id
        where r.property_id=p.id and r.state='pending' and r.expires_at>statement_timestamp() and e.status<>'closed') else 0 end)
  from public.properties p
  left join lateral (select id from plotss_journey.availability_events where property_id=p.id order by reported_at desc,id desc limit 1) a on true
  where p.status in ('live','pending') and plotss_journey.availability_scope(p)
    and plotss_journey.inventory_access(p,public.current_plotss_account())
  order by p.created_at desc,p.id limit 200
$$;

revoke all on function plotss_journey.area_evidence_kinds(public.properties) from public,anon,authenticated,service_role;
revoke all on function public.marketplace_editable_area_evidence(uuid),
  public.marketplace_change_area_evidence(uuid,text,uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.marketplace_editable_area_evidence(uuid),
  public.marketplace_change_area_evidence(uuid,text,uuid,jsonb,text) to authenticated;

notify pgrst,'reload schema';
commit;
