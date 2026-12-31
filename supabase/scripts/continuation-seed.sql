\set account '00000000-0000-4000-8000-000000009001'
\set property '00000000-0000-4000-8000-000000009002'
begin;
insert into auth.users(id,email,email_confirmed_at,aud,role,raw_user_meta_data)
values (:'account','local-continuation-owner@example.invalid',now(),'authenticated','authenticated','{"full_name":"Preserved local owner"}')
on conflict (id) do nothing;
update public.account_capabilities set can_sell=true where user_id=:'account';
insert into public.properties(id,title,slug,listing_type,area_unit,owner_id,status)
values (:'property','Preserved local warehouse','preserved-local-warehouse','lease','sqft',:'account','draft')
on conflict (id) do nothing;
commit;
select 'Seeded the owned pre-upgrade profile, seller permission and draft.';
