begin;
create schema plotss_ads;
revoke all on schema plotss_ads from public, anon, authenticated;
create table plotss_ads.settings (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into plotss_ads.settings default values;
create table plotss_ads.campaigns (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.properties(id) on delete cascade,
  operator uuid not null references public.profiles(id),
  approved_by uuid references public.profiles(id),
  city_id uuid not null references public.cities(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  budget_minor bigint not null check(budget_minor between 1 and 1000000000),
  cost_minor bigint not null check(cost_minor between 1 and budget_minor),
  spent_minor bigint not null default 0 check(spent_minor between 0 and budget_minor),
  frequency_cap integer not null check(frequency_cap between 1 and 10),
  revoked_at timestamptz,
  check(ends_at>starts_at and ends_at-starts_at<=interval '90 days')
);
create table plotss_ads.impressions (
  campaign_id uuid not null references plotss_ads.campaigns(id) on delete cascade,
  event_id uuid not null,
  viewer uuid not null references public.profiles(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  primary key(campaign_id,event_id)
);
create index sandbox_ad_viewer on plotss_ads.impressions(campaign_id,viewer);
alter table plotss_ads.settings enable row level security;
alter table plotss_ads.campaigns enable row level security;
alter table plotss_ads.impressions enable row level security;
revoke all on plotss_ads.settings,plotss_ads.campaigns,plotss_ads.impressions from public,anon,authenticated;

create function public.ads_draft(target uuid, starts timestamptz, ends timestamptz,
  budget bigint, cost bigint, cap integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if not public.is_admin() or not (select enabled from plotss_ads.settings where singleton) then raise insufficient_privilege; end if;
  insert into plotss_ads.campaigns(listing_id,operator,city_id,starts_at,ends_at,budget_minor,cost_minor,frequency_cap)
  select id,public.current_plotss_account(),city_id,starts,ends,budget,cost,cap from public.properties
  where id=target and city_id is not null and public.marketplace_listing_available(id) returning id into result;
  return result;
end;
$$;
create function public.ads_review(target uuid, activate boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin() or not (select enabled from plotss_ads.settings where singleton) then raise insufficient_privilege; end if;
  update plotss_ads.campaigns set approved_by=case when activate then public.current_plotss_account() else approved_by end,
    revoked_at=case when activate then null else now() end where id=target;
  return found;
end;
$$;
create function plotss_ads.eligible(campaign plotss_ads.campaigns, viewer uuid) returns boolean
language sql stable set search_path='' as $$
  select (select enabled from plotss_ads.settings where singleton)
    and public.is_active_account() and campaign.approved_by is not null and campaign.revoked_at is null
    and statement_timestamp()>=campaign.starts_at and statement_timestamp()<campaign.ends_at
    and campaign.spent_minor+campaign.cost_minor<=campaign.budget_minor
    and public.marketplace_listing_available(campaign.listing_id)
    and exists(select 1 from public.properties p where p.id=campaign.listing_id and p.city_id=campaign.city_id)
    and (select count(*) from plotss_ads.impressions i where i.campaign_id=campaign.id and i.viewer=viewer)<campaign.frequency_cap;
$$;
revoke all on function plotss_ads.eligible(plotss_ads.campaigns,uuid) from public,anon,authenticated;
create function public.ads_candidate(city text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('campaignId',c.id,'listingId',c.listing_id,'title',p.title,'slug',p.slug,'label','Sponsored')
  from plotss_ads.campaigns c join public.cities location on location.id=c.city_id
  join public.properties p on p.id=c.listing_id
  where location.name=city and plotss_ads.eligible(c,public.current_plotss_account())
  order by c.starts_at,c.id limit 1;
$$;
create function public.ads_impression(target uuid,event uuid) returns text
language plpgsql security definer set search_path='' as $$
declare campaign plotss_ads.campaigns;
declare actor uuid := public.current_plotss_account();
declare recorded uuid;
begin
  if event is null or not public.is_active_account() then return 'denied'; end if;
  select * into campaign from plotss_ads.campaigns where id=target for update;
  if not found then return 'denied'; end if;
  select viewer into recorded from plotss_ads.impressions where campaign_id=target and event_id=event;
  if found then return case when recorded=actor then 'duplicate' else 'denied' end; end if;
  if not plotss_ads.eligible(campaign,actor) then return 'denied'; end if;
  insert into plotss_ads.impressions(campaign_id,event_id,viewer) values(target,event,actor);
  update plotss_ads.campaigns set spent_minor=spent_minor+cost_minor where id=target;
  return 'applied';
end;
$$;
revoke all on function public.ads_draft(uuid,timestamptz,timestamptz,bigint,bigint,integer), public.ads_review(uuid,boolean),
  public.ads_candidate(text),public.ads_impression(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.ads_draft(uuid,timestamptz,timestamptz,bigint,bigint,integer), public.ads_review(uuid,boolean),
  public.ads_candidate(text),public.ads_impression(uuid,uuid) to authenticated;
commit;
