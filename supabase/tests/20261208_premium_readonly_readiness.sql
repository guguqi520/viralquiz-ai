-- ViralQuiz Premium: combined read-only installation readiness inspection.
-- Run only in the existing Sydney Supabase SQL Editor as trusted DB owner.
-- NO writes, DDL, secrets, user identifiers, customer IDs, or private answers.
-- Missing migration objects return false instead of aborting the audit.
SELECT
  current_user = 'postgres' AS trusted_sql_editor_role,
  EXISTS (
    SELECT 1 FROM premium_private.release_control
    WHERE singleton = true AND enabled = false
  ) AS premium_release_still_off,
  to_regclass('premium_private.question_drafts') IS NOT NULL
    AS private_draft_table_installed,
  to_regprocedure('premium_private.admin_review_question_draft(uuid,text)')
    IS NOT NULL AS private_admin_review_gate_installed,
  to_regprocedure('public.member_access_status()') IS NOT NULL
    AS member_access_status_installed,
  to_regprocedure('public.premium_billing_preview_status()') IS NOT NULL
    AS billing_preview_installed,
  to_regclass('premium_private.stripe_customers') IS NOT NULL
    AS stripe_customer_shadow_table_installed,
  to_regclass('premium_private.stripe_subscriptions') IS NOT NULL
    AS stripe_subscription_shadow_table_installed,
  to_regclass('premium_private.stripe_webhook_receipts') IS NOT NULL
    AS stripe_receipt_shadow_table_installed;

-- All statements are read-only. Missing objects should be reviewed, not
-- assumed installed because they exist as GitHub files.
-- Do not install migrations or activate TEST Checkout on the basis of this
-- output alone. Report only the boolean column values, without screenshots
-- containing private data or credentials.
