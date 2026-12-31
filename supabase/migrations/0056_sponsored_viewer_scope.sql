begin;
-- PG resolves a bare SQL function argument as a column when their names collide.
create or replace function plotss_ads.eligible(campaign plotss_ads.campaigns, viewer uuid) returns boolean
language sql stable set search_path='' as $$
  select (select enabled from plotss_ads.settings where singleton)
    and public.is_active_account() and campaign.approved_by is not null and campaign.revoked_at is null
    and statement_timestamp()>=campaign.starts_at and statement_timestamp()<campaign.ends_at
    and campaign.spent_minor+campaign.cost_minor<=campaign.budget_minor
    and public.marketplace_listing_available(campaign.listing_id)
    and exists(select 1 from public.properties p where p.id=campaign.listing_id and p.city_id=campaign.city_id)
    and (select count(*) from plotss_ads.impressions i where i.campaign_id=campaign.id and i.viewer=eligible.viewer)<campaign.frequency_cap;
$$;
commit;
