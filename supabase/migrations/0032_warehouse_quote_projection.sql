-- Current base rent and detailed costs must come from the same listing revision.
drop function public.marketplace_warehouse_specs(uuid[]);
create function public.marketplace_warehouse_specs(selected uuid[])
returns table (id uuid, facts jsonb, reported_at timestamptz, available_until timestamptz, asking_terms jsonb)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(p.details->'warehouse_spec','{}'::jsonb), a.reported_at, p.available_until,
    plotss_journey.terms(p) - 'warehouse'
  from public.properties p join public.categories c on c.id=p.category_id
  left join plotss_journey.warehouse_availability a on a.property_id=p.id
  where cardinality(selected) between 1 and 3 and p.id=any(selected)
    and c.slug='warehousing' and p.listing_type in ('rent','lease') and public.marketplace_listing_available(p.id);
$$;
revoke all on function public.marketplace_warehouse_specs(uuid[]) from public,anon,authenticated;
grant execute on function public.marketplace_warehouse_specs(uuid[]) to service_role;
notify pgrst, 'reload schema';
