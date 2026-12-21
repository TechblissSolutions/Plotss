-- Phase 0A: keep the Supabase Auth UUIDs and make authorization explicit.
begin;

-- Fill only missing legacy capability rows. Existing rows may represent deliberate revocation.
insert into public.account_capabilities (user_id, can_buy, can_sell, is_broker_staff, broker_id)
select id, true, role = 'seller', role = 'broker' and broker_id is not null,
       case when role = 'broker' then broker_id end
from public.profiles
on conflict (user_id) do nothing;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    nullif(left(trim(new.raw_user_meta_data->>'full_name'), 160), ''),
    coalesce(nullif(new.phone, ''), case
      when new.raw_user_meta_data->>'phone' ~ '^\+[1-9][0-9]{7,14}$' then new.raw_user_meta_data->>'phone'
    end)
  );
  insert into public.account_capabilities (user_id) values (new.id);
  insert into public.notifications (user_id, title, body, link)
  values (new.id, 'Welcome to PLOTSS', 'Browse verified land listings, save your favourites, and we will match you with new plots as they come in.', '/search');
  return new;
end;
$$;

create or replace function public.is_active_account() returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and deleted_at is null and suspended_at is null
  );
$$;

create or replace function public.guard_profile_authorization() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      raise insufficient_privilege using message = 'Profiles are provisioned by Auth';
    end if;
    if row(new.id, new.role, new.broker_id, new.deleted_at, new.suspended_at, new.onboarded_at, new.created_at)
      is distinct from
      row(old.id, old.role, old.broker_id, old.deleted_at, old.suspended_at, old.onboarded_at, old.created_at) then
      raise insufficient_privilege using message = 'Profile authorization fields are server-managed';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_authorization_guard on public.profiles;
create trigger profiles_authorization_guard before insert or update on public.profiles
  for each row execute function public.guard_profile_authorization();

create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and deleted_at is null and suspended_at is null
  );
$$;

create or replace function public.is_broker_staff_for(target_broker uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select public.is_active_account() and exists (
    select 1
    from public.account_capabilities c
    join public.broker_profiles b on b.id = c.broker_id
    where c.user_id = auth.uid() and c.is_broker_staff
      and c.broker_id = target_broker and b.status = 'active'
  );
$$;

-- The predicate reveals only whether a listing qualifies for the public catalog.
create or replace function public.marketplace_listing_available(listing_id uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.properties p
    where p.id = listing_id and p.status = 'live'
      and (p.broker_id is null or exists (
        select 1 from public.broker_profiles b where b.id = p.broker_id and b.status = 'active'
      ))
      and (p.broker_id is not null or p.owner_id is null or exists (
        select 1 from public.profiles o
        where o.id = p.owner_id and o.deleted_at is null and o.suspended_at is null
      ))
  );
$$;

-- Restricted to the server. The app maps the rich rows to its public DTO.
create or replace function public.marketplace_listings() returns setof public.properties
language sql stable set search_path = '' as $$
  select p.* from public.properties p
  where p.status = 'live' and public.marketplace_listing_available(p.id);
$$;

drop policy if exists properties_public_read on public.properties;
create policy properties_public_read on public.properties for select
  using (public.marketplace_listing_available(id));

-- The posting identity stays on agency listings for attribution. Management
-- and lead access for those rows require current agency membership.
drop policy if exists properties_owner_all on public.properties;
create policy properties_owner_all on public.properties for all
  using (owner_id = auth.uid() and broker_id is null)
  with check (owner_id = auth.uid() and broker_id is null);

create or replace function public.owns_independent_listing(listing_id uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select public.is_active_account() and exists (
    select 1 from public.properties
    where id = listing_id and owner_id = auth.uid() and broker_id is null
  );
$$;

drop policy if exists images_read on public.property_images;
create policy images_read on public.property_images for select
  using (public.marketplace_listing_available(property_id) or public.owns_independent_listing(property_id) or public.is_admin());
drop policy if exists images_owner_write on public.property_images;
create policy images_owner_write on public.property_images for all
  using (public.owns_independent_listing(property_id)) with check (public.owns_independent_listing(property_id));
drop policy if exists vdocs_owner on public.verification_documents;
create policy vdocs_owner on public.verification_documents for all
  using (public.owns_independent_listing(property_id)) with check (public.owns_independent_listing(property_id));
drop policy if exists enquiries_read on public.enquiries;
create policy enquiries_read on public.enquiries for select
  using (buyer_id = auth.uid() or public.owns_independent_listing(property_id) or public.is_admin());

-- Reject stale submissions at the database boundary, including service-role writes.
create or replace function public.require_available_enquiry_listing() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not public.marketplace_listing_available(new.property_id) then
    raise exception 'Listing is unavailable' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists enquiries_require_available_listing on public.enquiries;
create trigger enquiries_require_available_listing before insert on public.enquiries
  for each row execute function public.require_available_enquiry_listing();

-- An existing Auth session stays readable so the app can sign out a blocked
-- account, while the account loses write access and access to private records.
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid() and public.is_active_account())
  with check (id = auth.uid() and public.is_active_account());

do $$
declare relation_name text;
begin
  foreach relation_name in array array[
    'properties', 'property_images', 'verification_documents', 'enquiries', 'saved_listings',
    'buyer_requirements', 'notifications', 'report_notes', 'report_evidence'
  ] loop
    execute format('drop policy if exists active_account_required on public.%I', relation_name);
    execute format(
      'create policy active_account_required on public.%I as restrictive for all to authenticated using (public.is_active_account()) with check (public.is_active_account())',
      relation_name
    );
  end loop;
end;
$$;

-- User-uploaded files remain scoped to the owner's UUID folder. Public photo
-- reads remain enabled. Blog images are written by the guarded server action.
drop policy if exists "photos owner insert" on storage.objects;
create policy "photos owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-photos' and public.is_active_account() and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "docs owner insert" on storage.objects;
create policy "docs owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-docs' and public.is_active_account() and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "docs owner or admin read" on storage.objects;
create policy "docs owner or admin read" on storage.objects for select to authenticated
  using (bucket_id = 'listing-docs' and public.is_active_account() and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 512000, array['image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media server insert" on storage.objects;
create policy "media server insert" on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id <> 'media');
drop policy if exists "media server update" on storage.objects;
create policy "media server update" on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'media') with check (bucket_id <> 'media');
drop policy if exists "media server delete" on storage.objects;
create policy "media server delete" on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id <> 'media');

-- Default Supabase API grants vary by project. Remove inherited table-wide
-- access on Plotss objects, then grant the operations used by each client.
revoke all on table
  public.profiles, public.account_capabilities, public.broker_profiles, public.broker_contacts,
  public.cities, public.categories, public.properties, public.property_images,
  public.verification_documents, public.listing_contacts, public.enquiries,
  public.saved_listings, public.buyer_requirements, public.notifications,
  public.site_settings, public.seo_pages, public.blog_posts, public.redirects,
  public.events, public.rate_limit_hits, public.admin_audit_log,
  public.reports, public.report_notes, public.report_evidence
from public, anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;
grant select on public.cities, public.categories, public.site_settings, public.seo_pages,
  public.blog_posts, public.redirects, public.broker_profiles, public.property_images to anon, authenticated;
grant select (id, title, slug, broker_id, listing_type, price, area_value, area_unit, status, city_id, category_id)
  on public.properties to anon, authenticated;
grant select on public.profiles, public.account_capabilities, public.saved_listings, public.buyer_requirements,
  public.verification_documents, public.enquiries, public.notifications, public.reports,
  public.report_evidence, public.report_notes, public.admin_audit_log, public.events to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant insert, delete on public.saved_listings to authenticated;
grant update (read) on public.notifications to authenticated;
grant insert, update, delete on public.buyer_requirements to authenticated;
-- Theme editing uses the authenticated admin session and its admin-only policy.
grant insert, update on public.site_settings to authenticated;

grant select on public.profiles, public.account_capabilities, public.broker_profiles,
  public.cities, public.categories, public.properties, public.property_images, public.verification_documents,
  public.listing_contacts, public.enquiries, public.saved_listings, public.buyer_requirements,
  public.notifications, public.site_settings, public.seo_pages, public.blog_posts, public.redirects,
  public.events, public.rate_limit_hits, public.admin_audit_log, public.reports,
  public.report_notes, public.report_evidence to service_role;
grant insert on public.properties, public.verification_documents, public.listing_contacts, public.enquiries,
  public.notifications, public.events, public.rate_limit_hits, public.admin_audit_log,
  public.reports, public.report_notes, public.report_evidence to service_role;
grant update on public.profiles, public.properties, public.verification_documents, public.listing_contacts,
  public.enquiries, public.notifications, public.cities, public.reports to service_role;
grant insert, update on public.account_capabilities, public.broker_profiles, public.site_settings,
  public.buyer_requirements to service_role;
grant insert, update, delete on public.saved_listings, public.seo_pages, public.blog_posts,
  public.redirects to service_role;
grant delete on public.rate_limit_hits, public.properties, public.broker_profiles to service_role;

revoke all on sequence public.reports_ref_seq from public, anon, authenticated;
grant usage on sequence public.reports_ref_seq to service_role;

revoke execute on function public.is_admin(), public.is_active_account(), public.is_broker_staff_for(uuid),
  public.marketplace_listing_available(uuid), public.owns_independent_listing(uuid), public.marketplace_listings(), public.handle_new_user(),
  public.require_available_enquiry_listing(), public.guard_profile_authorization() from public, anon, authenticated;
grant execute on function public.is_admin(), public.is_active_account(), public.is_broker_staff_for(uuid),
  public.marketplace_listing_available(uuid), public.owns_independent_listing(uuid) to anon, authenticated, service_role;
grant execute on function public.marketplace_listings(), public.increment_views(uuid),
  public.transition_report_status(uuid, uuid, text, text), public.purge_old_events() to service_role;

notify pgrst, 'reload schema';
commit;
