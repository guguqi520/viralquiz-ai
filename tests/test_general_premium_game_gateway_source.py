"""Versioned production Premium question/answer gateway contract.

The ordinary member may read only after real server identity + private
Live entitlement checks; TEST receipts or browser flags grant nothing.
No real member or payment is touched.
"""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-premium-game/index.ts").read_text()
ROUTE=(ROOT/"supabase/functions/general-premium-game/action-route.ts").read_text()
CFG=(ROOT/"supabase/config.toml").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()

class PremiumGameGatewayTests(unittest.TestCase):
 def test_server_verified_owner_and_exact_private_rpc(self):
  for text in (
    '"/auth/v1/user"', '"Authorization":"Bearer "+t',
    'const t=(req.headers.get("authorization")??"").replace(/^Bearer /,"");',
    'uid=user.id' if 'uid=user.id' in EDGE else 'userId=user.id',
    'p_user_id:userId', 'rpcName', 'serverKey()',
    'result?.ok!==true',
    'return answer(403,', 'return answer(503,',
  ):
   self.assertIn(text,EDGE)
  self.assertIn('premiumActionRoute(data)',EDGE)
  for name in ('vq_general_premium_question_index_v1','vq_general_premium_question_read_v1',
               'vq_general_premium_answer_check_v1','vq_general_premium_localized_action_v1',
               'QID.test(data.question_id)'):
   self.assertIn(name,ROUTE)
  self.assertNotIn('p_user_id',ROUTE.split('*/',1)[-1])
  self.assertNotIn('Deno.env.get("GENERAL_TEST_',EDGE)
  self.assertNotIn('general_billing.test_member_preview',EDGE)
  self.assertNotIn('checkout.sessions.create(',EDGE)
  self.assertNotIn('premium_private.',EDGE)
 def test_gateway_is_versioned_and_never_bypasses_auth(self):
  self.assertIn('[functions.general-premium-game]\nverify_jwt = false',CFG)
  self.assertIn('deno check supabase/functions/general-premium-game/index.ts',WF)
  self.assertIn('tests.test_general_premium_game_gateway_source',WF)
  self.assertIn('const ORIGIN="https://playviralquiz.com";',EDGE)
  self.assertIn('const ORIGINS=new Set([ORIGIN,"https://localhost","capacitor://localhost"]);',EDGE)
  self.assertIn('if(!ORIGINS.has(origin))return answer(403,"invalid_origin")',EDGE)
  self.assertIn('req.method!=="POST"',EDGE)
  self.assertIn('status,headers',EDGE)

if __name__=="__main__":unittest.main()
