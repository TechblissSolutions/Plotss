begin;

create or replace function plotss_journey.inventory_access(p public.properties, actor uuid) returns boolean
language sql stable set search_path = '' as $$
  select actor is not null and exists (select 1 from public.profiles a
    where a.id=actor and a.deleted_at is null and a.suspended_at is null)
    and case when p.broker_id is not null then plotss_agency.member(p.broker_id,actor) and exists (
      select 1 from public.account_capabilities c where c.user_id=actor and c.broker_id=p.broker_id
        and (c.agency_inventory or c.agency_role='owner'))
      else p.owner_id=actor and exists (select 1 from public.account_capabilities c
        where c.user_id=actor and c.can_sell) end
$$;

notify pgrst,'reload schema';
commit;
