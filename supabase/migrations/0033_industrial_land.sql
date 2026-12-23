begin;

create function plotss_journey.land_measure(item jsonb, units text[]) returns boolean
language sql immutable set search_path='' as $$
  select case when jsonb_typeof(item)='object' and item-array['value','unit']='{}'::jsonb
     and jsonb_typeof(item->'value')='string' and item->>'value' ~ '^[0-9]{1,9}(\.[0-9]{1,6})?$'
   then coalesce(item->>'unit'=any(units) and (item->>'value')::numeric>0,false)
   else false end;
$$;

create function plotss_journey.land_sqm(amount numeric, unit text) returns numeric
language sql immutable set search_path='' as $$
  select amount * case unit when 'sqm' then 1 when 'sqft' then 0.09290304 when 'sqyd' then 0.83612736
    when 'acre' then 4046.8564224 when 'hectare' then 10000 end;
$$;

create function plotss_journey.land_asking(spec jsonb) returns numeric
language sql immutable set search_path='' as $$
  select (spec#>>'{price,amount}')::numeric * case when spec#>>'{price,basis}'='total' then 1
    when spec#>>'{offered,unit}'='local' then (spec#>>'{offered,equivalent,value}')::numeric
    else (spec#>>'{offered,value}')::numeric end;
$$;

create function plotss_journey.land_document_names() returns text[]
language sql immutable set search_path='' as $$
  select array['Allotment record','Title or lease instrument','Site plan','Land-use record','Dues statement','Transfer or activity correspondence']::text[];
$$;

create function plotss_journey.valid_industrial_land(spec jsonb, transaction_type text) returns boolean
language plpgsql immutable set search_path='' as $$
declare
  offered jsonb := spec->'offered'; price jsonb := spec->'price'; field record; item jsonb; val text; selected text[];
  standard text[] := array['sqm','sqft','sqyd','acre','hectare'];
  offered_sqm numeric; largest_sqm numeric;
begin
  if jsonb_typeof(spec) is distinct from 'object' then return false; end if;
  if offered->>'unit'='local' then
    if offered-array['value','unit','localLabel','equivalent']<>'{}'::jsonb
      or coalesce(offered->>'localLabel','') !~ '^[[:alpha:]][[:alpha:] .-]{0,23}$'
      or not plotss_journey.land_measure(offered-array['localLabel','equivalent'],array['local'])
      or (offered ? 'equivalent' and not plotss_journey.land_measure(offered->'equivalent',standard)) then return false; end if;
    offered_sqm := plotss_journey.land_sqm((offered#>>'{equivalent,value}')::numeric,offered#>>'{equivalent,unit}');
  else
    if not plotss_journey.land_measure(offered,standard) then return false; end if;
    offered_sqm := plotss_journey.land_sqm((offered->>'value')::numeric,offered->>'unit');
  end if;
  if jsonb_typeof(price) is distinct from 'object' or price-array['amount','basis','unit','period']<>'{}'::jsonb
    or not coalesce(jsonb_typeof(price->'amount')='string' and price->>'amount'~'^[0-9]{1,12}(\.[0-9]{1,2})?$',false)
    or (case when transaction_type='sale' then price ? 'period' else not coalesce(price->>'period' in ('month','year'),false) end)
    or (case price->>'basis' when 'total' then price ? 'unit'
      when 'per_unit' then not coalesce(price->>'unit'=any(standard) and price->>'unit'=
        case when offered->>'unit'='local' then offered#>>'{equivalent,unit}' else offered->>'unit' end,false)
      else true end) then return false; end if;
  if not coalesce(plotss_journey.land_asking(spec)>0 and plotss_journey.land_asking(spec)<1000000000000,false) then return false; end if;

  for field in select key,value from jsonb_each(spec) loop
    item := field.value; val := item#>>'{}'; selected := null;
    case field.key
      when 'offered','price' then continue;
      when 'portion' then selected:=array['Whole plot','Portion of a plot'];
      when 'layout' then selected:=array['Single contiguous parcel','Separate parcels'];
      when 'shape' then selected:=array['Rectangular','Irregular','Other'];
      when 'corner' then selected:=array['Corner plot','Interior plot'];
      when 'condition' then selected:=array['Vacant','Built up'];
      when 'possession' then selected:=array['Available','Occupied','Pending handover'];
      when 'tenure' then selected:=array['Freehold','Leasehold','Other'];
      when 'offer' then selected:=case transaction_type when 'sale' then array['Purchase','Transfer existing lease rights']
        when 'lease' then array['New lease','Transfer existing lease rights'] else array['Rent'] end;
      when 'transfer' then selected:=array['Reported allowed','Pending confirmation','Reported restricted','Not applicable'];
      when 'dues' then selected:=array['Reported outstanding','Reported settled','Pending confirmation','Not applicable'];
      when 'powerStatus' then selected:=array['Connected','Sanctioned, connection pending','Planned','Reported unavailable'];
      when 'water' then selected:=array['Existing connection','On-site source','Planned','Reported unavailable'];
      when 'drainage' then selected:=array['Existing','Planned','Reported unavailable'];
      when 'effluent' then selected:=array['Existing','Planned','Reported unavailable','Not applicable'];
      when 'accessSource' then selected:=array['Lister measurement','Site staff report','Site plan'];
      when 'useSource' then selected:=array['Lister statement','Record referenced by lister','Site staff report'];
      when 'frontage','depth','approach','adjoining','plannedRoad','gate' then
        if not plotss_journey.land_measure(item,array['m','ft']) then return false; end if;
      when 'largest' then
        if not plotss_journey.land_measure(item,standard) or spec->>'layout' is distinct from 'Separate parcels' then return false; end if;
        largest_sqm := plotss_journey.land_sqm((item->>'value')::numeric,item->>'unit');
        if largest_sqm>offered_sqm then return false; end if;
      when 'power' then
        if not plotss_journey.land_measure(item,array['kW','kVA']) then return false; end if;
      when 'district','estate','sector','authority','restrictions','currentUse','activity','useRestrictions','unresolvedCosts' then
        if jsonb_typeof(item)<>'string' or coalesce(char_length(btrim(val)),0)=0 or char_length(val)>240
          or val ~* E'[\r\n]|https?://|[[:alnum:].+_-]+@[[:alnum:].-]+\\.[[:alnum:]]{2,}|[6-9][0-9]{9}' then return false; end if;
      when 'surveyedOn','accessDate','useDate','availableOn','tenureExpiry' then
        if not coalesce(val ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$',false) then return false; end if;
        begin
          perform val::date;
        exception when datetime_field_overflow or invalid_datetime_format then return false;
        end;
      when 'vehicles' then
        if jsonb_typeof(item)<>'array' then return false; end if;
        if jsonb_array_length(item)>4 or exists (select 1 from jsonb_array_elements_text(item) t(v)
          where v is null or v not in ('Small goods vehicle','Rigid truck','20-ft container truck','40-ft container trailer')) then return false; end if;
      when 'documents' then
        if jsonb_typeof(item)<>'object' then return false; end if;
        if exists (select 1 from jsonb_each_text(item) t(k,v) where not k=any(plotss_journey.land_document_names())
           or v is null or v not in ('Reported available','Pending','Not applicable')) then return false; end if;
      when 'upfront','recurring','brokerage','deposit','premium' then
        if jsonb_typeof(item)<>'object' then return false; end if;
        if item->>'status' in ('none','included') then
          if item-'status'<>'{}'::jsonb then return false; end if;
        elsif item->>'status'='stated' then
          if item-array['status','amount','payer','period']<>'{}'::jsonb
            or not coalesce(jsonb_typeof(item->'amount')='string' and item->>'amount'~'^[0-9]{1,12}(\.[0-9]{1,2})?$',false)
            or (item ? 'payer' and not coalesce(item->>'payer' in ('buyer','lister','shared'),false))
            or (item ? 'period' and (field.key<>'recurring' or not coalesce(item->>'period' in ('month','year'),false))) then return false; end if;
        else return false; end if;
      else return false;
    end case;
    if selected is not null and not coalesce(val=any(selected),false) then return false; end if;
  end loop;
  return true;
end;
$$;

alter table public.properties drop constraint properties_area_unit_check;
alter table public.properties add constraint properties_area_unit_check check (area_unit in ('sqft','acre','sqm','sqyd','hectare','local'));
alter table public.properties add constraint properties_valid_industrial_land
  check (not coalesce(details ? 'land_spec',false) or (not details ? 'warehouse_spec' and
    plotss_journey.valid_industrial_land(details->'land_spec',listing_type)
    and price is not null and price=plotss_journey.land_asking(details->'land_spec')
    and area_value is not null and area_value=(details#>>'{land_spec,offered,value}')::numeric
    and asking_basis='total' and billing_period is not distinct from details#>>'{land_spec,price,period}'));

create table plotss_journey.land_availability (
  property_id uuid primary key references public.properties(id) on delete cascade,
  reported_by uuid references public.profiles(id) on delete set null,
  reported_at timestamptz not null default clock_timestamp()
);
revoke all on plotss_journey.land_availability from public,anon,authenticated,service_role;


create function public.marketplace_save_industrial_land(actor uuid, listing uuid, attempt uuid, data jsonb, phone text,
  photos text[] default '{}', documents jsonb default '[]') returns jsonb
language plpgsql security definer set search_path='' as $$
declare spec jsonb := data#>'{details,land_spec}'; kind text; category text; existing jsonb; result jsonb; unit text; display text;
begin
  perform pg_advisory_xact_lock(9410,19);
  if spec is null then raise check_violation using message='Industrial land terms are required.'; end if;
  if listing is not null then
    select p.listing_type,c.slug,p.details->'land_spec' into kind,category,existing
    from public.properties p left join public.categories c on c.id=p.category_id where p.id=listing;
  elsif spec is not null or data ? 'land_confirm_availability' then
    kind := data->>'listing_type';
    select c.slug into category from public.categories c where c.id=(data->>'category_id')::uuid;
  end if;
  if existing is not null and spec is null then raise check_violation using message='Industrial land terms are required.'; end if;
  if spec is not null or data ? 'land_confirm_availability' then
    if category is distinct from 'industrial' or kind is null or spec is null or
      not plotss_journey.valid_industrial_land(spec,kind) or data#>'{details,warehouse_spec}' is not null or
      (data ? 'land_confirm_availability' and jsonb_typeof(data->'land_confirm_availability')<>'boolean') or exists (
        select 1 from unnest(array['surveyedOn','accessDate','useDate']) t(key)
        where (spec->>t.key)::date>(now() at time zone 'Asia/Kolkata')::date
      ) then raise check_violation using message='Invalid industrial land details.'; end if;
    unit := spec#>>'{offered,unit}';
    display := (spec#>>'{offered,value}') || ' ' || case unit when 'sqm' then 'm²' when 'sqft' then 'sq ft'
      when 'sqyd' then 'sq yd' when 'acre' then 'acre' when 'hectare' then 'hectare' else spec#>>'{offered,localLabel}' end;
    data := data || jsonb_build_object('price',plotss_journey.land_asking(spec),'area_value',(spec#>>'{offered,value}')::numeric,
      'area_unit',unit,'asking_basis','total','billing_period',spec#>>'{price,period}','chargeable_area_sqft',null,
      'details',(data->'details') || jsonb_build_object('areaDisplay',display));
  end if;
  result := public.marketplace_save_listing(actor,listing,attempt,data,phone,photos,documents);
  if spec is not null and result->'replayed'='false'::jsonb then
    if listing is not null then
      update public.properties set area_unit=unit where id=listing and area_unit is distinct from unit;
    end if;
    if data->'land_confirm_availability'='true'::jsonb then
      insert into plotss_journey.land_availability(property_id,reported_by) values ((result->>'id')::uuid,actor)
        on conflict(property_id) do update set reported_by=excluded.reported_by,reported_at=excluded.reported_at;
    end if;
  end if;
  return result;
end;
$$;
revoke all on function public.marketplace_save_industrial_land(uuid,uuid,uuid,jsonb,text,text[],jsonb) from public,anon,authenticated;
grant execute on function public.marketplace_save_listing(uuid,uuid,uuid,jsonb,text,text[],jsonb) to service_role;

create or replace function plotss_journey.terms(p public.properties) returns jsonb
language sql immutable set search_path='' as $$
  select jsonb_build_object('type',p.listing_type,'amount',p.price,'basis',coalesce(p.asking_basis,
    case when p.listing_type='sale' then 'total' else 'unknown' end),'period',p.billing_period,
    'chargeable_sqft',p.chargeable_area_sqft,'version',p.terms_version)
    || case when p.details ? 'warehouse_spec' then jsonb_build_object('warehouse',p.details->'warehouse_spec') else '{}'::jsonb end
    || case when p.details ? 'land_spec' then jsonb_build_object('land',
      coalesce((select jsonb_object_agg(key,value) from jsonb_each(p.details->'land_spec')
       where key in ('offered','price','upfront','recurring','brokerage','deposit','premium','unresolvedCosts')),'{}'::jsonb))
      else '{}'::jsonb end;
$$;

create or replace function plotss_journey.record_terms_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  new.terms_version := old.terms_version;
  if row(new.price,new.listing_type,new.asking_basis,new.billing_period,new.chargeable_area_sqft,new.area_value,new.area_unit,
      new.details->'warehouse_spec',new.details->'land_spec') is distinct from
     row(old.price,old.listing_type,old.asking_basis,old.billing_period,old.chargeable_area_sqft,old.area_value,old.area_unit,
      old.details->'warehouse_spec',old.details->'land_spec')
     or new.status is distinct from old.status or new.available_until is distinct from old.available_until then
    if old.status='live' then
      insert into plotss_journey.price_history(property_id,terms_version,terms)
      values (old.id,old.terms_version,plotss_journey.terms(old)) on conflict do nothing;
    end if;
    new.terms_version := new.terms_version+1;
  end if;
  return new;
end;
$$;

create function public.marketplace_industrial_land_specs(selected uuid[])
returns table (id uuid, facts jsonb, reported_at timestamptz, available_until timestamptz, asking_terms jsonb, document_states jsonb)
language sql stable security definer set search_path='' as $$
  select p.id,p.details->'land_spec',a.reported_at,p.available_until,plotss_journey.terms(p),
    coalesce((select jsonb_object_agg(doc_type,review) from (
      select d.doc_type,case when bool_or(d.status='verified') then 'Reviewed by platform' else 'Evidence supplied' end review
      from public.verification_documents d
      join storage.objects o on o.bucket_id='listing-docs' and o.name=d.file_url
      where d.property_id=p.id and d.doc_type=any(plotss_journey.land_document_names()) group by d.doc_type
    ) d),'{}'::jsonb)
  from public.properties p join public.categories c on c.id=p.category_id
  left join plotss_journey.land_availability a on a.property_id=p.id
  where cardinality(selected) between 1 and 3 and p.id=any(selected) and c.slug='industrial'
    and p.details ? 'land_spec' and public.marketplace_listing_available(p.id);
$$;
revoke all on function public.marketplace_industrial_land_specs(uuid[]) from public,anon,authenticated;
grant execute on function public.marketplace_industrial_land_specs(uuid[]) to service_role;

create or replace function public.marketplace_listings() returns setof public.properties
language sql stable set search_path='' as $$
  select (case when c.slug='industrial' or (p.listing_type in ('rent','lease') and c.slug='warehousing') then
    jsonb_populate_record(p,jsonb_build_object(
       'details',(coalesce(p.details,'{}'::jsonb)-array['land_spec','warehouse_spec','rawDescription','review_note','ai_screen','industrialPlot','landAreaSqft'])
           || case when c.slug='industrial' and p.details ? 'land_spec' then jsonb_strip_nulls(jsonb_build_object('industrialPlot',true,'landAreaSqft',
             plotss_journey.land_sqm((p.details#>>'{land_spec,offered,equivalent,value}')::numeric,
               p.details#>>'{land_spec,offered,equivalent,unit}')/0.09290304)) else '{}'::jsonb end,
       'warehouse_usable_sqft',null,
       'lat',case when p.lat is not null and p.lng is not null then round(p.lat::numeric,2) end,
       'lng',case when p.lat is not null and p.lng is not null then round(p.lng::numeric,2) end))
    else p end).*
  from public.properties p left join public.categories c on c.id=p.category_id
  where p.status='live' and public.marketplace_listing_available(p.id);
$$;

notify pgrst, 'reload schema';
commit;
