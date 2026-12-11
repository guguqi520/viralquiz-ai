-- REVIEWABLE DELTA: complimentary access for an explicitly approved Play reviewer.
-- Apply AFTER google-play-test-entitlement-v1.sql. No account, credential,
-- approval, payment evidence or enabled policy is seeded by this migration.
BEGIN;

DO $guard$
DECLARE actual text;
BEGIN
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='general_billing.live_general_entitlement_check_v1(uuid)'::regprocedure;
 IF actual IS DISTINCT FROM 'e7f85eeec1d16e21c6dba09bdd4d9abde0f0831c28de10cecbc922b8b54a1167'
 THEN RAISE EXCEPTION 'Apply/review the license-test delta before the reviewer-access delta'; END IF;
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='google_play_billing.test_entitlement_check_v1(uuid)'::regprocedure;
 IF actual IS DISTINCT FROM '0c93400292983d283b7a79a6943a055ce0f43ad7e42b3ab579bf3fe11fbc7452'
 THEN RAISE EXCEPTION 'License-test predicate changed; review the reviewer-access composition'; END IF;
END $guard$;

CREATE TABLE general_billing.play_review_access_policy (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 approved_at timestamptz,
 expires_at timestamptz,
 approval_evidence_sha256 text CHECK(approval_evidence_sha256 ~ '^[0-9a-f]{64}$'),
 CHECK(NOT enabled OR (approved_at IS NOT NULL AND expires_at IS NOT NULL
  AND isfinite(approved_at) AND isfinite(expires_at) AND expires_at>approved_at
  AND expires_at<=approved_at+interval '90 days' AND approval_evidence_sha256 IS NOT NULL))
);
INSERT INTO general_billing.play_review_access_policy(singleton) VALUES(true);

CREATE TABLE general_billing.play_review_accounts (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 purpose text NOT NULL DEFAULT 'google_play_app_review' CHECK(purpose='google_play_app_review'),
 package_name text NOT NULL DEFAULT 'com.playviralquiz.mobile' CHECK(package_name='com.playviralquiz.mobile'),
 approved_at timestamptz NOT NULL CHECK(isfinite(approved_at)),
 expires_at timestamptz NOT NULL CHECK(isfinite(expires_at) AND expires_at>approved_at
  AND expires_at<=approved_at+interval '90 days'),
 approval_evidence_sha256 text NOT NULL CHECK(approval_evidence_sha256 ~ '^[0-9a-f]{64}$'),
 revoked_at timestamptz CHECK(revoked_at IS NULL OR isfinite(revoked_at))
);
ALTER TABLE general_billing.play_review_access_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_billing.play_review_access_policy FORCE ROW LEVEL SECURITY;
ALTER TABLE general_billing.play_review_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_billing.play_review_accounts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.play_review_access_policy,general_billing.play_review_accounts
 FROM PUBLIC,anon,authenticated,service_role;

-- This is a distinct complimentary content entitlement, not a payment or test
-- receipt. It does not grant an Auth role, editor capability or purchase switch.
-- Password authentication and user identity verification remain unchanged.
CREATE FUNCTION general_billing.play_reviewer_entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT p_user_id IS NOT NULL
 AND (SELECT enabled FROM general_content.release_control WHERE singleton) IS TRUE
 AND (SELECT enabled FROM general_billing.release_control WHERE singleton) IS TRUE
 AND (SELECT enabled AND approved_at<=statement_timestamp() AND expires_at>statement_timestamp()
  FROM general_billing.play_review_access_policy WHERE singleton) IS TRUE
 AND EXISTS(
  SELECT 1 FROM general_billing.play_review_accounts a JOIN auth.users u ON u.id=a.user_id
  WHERE a.user_id=p_user_id AND a.purpose='google_play_app_review'
   AND a.package_name='com.playviralquiz.mobile'
   AND a.approved_at<=statement_timestamp() AND a.expires_at>statement_timestamp()
   AND a.revoked_at IS NULL
   AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL
   AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
 )
$fn$;
REVOKE ALL ON FUNCTION general_billing.play_reviewer_entitlement_check_v1(uuid)
 FROM PUBLIC,anon,authenticated,service_role;

-- Existing authenticated list/get/answer and localization gateways continue to
-- enforce publication, general audience and current content/translation reviews.
-- The three previous branches and all payment dispatchers remain unchanged.
CREATE OR REPLACE FUNCTION general_billing.live_general_entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT general_billing.live_stripe_general_entitlement_check_v1(p_user_id)
     OR google_play_billing.entitlement_check_v1(p_user_id)
     OR google_play_billing.test_entitlement_check_v1(p_user_id)
     OR general_billing.play_reviewer_entitlement_check_v1(p_user_id)
$fn$;
REVOKE ALL ON FUNCTION general_billing.live_general_entitlement_check_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.live_general_entitlement_check_v1(uuid) TO service_role;

COMMENT ON TABLE general_billing.play_review_access_policy IS
 'Default OFF. Complimentary published general Premium gameplay for separately approved Play reviewers; no billing or administrator privilege.';
COMMENT ON TABLE general_billing.play_review_accounts IS
 'No seeded users. Exact confirmed Auth UUID, explicit finite approval up to 90 days and immediate revocation. No email-domain or credential-based bypass.';
COMMIT;
