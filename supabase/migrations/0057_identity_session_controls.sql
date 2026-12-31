begin;

create function plotss_identity.manageable_sessions()
returns table(id uuid, started_at timestamptz, current_device boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.created_at, s.id::text = auth.jwt()->>'session_id'
  from auth.sessions s
  join plotss_identity.links l on l.provider = 'supabase' and l.subject = s.user_id::text
  join plotss_identity.issuers i on i.provider = l.provider and i.enabled
  where l.account_id = public.current_plotss_account() and l.revoked_at is null
    and i.issuer = auth.jwt()->>'iss' and l.subject = auth.jwt()->>'sub'
    and public.is_active_account() and plotss_identity.passes_step_up(l.account_id)
    and (s.not_after is null or s.not_after > now())
    and not exists (select 1 from plotss_identity.revoked_supabase_sessions r where r.session_id = s.id);
$$;
revoke all on function plotss_identity.manageable_sessions() from public, anon, authenticated, service_role;

create function public.plotss_list_own_sessions()
returns table(id uuid, started_at timestamptz, current_device boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.started_at, s.current_device from plotss_identity.manageable_sessions() s
  order by s.current_device desc nulls last, s.started_at desc, s.id limit 50;
$$;

create function public.plotss_revoke_own_session(target uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare selected boolean;
begin
  perform pg_advisory_xact_lock(9410, 19);
  select s.current_device into selected from plotss_identity.manageable_sessions() s where s.id = target;
  if not found then return 'denied'; end if;
  insert into plotss_identity.revoked_supabase_sessions(session_id, account_id)
  values (target, public.current_plotss_account()) on conflict (session_id) do nothing;
  return case when selected then 'signed-out' else 'revoked' end;
end;
$$;
revoke all on function public.plotss_list_own_sessions(), public.plotss_revoke_own_session(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.plotss_list_own_sessions(), public.plotss_revoke_own_session(uuid) to authenticated;

commit;
