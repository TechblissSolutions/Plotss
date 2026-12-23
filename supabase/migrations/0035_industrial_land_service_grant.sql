-- Keep the guarded industrial writer callable by the same server role as the legacy writer.
grant execute on function public.marketplace_save_industrial_land(uuid,uuid,uuid,jsonb,text,text[],jsonb) to service_role;
