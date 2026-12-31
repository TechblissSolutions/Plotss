begin;

create table plotss_studio.invoices (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references plotss_studio.quotations(project_id),
  period integer not null check (period>=0),
  quote_version integer not null,
  currency text not null check (currency in ('AED','INR','USD')),
  total_minor bigint not null check (total_minor between 1 and 1000000000000),
  captured_minor bigint not null default 0,
  returned_minor bigint not null default 0,
  sequence integer not null default 0,
  state text not null default 'open' check (state in ('open','failed','settled','cancelled','renewed')),
  due_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (returned_minor between 0 and captured_minor and captured_minor<=total_minor),
  unique(project_id,period)
);
create table plotss_studio.billing_events (
  invoice_id uuid not null references plotss_studio.invoices(id),
  event_id uuid not null,
  sequence integer not null,
  kind text not null check (kind in ('installment','refund','credit','failed','cancelled','renewal')),
  amount_minor bigint,
  occurred_at timestamptz not null default now(),
  primary key(invoice_id,event_id),
  unique(invoice_id,sequence)
);
alter table plotss_studio.invoices enable row level security;
alter table plotss_studio.billing_events enable row level security;
revoke all on plotss_studio.invoices,plotss_studio.billing_events from public, anon, authenticated;

create function public.studio_add_package_version(code text, version integer, currency text, setup bigint, monthly bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or not (select enabled from plotss_studio.settings where singleton) then raise insufficient_privilege; end if;
  if not coalesce(code ~ '^[a-z0-9-]{1,32}$' and version > 0 and currency in ('AED','INR','USD') and
    setup between 2 and 1000000000000 and monthly between 1 and 1000000000000,false) then return false; end if;
  insert into plotss_studio.packages values(code,version,currency,setup,monthly) on conflict do nothing;
  return found;
end;
$$;

create function public.studio_open_invoice(target uuid, billing_period integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if plotss_studio.project_role(target) is distinct from 'producer' then raise insufficient_privilege; end if;
  if billing_period is null or billing_period<0 then return null; end if;
  insert into plotss_studio.invoices(project_id,period,quote_version,currency,total_minor,due_at)
  select target,billing_period,q.package_version,q.currency,
    case when billing_period=0 then q.setup_minor else q.monthly_minor end,
    case when billing_period=0 then q.accepted_at
      else s.renewal_at-make_interval(months=>s.periods-billing_period+1) end
  from plotss_studio.quotations q
  join plotss_studio.projects p on p.id=q.project_id
  left join plotss_studio.subscriptions s on s.project_id=q.project_id
  where q.project_id=target and q.accepted_at is not null and p.stage<>'cancelled'
    and (billing_period=0 or billing_period<=s.periods)
  on conflict(project_id,period) do nothing;
  select id into result from plotss_studio.invoices where project_id=target and period=billing_period;
  return result;
end;
$$;

create function public.studio_bill_event(invoice uuid, event uuid, next_sequence integer, version integer,
  kind text, currency text, amount bigint default null)
returns text language plpgsql security definer set search_path = '' as $$
declare item plotss_studio.invoices;
declare previous plotss_studio.billing_events;
begin
  select * into item from plotss_studio.invoices where id=invoice for update;
  if not found or plotss_studio.project_role(item.project_id) is distinct from 'producer' then return 'denied'; end if;
  if event is null or next_sequence<=0 or next_sequence is null or kind is null or currency is distinct from item.currency
    or kind not in ('installment','refund','credit','failed','cancelled','renewal')
    or (case when kind in ('installment','refund','credit') then not coalesce(amount between 1 and 1000000000000,false) else amount is not null end) then return 'invalid'; end if;
  if version is distinct from item.quote_version then return 'quote-revision'; end if;
  select * into previous from plotss_studio.billing_events where invoice_id=invoice and event_id=event;
  if found then
    if row(previous.sequence,previous.kind,previous.amount_minor) is not distinct from row(next_sequence,kind,amount) then return 'duplicate'; end if;
    return 'conflict';
  end if;
  if next_sequence is distinct from item.sequence+1 then return 'order'; end if;
  if kind='installment' then
    if item.state in ('cancelled','renewed') or item.captured_minor + amount > item.total_minor then return 'limit'; end if;
    item.captured_minor := item.captured_minor + amount;
    item.state := case when item.captured_minor-item.returned_minor=item.total_minor then 'settled' else 'open' end;
  elsif kind in ('refund','credit') then
    if item.returned_minor+amount>item.captured_minor then return 'limit'; end if;
    item.returned_minor := item.returned_minor+amount;
    if item.state<>'cancelled' then item.state:='open'; end if;
  elsif kind='renewal' then
    if item.period=0 or item.state<>'settled' then return 'unsettled'; end if;
    item.state := 'renewed';
  elsif kind='failed' then
    if item.state not in ('open','failed') then return 'limit'; end if;
    item.state := 'failed';
  else
    item.state := 'cancelled';
  end if;
  update plotss_studio.invoices set captured_minor=item.captured_minor,returned_minor=item.returned_minor,
    sequence=next_sequence,state=item.state where id=invoice;
  insert into plotss_studio.billing_events(invoice_id,event_id,sequence,kind,amount_minor)
    values(invoice,event,next_sequence,kind,amount);
  return 'applied';
end;
$$;

create function public.studio_get_invoices(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'period',i.period,'currency',i.currency,'version',i.quote_version,
    'totalMinor',i.total_minor::text,'capturedMinor',i.captured_minor::text,'returnedMinor',i.returned_minor::text,
    'dueAt',i.due_at,'sequence',i.sequence,'state',i.state,
    'settled',i.state in ('settled','renewed') and i.captured_minor-i.returned_minor=i.total_minor,
    'events',coalesce((select jsonb_agg(jsonb_build_object('kind',e.kind,'amountMinor',e.amount_minor::text,
      'sequence',e.sequence,'at',e.occurred_at) order by e.sequence) from plotss_studio.billing_events e where e.invoice_id=i.id),'[]')
  ) order by i.period),'[]') from plotss_studio.invoices i
  where i.project_id=target and plotss_studio.project_role(target) in ('client','producer');
$$;

revoke all on function public.studio_add_package_version(text,integer,text,bigint,bigint), public.studio_open_invoice(uuid,integer),
  public.studio_bill_event(uuid,uuid,integer,integer,text,text,bigint), public.studio_get_invoices(uuid) from public, anon, authenticated, service_role;
grant execute on function public.studio_add_package_version(text,integer,text,bigint,bigint), public.studio_open_invoice(uuid,integer),
  public.studio_bill_event(uuid,uuid,integer,integer,text,text,bigint), public.studio_get_invoices(uuid) to authenticated;

commit;
