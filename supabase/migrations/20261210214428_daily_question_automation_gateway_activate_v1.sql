BEGIN;
REVOKE ALL ON FUNCTION public.vq_daily_generation_gateway_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_daily_generation_gateway_v1(text,jsonb) TO service_role;
COMMIT;