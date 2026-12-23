-- Keep the full facts on the selected-specifications path. Authorized inventory reads use the table.
create or replace function public.marketplace_listings() returns setof public.properties
language sql stable set search_path = '' as $$
  select (case when p.listing_type in ('rent','lease') and c.slug='warehousing' then
    jsonb_populate_record(p,jsonb_build_object(
      'details',coalesce(p.details,'{}'::jsonb)-array['warehouse_spec','rawDescription','review_note','ai_screen'],
      'warehouse_usable_sqft',null,
      'lat',case when p.lat is not null and p.lng is not null then round(p.lat::numeric,2) end,
      'lng',case when p.lat is not null and p.lng is not null then round(p.lng::numeric,2) end))
    else p end).*
  from public.properties p left join public.categories c on c.id=p.category_id
  where p.status='live' and public.marketplace_listing_available(p.id);
$$;
