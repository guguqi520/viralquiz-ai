"""Stripe webhook verification-only probe must never acknowledge subscription events."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
CODE=(ROOT/"supabase/functions/stripe-premium-webhook/index.ts").read_text()

class WebhookVerificationOnly(unittest.TestCase):
 def test_cryptographic_verification_first(self):
  self.assertIn('constructEventAsync(',CODE)
  self.assertIn('const signature = request.headers.get("stripe-signature")',CODE)
  self.assertIn('await request.text()',CODE)
  self.assertLess(CODE.index('constructEventAsync('),CODE.index('STRIPE_WEBHOOK_VERIFICATION_ONLY'))
  self.assertIn('return new Response("Invalid signature", { status: 400 })',CODE)
 def test_ack_only_non_billing_test_customer_event(self):
  branch=CODE.split('if (Deno.env.get("STRIPE_WEBHOOK_VERIFICATION_ONLY") === "true"')[1].split('  // Safe staging only:')[0]
  self.assertIn('Deno.env.get("STRIPE_SHADOW_SYNC_ENABLED") !== "true"',branch)
  self.assertIn('secretKey?.startsWith("sk_test_")',branch)
  self.assertIn('event.livemode === false',branch)
  self.assertIn('event.type === "customer.created"',branch)
  self.assertIn('event.data?.object?.object === "customer"',branch)
  self.assertIn('status: 200',branch)
  self.assertNotIn('customer.subscription.',branch)
  self.assertNotIn('stripe.checkout.sessions.create(',branch)
  self.assertNotIn('syncTestShadowEvent(',branch)
 def test_subscription_still_returns_retryable_503_when_sync_off(self):
  self.assertIn('return new Response("Staging only; entitlement handling not enabled", { status: 503 })',CODE)
  self.assertIn('Deno.env.get("STRIPE_SHADOW_SYNC_ENABLED") === "true"',CODE)
  self.assertIn('classified.type === "subscription_refresh"',CODE)
  self.assertIn('return new Response("Test shadow ledger received; no access granted", { status: 200 })',CODE)
  self.assertNotIn('UPDATE premium_private.memberships',CODE)
  self.assertNotIn('STRIPE_WEBHOOK_SECRET', (ROOT/"member-login.js").read_text())

if __name__=="__main__":
 unittest.main()
