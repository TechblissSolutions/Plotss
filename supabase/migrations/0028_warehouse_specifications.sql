begin;

create function plotss_journey.valid_warehouse_spec(spec jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare field record; item jsonb; kind text; val text;
begin
  if jsonb_typeof(spec) is distinct from 'object' then return false; end if;
  for field in select key, value from jsonb_each(spec) loop
    item := field.value;
    case field.key
      when 'usable', 'height', 'power', 'approach', 'gate' then
        if jsonb_typeof(item) <> 'object' or item - ARRAY['value','unit'] <> '{}'::jsonb
          or coalesce(item->>'value','') !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' then return false; end if;
        if (item->>'value')::numeric <= 0 or not coalesce(case field.key
          when 'usable' then item->>'unit' in ('sqft','sqm')
          when 'power' then item->>'unit' in ('kW','kVA')
          else item->>'unit' in ('ft','m') end,false) then return false; end if;
      when 'docks' then
        if jsonb_typeof(item) <> 'number' or item#>>'{}' !~ '^[0-9]{1,4}$'
          or (item#>>'{}')::numeric > 1000 then return false; end if;
      when 'ground' then
        if jsonb_typeof(item) <> 'boolean' then return false; end if;
      when 'vehicles' then
        if jsonb_typeof(item) <> 'array' then return false; end if;
        if jsonb_array_length(item) > 4 or exists (
          select 1 from jsonb_array_elements_text(item) as t(vehicle)
          where vehicle is null or vehicle not in ('Small goods vehicle','Rigid truck','20-ft container truck','40-ft container trailer')
        ) then return false; end if;
      when 'restrictions' then
        if jsonb_typeof(item) <> 'string' or char_length(item#>>'{}') > 300 then return false; end if;
      when 'accessSource' then
        if item#>>'{}' not in ('Lister observation','Site staff report','Written access instructions') or item = 'null'::jsonb then return false; end if;
      when 'accessDate' then
        val := item#>>'{}';
        if val is null or val !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
        begin
          perform val::date;
        exception when datetime_field_overflow or invalid_datetime_format then return false;
        end;
      when 'maintenance', 'other', 'deposit', 'brokerage' then
        kind := item->>'status';
        if jsonb_typeof(item) <> 'object' or kind is null then return false; end if;
        if kind = 'none' or (kind = 'included' and field.key in ('maintenance','other')) then
          if item - 'status' <> '{}'::jsonb then return false; end if;
        elsif kind = 'stated' then
          if item - ARRAY['status','amount','basis','period'] <> '{}'::jsonb
             or coalesce(item->>'amount','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$'
             or (field.key in ('deposit','brokerage') and (item ? 'basis' or item ? 'period'))
             or (item ? 'basis' and not coalesce(item->>'basis' in ('total','per_sqft'),false))
             or (item ? 'period' and not coalesce(item->>'period' in ('month','year'),false)) then return false; end if;
        else return false;
        end if;
      else return false;
    end case;
  end loop;
  return true;
end;
$$;

alter table public.properties add constraint properties_valid_warehouse_spec
  check (not coalesce(details ? 'warehouse_spec',false) or (
    listing_type in ('rent','lease') and plotss_journey.valid_warehouse_spec(details->'warehouse_spec')
  ));

alter table public.properties add column warehouse_usable_sqft numeric generated always as (
  case when (details#>>'{warehouse_spec,usable,value}') ~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' then
    (details#>>'{warehouse_spec,usable,value}')::numeric /
    case when details#>>'{warehouse_spec,usable,unit}' = 'sqm' then 0.09290304 else 1 end
  end
) stored;

create index properties_live_warehouse_usable on public.properties (warehouse_usable_sqft)
where status = 'live' and warehouse_usable_sqft is not null;

create table plotss_journey.warehouse_availability (
  property_id uuid primary key references public.properties(id) on delete cascade,
  reported_by uuid references public.profiles(id) on delete set null,
  reported_at timestamptz not null default clock_timestamp()
);
revoke all on plotss_journey.warehouse_availability from public, anon, authenticated, service_role;

-- Reuse the original atomic writer and its authorization, object and attempt checks.
alter function public.marketplace_save_listing(uuid,uuid,uuid,jsonb,text,text[],jsonb) set schema plotss_journey;
revoke execute on function plotss_journey.marketplace_save_listing(uuid,uuid,uuid,jsonb,text,text[],jsonb) from service_role;

create function public.marketplace_save_listing(actor uuid, listing uuid, attempt uuid,
  data jsonb, phone text, photos text[] default '{}', documents jsonb default '[]')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare category_slug text; transaction_type text; saved jsonb; spec jsonb; billed numeric;
begin
  perform pg_advisory_xact_lock(9410,19);
  spec := data->'details'->'warehouse_spec';
  if spec is not null or data ? 'warehouse_confirm_availability' then
    if listing is null then
      select slug into category_slug from public.categories where id = (data->>'category_id')::uuid;
      transaction_type := data->>'listing_type';
    else
      select c.slug, p.listing_type into category_slug, transaction_type
      from public.properties p join public.categories c on c.id = p.category_id where p.id = listing;
    end if;
    if category_slug is distinct from 'warehousing' or not coalesce(transaction_type in ('rent','lease'),false)
       or (spec is not null and (not plotss_journey.valid_warehouse_spec(spec) or
         (spec ? 'accessDate' and (spec->>'accessDate')::date > (now() at time zone 'Asia/Kolkata')::date)))
       or (data ? 'warehouse_confirm_availability' and jsonb_typeof(data->'warehouse_confirm_availability') <> 'boolean') then
      raise check_violation using message = 'Invalid warehouse details.';
    end if;
    billed := (data->>'chargeable_area_sqft')::numeric;
    if billed is not null and (billed <= 0 or billed >= 1000000000 or scale(billed) > 2) then raise check_violation; end if;
  end if;
  saved := plotss_journey.marketplace_save_listing(actor, listing, attempt, data, phone, photos, documents);
  if data->'warehouse_confirm_availability' = 'true'::jsonb and saved->'replayed' = 'false'::jsonb then
    insert into plotss_journey.warehouse_availability (property_id, reported_by) values ((saved->>'id')::uuid,actor)
      on conflict (property_id) do update set reported_by = excluded.reported_by, reported_at = excluded.reported_at;
  end if;
  return saved;
end;
$$;
revoke all on function public.marketplace_save_listing(uuid,uuid,uuid,jsonb,text,text[],jsonb) from public,anon,authenticated;
grant execute on function public.marketplace_save_listing(uuid,uuid,uuid,jsonb,text,text[],jsonb) to service_role;

create function public.marketplace_warehouse_specs(selected uuid[])
returns table (id uuid, facts jsonb, reported_at timestamptz, available_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(p.details->'warehouse_spec','{}'::jsonb), a.reported_at, p.available_until
    from public.properties p join public.categories c on c.id = p.category_id
    left join plotss_journey.warehouse_availability a on a.property_id = p.id
  where cardinality(selected) between 1 and 3 and p.id = any(selected)
    and c.slug = 'warehousing' and p.listing_type in ('rent','lease') and public.marketplace_listing_available(p.id);
$$;
revoke all on function public.marketplace_warehouse_specs(uuid[]) from public,anon,authenticated;
grant execute on function public.marketplace_warehouse_specs(uuid[]) to service_role;

create or replace function plotss_journey.terms(p public.properties) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('type',p.listing_type,'amount',p.price,'basis',coalesce(p.asking_basis,
    case when p.listing_type = 'sale' then 'total' else 'unknown' end),
    'period',p.billing_period,'chargeable_sqft',p.chargeable_area_sqft,'version',p.terms_version)
    || case when p.details ? 'warehouse_spec' then jsonb_build_object('warehouse',p.details->'warehouse_spec') else '{}'::jsonb end;
$$;

create or replace function plotss_journey.record_terms_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.terms_version := old.terms_version;
  if row(new.price,new.listing_type,new.asking_basis,new.billing_period,new.chargeable_area_sqft,new.area_value,new.area_unit,new.details->'warehouse_spec')
      is distinct from row(old.price,old.listing_type,old.asking_basis,old.billing_period,old.chargeable_area_sqft,old.area_value,old.area_unit,old.details->'warehouse_spec')
      or new.status is distinct from old.status or new.available_until is distinct from old.available_until then
    if old.status = 'live' then
      insert into plotss_journey.price_history (property_id,terms_version,terms)
        values (old.id,old.terms_version,plotss_journey.terms(old)) on conflict do nothing;
    end if;
    new.terms_version := old.terms_version + 1;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
commit;
