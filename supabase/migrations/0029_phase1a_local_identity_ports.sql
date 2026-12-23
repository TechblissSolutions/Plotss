begin;

-- Only the guarded local launcher can configure these fixed development issuers.
create or replace function plotss_identity.configure_local(legacy_issuer text, clerk_issuer text, allow_clerk boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if legacy_issuer is null or legacy_issuer not in ('http://127.0.0.1:55431/auth/v1','http://127.0.0.1:55531/auth/v1',
       'http://127.0.0.1:55631/auth/v1','http://127.0.0.1:55731/auth/v1','http://127.0.0.1:55831/auth/v1')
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
  ));
  if not exists (select 1 from plotss_identity.issuers where provider = 'clerk' and issuer = clerk_issuer)
     or not exists (select 1 from plotss_identity.issuers where provider = 'supabase' and issuer = legacy_issuer) then
    raise exception 'This database already trusts a different issuer';
  end if;
  insert into plotss_identity.links (provider,subject,account_id)
  select 'supabase',id::text,id from auth.users on conflict (provider,subject) do nothing;
end;
$$;

commit;
