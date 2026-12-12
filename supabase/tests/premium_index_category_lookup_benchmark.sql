-- Controlled read-only full-RPC benchmark, not a deployment or access grant.
-- Run inside an operator-owned transaction after setting the LOCAL custom
-- setting vq.acceptance_user_id to the already authorized test account UUID.
-- Never put that real UUID in this file, a commit, public log or release report.
-- An unset or unentitled subject raises instead of producing a misleading fast denial.
DO $subject$
DECLARE subject uuid:=NULLIF(current_setting('vq.acceptance_user_id',true),'')::uuid;
BEGIN
 IF subject IS NULL OR general_billing.live_general_entitlement_check_v1(subject) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'An already entitled controlled acceptance subject is required';
 END IF;
END $subject$;

-- Keep the normal timeout. EXPLAIN returns timing/plan, not paid question IDs.
EXPLAIN (ANALYZE,BUFFERS,TIMING OFF,FORMAT JSON)
 SELECT public.vq_general_premium_localized_action_v1(
  NULLIF(current_setting('vq.acceptance_user_id',true),'')::uuid,'list','en',NULL,NULL,5
 );

-- Root must also run two independent copies concurrently, then the unchanged
-- Android acceptance run. No result here claims Play installation or restoration.
