-- Run through the authenticated CLI with the exact original project ref.
-- This preflight is separate from the fresh migration ledger.
begin read only;
set local lock_timeout = '2s';
set local statement_timeout = '15s';

with expected_columns (table_name, column_name) as (
  values
    ('account_capabilities', 'agency_role'), ('account_capabilities', 'agency_inventory'), ('account_capabilities', 'agency_status'),
    ('buyer_requirements', 'transaction_type'), ('buyer_requirements', 'budget_period'),
    ('enquiries', 'assignee_id'), ('enquiries', 'assignment_version'), ('enquiries', 'request_type'),
    ('enquiries', 'contact_shared_at'), ('enquiries', 'visit_state'), ('enquiries', 'requested_start'),
    ('enquiries', 'requested_end'), ('enquiries', 'visit_version'), ('enquiries', 'visit_changed_at'),
    ('enquiries', 'confirmed_at'), ('enquiries', 'confirmed_by'), ('enquiries', 'original_terms'),
    ('properties', 'asking_basis'), ('properties', 'billing_period'), ('properties', 'chargeable_area_sqft'),
    ('properties', 'available_until'), ('properties', 'terms_version'), ('properties', 'warehouse_usable_sqft'),
    ('properties', 'availability_paused'), ('properties', 'availability_revision'), ('properties', 'review_fact_revision'),
    ('report_evidence', 'ready'), ('report_evidence', 'content_digest')
), column_state as (
  select expected.table_name, expected.column_name, present.column_name is not null as present
  from expected_columns expected
  left join information_schema.columns present
    on present.table_schema = 'public' and present.table_name = expected.table_name
    and present.column_name = expected.column_name
), inventory as (
  select c.oid, n.nspname, c.relname, c.relrowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
)
select jsonb_build_object(
  'read_only', current_setting('transaction_read_only') = 'on',
  'server_version_num', current_setting('server_version_num')::integer,
  'canonical_ledger_present', to_regclass('supabase_migrations.schema_migrations') is not null,
  'application_tables', (select count(*) from inventory),
  'rls_tables', (select count(*) from inventory where relrowsecurity),
  'tracked_columns_present', (select count(*) from column_state where present),
  'tracked_columns_missing', (select count(*) from column_state where not present),
  'managed_schema_counts', jsonb_build_object(
    'users', (select count(*) from auth.users), 'identities', (select count(*) from auth.identities),
    'buckets', (select count(*) from storage.buckets), 'objects', (select count(*) from storage.objects)
  ),
  'verification_documents_without_reference', (select count(*) from public.verification_documents where nullif(btrim(file_url), '') is null),
  'installed_extensions', (select jsonb_object_agg(extname, extversion order by extname) from pg_extension)
) as compatibility_preflight;

rollback;
