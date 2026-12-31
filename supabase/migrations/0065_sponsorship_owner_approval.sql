begin;

alter table plotss_ads.campaigns add column owner_approved_by uuid references public.profiles(id);

create function public.ads_owner_consent(target uuid, activate boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.current_plotss_account();
begin
  if not public.is_active_account() or activate is null or
    not (select enabled from plotss_ads.settings where singleton) then return false; end if;
  update plotss_ads.campaigns c set owner_approved_by=case when activate then actor else null end
  where c.id=target and exists (select 1 from public.properties p where p.id=c.listing_id and p.owner_id=actor);
  return found;
end;
$$;

create or replace function plotss_ads.eligible(campaign plotss_ads.campaigns, viewer uuid) returns boolean
language sql stable set search_path='' as $$
  select (select enabled from plotss_ads.settings where singleton)
    and public.is_active_account() and campaign.approved_by is not null and campaign.revoked_at is null
    and statement_timestamp()>=campaign.starts_at and statement_timestamp()<campaign.ends_at
    and campaign.spent_minor+campaign.cost_minor<=campaign.budget_minor
    and public.marketplace_listing_available(campaign.listing_id)
    and exists(select 1 from public.properties p where p.id=campaign.listing_id
      and p.city_id=campaign.city_id and p.owner_id=campaign.owner_approved_by)
    and (select count(*) from plotss_ads.impressions i where i.campaign_id=campaign.id and i.viewer=eligible.viewer)<campaign.frequency_cap;
$$;

create function public.ads_campaign_summary(target uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('spentMinor',c.spent_minor::text,'budgetMinor',c.budget_minor::text,
    'impressions',(select count(*) from plotss_ads.impressions i where i.campaign_id=c.id),
    'ownerApproved',c.owner_approved_by=p.owner_id,'reviewed',c.approved_by is not null and c.revoked_at is null)
  from plotss_ads.campaigns c join public.properties p on p.id=c.listing_id
  where c.id=target and (select enabled from plotss_ads.settings where singleton)
    and public.is_active_account() and (public.is_admin() or p.owner_id=public.current_plotss_account());
$$;

revoke all on function public.ads_owner_consent(uuid,boolean), public.ads_campaign_summary(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.ads_owner_consent(uuid,boolean), public.ads_campaign_summary(uuid) to authenticated;

commit;
