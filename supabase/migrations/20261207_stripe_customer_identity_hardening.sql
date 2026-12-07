-- Stage 13: repair two database ownership invariants for Stripe shadow records.
-- Apply in Sydney Supabase SQL Editor after Stage 10-12.
-- Does not insert payments, activate members, or publish courses.
BEGIN;
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM premium_private.release_control
                WHERE singleton=true AND enabled=false)
 THEN RAISE EXCEPTION 'Course release must be off'; END IF;
END $$;

-- Each stripe customer mapping must be uniquely identified by its complete
-- (user, customer, live/test mode) identity, not merely its user ID.
ALTER TABLE premium_private.stripe_customers
  ADD CONSTRAINT stripe_customer_mapping_identity_unique
  UNIQUE (user_id, stripe_customer_id, livemode);

-- Before enforcing the FK, explicitly fail if there are any mismatched records.
-- The migration is safe for the currently empty billing ledger.
DO $$
BEGIN
 IF EXISTS (
   SELECT 1 FROM premium_private.stripe_subscriptions s
   LEFT JOIN premium_private.stripe_customers c
     ON c.user_id=s.user_id AND c.stripe_customer_id=s.stripe_customer_id
        AND c.livemode=s.livemode
   WHERE c.user_id IS NULL
 ) THEN
   RAISE EXCEPTION 'Untrusted customer/owner/mode mapping exists. Manual audit required';
 END IF;
END $$;

ALTER TABLE premium_private.stripe_subscriptions
  ADD CONSTRAINT stripe_subscription_exact_customer_identity
  FOREIGN KEY (user_id,stripe_customer_id,livemode)
  REFERENCES premium_private.stripe_customers
     (user_id,stripe_customer_id,livemode)
  ON UPDATE RESTRICT ON DELETE RESTRICT;

-- Do not expose any new browser-visible privileges or entitlement flags.
REVOKE ALL ON premium_private.stripe_customers FROM PUBLIC,anon,authenticated;
REVOKE ALL ON premium_private.stripe_subscriptions FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SCHEMA premium_private FROM PUBLIC,anon,authenticated;
COMMIT;
SELECT 'Stripe customer ownership constraints installed; access remains locked' AS result;
