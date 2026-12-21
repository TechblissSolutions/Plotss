-- Deterministic metadata and required reference rows. No account data or file contents.
select jsonb_build_object(
  'app_policies', (select jsonb_agg(to_jsonb(p) order by schemaname, tablename, policyname)
    from pg_policies p where schemaname in ('public', 'storage')),
  'buckets', (select jsonb_agg(jsonb_build_array(id, public, file_size_limit, allowed_mime_types) order by id)
    from storage.buckets where id in ('listing-photos','listing-docs','complaint-evidence','media')),
  'cities', (select jsonb_agg(jsonb_build_array(slug, active, sort_order) order by slug) from public.cities),
  'categories', (select jsonb_agg(slug order by slug) from public.categories),
  'settings', (select jsonb_object_agg(key, value) from public.site_settings)
);
