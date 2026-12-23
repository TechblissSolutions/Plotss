begin;

create function public.marketplace_verification_observations(selected uuid[],include_fact boolean default false)
returns table(id uuid,availability jsonb,fact jsonb,check_at timestamptz)
language sql stable security definer set search_path='' as $$
  select p.id,a.value,f.value,least(plotss_journey.availability_check_at(p,a.value),
    case when f.value->>'state'='matched' then (select expires_at from plotss_journey.fact_reviews
      where property_id=p.id order by reviewed_at desc,id desc limit 1) end)
  from public.properties p
  cross join lateral (select plotss_journey.availability_view(p) value) a
  cross join lateral (select case when include_fact then plotss_journey.public_fact_review(p) end value) f
  where cardinality(selected) between 1 and 24 and p.id=any(selected)
    and plotss_journey.availability_scope(p) and public.marketplace_listing_available(p.id)
$$;

-- The dashboard's generic preferences retain their original advertised area and base ask.
create function public.marketplace_legacy_suggestions() returns setof uuid
language sql stable security definer set search_path='' as $$
  with saved as (
    select r.* from public.buyer_requirements r where r.user_id=public.current_plotss_account()
  )
  select p.id from public.properties p left join public.cities c on c.id=p.city_id
    left join public.categories t on t.id=p.category_id left join saved r on true
    cross join lateral (
      select case when p.area_unit='local' then
        plotss_journey.land_sqm((p.details#>>'{land_spec,offered,equivalent,value}')::numeric,p.details#>>'{land_spec,offered,equivalent,unit}') / 0.09290304
        when p.area_unit in ('gungta','gunta','guntas') then p.area_value*1089
        else plotss_journey.land_sqm(p.area_value,p.area_unit) / 0.09290304 end sqft,
      case when p.listing_type='sale' or p.billing_period=r.budget_period then
        p.price * case coalesce(p.asking_basis,case when p.listing_type='sale' then 'total' end)
          when 'total' then 1 when 'per_sqft' then p.chargeable_area_sqft end end base
    ) terms
  where plotss_journey.can_buy() and p.status='live' and public.marketplace_listing_available(p.id)
    and (r.city is null or c.name=r.city)
    and (r.category is null or coalesce(t.name,'Industrial')=r.category)
    and (r.transaction_type is null or p.listing_type=r.transaction_type)
    and (r.min_area_sqft is null or terms.sqft>=r.min_area_sqft)
    and (r.max_area_sqft is null or terms.sqft<=r.max_area_sqft)
    and (r.max_budget_cr is null or terms.base<=r.max_budget_cr*10000000)
    and (coalesce(r.city,r.category,r.transaction_type,r.min_area_sqft::text,r.max_area_sqft::text,r.max_budget_cr::text) is not null
      or not exists(select 1 from public.enquiries e where e.buyer_id=public.current_plotss_account() and e.property_id=p.id and e.kind='unlock'))
  order by p.created_at desc,p.id limit 6
$$;

revoke all on function public.marketplace_verification_observations(uuid[],boolean),public.marketplace_legacy_suggestions()
  from public,anon,authenticated,service_role;
grant execute on function public.marketplace_verification_observations(uuid[],boolean) to service_role;
grant execute on function public.marketplace_legacy_suggestions() to authenticated;
notify pgrst,'reload schema';
commit;

