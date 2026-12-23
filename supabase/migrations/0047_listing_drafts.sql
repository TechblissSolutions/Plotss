begin;

alter table public.properties add constraint properties_private_seller_draft
  check (status = 'draft' or (details->'seller_draft') is distinct from 'true'::jsonb);

-- Keep the existing file staging, actor checks and atomic listing attempts.
-- The existing private writer is called by both specialized public RPCs.
create or replace function plotss_journey.marketplace_save_listing(actor uuid, listing uuid, attempt uuid,
  data jsonb, phone text, photos text[] default '{}', documents jsonb default '[]')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  person public.profiles%rowtype;
  cap public.account_capabilities%rowtype;
  p public.properties%rowtype;
  previous plotss_journey.listing_attempts%rowtype;
  target_agency uuid;
  prefix text;
  photo text;
  doc jsonb;
  save_draft boolean := data->'save_draft' = 'true'::jsonb;
begin
  perform pg_advisory_xact_lock(9410,19);
  select * into person from public.profiles where id = actor and suspended_at is null and deleted_at is null;
  if not found then raise insufficient_privilege; end if;
  select * into cap from public.account_capabilities where user_id = actor;
  if phone is null or phone !~ '^\+91[0-9]{10}$' then raise invalid_parameter_value; end if;
  if listing is null then
    if attempt is null or coalesce(cardinality(photos),0) > 6 or jsonb_array_length(documents) > 10
      then raise invalid_parameter_value; end if;
    select * into previous from plotss_journey.listing_attempts where actor_id = actor and attempt_id = attempt;
    if found then
      if previous.abandoned then raise invalid_parameter_value; end if;
      select * into p from public.properties where id = previous.listing_id;
      return jsonb_build_object('id',p.id,'slug',p.slug,'status',p.status,'replayed',true);
    end if;
    target_agency := nullif(data->>'broker_id','')::uuid;
    if target_agency is null then
      if not coalesce(cap.can_sell,false) then raise insufficient_privilege; end if;
    elsif not plotss_agency.member(target_agency,actor) or not (cap.agency_inventory or cap.agency_role = 'owner') then
      raise insufficient_privilege;
    end if;
    prefix := actor::text || '/listing-' || attempt::text || '/';
    foreach photo in array coalesce(photos,'{}') loop
      if left(split_part(photo,'/listing-photos/',2),length(prefix)) <> prefix or not exists (
        select 1 from storage.objects where bucket_id = 'listing-photos' and name = split_part(photo,'/listing-photos/',2)
      ) then raise check_violation; end if;
    end loop;
    for doc in select value from jsonb_array_elements(documents) loop
      if nullif(trim(doc->>'name'),'') is null or (doc->>'path' is not null and (
        left(doc->>'path',length(prefix)) <> prefix or not exists (
          select 1 from storage.objects where bucket_id = 'listing-docs' and name = doc->>'path'
        )
      )) then raise check_violation; end if;
    end loop;
    if length(trim(data->>'title')) = 0 or length(trim(data->>'slug')) = 0
      or not exists (select 1 from public.cities where id = (data->>'city_id')::uuid and active is true)
      or not exists (select 1 from public.categories where id = (data->>'category_id')::uuid) then
      raise invalid_parameter_value;
    end if;
    insert into public.properties (title,slug,description,ai_description,listing_type,category_id,city_id,
      micro_market,price,area_value,area_unit,zone_type,status,owner_id,broker_id,hero_image,gallery,lat,lng,details,
      asking_basis,billing_period,chargeable_area_sqft)
    values (data->>'title',data->>'slug',data->>'description',data->>'description',data->>'listing_type',
      (data->>'category_id')::uuid,(data->>'city_id')::uuid,data->>'micro_market',(data->>'price')::numeric,
      (data->>'area_value')::numeric,data->>'area_unit',data->>'zone_type',
      case when save_draft then 'draft' else 'pending' end,actor,target_agency,photos[1],photos,
      (data->>'lat')::numeric,(data->>'lng')::numeric,(coalesce(data->'details','{}'::jsonb) - 'seller_draft')
        || case when save_draft then '{"seller_draft":true}'::jsonb else '{}'::jsonb end,
      data->>'asking_basis',data->>'billing_period',(data->>'chargeable_area_sqft')::numeric)
    returning * into p;
    for doc in select value from jsonb_array_elements(documents) loop
      insert into public.verification_documents (property_id,doc_type,category,status,file_url)
      values (p.id,doc->>'name','Owner supplied','pending',doc->>'path');
    end loop;
    insert into plotss_journey.listing_attempts (actor_id,attempt_id,listing_id) values (actor,attempt,p.id);
  else
    select * into p from public.properties where id = listing for update;
    if not found or p.status = 'sold' or (save_draft and p.status <> 'draft') then raise insufficient_privilege; end if;
    if person.role <> 'admin' and not (
      (p.broker_id is null and p.owner_id = actor and cap.can_sell)
      or (p.broker_id is not null and plotss_agency.member(p.broker_id,actor)
        and (cap.agency_inventory or cap.agency_role = 'owner'))
    ) then raise insufficient_privilege; end if;
    update public.properties set
      description = data->>'description', ai_description = data->>'description',
      price = (data->>'price')::numeric, area_value = (data->>'area_value')::numeric, micro_market = data->>'micro_market',
      lat = (data->>'lat')::numeric,lng = (data->>'lng')::numeric,
      details = ((coalesce(p.details,'{}'::jsonb) - 'review_note') || coalesce(data->'details','{}'::jsonb)) - 'seller_draft'
        || case when save_draft then '{"seller_draft":true}'::jsonb else '{}'::jsonb end,
      asking_basis = case when data ? 'asking_basis' then data->>'asking_basis' else p.asking_basis end,
      billing_period = case when data ? 'billing_period' then data->>'billing_period' else p.billing_period end,
      chargeable_area_sqft = case when data ? 'chargeable_area_sqft' then (data->>'chargeable_area_sqft')::numeric else p.chargeable_area_sqft end,
      status = case when save_draft then 'draft' else 'pending' end
    where id = listing returning * into p;
  end if;

  if p.price is null or p.price <= 0 or p.area_value is null or p.area_value <= 0
     or (p.asking_basis = 'per_sqft' and p.chargeable_area_sqft is null)
     or (listing is null and p.listing_type <> 'sale' and p.billing_period is null) then
    raise check_violation;
  end if;
  insert into public.listing_contacts (property_id,name,phone,owner_type)
  values (p.id,coalesce(nullif(person.full_name,''),'Owner'),phone,case when p.broker_id is null then 'Direct Owner' else 'Broker' end)
  on conflict (property_id) do update set phone = excluded.phone;
  return jsonb_build_object('id',p.id,'slug',p.slug,'status',p.status,'replayed',false);
end;
$$;

create function public.marketplace_save_listing_draft(actor uuid, listing uuid, attempt uuid,
  data jsonb, phone text, photos text[] default '{}', documents jsonb default '[]')
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  data := data || '{"save_draft":true}'::jsonb;
  if data#>'{details,land_spec}' is not null then
    return public.marketplace_save_industrial_land(actor, listing, attempt, data, phone, photos, documents);
  end if;
  return public.marketplace_save_listing(actor, listing, attempt, data, phone, photos, documents);
end;
$$;
revoke all on function public.marketplace_save_listing_draft(uuid,uuid,uuid,jsonb,text,text[],jsonb) from public,anon,authenticated;
grant execute on function public.marketplace_save_listing_draft(uuid,uuid,uuid,jsonb,text,text[],jsonb) to service_role;

commit;
