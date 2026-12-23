begin;

-- Only the guarded local launcher can configure these fixed development issuers.
create or replace function plotss_identity.configure_local(legacy_issuer text, clerk_issuer text, allow_clerk boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if legacy_issuer is null or legacy_issuer not in ('http://127.0.0.1:55431/auth/v1','http://127.0.0.1:55531/auth/v1',
       'http://127.0.0.1:55631/auth/v1','http://127.0.0.1:55731/auth/v1','http://127.0.0.1:55831/auth/v1','http://127.0.0.1:55931/auth/v1','http://127.0.0.1:56031/auth/v1')
     or clerk_issuer is null or clerk_issuer !~ '^https://[a-z0-9.-]+\.accounts\.dev$' then
    raise exception 'Unexpected local identity issuer';
  end if;
  insert into plotss_identity.issuers (provider, issuer, enabled)
  values ('supabase',legacy_issuer,true),('clerk',clerk_issuer,allow_clerk)
  on conflict (provider) do update set issuer = excluded.issuer, enabled = excluded.enabled
  where issuers.issuer = excluded.issuer or (issuers.provider = 'supabase' and (
    (issuers.issuer = 'http://127.0.0.1:55431/auth/v1' and excluded.issuer = 'http://127.0.0.1:55531/auth/v1')
    or (issuers.issuer = 'http://127.0.0.1:55531/auth/v1' and excluded.issuer = 'http://127.0.0.1:55631/auth/v1')
    or (issuers.issuer in ('http://127.0.0.1:55631/auth/v1','http://127.0.0.1:55731/auth/v1')
        and excluded.issuer = 'http://127.0.0.1:55831/auth/v1')
    or (issuers.issuer = 'http://127.0.0.1:55831/auth/v1' and excluded.issuer = 'http://127.0.0.1:55931/auth/v1')
    or (issuers.issuer = 'http://127.0.0.1:55931/auth/v1' and excluded.issuer = 'http://127.0.0.1:56031/auth/v1')
  ));
  if not exists (select 1 from plotss_identity.issuers where provider = 'clerk' and issuer = clerk_issuer)
     or not exists (select 1 from plotss_identity.issuers where provider = 'supabase' and issuer = legacy_issuer) then
    raise exception 'This database already trusts a different issuer';
  end if;
  insert into plotss_identity.links (provider,subject,account_id)
  select 'supabase',id::text,id from auth.users on conflict (provider,subject) do nothing;
end;
$$;

-- Use the same freshness decision before pagination and for the viewport.
create or replace function public.marketplace_search(filters jsonb, viewport jsonb default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with input as (
    select nullif(filters->>'city','') city, nullif(filters->>'category','') category,
           nullif(filters->>'type','') kind, nullif(filters->>'zone','') zone, filters->>'period' cadence,
           (filters->>'budgetCr')::numeric * 10000000 sale_ceiling,
           (filters->>'rentBudget')::numeric rent_ceiling, coalesce((filters->>'minAcres')::numeric,0)*43560 minimum_area,
           (filters->>'minUsable')::numeric minimum_usable,
           (filters->>'minPlotSqm')::numeric minimum_plot_sqm,(filters->>'minFrontage')::numeric minimum_frontage,
           (filters->>'minApproach')::numeric minimum_approach,nullif(filters->>'landTenure','') land_tenure,
           coalesce((filters->>'landOnly')::boolean,false) land_only, coalesce((filters->>'verified')::boolean,false) verified,
           coalesce((filters->>'recent')::boolean,false) recent,
           (filters->>'lat')::double precision origin_lat, (filters->>'lng')::double precision origin_lng,
           (filters->>'radius')::double precision radius, filters->>'sort' sort,
           greatest(1,coalesce((filters->>'page')::integer,1)) page,
           (viewport->>'south')::double precision south, (viewport->>'north')::double precision north,
           (viewport->>'west')::double precision west, (viewport->>'east')::double precision east
  ), candidates as (
    select p.id,p.slug,p.title,p.created_at,p.price,p.listing_type,
      case when p.area_unit='local' then plotss_journey.land_sqm(
        (p.details#>>'{land_spec,offered,equivalent,value}')::numeric,p.details#>>'{land_spec,offered,equivalent,unit}')/0.09290304
        else plotss_journey.land_sqm(p.area_value,p.area_unit)/0.09290304 end area_sqft,
      case when p.listing_type = 'sale' or p.billing_period = i.cadence then
        case coalesce(p.asking_basis, case when p.listing_type = 'sale' then 'total' end)
          when 'total' then p.price when 'per_sqft' then p.price*p.chargeable_area_sqft end end amount,
      case when c.slug='industrial' or (c.slug='warehousing' and p.listing_type in ('rent','lease'))
        then round(coalesce(pin.lat,hub.lat)::numeric,2)::double precision else coalesce(pin.lat,hub.lat) end lat,
      case when c.slug='industrial' or (c.slug='warehousing' and p.listing_type in ('rent','lease'))
        then round(coalesce(pin.lng,hub.lng)::numeric,2)::double precision else coalesce(pin.lng,hub.lng) end lng
    from public.properties p cross join input i
    left join public.cities ct on ct.id = p.city_id left join public.categories c on c.id = p.category_id
    left join lateral (select p.lat::double precision lat,p.lng::double precision lng where p.lat is not null and p.lng is not null) pin on true
    left join lateral (
      select v.lat::double precision lat,v.lng::double precision lng from (values
        (1,'hinjawadi',18.5912,73.7389),(2,'lonavala',18.7481,73.4072),(3,'chakan',18.76,73.863),
        (4,'sanand',22.992,72.381),(5,'bhiwandi',19.2813,73.0483),(6,'devanahalli',13.247,77.713),
        (7,'alibaug',18.8073,72.8998),(8,'sriperumbudur',12.967,79.942),(9,'hosur',12.7409,77.8253),
        (10,'noida',28.5355,77.391),(11,'ghaziabad',28.6692,77.4538),(12,'raj-nagar',28.6789,77.4390),(13,'delhi',28.6139,77.209)
      ) v(priority,hint,lat,lng) where pin.lat is null and strpos(p.slug,v.hint)>0 order by priority limit 1
    ) hub on true
    where p.status='live' and public.marketplace_listing_available(p.id)
      and (i.city is null or ct.name=i.city)
      and (i.category is null or coalesce(c.name,'Industrial')=i.category)
      and (i.kind is null or p.listing_type=i.kind)
      and (i.zone is null or coalesce(p.zone_type,'Industrial (Light/Engineering)')=i.zone)
      and (not i.verified or case when plotss_journey.availability_scope(p)
        then plotss_journey.public_fact_review(p)->>'state'='matched' else p.is_verified end)
      and (not i.recent or plotss_journey.availability_view(p)->>'state'='recent')
      and (i.minimum_usable is null or (c.slug='warehousing' and p.listing_type in ('rent','lease') and p.warehouse_usable_sqft>=i.minimum_usable))
      and (not i.land_only or (c.slug='industrial' and p.details ? 'land_spec'))
      and (i.land_tenure is null or (c.slug='industrial' and p.details#>>'{land_spec,tenure}'=i.land_tenure))
      and (i.minimum_frontage is null or (c.slug='industrial' and (p.details#>>'{land_spec,frontage,value}')::numeric *
        case p.details#>>'{land_spec,frontage,unit}' when 'ft' then 0.3048 when 'm' then 1 end >= i.minimum_frontage))
      and (i.minimum_approach is null or (c.slug='industrial' and (p.details#>>'{land_spec,approach,value}')::numeric *
        case p.details#>>'{land_spec,approach,unit}' when 'ft' then 0.3048 when 'm' then 1 end >= i.minimum_approach))
      and (i.minimum_plot_sqm is null or (c.slug='industrial' and plotss_journey.land_sqm(
        (case when p.details#>>'{land_spec,offered,unit}'='local' then p.details#>>'{land_spec,offered,equivalent,value}'
          else p.details#>>'{land_spec,offered,value}' end)::numeric,
        case when p.details#>>'{land_spec,offered,unit}'='local' then p.details#>>'{land_spec,offered,equivalent,unit}'
          else p.details#>>'{land_spec,offered,unit}' end)>=i.minimum_plot_sqm))
      and (i.sale_ceiling is null or p.listing_type <> 'sale' or p.price <= i.sale_ceiling)
  ), distances as (
    select c.*, case when c.lat is not null and i.origin_lat is not null then
      12742 * asin(sqrt(least(1::double precision,
        sin(radians(c.lat-i.origin_lat)/2)^2 + cos(radians(i.origin_lat))*cos(radians(c.lat))*sin(radians(c.lng-i.origin_lng)/2)^2)))
      end distance
    from candidates c cross join input i where coalesce(c.area_sqft,0)>=i.minimum_area
      and (i.kind is null or i.kind not in ('rent','lease') or i.rent_ceiling is null or i.cadence is null or c.amount<=i.rent_ceiling)
  ), matched as materialized (
    select d.* from distances d cross join input i where i.radius is null or d.distance<=i.radius
  ), totals as (select count(*) n from matched), page_input as (
    select i.*, least(i.page,greatest(1,((t.n+23)/24)::integer)) current_page from input i cross join totals t
  ), page as (
    select m.id from matched m cross join page_input i
    where viewport is null
    order by
      case when i.sort in ('price_asc','price_desc') then m.amount is null end,
      case when i.sort in ('price_asc','price_desc') then case m.listing_type when 'sale' then 1 when 'lease' then 2 else 3 end end,
      case when i.sort='price_asc' then m.amount end asc nulls last,
      case when i.sort='price_desc' then m.amount end desc nulls last,
      case when i.sort='area_desc' then m.area_sqft end desc nulls last,
      case when i.sort='nearest' then m.distance end asc nulls last,
      case when coalesce(i.sort,'match')='match' and i.sale_ceiling is not null and m.listing_type='sale'
        then round(100 * (1-greatest(0,m.price/i.sale_ceiling-0.6)*0.5),0) end desc nulls last,
      m.created_at desc,m.id
    limit 24 offset (select (current_page-1)*24 from page_input)
  ), cells as (
    select count(*) count, avg(m.lat) lat, avg(m.lng) lng,
      case when count(*)=1 then min(m.slug) end slug, case when count(*)=1 then min(m.title) end title
    from matched m cross join input i
    where viewport is not null and i.north>i.south and i.east>i.west
      and m.lat between i.south and i.north and m.lng between i.west and i.east
    group by least(11,floor(12*(m.lat-i.south)/nullif(i.north-i.south,0))),
             least(11,floor(12*(m.lng-i.west)/nullif(i.east-i.west,0)))
  )
  select jsonb_build_object('total',t.n,'page',i.current_page,'pageSize',24)
    || case when viewport is null then jsonb_build_object('ids',to_jsonb(array(select id from page)))
      else jsonb_build_object('points',coalesce((select jsonb_agg(to_jsonb(cells) order by lat,lng) from cells),'[]'::jsonb)) end
  from totals t cross join page_input i;
$$;
revoke all on function public.marketplace_search(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.marketplace_search(jsonb,jsonb) to service_role;

create table plotss_journey.availability_quote_acceptances (
  enquiry_id uuid primary key references public.enquiries(id) on delete cascade,
  quote jsonb not null,
  accepted_at timestamptz not null default clock_timestamp()
);
alter table plotss_journey.availability_quote_acceptances enable row level security;
revoke all on plotss_journey.availability_quote_acceptances from public,anon,authenticated,service_role;

create function plotss_journey.quote_update_required(e public.enquiries,p public.properties) returns boolean
language sql stable set search_path='' as $$
  select plotss_journey.availability_scope(p) and coalesce(e.original_terms ? 'type',false)
    and (e.original_terms-array['version','seen_at']) is distinct from (plotss_journey.terms(p)-'version')
    and not exists (
      select 1 from plotss_journey.availability_quote_acceptances a where a.enquiry_id=e.id
        and a.quote=plotss_journey.terms(p)-'version')
$$;

create function public.marketplace_accept_updated_quote(lead uuid, seen_version bigint) returns text
language plpgsql security definer set search_path='' as $$
declare e public.enquiries%rowtype; p public.properties%rowtype;
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into e from public.enquiries where id=lead and buyer_id=public.current_plotss_account() and kind='enquiry' and contact_shared_at is not null;
  if not found or not plotss_journey.can_buy() then raise insufficient_privilege; end if;
  select * into p from public.properties where id=e.property_id;
  if not public.marketplace_listing_available(p.id) or not plotss_journey.availability_scope(p)
    or e.status='closed' or coalesce(e.visit_state,'requested') in ('cancelled','declined')
    or (e.request_type='visit' and e.requested_start<=statement_timestamp()) then return 'unavailable'; end if;
  if p.terms_version is distinct from seen_version then return 'conflict'; end if;
  insert into plotss_journey.availability_quote_acceptances(enquiry_id,quote) values(e.id,plotss_journey.terms(p)-'version')
    on conflict(enquiry_id) do update set quote=excluded.quote,accepted_at=clock_timestamp()
    where availability_quote_acceptances.quote is distinct from excluded.quote;
  return 'ok';
end
$$;

create function plotss_journey.require_current_visit_quote() returns trigger
language plpgsql security definer set search_path='' as $$
declare p public.properties%rowtype;
begin
  if new.visit_state='confirmed' and old.visit_state in ('requested','reconfirmation') then
    select * into p from public.properties where id=new.property_id;
    if plotss_journey.quote_update_required(new,p) then
      raise check_violation using message='The buyer needs to review the updated asking terms before the visit.';
    end if;
  end if;
  return new;
end
$$;
create trigger visit_quote_acceptance before update of visit_state on public.enquiries
for each row execute function plotss_journey.require_current_visit_quote();

create or replace function plotss_journey.visit_view(e public.enquiries, p public.properties) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',e.id,'type',e.request_type,'legacyDate',e.visit_date,'state',
    case when e.visit_state='confirmed' and not public.marketplace_listing_available(p.id) then 'reconfirmation'
      when e.request_type='legacy' and e.visit_date is not null then 'legacy_time' else e.visit_state end,
    'start',e.requested_start,'end',e.requested_end,'version',e.visit_version,'assignmentVersion',e.assignment_version,
    'available',public.marketplace_listing_available(p.id),'availability',case when p.status='sold' then
      case p.listing_type when 'rent' then 'Rented' when 'lease' then 'Leased' else 'Sold' end
      when public.marketplace_listing_available(p.id) then 'Available' else 'Availability needs reconfirmation' end,
    'changedAt',coalesce(e.visit_changed_at,e.created_at),'confirmedAt',e.confirmed_at)
  || case when plotss_journey.availability_scope(p) then jsonb_build_object(
    'freshness',plotss_journey.availability_view(p),
    'availabilityRequest',plotss_journey.availability_request_view(p.id,e.buyer_id),
    'quoteUpdateRequired',plotss_journey.quote_update_required(e,p),
    'canRequestAvailability',e.buyer_id=public.current_plotss_account() and e.contact_shared_at is not null
      and public.marketplace_listing_available(p.id) and e.status<>'closed'
      and coalesce(e.visit_state,'requested') not in ('cancelled','declined')
      and (e.requested_start is null or e.requested_start>statement_timestamp())) else '{}'::jsonb end
$$;

revoke all on function plotss_journey.require_current_visit_quote(),
  plotss_journey.quote_update_required(public.enquiries,public.properties) from public,anon,authenticated,service_role;
revoke all on function public.marketplace_accept_updated_quote(uuid,bigint) from public,anon;
grant execute on function public.marketplace_accept_updated_quote(uuid,bigint) to authenticated;

notify pgrst, 'reload schema';
commit;
