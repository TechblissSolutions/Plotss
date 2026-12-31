begin;

create table plotss_identity.revoked_supabase_sessions (
  session_id uuid primary key,
  account_id uuid not null references public.profiles(id) on delete cascade,
  revoked_at timestamptz not null default now()
);
alter table plotss_identity.revoked_supabase_sessions enable row level security;
revoke all on plotss_identity.revoked_supabase_sessions from public,anon,authenticated,service_role;

create function plotss_identity.revoke_blocked_account_sessions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.suspended_at is not null or new.deleted_at is not null) and
    row(new.suspended_at,new.deleted_at) is distinct from row(old.suspended_at,old.deleted_at) then
    insert into plotss_identity.revoked_supabase_sessions(session_id,account_id)
    select s.id,new.id from auth.sessions s join plotss_identity.links l
      on l.provider='supabase' and l.subject=s.user_id::text and l.account_id=new.id
    on conflict(session_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function plotss_identity.revoke_blocked_account_sessions() from public,anon,authenticated,service_role;
create trigger identity_block_account_sessions after update of suspended_at,deleted_at on public.profiles
for each row execute function plotss_identity.revoke_blocked_account_sessions();

create or replace function public.current_plotss_account() returns uuid
language sql stable security definer set search_path = '' as $$
  select l.account_id
  from plotss_identity.links l join plotss_identity.issuers i using (provider)
  where i.enabled and i.issuer = auth.jwt()->>'iss' and l.subject = auth.jwt()->>'sub'
    and auth.jwt()->>'role' = 'authenticated' and l.revoked_at is null
    and case when i.provider = 'supabase' then not exists (
      select 1 from plotss_identity.revoked_supabase_sessions denied
      where denied.session_id = case when pg_input_is_valid(auth.jwt()->>'session_id','uuid')
        then (auth.jwt()->>'session_id')::uuid end
    ) else nullif(auth.jwt()->>'sid', '') is not null and coalesce(auth.jwt()->>'sts', 'active') = 'active' end;
$$;
commit;
