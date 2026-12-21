-- Provider-independent identity. Only verified tokens may resolve an account.
begin;

create schema plotss_identity;
revoke all on schema plotss_identity from public, anon, authenticated, service_role;

create table plotss_identity.accounts (
  id uuid primary key default gen_random_uuid()
);
create table plotss_identity.issuers (
  provider text primary key check (provider in ('supabase', 'clerk')),
  issuer text not null unique,
  enabled boolean not null default false
);
create table plotss_identity.links (
  provider text not null references plotss_identity.issuers(provider),
  subject text not null check (length(subject) between 1 and 255 and subject !~ '[[:space:][:cntrl:]]'),
  account_id uuid not null references plotss_identity.accounts(id) on delete cascade,
  revoked_at timestamptz,
  primary key (provider, subject),
  unique (provider, account_id)
);
revoke all on all tables in schema plotss_identity from public, anon, authenticated, service_role;

insert into plotss_identity.accounts (id)
select id from auth.users
union select id from public.profiles
union select admin_id from public.admin_audit_log where admin_id is not null;

alter table public.profiles drop constraint profiles_id_fkey,
  add constraint profiles_id_fkey foreign key (id) references plotss_identity.accounts(id) on delete cascade;
alter table public.admin_audit_log drop constraint admin_audit_log_admin_id_fkey,
  add constraint admin_audit_log_admin_id_fkey foreign key (admin_id) references plotss_identity.accounts(id) on delete set null;

-- The guarded local launcher supplies the exact two verified issuers. Retain
-- identity records while Clerk is disabled so a provider rollback is reversible.
create function plotss_identity.configure_local(legacy_issuer text, clerk_issuer text, allow_clerk boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if legacy_issuer <> 'http://127.0.0.1:55431/auth/v1'
     or clerk_issuer !~ '^https://[a-z0-9.-]+\.accounts\.dev$' then
    raise exception 'Unexpected local identity issuer';
  end if;
  insert into plotss_identity.issuers (provider, issuer, enabled)
  values ('supabase', legacy_issuer, true), ('clerk', clerk_issuer, allow_clerk)
  on conflict (provider) do update set enabled = excluded.enabled
  where issuers.issuer = excluded.issuer;
  if not exists (select 1 from plotss_identity.issuers where provider = 'clerk' and issuer = clerk_issuer) then
    raise exception 'This database already trusts a different Clerk issuer';
  end if;
  insert into plotss_identity.links (provider, subject, account_id)
  select 'supabase', id::text, id from auth.users
  on conflict (provider, subject) do nothing;
end;
$$;

create function plotss_identity.provision(account uuid, display_name text, contact_phone text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into plotss_identity.accounts (id) values (account) on conflict (id) do nothing;
  insert into public.profiles (id, full_name, phone) values (account, display_name, contact_phone);
  insert into public.account_capabilities (user_id) values (account);
  insert into public.notifications (user_id, title, body, link)
  values (account, 'Welcome to PLOTSS', 'Browse verified land listings, save your favourites, and we will match you with new plots as they come in.', '/search');
end;
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not null then
    perform pg_advisory_xact_lock(hashtextextended(lower(new.email), 0));
  end if;
  perform plotss_identity.provision(
    new.id,
    nullif(left(trim(new.raw_user_meta_data->>'full_name'), 160), ''),
    coalesce(nullif(new.phone, ''), case
      when new.raw_user_meta_data->>'phone' ~ '^\+[1-9][0-9]{7,14}$' then new.raw_user_meta_data->>'phone'
    end)
  );
  if exists (select 1 from plotss_identity.issuers where provider = 'supabase') then
    insert into plotss_identity.links (provider, subject, account_id) values ('supabase', new.id::text, new.id);
  end if;
  return new;
end;
$$;

create function plotss_identity.remove_legacy_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from plotss_identity.links where provider = 'supabase' and account_id = old.id;
  if not exists (select 1 from plotss_identity.links where account_id = old.id) then
    delete from plotss_identity.accounts where id = old.id;
  end if;
  return old;
end;
$$;
create trigger plotss_remove_legacy_auth before delete on auth.users
for each row execute function plotss_identity.remove_legacy_user();

create function public.current_plotss_account() returns uuid
language sql stable security definer set search_path = '' as $$
  select l.account_id
  from plotss_identity.links l join plotss_identity.issuers i using (provider)
  where i.enabled and i.issuer = auth.jwt()->>'iss' and l.subject = auth.jwt()->>'sub'
    and auth.jwt()->>'role' = 'authenticated' and l.revoked_at is null
    and (i.provider = 'supabase' or (
      nullif(auth.jwt()->>'sid', '') is not null and coalesce(auth.jwt()->>'sts', 'active') = 'active'
    ));
$$;
revoke all on function public.current_plotss_account() from public;
grant execute on function public.current_plotss_account() to anon, authenticated, service_role;

-- This operation is available only to the server after it independently proves
-- the Clerk session and, for an existing account, a current legacy session.
create function public.link_clerk_account(p_issuer text, p_subject text, p_legacy_id uuid,
  p_verified_email text, p_display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if p_subject is null or length(p_subject) not between 1 and 255 or p_subject ~ '[[:space:][:cntrl:]]'
     or not exists (select 1 from plotss_identity.issuers where provider = 'clerk' and issuer = p_issuer and enabled) then
    raise insufficient_privilege using message = 'Unapproved Clerk identity';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('clerk:' || p_subject, 0));
  select account_id into target from plotss_identity.links
  where provider = 'clerk' and subject = p_subject;
  if found then
    if (p_legacy_id is not null and target <> p_legacy_id) or not exists (
      select 1 from plotss_identity.links where provider = 'clerk' and subject = p_subject and revoked_at is null
    ) then raise insufficient_privilege using message = 'Identity cannot be linked'; end if;
  elsif p_legacy_id is not null then
    select l.account_id into target from plotss_identity.links l join auth.users u on u.id = l.account_id
    where l.provider = 'supabase' and l.subject = p_legacy_id::text and l.revoked_at is null
    for update of l;
    if target is null then raise insufficient_privilege using message = 'Legacy account is unavailable'; end if;
  else
    if p_verified_email is null or length(p_verified_email) > 320 then
      raise insufficient_privilege using message = 'Verified contact required';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(lower(p_verified_email), 0));
    if exists (select 1 from auth.users where lower(email) = lower(p_verified_email)) then
      raise insufficient_privilege using message = 'Prove control of your existing account';
    end if;
    target := gen_random_uuid();
    perform plotss_identity.provision(target, nullif(left(trim(p_display_name), 160), ''), null);
  end if;

  if not exists (select 1 from public.profiles where id = target and suspended_at is null and deleted_at is null) then
    raise insufficient_privilege using message = 'Account unavailable';
  end if;
  insert into plotss_identity.links (provider, subject, account_id) values ('clerk', p_subject, target)
  on conflict (provider, subject) do nothing;
  return target;
end;
$$;
revoke all on function public.link_clerk_account(text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.link_clerk_account(text, text, uuid, text, text) to service_role;
revoke all on all functions in schema plotss_identity from public, anon, authenticated, service_role;

-- Reuse the existing authorization predicates and policy expressions with a
-- provider-independent UUID. These functions form the complete Phase 0A set.
do $$
declare item record;
begin
  for item in select oid, proname from pg_proc where pronamespace = 'public'::regnamespace and proname in (
    'is_admin', 'is_active_account', 'is_broker_staff_for', 'owns_independent_listing',
    'guard_property_moderation', 'guard_document_status', 'guard_broker_verified'
  ) loop
    execute replace(pg_get_functiondef(item.oid), 'auth.uid()',
      case when item.proname like 'guard_%' then '(auth.jwt()->>''sub'')' else 'public.current_plotss_account()' end);
  end loop;

  for item in select * from pg_policies
  where (schemaname, tablename) in (
    ('public', 'profiles'), ('public', 'enquiries'), ('public', 'saved_listings'), ('public', 'broker_profiles'),
    ('public', 'buyer_requirements'), ('public', 'notifications'), ('public', 'account_capabilities'),
    ('public', 'reports'), ('public', 'report_evidence'), ('public', 'properties'), ('storage', 'objects')
  ) and (qual like '%auth.uid()%' or with_check like '%auth.uid()%') loop
    execute format('alter policy %I on %I.%I%s%s', item.policyname, item.schemaname, item.tablename,
      case when item.qual is null then '' else format(' using (%s)', replace(item.qual, 'auth.uid()', 'public.current_plotss_account()')) end,
      case when item.with_check is null then '' else format(' with check (%s)', replace(item.with_check, 'auth.uid()', 'public.current_plotss_account()')) end);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
commit;
