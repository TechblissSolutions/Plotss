-- Run the immutable CHECK validator with access to its private pure helpers.
-- The existing listing table policies and RPC grants continue to authorize writes.
alter function plotss_journey.valid_industrial_land(jsonb,text) security definer;
