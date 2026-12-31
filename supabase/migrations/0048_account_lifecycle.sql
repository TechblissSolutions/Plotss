begin;

create function plotss_identity.passes_step_up(actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from plotss_identity.issuers
    where provider = 'supabase' and issuer = auth.jwt()->>'iss'
  ) or coalesce(auth.jwt()->>'aal' = 'aal2', false) or not exists (
    select 1 from auth.mfa_factors where user_id = actor and status = 'verified'
  );
$$;
revoke all on function plotss_identity.passes_step_up(uuid) from public, anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = public.current_plotss_account() and p.role = 'admin'
      and p.deleted_at is null and p.suspended_at is null and plotss_identity.passes_step_up(p.id)
  );
$$;

create function plotss_identity.guard_listing_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is not null and new.status in ('draft','pending','live') then
    if tg_op = 'UPDATE' and new.owner_id is not distinct from old.owner_id and new.status = old.status then
      return new;
    end if;
    perform 1 from public.profiles where id = new.owner_id and deleted_at is null for update;
    if not found then raise check_violation using message = 'Listing owner is unavailable'; end if;
  end if;
  return new;
end;
$$;
revoke all on function plotss_identity.guard_listing_owner() from public, anon, authenticated;
create trigger identity_listing_owner before insert or update of owner_id,status on public.properties
for each row execute function plotss_identity.guard_listing_owner();

create function public.plotss_change_own_account(operation text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.current_plotss_account();
  account public.profiles;
begin
  if operation is null or operation not in ('delete','disable-seller') then return 'invalid'; end if;
  -- Match the lock order used by the existing agency lifecycle writers.
  perform pg_advisory_xact_lock(9410, 19);
  select * into account from public.profiles where id = actor for update;
  if not found or account.deleted_at is not null or account.suspended_at is not null or account.role = 'admin' then return 'denied'; end if;
  if not plotss_identity.passes_step_up(actor) then return 'mfa-required'; end if;
  if exists (select 1 from public.properties where owner_id = actor and status in ('draft','pending','live')) then return 'active-listings'; end if;
  if operation = 'delete' then
    if exists (
      select 1 from public.account_capabilities c join public.broker_profiles b on b.id=c.broker_id
      where c.user_id=actor and c.agency_role='owner' and c.agency_status='active' and b.status='active'
    ) then return 'agency-owner'; end if;
    update public.profiles set deleted_at = statement_timestamp() where id = actor;
  else
    update public.account_capabilities set can_sell = false, can_sell_activated_at = null where user_id = actor;
  end if;
  return 'ok';
end;
$$;
revoke all on function public.plotss_change_own_account(text) from public, anon, authenticated, service_role;
grant execute on function public.plotss_change_own_account(text) to authenticated;

create function public.plotss_export_own_account() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'version', 1,
    'profile', jsonb_build_object('id', p.id, 'name', p.full_name, 'phone', p.phone,
      'createdAt', p.created_at, 'onboardedAt', p.onboarded_at),
    'savedListings', coalesce((select jsonb_agg(s.property_id order by s.property_id)
      from public.saved_listings s where s.user_id=p.id), '[]'),
    'enquiries', coalesce((select jsonb_agg(jsonb_build_object('listingId',e.property_id,
      'message',e.message,'createdAt',e.created_at) order by e.created_at,e.id)
      from public.enquiries e where e.buyer_id=p.id), '[]'),
    'requirements', coalesce((select jsonb_agg(jsonb_build_object('name',r.name,'criteria',r.spec,
      'active',r.active,'updatedAt',r.updated_at) order by r.updated_at,r.id)
      from public.buyer_match_requirements r where r.user_id=p.id), '[]'),
    'listings', coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,
      'status',l.status,'createdAt',l.created_at) order by l.created_at,l.id)
      from public.properties l where l.owner_id=p.id and l.broker_id is null), '[]')
  )
  from public.profiles p where p.id=public.current_plotss_account()
    and p.deleted_at is null and p.suspended_at is null and plotss_identity.passes_step_up(p.id);
$$;
revoke all on function public.plotss_export_own_account() from public, anon, authenticated, service_role;
grant execute on function public.plotss_export_own_account() to authenticated;

commit;
