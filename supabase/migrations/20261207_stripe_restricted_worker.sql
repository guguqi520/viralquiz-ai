-- ViralQuiz Premium stage 23: least-privilege TEST shadow-billing worker.
-- Install only in Sydney project, as trusted SQL Editor administrator.
-- The new role is NOLOGIN by default: this migration does not provision a
-- password or enable a live network connection. No payments or grants.
BEGIN;
DO $vq_role$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run only as the trusted postgres database owner';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM premium_private.release_control
                 WHERE singleton=true AND enabled=false)
    THEN RAISE EXCEPTION 'Paid course release must be disabled';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles
                 WHERE rolname='vq_stripe_test_worker') THEN
    CREATE ROLE vq_stripe_test_worker NOLOGIN NOINHERIT NOSUPERUSER
      NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles
             WHERE rolname='vq_stripe_test_worker'
               AND (rolcanlogin OR rolsuper OR rolcreaterole OR rolcreatedb
                    OR rolinherit OR rolreplication)) THEN
    RAISE EXCEPTION 'Worker role has unexpected permissions: review manually';
  END IF;
END $vq_role$;

-- Existing functions are owned by postgres; SECURITY DEFINER enables
-- narrowly scoped operations without permitting the worker direct table
-- access or access to auth.users. All function bodies keep search_path=''.
ALTER FUNCTION premium_private.bind_verified_stripe_customer(uuid,text,boolean)
  SECURITY DEFINER;
ALTER FUNCTION premium_private.record_verified_subscription_snapshot(
  text,text,timestamptz,boolean,text,text,text,text,timestamptz,boolean
) SECURITY DEFINER;

-- Worker may only access the private schema to resolve selected functions.
GRANT CONNECT ON DATABASE postgres TO vq_stripe_test_worker;
GRANT USAGE ON SCHEMA premium_private TO vq_stripe_test_worker;
REVOKE ALL ON ALL TABLES IN SCHEMA premium_private FROM vq_stripe_test_worker;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA premium_private FROM vq_stripe_test_worker;
REVOKE ALL ON FUNCTION premium_private.bind_verified_stripe_customer(
  uuid,text,boolean
) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION premium_private.record_verified_subscription_snapshot(
  text,text,timestamptz,boolean,text,text,text,text,timestamptz,boolean
) FROM PUBLIC,anon,authenticated,service_role;
-- TEST-only definer wrappers: force livemode=false and the exact TEST Price.
-- The worker cannot call the more general original routines directly.
CREATE OR REPLACE FUNCTION premium_private.test_bind_customer(
  p_user_id uuid,p_customer_id text
) RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
  IF session_user <> 'vq_stripe_test_worker' THEN
    RAISE EXCEPTION 'Dedicated test worker required' USING ERRCODE='42501';
  END IF;
  RETURN premium_private.bind_verified_stripe_customer(
    p_user_id,p_customer_id,false
  );
END;
$$;
REVOKE ALL ON FUNCTION premium_private.test_bind_customer(uuid,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION premium_private.test_bind_customer(uuid,text)
  TO vq_stripe_test_worker;

CREATE OR REPLACE FUNCTION premium_private.test_record_snapshot(
  p_event_id text,p_event_type text,p_created_at timestamptz,
  p_customer_id text,p_subscription_id text,p_status text,
  p_item_period_end timestamptz,p_cancel_at_period_end boolean
) RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
  IF session_user <> 'vq_stripe_test_worker' THEN
    RAISE EXCEPTION 'Dedicated test worker required' USING ERRCODE='42501';
  END IF;
  RETURN premium_private.record_verified_subscription_snapshot(
    p_event_id,p_event_type,p_created_at,false,
    p_customer_id,p_subscription_id,
    'price_1UjrzR6Y3OnFo1tHqECFKaAc',
    p_status,p_item_period_end,p_cancel_at_period_end
  );
END;
$$;
REVOKE ALL ON FUNCTION premium_private.test_record_snapshot(
  text,text,timestamptz,text,text,text,timestamptz,boolean
) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION premium_private.test_record_snapshot(
  text,text,timestamptz,text,text,text,timestamptz,boolean
) TO vq_stripe_test_worker;

-- Private, test-only lookup; the worker cannot SELECT stripe_customers.
CREATE OR REPLACE FUNCTION premium_private.test_customer_lookup(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE found_customer text;
BEGIN
  IF session_user <> 'vq_stripe_test_worker' THEN
    RAISE EXCEPTION 'Dedicated test worker required' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM premium_private.release_control
                 WHERE singleton=true AND enabled=false) THEN
    RAISE EXCEPTION 'Course release is not disabled' USING ERRCODE='42501';
  END IF;
  SELECT c.stripe_customer_id INTO found_customer
  FROM premium_private.stripe_customers c
  WHERE c.user_id=p_user_id AND c.livemode=false;
  RETURN jsonb_build_object('customer_id',found_customer);
END;
$$;
REVOKE ALL ON FUNCTION premium_private.test_customer_lookup(uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION premium_private.test_customer_lookup(uuid)
  TO vq_stripe_test_worker;

-- Readiness check runs with postgres privileges but returns booleans only.
CREATE OR REPLACE FUNCTION premium_private.test_worker_readiness()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
  IF session_user <> 'vq_stripe_test_worker' THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM premium_private.release_control
                 WHERE singleton=true AND enabled=false)
    AND pg_catalog.to_regprocedure(
      'premium_private.test_bind_customer(uuid,text)'
    ) IS NOT NULL
    AND pg_catalog.to_regprocedure(
      'premium_private.test_record_snapshot(text,text,timestamptz,text,text,text,timestamptz,boolean)'
    ) IS NOT NULL;
END;
$$;
REVOKE ALL ON FUNCTION premium_private.test_worker_readiness()
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION premium_private.test_worker_readiness()
  TO vq_stripe_test_worker;

-- No table access is granted, no member entitlements are changed,
-- and NOLOGIN stays in force pending credential setup outside this script.
COMMIT;
SELECT
  (SELECT NOT rolcanlogin FROM pg_catalog.pg_roles
   WHERE rolname='vq_stripe_test_worker') AS worker_login_disabled,
  pg_catalog.has_function_privilege(
   'vq_stripe_test_worker',
   'premium_private.test_worker_readiness()','EXECUTE') AS worker_preflight_granted,
  pg_catalog.has_table_privilege(
   'vq_stripe_test_worker',
   'premium_private.stripe_customers','SELECT') AS direct_customer_select_granted,
  (SELECT enabled FROM premium_private.release_control
    WHERE singleton=true) AS course_release_enabled;
-- Expected: true, true, false, false.
