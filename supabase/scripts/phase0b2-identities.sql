-- Simulated claims for transactional authorization tests. Real Clerk tokens are tested in Playwright.
begin;

create function pg_temp.check_identity(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Identity check failed: %', label; end if;
end;
$$;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-000000000091', 'legacy-clerk-fixture@example.invalid', 'authenticated', 'authenticated');
update public.account_capabilities set can_sell = true where user_id = '00000000-0000-4000-8000-000000000091';

select set_config('plotss.fixture_issuer', issuer, true) from plotss_identity.issuers where provider = 'clerk' \gset
set local role service_role;
do $$
declare
  issuer text := current_setting('plotss.fixture_issuer');
  target uuid := '00000000-0000-4000-8000-000000000091';
  buyer uuid;
begin
  perform pg_temp.check_identity(public.link_clerk_account(issuer, 'fixture_old', target, null, null) = target, 'proved legacy account retains its UUID');
  perform pg_temp.check_identity(public.link_clerk_account(issuer, 'fixture_old', target, null, null) = target, 'repeated legacy linking resolves the same account');
  buyer := public.link_clerk_account(issuer, 'fixture_new', null, 'new-clerk-fixture@example.invalid', 'Fixture Buyer');
  perform pg_temp.check_identity(public.link_clerk_account(issuer, 'fixture_new', null, 'new-clerk-fixture@example.invalid', 'Fixture Buyer') = buyer, 'buyer provisioning is idempotent');
  perform pg_temp.check_identity((select count(*) = 1 from public.profiles where id = buyer and role = 'buyer'), 'buyer profile provisioned once');
  perform pg_temp.check_identity((select can_buy and not can_sell and not is_broker_staff from public.account_capabilities where user_id = buyer), 'buyer has only minimum permissions');
  perform pg_temp.check_identity((select count(*) = 1 from public.notifications where user_id = buyer), 'exactly one signup notification');
  begin
    perform public.link_clerk_account(issuer, 'fixture_duplicate', null, 'legacy-clerk-fixture@example.invalid', 'Conflicting fixture');
    raise exception 'Contact overlap allowed account creation';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.link_clerk_account(issuer, 'fixture_second', target, null, null);
    raise exception 'A second identity was linked to an existing account';
  exception when unique_violation then null;
  end;
end;
$$;
reset role;

set local role authenticated;
do $$
declare
  issuer text := current_setting('plotss.fixture_issuer');
  target uuid := '00000000-0000-4000-8000-000000000091';
begin
  perform set_config('request.jwt.claims', jsonb_build_object('iss',issuer,'sub','fixture_old','sid','fixture_session','role','authenticated')::text,true);
  perform pg_temp.check_identity(public.current_plotss_account() = target, 'verified Clerk claims resolve internal UUID');
  perform pg_temp.check_identity((select can_sell from public.account_capabilities where user_id = target), 'preserved seller role through RLS');
  perform pg_temp.check_identity(not has_function_privilege(current_user, 'public.link_clerk_account(text,text,uuid,text,text)', 'EXECUTE'), 'ordinary users cannot call the linking procedure');
  perform set_config('request.jwt.claims', jsonb_build_object('iss',issuer,'sub','fixture_old','sid','fixture_session','sts','pending','role','authenticated')::text,true);
  perform pg_temp.check_identity(public.current_plotss_account() is null, 'pending session denied');
  perform set_config('request.jwt.claims', jsonb_build_object('iss','https://invalid.example','sub','fixture_old','sid','fixture_session','role','authenticated')::text,true);
  perform pg_temp.check_identity(public.current_plotss_account() is null, 'wrong issuer denied');
  perform set_config('request.jwt.claims', jsonb_build_object('iss',issuer,'sub','fixture_unlinked','sid','fixture_session','role','authenticated')::text,true);
  perform pg_temp.check_identity(public.current_plotss_account() is null, 'unlinked subject denied');
end;
$$;
reset role;

update plotss_identity.links set revoked_at = now() where provider = 'clerk' and subject = 'fixture_old';
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('iss',current_setting('plotss.fixture_issuer'),'sub','fixture_old','sid','fixture_session','role','authenticated')::text,true);
  perform pg_temp.check_identity(public.current_plotss_account() is null, 'revoked link denied');
end;
$$;
rollback;
select 'Phase 0B.2 simulated identity and linking assertions passed.';
