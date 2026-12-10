import {strictEqual as eq,throws} from "node:assert/strict";
import {selectPrivateServerKey} from "../supabase/functions/general-billing-test-webhook/private-server-key.ts";
const modern="sb_secret_QaOfflineMock0011223344556677";
const old="eyJQaTestOfflineDummyTokenForServiceOnly";
Deno.test("prefers new Supabase server secret when both available",()=>{
 eq(selectPrivateServerKey(JSON.stringify({default:modern}),old),modern);
});
Deno.test("falls back to legacy service-role key",()=>{
 eq(selectPrivateServerKey("{}",old),old);
});
Deno.test("rejects public publishable keys and missing legacy key",()=>{
 throws(()=>selectPrivateServerKey(JSON.stringify({default:"sb_publishable_1234567890123456789"}),""));
});
Deno.test("rejects malformed secret JSON rather than trusting arbitrary tokens",()=>{
 throws(()=>selectPrivateServerKey("not-json","anon_public_token"));
});
Deno.test("rejects short secret",()=>{
 throws(()=>selectPrivateServerKey(JSON.stringify({default:"sb_secret_bad"}),""));
});
