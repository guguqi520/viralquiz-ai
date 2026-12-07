-- ViralQuiz Premium Stage 28: durable TEST customer creation reservation.
-- INSTALLATION ONLY. Does not create Stripe customers, charge cards, or enable flags.
-- A pending reservation is intentionally NOT automatically retried after an
-- ambiguous Stripe or database error. Manual test-account reconciliation is required.
BEGIN;
DO $vq_stage28$
BEGIN
 IF current_user <> 'postgres' THEN
   RAISE EXCEPTION 'Install as trusted database owner only';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM premium_private.release_control
                WHERE singleton=true AND enabled=false) THEN
   RAISE EXCEPTION 'Private premium release must remain OFF';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles
                WHERE rolname='vq_stripe_test_worker'
                AND rolcanlogin=true AND rolsuper=false) THEN
   RAISE EXCEPTION 'Expected restricted worker is not configured';
 END IF;
END;
$vq_stage28$;

CREATE TABLE IF NOT EXISTS premium_private.stripe_test_customer_attempts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending','bound')),
  stripe_customer_id text UNIQUE
    CHECK (stripe_customer_id IS NULL OR stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((state = 'pending' AND stripe_customer_id IS NULL)
      OR (state = 'bound' AND stripe_customer_id IS NOT NULL))
);
ALTER TABLE premium_private.stripe_test_customer_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_private.stripe_test_customer_attempts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON premium_private.stripe_test_customer_attempts
  FROM PUBLIC,anon,authenticated,service_role,vq_stripe_test_worker;

-- Reservation is persistent. At most one automatic creation attempt per user.
-- Repeated attempts refuse to create another customer, even after Stripe's
-- limited idempotency retention period has expired.
CREATE OR REPLACE FUNCTION premium_private.test_reserve_customer_creation(
  p_user_id uuid
) RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $vq_reserve$
DECLARE inserted integer;
BEGIN
 IF session_user <> 'vq_stripe_test_worker' THEN
   RAISE EXCEPTION 'Restricted TEST worker required' USING ERRCODE='42501';
 END IF;
 IF p_user_id IS NULL OR NOT EXISTS (
   SELECT 1 FROM auth.users WHERE id=p_user_id
 ) THEN
   RAISE EXCEPTION 'Unknown authenticated user' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM premium_private.release_control
   WHERE singleton=true AND enabled=false
 ) THEN
   RAISE EXCEPTION 'Private release is not disabled' USING ERRCODE='42501';
 END IF;
 IF EXISTS (
   SELECT 1 FROM premium_private.stripe_customers
   WHERE user_id=p_user_id
 ) THEN
   RETURN 'existing_mapping';
 END IF;
 INSERT INTO premium_private.stripe_test_customer_attempts (user_id,state)
 VALUES (p_user_id,'pending')
 ON CONFLICT (user_id) DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT;
 IF inserted=1 THEN RETURN 'reserved'; END IF;
 RETURN 'manual_reconciliation_required';
END;
$vq_reserve$;
REVOKE ALL ON FUNCTION premium_private.test_reserve_customer_creation(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION premium_private.test_reserve_customer_creation(uuid)
 TO vq_stripe_test_worker;

-- Mark a reservation complete only after an exact TEST customer mapping
-- exists. Never trust a browser-supplied customer ID, and never grant access.
CREATE OR REPLACE FUNCTION premium_private.test_complete_customer_creation(
  p_user_id uuid,p_customer_id text
) RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $vq_complete$
DECLARE changed integer;
BEGIN
 IF session_user <> 'vq_stripe_test_worker' THEN
   RAISE EXCEPTION 'Restricted TEST worker required' USING ERRCODE='42501';
 END IF;
 IF p_user_id IS NULL OR p_customer_id IS NULL
    OR p_customer_id !~ '^cus_[A-Za-z0-9]+$' THEN
   RAISE EXCEPTION 'Invalid completion identifiers' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM premium_private.release_control
                WHERE singleton=true AND enabled=false) THEN
   RAISE EXCEPTION 'Private release is not disabled' USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM premium_private.stripe_customers c
   WHERE c.user_id=p_user_id AND c.stripe_customer_id=p_customer_id
     AND c.livemode=false
 ) THEN
   RAISE EXCEPTION 'Exact Stripe TEST mapping does not exist' USING ERRCODE='42501';
 END IF;
 UPDATE premium_private.stripe_test_customer_attempts
    SET state='bound',stripe_customer_id=p_customer_id,updated_at=now()
  WHERE user_id=p_user_id AND state='pending' AND stripe_customer_id IS NULL;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed=1 THEN RETURN 'completed'; END IF;
 IF EXISTS (
   SELECT 1 FROM premium_private.stripe_test_customer_attempts
   WHERE user_id=p_user_id AND state='bound'
     AND stripe_customer_id=p_customer_id
 ) THEN RETURN 'already_completed'; END IF;
 RAISE EXCEPTION 'Reservation missing or conflicts with existing record'
   USING ERRCODE='42501';
END;
$vq_complete$;
REVOKE ALL ON FUNCTION premium_private.test_complete_customer_creation(uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION premium_private.test_complete_customer_creation(uuid,text)
 TO vq_stripe_test_worker;

-- Update readiness: a staged deployment lacking these durable reservation
-- functions must not be able to report customer binding as ready.
CREATE OR REPLACE FUNCTION premium_private.test_worker_readiness()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $vq_ready_v2$
BEGIN
 IF session_user <> 'vq_stripe_test_worker' THEN RETURN false; END IF;
 RETURN EXISTS (
   SELECT 1 FROM premium_private.release_control
   WHERE singleton=true AND enabled=false
 ) AND pg_catalog.to_regprocedure(
   'premium_private.test_bind_customer(uuid,text)'
 ) IS NOT NULL
   AND pg_catalog.to_regprocedure(
   'premium_private.test_record_snapshot(text,text,timestamptz,text,text,text,timestamptz,boolean)'
 ) IS NOT NULL
   AND pg_catalog.to_regprocedure(
   'premium_private.test_reserve_customer_creation(uuid)'
 ) IS NOT NULL
   AND pg_catalog.to_regprocedure(
   'premium_private.test_complete_customer_creation(uuid,text)'
 ) IS NOT NULL;
END;
$vq_ready_v2$;

REVOKE ALL ON FUNCTION premium_private.test_worker_readiness()
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION premium_private.test_worker_readiness()
 TO vq_stripe_test_worker;

COMMIT;
SELECT
  pg_catalog.has_function_privilege(
    'vq_stripe_test_worker',
    'premium_private.test_reserve_customer_creation(uuid)','EXECUTE')
      AS reservation_allowed,
  pg_catalog.has_function_privilege(
    'vq_stripe_test_worker',
    'premium_private.test_complete_customer_creation(uuid,text)','EXECUTE')
      AS completion_allowed,
  pg_catalog.has_table_privilege(
    'vq_stripe_test_worker',
    'premium_private.stripe_test_customer_attempts','SELECT')
      AS direct_attempt_read_allowed,
  (SELECT enabled FROM premium_private.release_control WHERE singleton=true)
      AS course_release_enabled;
-- Expected true, true, false, false. No Stripe API call occurs.
