begin;

alter table public.properties add column review_fact_revision bigint not null default 0;

create function plotss_journey.reviewable_fact(p public.properties) returns jsonb
language sql stable set search_path='' as $$
  select case
    when c.slug='warehousing' and p.listing_type in ('rent','lease') and p.chargeable_area_sqft is not null then
      jsonb_build_object('kind','warehouse_chargeable_area','value',p.chargeable_area_sqft::text,'unit','sqft')
    when c.slug='industrial' and p.details ? 'land_spec' and p.details#>>'{land_spec,offered,unit}' in ('sqm','sqft','sqyd','acre','hectare') then
      jsonb_build_object('kind','industrial_plot_area','value',p.details#>>'{land_spec,offered,value}','unit',p.details#>>'{land_spec,offered,unit}') end
  from public.categories c where c.id=p.category_id
$$;

create function plotss_journey.version_review_fact() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  new.review_fact_revision := old.review_fact_revision;
  if plotss_journey.reviewable_fact(new) is distinct from plotss_journey.reviewable_fact(old) then
    new.review_fact_revision := old.review_fact_revision+1;
  end if;
  return new;
end
$$;
create trigger property_fact_revision before update on public.properties for each row execute function plotss_journey.version_review_fact();

create table plotss_journey.fact_reviews (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  fact jsonb not null,
  fact_revision bigint not null,
  document_id uuid not null,
  document_kind text not null,
  evidence_version jsonb not null,
  reviewer_id uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz not null default clock_timestamp(),
  decision text not null check (decision in ('matched','clarify','withdrawn')),
  reason text check (length(reason)<=500),
  expires_at timestamptz
);
create index fact_reviews_latest on plotss_journey.fact_reviews(property_id,reviewed_at desc,id desc);
alter table plotss_journey.fact_reviews enable row level security;
revoke all on plotss_journey.fact_reviews from public,anon,authenticated,service_role;

create function plotss_journey.can_review_fact(p public.properties, actor uuid) returns boolean
language sql stable set search_path='' as $$
  select public.is_admin() and public.is_active_account() and actor is not null and p.owner_id is distinct from actor
    and (p.broker_id is null or not exists (
      select 1 from public.account_capabilities c where c.broker_id=p.broker_id and c.user_id=actor))
$$;

create function plotss_journey.fact_document_kind(fact jsonb, kind text) returns boolean
language sql immutable set search_path='' as $$
  select coalesce(case fact->>'kind'
    when 'warehouse_chargeable_area' then kind in ('Warehouse floor plan','Warehouse measurement schedule')
    when 'industrial_plot_area' then kind='Site plan' end,false)
$$;

create function plotss_journey.evidence_version(o storage.objects) returns jsonb
language sql immutable set search_path='' as $$
  select jsonb_build_object('object',o.id,'version',o.version,'updated',o.updated_at)
$$;

create function public.marketplace_fact_review_workspace(listing uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('fact',f.fact,'revision',p.review_fact_revision,
    'documents',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'kind',d.doc_type,'version',plotss_journey.evidence_version(o)))
      from public.verification_documents d join storage.objects o on o.bucket_id='listing-docs' and o.name=d.file_url
      where d.property_id=p.id and plotss_journey.fact_document_kind(f.fact,d.doc_type)),'[]'::jsonb),
    'history',coalesce((select jsonb_agg(to_jsonb(h) order by h.reviewed_at desc,h.id desc) from (
      select id,fact,decision,document_kind,reviewed_at,expires_at,reason from plotss_journey.fact_reviews where property_id=p.id
      order by reviewed_at desc,id desc limit 20) h),'[]'::jsonb))
  from public.properties p cross join lateral (select plotss_journey.reviewable_fact(p) fact) f
  where p.id=listing and f.fact is not null and plotss_journey.can_review_fact(p,public.current_plotss_account())
$$;

create function public.marketplace_review_fact(listing uuid, revision bigint, document uuid, expected_evidence jsonb,
  previous_decision uuid, outcome text, private_reason text, evidence_expires timestamptz default null) returns text
language plpgsql security definer set search_path='' as $$
declare p public.properties%rowtype; d public.verification_documents%rowtype; o storage.objects%rowtype;
  prior plotss_journey.fact_reviews%rowtype; fact jsonb; actor uuid:=public.current_plotss_account();
  reason text:=nullif(trim(private_reason),'');
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into p from public.properties where id=listing for update;
  if not found or not plotss_journey.can_review_fact(p,actor) then raise insufficient_privilege; end if;
  fact := plotss_journey.reviewable_fact(p);
  if fact is null or outcome is null or outcome not in ('matched','clarify','withdrawn')
    or length(reason)>500 or (outcome<>'matched' and reason is null) or
    (evidence_expires is not null and (not isfinite(evidence_expires) or evidence_expires<=statement_timestamp())) then return 'invalid'; end if;
  select * into prior from plotss_journey.fact_reviews where property_id=p.id order by reviewed_at desc,id desc limit 1;
  if p.review_fact_revision is distinct from revision or prior.id is distinct from previous_decision then return 'conflict'; end if;
  if outcome='withdrawn' then
    if prior.id is null then return 'invalid'; end if;
    insert into plotss_journey.fact_reviews(property_id,fact,fact_revision,document_id,document_kind,evidence_version,reviewer_id,decision,reason)
    values(p.id,fact,revision,prior.document_id,prior.document_kind,prior.evidence_version,actor,outcome,reason);
    return 'ok';
  end if;
  select * into d from public.verification_documents where id=document and property_id=p.id for share;
  if not found or not plotss_journey.fact_document_kind(fact,d.doc_type) then return 'invalid'; end if;
  select * into o from storage.objects where bucket_id='listing-docs' and name=d.file_url for share;
  if not found or plotss_journey.evidence_version(o) is distinct from expected_evidence then return 'conflict'; end if;
  insert into plotss_journey.fact_reviews(property_id,fact,fact_revision,document_id,document_kind,evidence_version,reviewer_id,decision,reason,expires_at)
  values(p.id,fact,revision,d.id,d.doc_type,expected_evidence,actor,outcome,reason,evidence_expires);
  return 'ok';
end
$$;

create function plotss_journey.public_fact_review(p public.properties) returns jsonb
language sql stable set search_path='' as $$
  select case
    when review.id is not null and (review.fact_revision<>p.review_fact_revision or
      review.fact is distinct from f.fact or review.expires_at<=statement_timestamp() or
      (review.decision<>'withdrawn' and (d.id is null or d.doc_type is distinct from review.document_kind
        or d.status in ('rejected','action_required') or o.id is null or
        review.evidence_version is distinct from plotss_journey.evidence_version(o))))
      then jsonb_build_object('state','outdated')
    when review.decision='matched' then jsonb_build_object('state','matched','fact',review.fact,
      'document',review.document_kind,'reviewedAt',review.reviewed_at)
    when review.decision in ('clarify','withdrawn') then jsonb_build_object('state','clarification')
    when exists (select 1 from public.verification_documents v join storage.objects s on s.bucket_id='listing-docs' and s.name=v.file_url
      where v.property_id=p.id and plotss_journey.fact_document_kind(f.fact,v.doc_type))
      then jsonb_build_object('state','supplied')
    else jsonb_build_object('state','reported') end
  from (select plotss_journey.reviewable_fact(p) fact) f
  left join lateral (select h.* from plotss_journey.fact_reviews h where h.property_id=p.id
    order by h.reviewed_at desc,h.id desc limit 1) review on true
  left join public.verification_documents d on d.id=review.document_id and d.property_id=p.id
  left join storage.objects o on o.bucket_id='listing-docs' and o.name=d.file_url
  where f.fact is not null
$$;

create function public.marketplace_verification_summaries(selected uuid[], include_fact boolean default false)
returns table(id uuid,availability jsonb,fact jsonb) language sql stable security definer set search_path='' as $$
  select p.id,plotss_journey.availability_view(p),
    case when include_fact then plotss_journey.public_fact_review(p) end
  from public.properties p where cardinality(selected) between 1 and 24 and p.id=any(selected)
    and plotss_journey.availability_scope(p) and public.marketplace_listing_available(p.id)
$$;

revoke all on function plotss_journey.reviewable_fact(public.properties),plotss_journey.version_review_fact(),
  plotss_journey.can_review_fact(public.properties,uuid),plotss_journey.fact_document_kind(jsonb,text),
  plotss_journey.evidence_version(storage.objects),plotss_journey.public_fact_review(public.properties)
  from public,anon,authenticated,service_role;
revoke all on function public.marketplace_verification_summaries(uuid[],boolean) from public,anon,authenticated;
grant execute on function public.marketplace_verification_summaries(uuid[],boolean) to service_role;
revoke all on function public.marketplace_fact_review_workspace(uuid),
  public.marketplace_review_fact(uuid,bigint,uuid,jsonb,uuid,text,text,timestamptz) from public,anon;
grant execute on function public.marketplace_fact_review_workspace(uuid),
  public.marketplace_review_fact(uuid,bigint,uuid,jsonb,uuid,text,text,timestamptz) to authenticated;

commit;
