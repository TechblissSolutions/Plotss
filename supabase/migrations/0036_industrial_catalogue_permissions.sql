-- The existing catalogue is server-only. Keep the conversion in the private
-- schema while allowing its already-authorized caller to read public listings.
alter function public.marketplace_listings() security definer;
revoke all on function public.marketplace_listings() from public,anon,authenticated;
grant execute on function public.marketplace_listings() to service_role;
