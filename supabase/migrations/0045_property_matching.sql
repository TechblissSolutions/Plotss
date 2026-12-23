begin;

create function plotss_journey.match_amount(amount numeric,basis text,billed numeric,cadence text) returns numeric
language sql immutable set search_path='' as $$
  select amount * case basis when 'total' then 1 when 'per_sqft' then nullif(billed,0) end *
    case cadence when 'month' then 12 when 'year' then 1 end
$$;

create function plotss_journey.match_charge(item jsonb,kind text,periodic boolean,billed numeric) returns numeric
language sql immutable set search_path='' as $$
  select case
    when item->>'status' in ('included','none') then 0
    when item->>'status'='stated' and (item->>'amount')::numeric=0 then 0
    when item->>'status'='stated' and kind='land' and item->>'payer'='lister' then 0
    when item->>'status'='stated' and (kind='warehouse' or item->>'payer'='buyer') then
      case when not periodic then (item->>'amount')::numeric
        when kind='warehouse' then plotss_journey.match_amount((item->>'amount')::numeric,item->>'basis',billed,item->>'period')
        when item->>'period' in ('month','year') then (item->>'amount')::numeric * case when item->>'period'='month' then 12 else 1 end
      end
  end
$$;

create function plotss_journey.match_cost(p public.properties,facts jsonb,kind text,criterion text) returns jsonb
language sql immutable set search_path='' as $$
  with cost_lines as (
    select 'base' part,case when p.listing_type='sale' then
        p.price * case coalesce(p.asking_basis,'total') when 'total' then 1 when 'per_sqft' then nullif(p.chargeable_area_sqft,0) end
      else plotss_journey.match_amount(p.price,p.asking_basis,p.chargeable_area_sqft,
        coalesce(p.billing_period,facts#>>'{price,period}')) end amount
    where criterion='baseBudget' or (criterion='costBudget')
    union all
    select k.part,plotss_journey.match_charge(facts->k.part,kind,k.periodic,p.chargeable_area_sqft)
    from (values ('maintenance',true),('other',true),('recurring',true),('upfront',false),
      ('brokerage',false),('premium',false),('deposit',false)) k(part,periodic)
    where (criterion='deposit' and k.part='deposit')
      or (criterion='upfrontBudget' and (k.part='brokerage' or (kind='land' and
        (k.part='upfront' or (k.part='premium' and p.listing_type<>'sale')))))
      or (criterion='costBudget' and (case
        when p.listing_type='sale' then kind='land' and k.part in ('upfront','brokerage')
        when kind='land' then k.part='recurring' else k.part in ('maintenance','other') end))
    union all
    select 'unresolvedCosts',null::numeric where criterion in ('costBudget','upfrontBudget') and nullif(facts->>'unresolvedCosts','') is not null
  )
  select jsonb_build_object('observed',sum(amount),'missing',coalesce(jsonb_agg(part order by part) filter (where amount is null),'[]'::jsonb))
  from cost_lines
$$;

create function plotss_journey.match_area(item jsonb) returns numeric
language sql immutable set search_path='' as $$
  select case when item->>'unit'='local'
    then plotss_journey.land_sqm((item#>>'{equivalent,value}')::numeric,item#>>'{equivalent,unit}')
    else plotss_journey.land_sqm((item->>'value')::numeric,item->>'unit') end
$$;

create function plotss_journey.match_reasons(p public.properties,spec jsonb,availability jsonb,review jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare item record; kind text:=spec->>'kind';
  facts jsonb:=coalesce(p.details->case when spec->>'kind'='land' then 'land_spec' else 'warehouse_spec' end,'{}'::jsonb);
  required_unit text; requested text; actual jsonb; observed text; unit text; status text; source text; explanation text;
  need numeric; comparable numeric; difference numeric; display_factor numeric; cost jsonb; missing jsonb; maximum boolean;
  offered numeric; result jsonb:='[]'::jsonb;
begin
  for item in select * from jsonb_each(spec->'criteria') order by key loop
    required_unit:=item.value->>'unit'; requested:=item.value->>'value';
    status:='unknown'; explanation:='missing'; source:='lister'; observed:=null; comparable:=null; difference:=null;
    unit:=required_unit; display_factor:=1; cost:=null; missing:='[]'::jsonb;
    maximum:=item.key in ('baseBudget','costBudget','upfrontBudget','deposit','maxOffered');
    if required_unit='yes' then
      case item.key
        when 'recent' then
          source:='availability'; observed:=availability->>'state';
          status:=case when observed='recent' then 'met' else 'unknown' end;
          explanation:=case when status='met' then 'compared' else 'stale_availability' end;
        when 'ground' then
          observed:=facts->>'ground';
          if observed is not null then status:=case when observed='true' then 'met' else 'missed' end; explanation:='compared'; end if;
        else
          source:='evidence';
          if item.key='usableEvidence' then observed:='unsupported'; explanation:='unsupported_evidence';
          else
            observed:=coalesce(review->>'state','reported');
            status:=case when observed='matched' then 'met' else 'unknown' end;
            explanation:=case when status='met' then 'compared' else 'review_needed' end;
          end if;
      end case;
    elsif required_unit='tenure' then
      observed:=facts->>'tenure';
      if observed is not null then status:=case when observed=requested then 'met' else 'missed' end; explanation:='compared'; end if;
    elsif required_unit='date' then
      source:='availability'; observed:=facts->>'availableOn';
      if observed is not null then
        status:=case when observed::date<=requested::date then 'met' else 'missed' end; explanation:='compared';
      else explanation:='date_needs_confirmation'; end if;
    else
      need:=requested::numeric;
      if required_unit in ('month','year','once') then
        source:='asking_terms';
        cost:=plotss_journey.match_cost(p,facts,kind,item.key); comparable:=(cost->>'observed')::numeric;
        missing:=cost->'missing';
        display_factor:=case when required_unit='month' then 12 else 1 end;
        if jsonb_array_length(missing)>0 then explanation:='incomplete_cost'; end if;
      elsif item.key in ('offered','maxOffered','contiguous','usable','billed') then
        display_factor:=plotss_journey.land_sqm(1,required_unit);
        offered:=case when kind='land' then plotss_journey.match_area(facts->'offered')
          else plotss_journey.land_sqm(p.area_value,p.area_unit) end;
        comparable:=case item.key
          when 'offered' then offered when 'maxOffered' then offered
          when 'billed' then plotss_journey.land_sqm(p.chargeable_area_sqft,'sqft')
          when 'usable' then plotss_journey.match_area(facts->'usable')
          when 'contiguous' then case when facts->>'layout'='Single contiguous parcel' then offered
            when (facts->>'layout'='Separate parcels') and facts ? 'largest' then plotss_journey.match_area(facts->'largest')
            when offered<need*display_factor then offered else null end end;
        if item.key='contiguous' and facts->>'layout' is distinct from 'Single contiguous parcel'
          and not (facts->>'layout'='Separate parcels' and facts ? 'largest') then
          explanation:=case when comparable is null then 'largest_unknown' else 'offered_upper_bound' end;
        end if;
        if comparable is null and facts#>>'{offered,unit}'='local' and item.key in ('offered','maxOffered','contiguous') then
          explanation:='local_unit'; observed:=facts#>>'{offered,value}'; unit:=facts#>>'{offered,localLabel}';
        end if;
      elsif item.key='power' then
        actual:=facts->'power'; unit:=coalesce(actual->>'unit',required_unit); observed:=actual->>'value';
        if kind='land' and facts->>'powerStatus' in ('Planned','Reported unavailable') then explanation:='power_unconfirmed';
        elsif unit<>required_unit then explanation:='units_differ';
        else comparable:=observed::numeric; end if;
      elsif item.key='docks' then
        comparable:=(facts->>'docks')::numeric;
      else
        actual:=facts->item.key;
        display_factor:=case when required_unit='ft' then 0.3048 else 1 end;
        comparable:=(actual->>'value')::numeric * case actual->>'unit' when 'ft' then 0.3048 when 'm' then 1 end;
      end if;
      if comparable is not null then
        observed:=trim_scale(round(comparable/display_factor,8))::text;
        difference:=case when maximum then need*display_factor-comparable else comparable-need*display_factor end;
        -- Compare scaled quantities before dividing or rounding the display.
        if difference<0 then status:='missed';
        elsif explanation<>'incomplete_cost' then status:='met'; end if;
        if explanation='missing' then explanation:='compared'; end if;
        difference:=trim_scale(round(difference/display_factor,8));
      end if;
    end if;
    result:=result||jsonb_build_array(jsonb_build_object(
      'key',item.key,'priority',item.value->>'priority','status',status,'code',explanation,
      'requested',requested,'requestedUnit',required_unit,'observed',observed,'observedUnit',unit,
      'difference',difference,'source',source,'missing',missing));
  end loop;
  return result;
end
$$;

create function plotss_journey.availability_check_at(p public.properties,v jsonb) returns timestamptz
language sql stable set search_path='' as $$
  select least(p.available_until,case when v->>'state'='recent'
    then (v->>'reportedAt')::timestamptz+recent_days*interval '24 hours' end)
  from plotss_journey.availability_policy where singleton
$$;

create function public.marketplace_property_matches(requirement uuid default null,draft jsonb default null,
  page integer default 1,bucket text default 'meets',ordering text default 'recommended',
  viewport jsonb default null,selected uuid[] default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare spec jsonb; request_revision integer; result jsonb;
begin
  if requirement is not null then
    if not plotss_journey.can_buy() then raise insufficient_privilege; end if;
    select r.spec,r.revision into spec,request_revision from public.buyer_match_requirements r
    where r.id=requirement and r.user_id=public.current_plotss_account() and r.active;
    if not found then raise insufficient_privilege; end if;
  else
    spec:=draft;
    if not plotss_journey.valid_match_spec(spec) then raise check_violation; end if;
  end if;
  if bucket is null or bucket not in ('meets','confirm','outside') or ordering is null
    or ordering not in ('recommended','newest') or coalesce(cardinality(selected),0)>3
    or (selected is not null and viewport is not null) then raise check_violation; end if;
  with candidates as materialized (
    select p,c.name city,plotss_journey.availability_view(p) availability,
      case when (spec->'criteria') ? 'areaEvidence' then plotss_journey.public_fact_review(p) end review
    from public.properties p join public.categories t on t.id=p.category_id join public.cities c on c.id=p.city_id
    where p.status='live' and not p.availability_paused and plotss_journey.eligible_marketplace_offer(p)
      and p.listing_type=spec->>'deal'
      and (spec->'cities') ? c.slug
      and (jsonb_array_length(spec->'localities')=0 or (spec->'localities') ? p.micro_market)
      and (case spec->>'kind' when 'land' then t.slug='industrial' and p.details ? 'land_spec' else t.slug='warehousing' end)
      and (selected is null or p.id=any(selected))
  ), explained as materialized (
    select c.*,plotss_journey.match_reasons(p,spec,availability,review) reasons,
      least(plotss_journey.availability_check_at(p,availability),
        case when review->>'state'='matched' then (select expires_at from plotss_journey.fact_reviews where property_id=(p).id
          order by reviewed_at desc,id desc limit 1) end) check_at
    from candidates c
  ), ranked as materialized (
    select e.*,case when flags.failed>0 then 'outside' when flags.uncertain>0 then 'confirm' else 'meets' end as grp,
      flags.*,
      round((p).lat::numeric,2)::double precision lat,round((p).lng::numeric,2)::double precision lng
    from explained e cross join lateral (
      select count(*) filter(where x->>'priority'='required' and x->>'status'='missed') failed,
        count(*) filter(where x->>'priority'='required' and x->>'status'='unknown') uncertain,
        count(*) filter(where x->>'priority'='preferred' and x->>'status'='met') preference_met,
        count(*) filter(where x->>'priority'='preferred' and x->>'status'='missed') preference_missed,
        count(*) filter(where x->>'priority'='preferred' and x->>'status'='unknown') preference_unknown
      from jsonb_array_elements(e.reasons) x
    ) flags
  ), counts as (
    select count(*) filter(where grp='meets') meets,count(*) filter(where grp='confirm') confirm_count,
      count(*) filter(where grp='outside') outside_count,count(*) filter(where grp=bucket) group_total,
      min(check_at) next_check from ranked
  ), position as (
    select least(greatest(1,coalesce(page,1)),greatest(1,((group_total+23)/24)::integer)) current_page from counts
  ), page_rows as (
    select r.*, row_number() over(order by case grp when 'meets' then 1 when 'confirm' then 2 else 3 end,
      case when ordering='newest' then (p).created_at end desc nulls last,
      preference_met desc,preference_unknown,(availability->>'state'='recent') desc,(p).id) sequence
    from ranked r where viewport is null and (selected is not null or grp=bucket)
    order by sequence limit 24 offset ((select current_page from position)-1)*24
  ), cells as (
    select round(lat::numeric,1) lat,round(lng::numeric,1) lng,count(*) n
    from ranked where viewport is not null and grp=bucket
      and lat between (viewport->>'south')::double precision and (viewport->>'north')::double precision
      and lng between (viewport->>'west')::double precision and (viewport->>'east')::double precision
    group by 1,2 order by 1,2
  ), relaxation as (
    select x->>'key' criterion,x->>'requestedUnit' unit,(x->>'difference')::numeric gap,
      case when x->>'key' in ('baseBudget','costBudget','upfrontBudget','deposit','maxOffered')
        then ceil((x->>'observed')::numeric*1000000)/1000000
        else floor((x->>'observed')::numeric*1000000)/1000000 end threshold
    from ranked r cross join lateral jsonb_array_elements(r.reasons) x cross join counts c
    where viewport is null and selected is null and c.meets=0 and r.failed=1 and r.uncertain=0
      and x->>'priority'='required' and x->>'status'='missed' and x->>'code'='compared'
      and (x->>'difference')::numeric<0 and x->>'requestedUnit' not in ('date','yes','tenure')
  ), proposed as (
    select criterion,unit,threshold from relaxation where threshold>=0 order by criterion,abs(gap),threshold limit 1
  ), suggestion as (
    select pr.*, (select count(*) from relaxation r where r.criterion=pr.criterion and r.unit=pr.unit
      and case when pr.criterion in ('baseBudget','costBudget','upfrontBudget','deposit','maxOffered')
        then r.threshold<=pr.threshold else r.threshold>=pr.threshold end) added from proposed pr
  )
  select jsonb_build_object('version',1,'revision',request_revision,'page',position.current_page,'pageSize',24,
    'counts',jsonb_build_object('meets',meets,'confirm',confirm_count,'outside',outside_count),
    'nextCheckAt',next_check,'observedAt',statement_timestamp(),'suggestion',(select to_jsonb(s) from suggestion s))
    || case when viewport is not null then jsonb_build_object('points',coalesce((select jsonb_agg(
      jsonb_build_object('lat',lat,'lng',lng,'count',n) order by lat,lng) from cells),'[]'::jsonb),
      'viewportTotal',coalesce((select sum(n) from cells),0))
    else jsonb_build_object('listings',coalesce((select jsonb_agg(jsonb_build_object(
      'id',(p).id,'slug',(p).slug,'title',(p).title,'city',city,'group',grp,
      'availability',availability,'review',review,'reasons',reasons,
      'preferences',jsonb_build_object('met',preference_met,'missed',preference_missed,'unknown',preference_unknown),
      'termsVersion',(p).terms_version) order by sequence) from page_rows),'[]'::jsonb)) end
  into result from counts cross join position;
  return result;
end
$$;

revoke all on function plotss_journey.match_amount(numeric,text,numeric,text),plotss_journey.match_charge(jsonb,text,boolean,numeric),
  plotss_journey.match_cost(public.properties,jsonb,text,text),plotss_journey.match_area(jsonb),
  plotss_journey.match_reasons(public.properties,jsonb,jsonb,jsonb),plotss_journey.availability_check_at(public.properties,jsonb)
  from public,anon,authenticated,service_role;
revoke all on function public.marketplace_property_matches(uuid,jsonb,integer,text,text,jsonb,uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.marketplace_property_matches(uuid,jsonb,integer,text,text,jsonb,uuid[]) to anon,authenticated;
notify pgrst, 'reload schema';
commit;

