begin;

-- Only the guarded local launcher can configure these fixed development issuers.
create or replace function plotss_identity.configure_local(legacy_issuer text, clerk_issuer text, allow_clerk boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if legacy_issuer is null or legacy_issuer not in ('http://127.0.0.1:55431/auth/v1','http://127.0.0.1:55531/auth/v1',
       'http://127.0.0.1:55631/auth/v1','http://127.0.0.1:55731/auth/v1','http://127.0.0.1:55831/auth/v1','http://127.0.0.1:55931/auth/v1','http://127.0.0.1:56031/auth/v1','http://127.0.0.1:56131/auth/v1')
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
    or (issuers.issuer = 'http://127.0.0.1:55831/auth/v1' and excluded.issuer = 'http://127.0.0.1:55931/auth/v1')
    or (issuers.issuer = 'http://127.0.0.1:55931/auth/v1' and excluded.issuer = 'http://127.0.0.1:56031/auth/v1')
    or (issuers.issuer = 'http://127.0.0.1:56031/auth/v1' and excluded.issuer = 'http://127.0.0.1:56131/auth/v1')
  ));
  if not exists (select 1 from plotss_identity.issuers where provider = 'clerk' and issuer = clerk_issuer)
     or not exists (select 1 from plotss_identity.issuers where provider = 'supabase' and issuer = legacy_issuer) then
    raise exception 'This database already trusts a different issuer';
  end if;
  insert into plotss_identity.links (provider,subject,account_id)
  select 'supabase',id::text,id from auth.users on conflict (provider,subject) do nothing;
end;
$$;


create function plotss_journey.valid_match_spec(spec jsonb) returns boolean
language plpgsql stable set search_path = '' as $$
declare kind text:=spec->>'kind'; deal text:=spec->>'deal'; fields jsonb:=spec->'criteria';
  item record; value text; unit text; allowed text[]; city text; locality text;
begin
  if jsonb_typeof(spec) is distinct from 'object'
    or spec-array['kind','deal','cities','localities','criteria']<>'{}'::jsonb
    or not coalesce((kind='warehouse' and deal in ('rent','lease')) or (kind='land' and deal in ('sale','rent','lease')),false)
    or jsonb_typeof(spec->'cities') is distinct from 'array'
    or jsonb_typeof(spec->'localities') is distinct from 'array'
    or jsonb_typeof(fields) is distinct from 'object' then return false; end if;
  if jsonb_array_length(spec->'cities') not between 1 and 12 or jsonb_array_length(spec->'localities')>24 then return false; end if;
  for city in select jsonb_array_elements_text(spec->'cities') loop
    if not exists (select 1 from public.cities c where c.slug=city) then return false; end if;
  end loop;
  for locality in select jsonb_array_elements_text(spec->'localities') loop
    if locality is null or length(locality) not between 1 and 100 then return false; end if;
  end loop;
  for item in select * from jsonb_each(fields) loop
    if jsonb_typeof(item.value) is distinct from 'object' or item.value-array['priority','value','unit']<>'{}'::jsonb
      or not coalesce(item.value->>'priority' in ('required','preferred'),false)
      or jsonb_typeof(item.value->'value') is distinct from 'string'
      or jsonb_typeof(item.value->'unit') is distinct from 'string' then return false; end if;
    value:=item.value->>'value'; unit:=item.value->>'unit';
    allowed:=case
      when item.key in ('offered','maxOffered') or (kind='warehouse' and item.key in ('usable','billed')) or (kind='land' and item.key='contiguous')
        then array['sqft','sqm','sqyd','acre','hectare']
      when item.key in ('approach','gate') or (kind='warehouse' and item.key='height') or (kind='land' and item.key in ('frontage','depth'))
        then array['m','ft']
      when item.key='power' then array['kW','kVA']
      when kind='warehouse' and item.key='docks' then array['count']
      when kind='warehouse' and item.key='ground' then array['yes']
      when kind='land' and item.key='tenure' then array['tenure']
      when item.key='recent' then array['yes']
      when item.key in ('areaEvidence','usableEvidence') then array['yes']
      when item.key='requiredDate' then array['date']
      when item.key in ('deposit','upfrontBudget') or (item.key in ('baseBudget','costBudget') and deal='sale') then array['once']
      when item.key in ('baseBudget','costBudget') then array['month','year']
      end;
    if not coalesce(unit=any(allowed),false) then return false; end if;
    if unit='yes' then
      if value<>'yes' then return false; end if;
    elsif unit='tenure' then
      if value not in ('Freehold','Leasehold','Other') then return false; end if;
    elsif unit='date' then
      if value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or to_char(value::date,'YYYY-MM-DD')<>value then return false; end if;
    elsif value !~ '^[0-9]{1,12}(\.[0-9]{1,6})?$' or (unit='count' and value !~ '^[0-9]{1,4}$') then
      return false;
    end if;
  end loop;
  return true;
exception when datetime_field_overflow or invalid_datetime_format then return false;
end
$$;

create table public.buyer_match_requirements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  spec jsonb not null,
  active boolean not null default true,
  revision integer not null default 1,
  updated_at timestamptz not null default clock_timestamp()
);
create index buyer_match_requirements_account on public.buyer_match_requirements(user_id,updated_at desc,id);
create index properties_match_discovery on public.properties(category_id,listing_type,city_id,id) where status='live' and not availability_paused;

alter table public.buyer_match_requirements enable row level security;
revoke all on public.buyer_match_requirements from public,anon,authenticated,service_role;
grant select on public.buyer_match_requirements to authenticated;
create policy match_requirement_owner on public.buyer_match_requirements for select to authenticated
  using (user_id=public.current_plotss_account() and public.is_active_account()
    and exists (select 1 from public.account_capabilities c where c.user_id=public.current_plotss_account() and c.can_buy));

create function public.marketplace_change_match_requirement(target uuid, expected integer, operation text,
  title text default null, criteria jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid:=public.current_plotss_account(); result uuid;
begin
  if not plotss_journey.can_buy() then raise insufficient_privilege; end if;
  if operation='save' and (not coalesce(length(btrim(title)) between 1 and 80,false)
       or not plotss_journey.valid_match_spec(criteria)) then raise check_violation; end if;
  if operation='save' and target is null then
    perform 1 from public.profiles p where p.id=actor for update;
    if (select count(*) from public.buyer_match_requirements where user_id=actor)>=20 then raise check_violation; end if;
    insert into public.buyer_match_requirements(user_id,name,spec) values (actor,btrim(title),criteria) returning id into result;
  elsif operation='remove' then
    delete from public.buyer_match_requirements r where r.id=target and r.user_id=actor and r.revision=expected returning id into result;
  elsif operation in ('save','pause','resume') then
    update public.buyer_match_requirements r set name=case when operation='save' then btrim(title) else r.name end,
      spec=case when operation='save' then criteria else r.spec end,
      active=case operation when 'pause' then false when 'resume' then true else r.active end,
      revision=r.revision+1,updated_at=clock_timestamp()
    where r.id=target and r.user_id=actor and r.revision=expected returning id into result;
  end if;
  if result is null then raise insufficient_privilege; end if;
  return result;
end
$$;

create function public.marketplace_match_locations() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug',c.slug,'name',c.name,'localities',array(
    select distinct p.micro_market from public.properties p join public.categories t on t.id=p.category_id
    where p.city_id=c.id and t.slug in ('industrial','warehousing') and p.status='live'
      and public.marketplace_listing_available(p.id) and nullif(btrim(p.micro_market),'') is not null
    order by p.micro_market limit 60)) order by c.name),'[]'::jsonb) from public.cities c
$$;

revoke all on function plotss_journey.valid_match_spec(jsonb) from public,anon,authenticated,service_role;
revoke all on function public.marketplace_change_match_requirement(uuid,integer,text,text,jsonb),
  public.marketplace_match_locations() from public,anon,authenticated,service_role;
grant execute on function public.marketplace_change_match_requirement(uuid,integer,text,text,jsonb) to authenticated;
grant execute on function public.marketplace_match_locations() to anon,authenticated;

notify pgrst, 'reload schema';
commit;

